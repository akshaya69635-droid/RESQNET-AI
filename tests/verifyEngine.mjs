import assert from 'node:assert/strict';
import {
  advanceSimulationTick,
  appendActivityLog,
  computeDashboardMetrics,
  createInitialState,
} from '../src/engine/simulationEngine.js';
import { runDisasterMonitoringAgent } from '../src/agents/disasterMonitoringAgent.js';
import { runDemandAssessmentAgent } from '../src/agents/demandAssessmentAgent.js';
import { runInventoryManagementAgent } from '../src/agents/inventoryManagementAgent.js';
import { runWeatherRiskAgent } from '../src/agents/weatherRiskAgent.js';
import {
  findOptimalAndAlternativeRoutes,
  runRouteOptimizationAgent,
} from '../src/agents/routeOptimizationAgent.js';
import { runFleetCoordinationAgent } from '../src/agents/fleetCoordinationAgent.js';
import { runSwarmOrchestrator } from '../src/agents/swarmOrchestratorAgent.js';
import {
  safeJsonParse,
  sanitizeErrorMessage,
  sanitizeFileName,
  sanitizeText,
  validateExternalHttpsUrl,
} from '../src/utils/sanitize.js';
import {
  clearPersistedState,
  loadPersistedState,
  savePersistedState,
  validatePersistedState,
} from '../src/utils/storage.js';

