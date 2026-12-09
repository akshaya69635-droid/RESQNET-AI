import { clamp } from '../utils/geo.js';
import {
  isValidCoordinatePair,
  sanitizeErrorMessage,
  sanitizeText,
} from '../utils/sanitize.js';
import { createAgentMessage, createAgentResponse } from './agentBase.js';

export const AGENT_ID = 'AGENT-01';
export const AGENT_NAME = 'Disaster Monitoring Agent';

const SEVERITY_THRESHOLDS = [
  { min: 75, label: 'Critical' },
  { min: 55, label: 'High' },
  { min: 35, label: 'Medium' },
  { min: 0, label: 'Low' },
];

/**
 * Deterministic disaster severity calculation (0-100):
 * - Water level impact (max 4m -> 35 pts)
 * - Structural damage index (0..1 -> 35 pts)
 * - Population exposure (max 20,000 -> 20 pts)
 * - Urgency factor (0..1 -> 10 pts)
 */
export function classifyDisasterSeverity(disaster) {
  const waterVal = Number(disaster?.waterLevelM ?? 0);
  const damageVal = Number(disaster?.damageIndex ?? 0);
  const popVal = Number(disaster?.estimatedAffectedPop ?? 0);
  const urgencyVal = Number(disaster?.urgencyFactor ?? 0.5);

  const waterScore = clamp(((Number.isFinite(waterVal) ? waterVal : 0) / 4.0) * 35, 0, 35);
  const damageScore = clamp((Number.isFinite(damageVal) ? damageVal : 0) * 35, 0, 35);
  const popScore = clamp(((Number.isFinite(popVal) ? popVal : 0) / 20000) * 20, 0, 20);
  const urgencyScore = clamp((Number.isFinite(urgencyVal) ? urgencyVal : 0.5) * 10, 0, 10);

  const severityScore = Number((waterScore + damageScore + popScore + urgencyScore).toFixed(1));
  const match = SEVERITY_THRESHOLDS.find((t) => severityScore >= t.min) || SEVERITY_THRESHOLDS[3];
  return {
    severityScore,
    severity: match.label,
    breakdown: {
      waterScore: Number(waterScore.toFixed(1)),
      damageScore: Number(damageScore.toFixed(1)),
      populationScore: Number(popScore.toFixed(1)),
      urgencyScore: Number(urgencyScore.toFixed(1)),
    },
  };
}

/**
 * Agent 1 execution function.
 * @param {{ disasters: Array }} input
 */
export function runDisasterMonitoringAgent(input) {
  const startedAt = Date.now();
  try {
    if (!input || !Array.isArray(input.disasters)) {
      throw new Error('Invalid input: disasters array is required.');
    }

    const activeDisasters = input.disasters.filter((d) => d && d.status !== 'resolved');
    const assessedDisasters = activeDisasters.map((d) => {
      const lat = Number(d.lat);
      const lng = Number(d.lng);
      if (!isValidCoordinatePair(lat, lng)) {
        throw new Error(`Disaster ${sanitizeText(d.id, 32) || 'unknown'} has invalid coordinates.`);
      }
      const classification = classifyDisasterSeverity(d);
      return {
        ...d,
        name: sanitizeText(d.name, 100) || 'Unnamed Disaster Event',
        zone: sanitizeText(d.zone, 80) || 'Unspecified Sector',
        lat,
        lng,
        severityScore: classification.severityScore,
        severity: classification.severity,
        severityBreakdown: classification.breakdown,
      };
    });

    const totalAffectedPopulation = assessedDisasters.reduce(
      (sum, d) => sum + Math.max(0, Number(d.estimatedAffectedPop || 0)),
      0
    );

    const criticalCount = assessedDisasters.filter((d) => d.severity === 'Critical').length;
    const highCount = assessedDisasters.filter((d) => d.severity === 'High').length;

    const structuredReports = assessedDisasters.map((d) => ({
      disasterId: d.id,
      location: d.name,
      zone: d.zone,
      coordinates: { lat: d.lat, lng: d.lng },
      estimatedAffectedPop: d.estimatedAffectedPop,
      severity: d.severity,
      severityScore: d.severityScore,
      waterLevelM: d.waterLevelM,
    }));

    const message = createAgentMessage({
      fromAgent: AGENT_NAME,
      toAgent: 'Demand Assessment Agent',
      type: 'DISASTER_REPORT_BATCH',
      summary: `Assessed ${assessedDisasters.length} active disasters (${criticalCount} Critical, ${highCount} High) affecting ${totalAffectedPopulation.toLocaleString()} people.`,
      payload: {
        disasterCount: assessedDisasters.length,
        criticalCount,
        totalAffectedPopulation,
        reports: structuredReports,
      },
    });

    return createAgentResponse({
      agentId: AGENT_ID,
      agentName: AGENT_NAME,
      status: 'success',
      task: 'Detect disasters, classify severity, estimate affected population',
      startedAt,
      inputSummary: `${input.disasters.length} disaster records inspected`,
      output: {
        assessedDisasters,
        structuredReports,
        totalAffectedPopulation,
        criticalCount,
        highCount,
      },
      metrics: {
        activeDisasters: assessedDisasters.length,
        criticalDisasters: criticalCount,
        totalAffectedPopulation,
      },
      messages: [message],
    });
  } catch (err) {
    return createAgentResponse({
      agentId: AGENT_ID,
      agentName: AGENT_NAME,
      status: 'error',
      task: 'Detect disasters, classify severity, estimate affected population',
      startedAt,
      inputSummary: 'Validation failed',
      output: null,
      error: sanitizeErrorMessage(err),
    });
  }
}
