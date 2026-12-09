import { clamp } from '../utils/geo.js';
import { sanitizeErrorMessage, sanitizeText } from '../utils/sanitize.js';
import { SUPPLY_TYPES } from '../data/hyderabadScenario.js';
import { createAgentMessage, createAgentResponse } from './agentBase.js';

export const AGENT_ID = 'AGENT-02';
export const AGENT_NAME = 'Demand Assessment Agent';

const SEVERITY_VALUE_MAP = {
  Critical: 1.0,
  High: 0.78,
  Medium: 0.52,
  Low: 0.28,
};

/**
 * Deterministic per-person supply requirement baseline adjusted by severity.
 */
export function calculateSupplyNeedsFromPopulation(population, severity = 'Medium') {
  const rawPop = Number(population ?? 0);
  const pop = Number.isFinite(rawPop) ? Math.max(0, rawPop) : 0;
  const sevMultiplier =
    severity === 'Critical' ? 1.15 : severity === 'High' ? 1.05 : severity === 'Medium' ? 1.0 : 0.9;

  return {
    food: Math.ceil(pop * 1.0 * sevMultiplier),
    water: Math.ceil(pop * 1.5 * sevMultiplier),
    medicine: Math.ceil(pop * 0.18 * sevMultiplier),
    firstAid: Math.ceil(pop * 0.14 * sevMultiplier),
    rescue: Math.ceil(pop * 0.06 * sevMultiplier),
  };
}

export function sumSupplyObject(obj = {}) {
  return SUPPLY_TYPES.reduce((sum, item) => {
    const val = Number(obj?.[item.key] ?? 0);
    return sum + (Number.isFinite(val) && val > 0 ? val : 0);
  }, 0);
}

/**
 * Transparent weighted emergency priority scoring algorithm (0-100):
 * - Severity score: 35%
 * - Affected population (normalized up to 8,000 shelter pop): 25%
 * - Urgency factor (0..1): 20%
 * - Supply shortage ratio (unallocated / requested): 20%
 */
export function computePriorityScore(request, matchedDisaster) {
  const severityLabel = matchedDisaster?.severity || request.severity || 'Medium';
  const severityNorm = SEVERITY_VALUE_MAP[severityLabel] ?? 0.5;
  const rawPop = Number(request.affectedPopulation ?? 0);
  const popNorm = clamp((Number.isFinite(rawPop) ? rawPop : 0) / 8000, 0, 1);
  const rawUrgency = Number(request.urgency ?? matchedDisaster?.urgencyFactor ?? 0.6);
  const urgencyNorm = clamp(Number.isFinite(rawUrgency) ? rawUrgency : 0.6, 0, 1);

  const requestedTotal = sumSupplyObject(request.requestedSupplies);
  const deliveredOrAllocated =
    sumSupplyObject(request.deliveredSupplies) + sumSupplyObject(request.allocatedSupplies);
  const shortageRatio =
    requestedTotal > 0 ? clamp((requestedTotal - deliveredOrAllocated) / requestedTotal, 0, 1) : 0;

  const severityPoints = Number((severityNorm * 35).toFixed(2));
  const populationPoints = Number((popNorm * 25).toFixed(2));
  const urgencyPoints = Number((urgencyNorm * 20).toFixed(2));
  const shortagePoints = Number((shortageRatio * 20).toFixed(2));

  const totalScore = Number(
    (severityPoints + populationPoints + urgencyPoints + shortagePoints).toFixed(1)
  );

  return {
    totalScore,
    severityLabel,
    shortageRatio: Number(shortageRatio.toFixed(2)),
    breakdown: {
      severityPoints,
      populationPoints,
      urgencyPoints,
      shortagePoints,
    },
  };
}

/**
 * Agent 2 execution function.
 * @param {{ requests: Array, disasters: Array }} input
 */
