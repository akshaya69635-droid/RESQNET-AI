import { createUniqueId, sanitizeErrorMessage, sanitizeText } from '../utils/sanitize.js';
import { createAgentMessage, createAgentResponse } from './agentBase.js';
import { runDisasterMonitoringAgent } from './disasterMonitoringAgent.js';
import { runDemandAssessmentAgent } from './demandAssessmentAgent.js';
import { runInventoryManagementAgent } from './inventoryManagementAgent.js';
import { runWeatherRiskAgent } from './weatherRiskAgent.js';
import { runRouteOptimizationAgent } from './routeOptimizationAgent.js';
import { runFleetCoordinationAgent } from './fleetCoordinationAgent.js';

export const AGENT_ID = 'AGENT-07';
export const AGENT_NAME = 'Swarm Orchestrator Agent';

/**
 * Generates a structured Emergency Response Plan from the orchestrated swarm results.
 */
function buildResponsePlan({
  disasters,
  requests,
  warehouses,
  weatherReports,
  computedRoutes,
  vehicles,
  allocations,
  alternativeRecommendations,
  triggerReason,
}) {
  const criticalEmergencies = requests.filter((r) => r.severity === 'Critical');
  const activeVehicles = vehicles.filter((v) => v.status === 'en_route');
  const unreachableRoutes = computedRoutes.filter((r) => !r.feasible);

  return {
    planId: createUniqueId('PLAN'),
    generatedAt: new Date().toISOString(),
    triggerReason: sanitizeText(triggerReason, 120),
    summary: {
      activeDisasters: disasters.length,
      criticalEmergencies: criticalEmergencies.length,
      requestsEvaluated: requests.length,
      activeDispatches: activeVehicles.length,
      blockedRoutesDetected: unreachableRoutes.length,
      warehousesOperational: warehouses.length,
    },
    priorityQueue: requests.slice(0, 6).map((r) => ({
      id: r.id,
      locationName: r.locationName,
      severity: r.severity,
      priorityScore: r.priorityScore,
      status: r.status,
      assignedVehicleId: r.assignedVehicleId,
      unfulfilledUnits: r.unfulfilledUnits || 0,
    })),
    dispatchManifest: activeVehicles.map((v) => ({
      vehicleId: v.id,
      vehicleName: v.name,
      requestId: v.assignedRequestId,
      destination: v.assignedDestinationName,
      distanceKm: v.assignedRoute?.distanceKm || 0,
      etaMinutes: v.etaMinutes,
      routeRisk: v.assignedRoute?.avgRiskScore || 0,
      corridor: v.assignedRoute?.roadNames?.join(' -> ') || 'Direct',
    })),
    weatherAdvisories: weatherReports
      .filter((w) => w.riskScore >= 55)
      .map((w) => ({
        zoneName: w.zoneName,
        condition: w.condition,
        riskScore: w.riskScore,
        riskLevel: w.riskLevel,
      })),
    supplyShortageAlerts: alternativeRecommendations,
    allocationsCount: allocations.length,
  };
}

/**
 * Agent 7 execution function: orchestrates all 6 specialized agents sequentially,
 * passes structured outputs between them, handles errors, and compiles the Response Plan.
 *
 * @param {object} state - Current application state
 * @param {{ triggerReason?: string, useLiveWeatherApi?: boolean, rerouteOnly?: boolean }} options
 */
