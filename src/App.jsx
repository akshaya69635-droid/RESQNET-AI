import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Sidebar from './components/Sidebar.jsx';
import Header from './components/Header.jsx';
import DashboardView from './components/DashboardView.jsx';
import DisasterMapView from './components/DisasterMapView.jsx';
import MultiAgentView from './components/MultiAgentView.jsx';
import DemandAssessmentView from './components/DemandAssessmentView.jsx';
import WarehouseInventoryView from './components/WarehouseInventoryView.jsx';
import WeatherRiskView from './components/WeatherRiskView.jsx';
import RouteOptimizationView from './components/RouteOptimizationView.jsx';
import FleetCoordinationView from './components/FleetCoordinationView.jsx';
import EmergencyRequestsView from './components/EmergencyRequestsView.jsx';
import DeliveryTrackingView from './components/DeliveryTrackingView.jsx';
import AnalyticsView from './components/AnalyticsView.jsx';
import ActivityLogsView from './components/ActivityLogsView.jsx';
import ResponsePlanModal from './components/ResponsePlanModal.jsx';

import {
  advanceSimulationTick,
  appendActivityLog,
  computeDashboardMetrics,
  createInitialState,
} from './engine/simulationEngine.js';
import { runSwarmOrchestrator } from './agents/swarmOrchestratorAgent.js';
import { calculateSupplyNeedsFromPopulation, sumSupplyObject } from './agents/demandAssessmentAgent.js';
import { findOptimalAndAlternativeRoutes } from './agents/routeOptimizationAgent.js';
import { calculateWeatherRiskScore } from './agents/weatherRiskAgent.js';
import {
  clearPersistedState,
  loadPersistedState,
  savePersistedState,
} from './utils/storage.js';
import { isValidCoordinatePair, sanitizeText } from './utils/sanitize.js';

const EXTRA_EMERGENCY_TEMPLATES = [
  {
    locationName: 'Tarnaka Emergency Relief Camp',
    nodeId: 'NODE-TARNAKA',
    zone: 'Tarnaka & Habsiguda',
    lat: 17.4279,
    lng: 78.5324,
    affectedPopulation: 3400,
    severity: 'Critical',
    urgency: 0.91,
    waterLevelM: 2.9,
    damageIndex: 0.82,
  },
  {
    locationName: 'Lakdikapul Lowland Shelter',
    nodeId: 'NODE-LAKDIKAPUL',
    zone: 'Lakdikapul & Khairatabad',
    lat: 17.4046,
    lng: 78.4631,
    affectedPopulation: 2750,
    severity: 'High',
    urgency: 0.83,
    waterLevelM: 2.2,
    damageIndex: 0.69,
  },
  {
    locationName: 'Amberpet Nala Evacuation Camp',
    nodeId: 'NODE-AMBERPET',
    zone: 'Amberpet Corridor',
    lat: 17.3919,
    lng: 78.5175,
    affectedPopulation: 2100,
    severity: 'High',
    urgency: 0.77,
    waterLevelM: 1.9,
    damageIndex: 0.61,
  },
];

const VALID_SEVERITIES = new Set(['Critical', 'High', 'Medium', 'Low']);