export function runDemandAssessmentAgent(input) {
  const startedAt = Date.now();
  try {
    if (!input || !Array.isArray(input.requests)) {
      throw new Error('Invalid input: requests array is required.');
    }

    const disasterMap = new Map(
      (Array.isArray(input.disasters) ? input.disasters : []).map((d) => [d.id, d])
    );

    const assessedRequests = input.requests.map((req) => {
      const pop = Number(req?.affectedPopulation);
      if (!req || !req.id || !Number.isFinite(pop) || pop < 0) {
        throw new Error(`Invalid request payload for ${sanitizeText(req?.id, 32) || 'unknown'}.`);
      }

      const matchedDisaster = disasterMap.get(req.disasterId);
      const rawSeverity = matchedDisaster?.severity || req.severity || 'Medium';
      const effectiveSeverity = SEVERITY_VALUE_MAP[rawSeverity] ? rawSeverity : 'Medium';

      // Use explicit requestedSupplies if valid and non-zero; otherwise derive deterministically from population
      const hasExplicitSupplies = sumSupplyObject(req.requestedSupplies) > 0;
      const requestedSupplies = hasExplicitSupplies
        ? { ...req.requestedSupplies }
        : calculateSupplyNeedsFromPopulation(pop, effectiveSeverity);

      const enrichedReq = {
        ...req,
        locationName: sanitizeText(req.locationName, 120) || 'Unnamed Relief Camp',
        affectedPopulation: Math.round(pop),
        severity: effectiveSeverity,
        requestedSupplies,
      };

      const priority = computePriorityScore(enrichedReq, matchedDisaster);

      const shortages = {};
      SUPPLY_TYPES.forEach(({ key }) => {
        const needed = Math.max(0, Number(requestedSupplies[key] || 0));
        const alreadyHave =
          Math.max(0, Number(req.allocatedSupplies?.[key] || 0)) +
          Math.max(0, Number(req.deliveredSupplies?.[key] || 0));
        shortages[key] = Math.max(0, needed - alreadyHave);
      });

      return {
        ...enrichedReq,
        priorityScore: priority.totalScore,
        priorityBreakdown: priority.breakdown,
        shortageRatio: priority.shortageRatio,
        remainingNeed: shortages,
        totalRequestedUnits: sumSupplyObject(requestedSupplies),
        totalRemainingUnits: sumSupplyObject(shortages),
      };
    });

    const rankedRequests = [...assessedRequests].sort((a, b) => {
      if (b.priorityScore !== a.priorityScore) return b.priorityScore - a.priorityScore;
      return b.affectedPopulation - a.affectedPopulation;
    });

    const totalRequiredSupplies = SUPPLY_TYPES.reduce((acc, { key }) => {
      acc[key] = rankedRequests.reduce((s, r) => s + Math.max(0, Number(r.requestedSupplies[key] || 0)), 0);
      return acc;
    }, {});

    const totalRequiredUnits = sumSupplyObject(totalRequiredSupplies);
    const totalShortageUnits = rankedRequests.reduce((s, r) => s + r.totalRemainingUnits, 0);

    const message = createAgentMessage({
      fromAgent: AGENT_NAME,
      toAgent: 'Inventory Management Agent',
      type: 'RANKED_DEMAND_PLAN',
      summary: `Ranked ${rankedRequests.length} requests. Top priority: ${rankedRequests[0]?.id || 'N/A'} (${rankedRequests[0]?.priorityScore || 0}/100). Total remaining demand: ${totalShortageUnits.toLocaleString()} units.`,
      payload: {
        rankedRequestIds: rankedRequests.map((r) => r.id),
        totalRequiredUnits,
        totalShortageUnits,
      },
    });

    return createAgentResponse({
      agentId: AGENT_ID,
      agentName: AGENT_NAME,
      status: 'success',
      task: 'Calculate supply demand, priority scores, and rank urgent locations',
      startedAt,
      inputSummary: `${input.requests.length} emergency requests analyzed`,
      output: {
        rankedRequests,
        totalRequiredSupplies,
        totalRequiredUnits,
        totalShortageUnits,
      },
      metrics: {
        requestsEvaluated: rankedRequests.length,
        topPriorityScore: rankedRequests[0]?.priorityScore || 0,
        totalRequiredUnits,
        totalShortageUnits,
      },
      messages: [message],
    });
  } catch (err) {
    return createAgentResponse({
      agentId: AGENT_ID,
      agentName: AGENT_NAME,
      status: 'error',
      task: 'Calculate supply demand, priority scores, and rank urgent locations',
      startedAt,
      inputSummary: 'Validation failed',
      output: null,
      error: sanitizeErrorMessage(err),
    });
  }
}