export async function runSwarmOrchestrator(state, options = {}) {
  const startedAt = Date.now();
  const triggerReason = sanitizeText(options.triggerReason || 'Full Autonomous Swarm Cycle', 120);
  const useLiveWeatherApi = Boolean(options.useLiveWeatherApi);
  const rerouteOnly = Boolean(options.rerouteOnly);

  const agentSnapshots = { ...(state?.agentSnapshots || {}) };
  const collectedMessages = [];
  const executionLogs = [];

  const recordAgent = (response) => {
    agentSnapshots[response.agentId] = response;
    if (Array.isArray(response.messages)) {
      collectedMessages.push(...response.messages);
    }
    executionLogs.push({
      id: createUniqueId(`LOG-${response.agentId}`),
      timestamp: response.timestamp,
      category: response.status === 'error' ? 'error' : 'agent',
      agentName: response.agentName,
      status: response.status,
      message:
        response.status === 'error'
          ? `Error: ${response.error}`
          : response.messages?.[0]?.summary || response.task,
    });
  };

  try {
    if (!state || typeof state !== 'object') {
      throw new Error('Invalid state payload provided to Swarm Orchestrator.');
    }

    let assessedDisasters = state.disasters || [];
    let rankedRequests = state.requests || [];
    let updatedWarehouses = state.warehouses || [];
    let newAllocations = [];
    let alternativeRecommendations = state.alternativeRecommendations || [];

    if (!rerouteOnly) {
      // AGENT 1: Disaster Monitoring
      const res1 = runDisasterMonitoringAgent({ disasters: state.disasters });
      recordAgent(res1);
      if (res1.status !== 'error' && res1.output) {
        assessedDisasters = res1.output.assessedDisasters;
      }

      // AGENT 2: Demand Assessment
      const res2 = runDemandAssessmentAgent({
        requests: state.requests,
        disasters: assessedDisasters,
      });
      recordAgent(res2);
      if (res2.status !== 'error' && res2.output) {
        rankedRequests = res2.output.rankedRequests;
      }

      // AGENT 3: Inventory Management
      const res3 = runInventoryManagementAgent({
        rankedRequests,
        warehouses: state.warehouses,
      });
      recordAgent(res3);
      if (res3.status !== 'error' && res3.output) {
        updatedWarehouses = res3.output.updatedWarehouses;
        rankedRequests = res3.output.updatedRequests;
        newAllocations = res3.output.newAllocations;
        alternativeRecommendations = res3.output.alternativeRecommendations;
      }
    }

    // AGENT 4: Weather & Risk Analysis
    const res4 = await runWeatherRiskAgent({
      useLiveApi: useLiveWeatherApi,
      currentWeather: state.weatherReports,
    });
    recordAgent(res4);
    const weatherReports =
      res4.status !== 'error' && res4.output ? res4.output.weatherReports : state.weatherReports || [];
    const zoneRiskMap =
      res4.status !== 'error' && res4.output
        ? res4.output.zoneRiskMap
        : Object.fromEntries(weatherReports.map((w) => [w.zoneId, w.riskScore]));

    const routePairs = [];
    const seenPairs = new Set();

    const addPair = (warehouseId, fromNodeId, requestId, toNodeId) => {
      if (!fromNodeId || !toNodeId) return;
      const key = `${warehouseId || ''}::${requestId || ''}::${fromNodeId}->${toNodeId}`;
      if (seenPairs.has(key)) return;
      seenPairs.add(key);
      routePairs.push({
        id: key,
        warehouseId,
        requestId,
        fromNodeId,
        toNodeId,
      });
    };

    newAllocations.forEach((alloc) => {
      addPair(alloc.warehouseId, alloc.warehouseNodeId, alloc.requestId, alloc.destinationNodeId);
    });

    (state.vehicles || []).forEach((v) => {
      if (
        (v.status === 'en_route' || v.status === 'assigned' || v.status === 'blocked_hold') &&
        v.assignedRoute?.nodeIds?.length
      ) {
        const destNodeId = v.assignedRoute.nodeIds[v.assignedRoute.nodeIds.length - 1];
        const startNodeId = v.currentNodeId || v.assignedRoute.nodeIds[0];
        addPair(v.assignedWarehouseId, startNodeId, v.assignedRequestId, destNodeId);
      }
    });

    if (routePairs.length === 0) {
      rankedRequests.forEach((req) => {
        const wh = updatedWarehouses.find((w) => w.id === req.assignedWarehouseId) || updatedWarehouses[0];
        if (wh) {
          addPair(wh.id, wh.nodeId, req.id, req.nodeId);
        }
      });
    }

    // AGENT 5: Route Optimization
    const res5 = runRouteOptimizationAgent({
      nodes: state.roadNodes,
      edges: state.roadEdges,
      zoneRiskMap,
      routePairs,
    });
    recordAgent(res5);
    const computedRoutes =
      res5.status !== 'error' && res5.output ? res5.output.computedRoutes : state.computedRoutes || [];

    // AGENT 6: Fleet Coordination
    const res6 = runFleetCoordinationAgent({
      vehicles: state.vehicles,
      requests: rankedRequests,
      nodes: state.roadNodes,
      edges: state.roadEdges,
      zoneRiskMap,
      allocations: newAllocations,
      computedRoutes,
    });
    recordAgent(res6);

    const updatedVehicles =
      res6.status !== 'error' && res6.output ? res6.output.updatedVehicles : state.vehicles || [];
    const finalRequests =
      res6.status !== 'error' && res6.output ? res6.output.updatedRequests : rankedRequests;

    const allAllocations = [...(state.allocations || []), ...newAllocations].slice(-60);

    const responsePlan = buildResponsePlan({
      disasters: assessedDisasters,
      requests: finalRequests,
      warehouses: updatedWarehouses,
      weatherReports,
      computedRoutes,
      vehicles: updatedVehicles,
      allocations: allAllocations,
      alternativeRecommendations,
      triggerReason,
    });

    const orchestratorMessage = createAgentMessage({
      fromAgent: AGENT_NAME,
      toAgent: 'Command Centre UI',
      type: 'RESPONSE_PLAN_GENERATED',
      summary: `Swarm cycle (${triggerReason}) completed in ${Math.max(1, Date.now() - startedAt)}ms. ${responsePlan.summary.activeDispatches} vehicles active.`,
      payload: responsePlan.summary,
    });

    const orchestratorResponse = createAgentResponse({
      agentId: AGENT_ID,
      agentName: AGENT_NAME,
      status: 'success',
      task: 'Coordinate all 6 agents, exchange payloads, and compile Response Plan',
      startedAt,
      inputSummary: `Trigger: ${triggerReason}`,
      output: responsePlan,
      metrics: responsePlan.summary,
      messages: [orchestratorMessage],
    });

    agentSnapshots[AGENT_ID] = orchestratorResponse;
    collectedMessages.push(orchestratorMessage);
    executionLogs.push({
      id: createUniqueId(`LOG-${AGENT_ID}`),
      timestamp: orchestratorResponse.timestamp,
      category: 'orchestrator',
      agentName: AGENT_NAME,
      status: 'success',
      message: orchestratorMessage.summary,
    });

    return {
      nextState: {
        ...state,
        disasters: assessedDisasters,
        requests: finalRequests,
        warehouses: updatedWarehouses,
        vehicles: updatedVehicles,
        weatherReports,
        computedRoutes,
        allocations: allAllocations,
        alternativeRecommendations,
        responsePlan,
        agentSnapshots,
        agentMessages: [...collectedMessages, ...(state.agentMessages || [])].slice(0, 100),
        activityLogs: [...executionLogs.reverse(), ...(state.activityLogs || [])].slice(0, 150),
        lastOrchestrationAt: orchestratorResponse.timestamp,
      },
      orchestratorResponse,
    };
  } catch (err) {
    const safeMsg = sanitizeErrorMessage(err);
    const failedResponse = createAgentResponse({
      agentId: AGENT_ID,
      agentName: AGENT_NAME,
      status: 'error',
      task: 'Coordinate all 6 agents, exchange payloads, and compile Response Plan',
      startedAt,
      inputSummary: `Trigger: ${triggerReason}`,
      output: null,
      error: safeMsg,
    });
    agentSnapshots[AGENT_ID] = failedResponse;
    return {
      nextState: {
        ...(state || {}),
        agentSnapshots,
        activityLogs: [
          {
            id: createUniqueId('LOG-ERR'),
            timestamp: failedResponse.timestamp,
            category: 'error',
            agentName: AGENT_NAME,
            status: 'error',
            message: `Orchestration failed: ${safeMsg}`,
          },
          ...(state?.activityLogs || []),
        ].slice(0, 150),
      },
      orchestratorResponse: failedResponse,
    };
  }
}