async function runTests() {
  console.log('Running RESQNET AI Comprehensive Verification Suite...\n');

  // 1. Disaster Monitoring Agent
  const baseState = createInitialState();
  const res1 = runDisasterMonitoringAgent({ disasters: baseState.disasters });
  assert.equal(res1.status, 'success');
  assert.equal(res1.output.assessedDisasters.length, 4);
  assert.ok(res1.output.assessedDisasters.some((d) => d.severity === 'Critical'));
  console.log('[PASS] 1. Disaster Monitoring Agent classification & structured reporting');

  // 2. Emergency Priority Scoring & Demand Assessment
  const res2 = runDemandAssessmentAgent({
    requests: baseState.requests,
    disasters: res1.output.assessedDisasters,
  });
  assert.equal(res2.status, 'success');
  const ranked = res2.output.rankedRequests;
  assert.ok(ranked[0].priorityScore >= ranked[1].priorityScore, 'Requests must be sorted descending by priority');
  assert.ok(ranked[0].priorityBreakdown.severityPoints > 0);
  console.log('[PASS] 2. Emergency Priority Scoring & Demand Assessment');

  // 3. Inventory Allocation, Negative Stock Prevention & Partial Fulfillment
  const lowStockWarehouses = [
    {
      id: 'WH-LOW',
      name: 'Low Stock Hub',
      nodeId: 'NODE-SHAMSHABAD',
      lat: 17.289,
      lng: 78.415,
      inventory: { food: 100, water: 50, medicine: 0, firstAid: 10, rescue: 0 },
    },
  ];
  const res3Low = runInventoryManagementAgent({
    rankedRequests: ranked.slice(0, 1),
    warehouses: lowStockWarehouses,
  });
  assert.equal(res3Low.status, 'warning');
  assert.equal(res3Low.output.updatedRequests[0].status, 'partial');
  assert.ok(res3Low.output.updatedRequests[0].unfulfilledUnits > 0);
  Object.values(res3Low.output.updatedWarehouses[0].inventory).forEach((qty) => {
    assert.ok(qty >= 0, 'Warehouse inventory must never go negative');
  });
  console.log('[PASS] 3. Partial fulfillment & negative inventory prevention');

  // 4. Duplicate Allocation Prevention
  const res3Full = runInventoryManagementAgent({
    rankedRequests: ranked,
    warehouses: baseState.warehouses,
  });
  const afterFirstTotal = res3Full.output.totalAllocatedUnits;
  const res3Second = runInventoryManagementAgent({
    rankedRequests: res3Full.output.updatedRequests,
    warehouses: res3Full.output.updatedWarehouses,
  });
  assert.equal(res3Second.output.newAllocations.length, 0, 'Already allocated requests must not be double-allocated');
  assert.equal(res3Second.output.totalAllocatedUnits, afterFirstTotal);
  console.log('[PASS] 4. Duplicate allocation prevention');

  // 5. Dijkstra Route Optimization, Blocked Road Avoidance & Alternative Routes
  const routeEval = findOptimalAndAlternativeRoutes({
    nodes: baseState.roadNodes,
    edges: baseState.roadEdges,
    startNodeId: 'NODE-SHAMSHABAD',
    endNodeId: 'NODE-MALAKPET',
    zoneRiskMap: { 'ZONE-CENTRAL': 80, 'ZONE-SOUTH': 30 },
  });
  assert.equal(routeEval.feasible, true);
  assert.ok(routeEval.selectedRoute.nodeIds.length >= 2);
  assert.ok(routeEval.alternatives.length >= 2, 'Should compute alternative routes for comparison');
  const blockedIds = new Set(baseState.roadEdges.filter((e) => e.blocked).map((e) => e.id));
  routeEval.selectedRoute.edgeIds.forEach((eid) => {
    assert.ok(!blockedIds.has(eid), `Route must avoid blocked edge ${eid}`);
  });
  console.log('[PASS] 5. Dijkstra weighted routing, blocked road avoidance, and alternative routes');

  // 6. Unreachable Destination Handling
  const allBlockedEdges = baseState.roadEdges.map((e) =>
    e.from === 'NODE-MALAKPET' || e.to === 'NODE-MALAKPET' ? { ...e, blocked: true } : e
  );
  const unreachableEval = findOptimalAndAlternativeRoutes({
    nodes: baseState.roadNodes,
    edges: allBlockedEdges,
    startNodeId: 'NODE-SHAMSHABAD',
    endNodeId: 'NODE-MALAKPET',
  });
  assert.equal(unreachableEval.feasible, false);
  assert.ok(unreachableEval.reason.includes('Unreachable'));
  console.log('[PASS] 6. Unreachable destination handling');

  // 7. Weather & Risk Agent (Simulated Scenario)
  const res4 = await runWeatherRiskAgent({
    useLiveApi: false,
    currentWeather: baseState.weatherReports,
  });
  assert.ok(['success', 'warning'].includes(res4.status));
  assert.equal(res4.output.weatherReports.length, 5);
  console.log('[PASS] 7. Weather & Risk Analysis Agent');

  // 8. Vehicle Capacity Validation & Duplicate Assignment Prevention
  const smallFleet = [
    {
      id: 'VEH-TINY',
      name: 'Tiny Van',
      type: 'Van',
      currentNodeId: 'NODE-SHAMSHABAD',
      lat: 17.289,
      lng: 78.415,
      capacity: 500,
      speedKmh: 50,
      status: 'available',
    },
  ];
  const res6Cap = runFleetCoordinationAgent({
    vehicles: smallFleet,
    requests: res3Full.output.updatedRequests,
    nodes: baseState.roadNodes,
    edges: baseState.roadEdges,
    zoneRiskMap: res4.output.zoneRiskMap,
    allocations: res3Full.output.newAllocations,
  });
  const assignedVeh = res6Cap.output.updatedVehicles[0];
  assert.ok(assignedVeh.cargoUnits <= assignedVeh.capacity, 'Cargo must never exceed vehicle capacity');
  assert.equal(res6Cap.output.assignmentEvents.length, 1, 'Single vehicle cannot be double-assigned');
  console.log('[PASS] 8. Vehicle capacity validation & duplicate assignment prevention');

  // 9. Full Swarm Orchestrator Execution & Agent Communication
  const { nextState: orchestratedState, orchestratorResponse } = await runSwarmOrchestrator(baseState, {
    triggerReason: 'Verification Test Run',
    useLiveWeatherApi: false,
  });
  assert.equal(orchestratorResponse.status, 'success');
  assert.equal(Object.keys(orchestratedState.agentSnapshots).length, 7, 'All 7 agents must execute');
  assert.ok(orchestratedState.agentMessages.length >= 6, 'Inter-agent messages must be recorded');
  assert.ok(orchestratedState.responsePlan.dispatchManifest.length >= 1);
  console.log('[PASS] 9. Full 7-Agent Swarm Orchestrator & inter-agent communication');

  // 10. Dynamic Rerouting when Active Route Road is Blocked
  const activeVeh = orchestratedState.vehicles.find((v) => v.status === 'en_route');
  assert.ok(activeVeh && activeVeh.assignedRoute.edgeIds.length > 0);
  const edgeToBlock = activeVeh.assignedRoute.edgeIds[0];
  const blockedState = {
    ...orchestratedState,
    roadEdges: orchestratedState.roadEdges.map((e) =>
      e.id === edgeToBlock ? { ...e, blocked: true, blockReason: 'Test Blockage' } : e
    ),
  };
  const { nextState: reroutedState } = await runSwarmOrchestrator(blockedState, {
    triggerReason: 'Dynamic Road Blockage Test',
    rerouteOnly: true,
  });
  const reroutedVeh = reroutedState.vehicles.find((v) => v.id === activeVeh.id);
  assert.ok(
    !reroutedVeh.assignedRoute?.edgeIds?.includes(edgeToBlock),
    'Rerouted vehicle must avoid newly blocked road'
  );
  console.log('[PASS] 10. Dynamic rerouting on road blockage');

  // 11. Simulation Tick Progression & Delivery Completion
  let simState = { ...orchestratedState, simulationStatus: 'running' };
  for (let i = 0; i < 40; i++) {
    simState = advanceSimulationTick(simState, 3);
  }
  const metrics = computeDashboardMetrics(simState);
  assert.ok(metrics.successfulDeliveries >= 1, 'Deliveries should complete during simulation ticks');
  console.log('[PASS] 11. Simulation tick progression & delivery completion');

  // 12. Invalid Inputs & Graceful Agent Error Handling
  assert.equal(runDisasterMonitoringAgent({ disasters: null }).status, 'error');
  assert.equal(runDisasterMonitoringAgent({ disasters: [{ id: 'BAD', lat: 999, lng: 78 }] }).status, 'error');
  assert.equal(runDemandAssessmentAgent({ requests: [{ id: 'BAD', affectedPopulation: -5 }] }).status, 'error');
  assert.equal(runInventoryManagementAgent({ rankedRequests: null, warehouses: [] }).status, 'error');
  assert.equal(runRouteOptimizationAgent({ nodes: null, edges: null }).status, 'error');
  assert.equal(runFleetCoordinationAgent({ vehicles: null, requests: [] }).status, 'error');
  const orchErr = await runSwarmOrchestrator(null);
  assert.equal(orchErr.orchestratorResponse.status, 'error');
  console.log('[PASS] 12. Invalid inputs & graceful failure handling across all agents');

  // 13. Open-Meteo API Failure & Untrusted URL Blocking -> Simulated Fallback
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error('Simulated network failure https://api.open-meteo.com/v1/forecast?secret=1');
  };
  try {
    const apiFailRes = await runWeatherRiskAgent({
      useLiveApi: true,
      currentWeather: baseState.weatherReports,
    });
    assert.equal(apiFailRes.output.apiFallbackUsed, true);
    assert.ok(apiFailRes.output.weatherReports[0].source.includes('Simulated Fallback'));
    assert.ok(!apiFailRes.output.weatherReports[0].source.includes('secret=1'), 'Raw URLs must be stripped');

    const untrustedHostRes = await runWeatherRiskAgent({
      useLiveApi: true,
      customApiUrl: 'https://evil.example.com/weather',
      currentWeather: baseState.weatherReports,
    });
    assert.equal(untrustedHostRes.output.apiFallbackUsed, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
  console.log('[PASS] 13. Open-Meteo API failure fallback & untrusted URL blocking');

  // 14. Security Sanitization & Prototype Pollution Protection
  const xssAttempt = '<img src=x onerror=alert(1)>Malakpet <script>evil()</script>Camp';
  const cleaned = sanitizeText(xssAttempt);
  assert.ok(!cleaned.includes('<') && !cleaned.includes('>'));
  assert.equal(cleaned, 'Malakpet evil()Camp');
  assert.equal(sanitizeFileName('../../etc/passwd?a=1'), 'etcpasswda1');
  assert.throws(() => validateExternalHttpsUrl('http://api.open-meteo.com/v1/forecast', ['api.open-meteo.com']));
  assert.throws(() => validateExternalHttpsUrl('https://evil.com/x', ['api.open-meteo.com']));
  assert.ok(validateExternalHttpsUrl('https://api.open-meteo.com/v1/forecast', ['api.open-meteo.com']).startsWith('https://'));
  const polluted = safeJsonParse('{"ok":1,"__proto__":{"polluted":true}}');
  assert.equal({}.polluted, undefined);
  assert.equal(polluted.ok, 1);
  assert.ok(!sanitizeErrorMessage(new Error('Fail at https://internal.local/x?token=abc')).includes('token=abc'));
  console.log('[PASS] 14. XSS sanitization, URL allowlist & prototype pollution protection');

  // 15. LocalStorage Persistence & Tamper Rejection
  const mockStore = new Map();
  globalThis.window = {
    localStorage: {
      getItem: (k) => (mockStore.has(k) ? mockStore.get(k) : null),
      setItem: (k, v) => mockStore.set(k, String(v)),
      removeItem: (k) => mockStore.delete(k),
    },
  };
  try {
    assert.equal(savePersistedState(orchestratedState), true);
    const loaded = loadPersistedState();
    assert.ok(loaded && loaded.warehouses.length === 3);
    assert.equal(validatePersistedState({ disasters: [] }), null, 'Empty required arrays must be rejected');
    mockStore.set('resqnet_ai_state_v1', '{bad-json');
    assert.equal(loadPersistedState(), null, 'Corrupted JSON must safely return null');
    clearPersistedState();
    assert.equal(loadPersistedState(), null);
  } finally {
    delete globalThis.window;
  }
  console.log('[PASS] 15. LocalStorage persistence, schema validation & tamper rejection');

  // 16. Recovery from blocked_hold when roads reopen
  const targetVeh = orchestratedState.vehicles.find((v) => v.status === 'en_route');
  const destNodeId = targetVeh.assignedRoute.nodeIds[targetVeh.assignedRoute.nodeIds.length - 1];
  const isolatedState = {
    ...orchestratedState,
    roadEdges: orchestratedState.roadEdges.map((e) =>
      e.from === destNodeId || e.to === destNodeId ? { ...e, blocked: true } : e
    ),
  };
  const { nextState: heldState } = await runSwarmOrchestrator(isolatedState, {
    triggerReason: 'Total Corridor Isolation',
    rerouteOnly: true,
  });
  const heldVeh = heldState.vehicles.find((v) => v.id === targetVeh.id);
  assert.equal(heldVeh.status, 'blocked_hold');

  const reopenedState = {
    ...heldState,
    roadEdges: orchestratedState.roadEdges,
  };
  const { nextState: recoveredState } = await runSwarmOrchestrator(reopenedState, {
    triggerReason: 'Corridor Reopened',
    rerouteOnly: true,
  });
  const recoveredVeh = recoveredState.vehicles.find((v) => v.id === targetVeh.id);
  assert.equal(recoveredVeh.status, 'en_route', 'Held vehicle must automatically resume when corridor reopens');
  console.log('[PASS] 16. Dynamic recovery from blocked_hold when corridor reopens');

  // 17. Dashboard Metrics Conservation & Log Helper
  const baseMetrics = computeDashboardMetrics(orchestratedState);
  assert.equal(
    baseMetrics.suppliesRequired,
    baseMetrics.suppliesAllocated + baseMetrics.unfulfilledDemand,
    'Supply conservation invariant must hold'
  );
  const nextLogs = appendActivityLog(baseState.activityLogs, {
    category: 'event',
    agentName: 'Test Runner',
    status: 'success',
    message: '<script>xss</script>Verified log entry',
  });
  assert.ok(!nextLogs[0].message.includes('<script>'));
  console.log('[PASS] 17. Dashboard metrics conservation invariant & sanitized logging');

  console.log('\nALL 17 VERIFICATION SUITES PASSED SUCCESSFULLY.');
}

runTests().catch((err) => {
  console.error('TEST FAILURE:', err);
  process.exit(1);
});