export default function App() {
  const [state, setState] = useState(() => loadPersistedState() || createInitialState());
  const [activeTab, setActiveTab] = useState('dashboard');
  const [isOrchestrating, setIsOrchestrating] = useState(false);
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [srAnnouncement, setSrAnnouncement] = useState('');

  const stateRef = useRef(state);
  stateRef.current = state;

  const extraEmergencyCursorRef = useRef(0);

  // Persist to LocalStorage whenever state changes
  useEffect(() => {
    savePersistedState(state);
  }, [state]);

  const executeOrchestrator = useCallback(async (baseState, options = {}) => {
    setIsOrchestrating(true);
    try {
      const { nextState, orchestratorResponse } = await runSwarmOrchestrator(baseState, options);
      setState(nextState);
      if (orchestratorResponse?.messages?.[0]?.summary) {
        setSrAnnouncement(orchestratorResponse.messages[0].summary);
      }
      return nextState;
    } finally {
      setIsOrchestrating(false);
    }
  }, []);

  // Run initial swarm orchestration once on fresh load so all 7 agents & metrics are populated
  useEffect(() => {
    if (!stateRef.current.lastOrchestrationAt) {
      executeOrchestrator(stateRef.current, {
        triggerReason: 'Initial Scenario Assessment & Dispatch Prep',
        useLiveWeatherApi: false,
      });
    }
  }, [executeOrchestrator]);

  // Simulation loop when running
  useEffect(() => {
    if (state.simulationStatus !== 'running') return undefined;
    const timer = setInterval(() => {
      setState((prev) => {
        if (prev.simulationStatus !== 'running') return prev;
        return advanceSimulationTick(prev, 2.2);
      });
    }, 1500);
    return () => clearInterval(timer);
  }, [state.simulationStatus]);

  const metrics = useMemo(() => computeDashboardMetrics(state), [state]);

  const handleStartSimulation = async () => {
    const runningBase = { ...stateRef.current, simulationStatus: 'running' };
    setState(runningBase);
    setSrAnnouncement('Emergency simulation started.');
    await executeOrchestrator(runningBase, {
      triggerReason: 'Simulation Started',
      useLiveWeatherApi: false,
    });
  };

  const handlePauseSimulation = () => {
    setState((prev) => ({
      ...prev,
      simulationStatus: 'paused',
      activityLogs: appendActivityLog(prev.activityLogs, {
        category: 'system',
        agentName: 'System Kernel',
        status: 'warning',
        message: 'Simulation paused by operator.',
      }),
    }));
    setSrAnnouncement('Simulation paused.');
  };

  const handleResumeSimulation = () => {
    setState((prev) => ({
      ...prev,
      simulationStatus: 'running',
      activityLogs: appendActivityLog(prev.activityLogs, {
        category: 'system',
        agentName: 'System Kernel',
        status: 'success',
        message: 'Simulation resumed by operator.',
      }),
    }));
    setSrAnnouncement('Simulation resumed.');
  };

  const handleResetSimulation = async () => {
    clearPersistedState();
    const fresh = createInitialState();
    setState(fresh);
    setSrAnnouncement('Scenario reset to initial Hyderabad flood baseline.');
    await executeOrchestrator(fresh, {
      triggerReason: 'Scenario Reset & Re-Initialization',
      useLiveWeatherApi: false,
    });
  };

  const handleAddEmergencyRequest = async (customReq) => {
    const curr = stateRef.current;
    const safeLocationName = sanitizeText(customReq.locationName, 100) || 'Emergency Sector';
    const safeSeverity = VALID_SEVERITIES.has(customReq.severity) ? customReq.severity : 'Medium';
    const safePop = Math.max(1, Math.min(500000, Math.round(Number(customReq.affectedPopulation || 100))));
    const safeUrgency = Math.max(0, Math.min(1, Number(customReq.urgency ?? 0.7)));
    const lat = Number(customReq.lat);
    const lng = Number(customReq.lng);
    if (!isValidCoordinatePair(lat, lng)) return;

    const newDisId = `DIS-HYD-${String(curr.disasters.length + 1).padStart(2, '0')}`;
    const newReqId = `REQ-${101 + curr.requests.length}`;

    const newDisaster = {
      id: newDisId,
      name: `${safeLocationName} Flood Alert`,
      zone: sanitizeText(customReq.zone || safeLocationName, 80),
      type: 'Flash Flood',
      lat,
      lng,
      nodeId: customReq.nodeId,
      waterLevelM: customReq.waterLevelM || (safeSeverity === 'Critical' ? 3.0 : 2.1),
      damageIndex: customReq.damageIndex || (safeSeverity === 'Critical' ? 0.85 : 0.65),
      estimatedAffectedPop: safePop,
      urgencyFactor: safeUrgency,
      status: 'active',
      reportedAt: new Date().toISOString(),
      isSimulated: true,
    };

    const newRequest = {
      id: newReqId,
      disasterId: newDisId,
      shelterId: `SHL-${curr.requests.length + 1}`,
      locationName: safeLocationName,
      nodeId: customReq.nodeId,
      lat,
      lng,
      affectedPopulation: safePop,
      severity: safeSeverity,
      urgency: safeUrgency,
      requestedSupplies:
        customReq.requestedSupplies || calculateSupplyNeedsFromPopulation(safePop, safeSeverity),
      allocatedSupplies: { food: 0, water: 0, medicine: 0, firstAid: 0, rescue: 0 },
      deliveredSupplies: { food: 0, water: 0, medicine: 0, firstAid: 0, rescue: 0 },
      priorityScore: 0,
      status: 'pending',
      assignedWarehouseId: null,
      assignedVehicleId: null,
      createdAt: new Date().toISOString(),
      isSimulated: true,
    };

    const updatedBase = {
      ...curr,
      disasters: [newDisaster, ...curr.disasters],
      requests: [newRequest, ...curr.requests],
      activityLogs: appendActivityLog(curr.activityLogs, {
        category: 'event',
        agentName: 'Disaster Monitoring Agent',
        status: 'warning',
        message: `New ${safeSeverity} emergency triggered at ${safeLocationName} (${safePop.toLocaleString()} affected).`,
      }),
    };

    await executeOrchestrator(updatedBase, {
      triggerReason: `New Emergency: ${newReqId} (${safeLocationName})`,
      useLiveWeatherApi: false,
    });
  };

  const handleTriggerPresetEmergency = async () => {
    const idx = extraEmergencyCursorRef.current % EXTRA_EMERGENCY_TEMPLATES.length;
    extraEmergencyCursorRef.current += 1;
    const tpl = EXTRA_EMERGENCY_TEMPLATES[idx];
    await handleAddEmergencyRequest(tpl);
  };

  const handleToggleRoadBlock = async (edgeId) => {
    const curr = stateRef.current;
    let targetEdge = null;
    const nextEdges = curr.roadEdges.map((e) => {
      if (e.id !== edgeId) return e;
      targetEdge = {
        ...e,
        blocked: !e.blocked,
        blockReason: !e.blocked ? 'Simulated Flood/Debris Blockage' : null,
      };
      return targetEdge;
    });

    if (!targetEdge) return;

    const updatedBase = {
      ...curr,
      roadEdges: nextEdges,
      activityLogs: appendActivityLog(curr.activityLogs, {
        category: 'event',
        agentName: 'Route Optimization Agent',
        status: targetEdge.blocked ? 'warning' : 'success',
        message: `Road ${targetEdge.roadName} (${targetEdge.id}) marked ${
          targetEdge.blocked ? 'BLOCKED' : 'OPEN'
        }. Triggering dynamic reroute.`,
      }),
    };

    await executeOrchestrator(updatedBase, {
      triggerReason: `Road ${targetEdge.blocked ? 'Blockage' : 'Reopened'}: ${targetEdge.roadName}`,
      rerouteOnly: true,
    });
  };

  const handleSimulateRoadBlockage = async () => {
    const curr = stateRef.current;
    const activeEdgeIds = new Set();
    curr.vehicles.forEach((v) => {
      if (v.status === 'en_route' && v.assignedRoute?.edgeIds?.length) {
        activeEdgeIds.add(v.assignedRoute.edgeIds[0]);
      }
    });

    const candidate =
      curr.roadEdges.find((e) => !e.blocked && activeEdgeIds.has(e.id)) ||
      curr.roadEdges.find((e) => !e.blocked);

    if (!candidate) return;
    await handleToggleRoadBlock(candidate.id);
  };

  const handleSimulateWeatherChange = async () => {
    const curr = stateRef.current;
    const nextWeather = curr.weatherReports.map((w, idx) => {
      const bump = idx % 2 === 0 ? 22 : 14;
      const nextRain = Number(Math.min(75, w.precipitationMm + bump).toFixed(1));
      const nextWind = Number(Math.min(68, w.windSpeedKmh + 11).toFixed(1));
      const nextCode = nextRain >= 40 ? 95 : 65;
      const { riskScore, riskLevel } = calculateWeatherRiskScore({
        precipitationMm: nextRain,
        windSpeedKmh: nextWind,
        weatherCode: nextCode,
      });
      return {
        ...w,
        precipitationMm: nextRain,
        windSpeedKmh: nextWind,
        weatherCode: nextCode,
        condition: nextRain >= 40 ? 'Severe Cloudburst & Squall' : 'Heavy Monsoon Rain',
        riskScore,
        riskLevel,
        source: 'Simulated Storm Escalation',
        updatedAt: new Date().toISOString(),
      };
    });

    const updatedBase = {
      ...curr,
      weatherReports: nextWeather,
      activityLogs: appendActivityLog(curr.activityLogs, {
        category: 'event',
        agentName: 'Weather & Risk Analysis Agent',
        status: 'warning',
        message: 'Simulated severe storm escalation across Hyderabad zones. Recalculating safe routes & ETAs.',
      }),
    };

    await executeOrchestrator(updatedBase, {
      triggerReason: 'Simulated Weather Escalation',
      rerouteOnly: true,
    });
  };

  const handleFetchLiveWeather = async () => {
    await executeOrchestrator(stateRef.current, {
      triggerReason: 'Live Open-Meteo Weather Sync',
      useLiveWeatherApi: true,
      rerouteOnly: true,
    });
  };

  const handleRecalculateRoutes = async () => {
    await executeOrchestrator(stateRef.current, {
      triggerReason: 'Manual Route & Fleet Recalculation',
      useLiveWeatherApi: false,
      rerouteOnly: false,
    });
  };

  const handleGenerateResponsePlan = async () => {
    await executeOrchestrator(stateRef.current, {
      triggerReason: 'Operator Requested Response Plan',
      useLiveWeatherApi: false,
    });
    setShowPlanModal(true);
  };

  const handleUpdateInventory = async (warehouseId, nextInventory) => {
    const curr = stateRef.current;
    const nextWarehouses = curr.warehouses.map((w) =>
      w.id === warehouseId ? { ...w, inventory: { ...nextInventory } } : w
    );
    const updatedBase = {
      ...curr,
      warehouses: nextWarehouses,
      activityLogs: appendActivityLog(curr.activityLogs, {
        category: 'event',
        agentName: 'Inventory Management Agent',
        status: 'success',
        message: `Updated stock inventory for warehouse ${warehouseId}.`,
      }),
    };
    await executeOrchestrator(updatedBase, {
      triggerReason: `Inventory Update (${warehouseId})`,
      rerouteOnly: false,
    });
  };

  const handleManualAssignVehicle = (vehicleId, requestId) => {
    const curr = stateRef.current;
    const veh = curr.vehicles.find((v) => v.id === vehicleId);
    const req = curr.requests.find((r) => r.id === requestId);
    if (!veh || !req) return { ok: false, error: 'Invalid vehicle or request selection.' };
    if (veh.status !== 'available') {
      return { ok: false, error: `${veh.name} is currently ${veh.status} and cannot be double-assigned.` };
    }
    if (req.assignedVehicleId) {
      return { ok: false, error: `Request ${req.id} already has ${req.assignedVehicleId} assigned.` };
    }

    const wh = curr.warehouses.find((w) => w.id === req.assignedWarehouseId) || curr.warehouses[0];
    const zoneRiskMap = Object.fromEntries(curr.weatherReports.map((w) => [w.zoneId, w.riskScore]));
    const routeEval = findOptimalAndAlternativeRoutes({
      nodes: curr.roadNodes,
      edges: curr.roadEdges,
      startNodeId: wh.nodeId,
      endNodeId: req.nodeId,
      zoneRiskMap,
    });

    if (!routeEval.feasible || !routeEval.selectedRoute) {
      return { ok: false, error: 'Destination is currently unreachable due to blocked roads.' };
    }

    const reqTotal = sumSupplyObject(req.requestedSupplies);
    if (reqTotal > veh.capacity) {
      return {
        ok: false,
        error: `Capacity check failed: ${req.id} requires ${reqTotal.toLocaleString()} units, exceeding ${veh.name} capacity (${veh.capacity.toLocaleString()}).`,
      };
    }

    const updatedVeh = {
      ...veh,
      status: 'en_route',
      assignedRequestId: req.id,
      assignedWarehouseId: wh.id,
      assignedDestinationId: req.shelterId,
      assignedDestinationName: req.locationName,
      assignedRoute: routeEval.selectedRoute,
      etaMinutes: routeEval.selectedRoute.etaMinutes,
      progress: 0.05,
      cargo: { ...req.requestedSupplies },
      cargoUnits: reqTotal,
      currentNodeId: wh.nodeId,
      lat: wh.lat,
      lng: wh.lng,
    };

    setState((prev) => ({
      ...prev,
      vehicles: prev.vehicles.map((v) => (v.id === veh.id ? updatedVeh : v)),
      requests: prev.requests.map((r) =>
        r.id === req.id ? { ...r, assignedVehicleId: veh.id, status: 'en_route' } : r
      ),
      activityLogs: appendActivityLog(prev.activityLogs, {
        category: 'event',
        agentName: 'Fleet Coordination Agent',
        status: 'success',
        message: `Manual dispatch: ${veh.name} assigned to ${req.id} (${req.locationName}).`,
      }),
    }));
    setSrAnnouncement(`Dispatched ${veh.name} to ${req.locationName}.`);

    return { ok: true };
  };

  const renderModule = () => {
    switch (activeTab) {
      case 'dashboard':
        return <DashboardView state={state} metrics={metrics} onNavigate={setActiveTab} />;
      case 'map':
        return <DisasterMapView state={state} onToggleRoadBlock={handleToggleRoadBlock} />;
      case 'agents':
        return (
          <MultiAgentView
            state={state}
            onRunSwarm={handleRecalculateRoutes}
            isOrchestrating={isOrchestrating}
          />
        );
      case 'demand':
        return (
          <DemandAssessmentView
            state={state}
            onAddEmergencyRequest={handleAddEmergencyRequest}
          />
        );
      case 'warehouses':
        return (
          <WarehouseInventoryView
            state={state}
            onUpdateInventory={handleUpdateInventory}
          />
        );
      case 'weather':
        return (
          <WeatherRiskView
            state={state}
            onFetchLiveWeather={handleFetchLiveWeather}
            onSimulateWeatherChange={handleSimulateWeatherChange}
            isOrchestrating={isOrchestrating}
          />
        );
      case 'routes':
        return (
          <RouteOptimizationView
            state={state}
            onToggleRoadBlock={handleToggleRoadBlock}
          />
        );
      case 'fleet':
        return (
          <FleetCoordinationView
            state={state}
            onManualAssignVehicle={handleManualAssignVehicle}
          />
        );
      case 'requests':
        return <EmergencyRequestsView state={state} />;
      case 'deliveries':
        return <DeliveryTrackingView state={state} />;
      case 'analytics':
        return <AnalyticsView state={state} />;
      case 'logs':
        return <ActivityLogsView state={state} />;
      default:
        return <DashboardView state={state} metrics={metrics} onNavigate={setActiveTab} />;
    }
  };

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {srAnnouncement}
      </div>

      <Sidebar activeTab={activeTab} onSelectTab={setActiveTab} metrics={metrics} />

      <div className="main-area">
        <Header
          simulationStatus={state.simulationStatus}
          tickCount={state.tickCount || 0}
          isOrchestrating={isOrchestrating}
          onStart={handleStartSimulation}
          onPause={handlePauseSimulation}
          onResume={handleResumeSimulation}
          onReset={handleResetSimulation}
          onTriggerEmergency={handleTriggerPresetEmergency}
          onSimulateRoadBlockage={handleSimulateRoadBlockage}
          onSimulateWeatherChange={handleSimulateWeatherChange}
          onRecalculateRoutes={handleRecalculateRoutes}
          onGenerateResponsePlan={handleGenerateResponsePlan}
        />

        <main id="main-content" tabIndex={-1} className="content-scroll">
          {renderModule()}
        </main>
      </div>

      {showPlanModal && (
        <ResponsePlanModal
          plan={state.responsePlan}
          onClose={() => setShowPlanModal(false)}
        />
      )}
    </div>
  );
}
