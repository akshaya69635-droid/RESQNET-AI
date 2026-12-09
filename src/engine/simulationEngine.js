import {
  INITIAL_DISASTERS,
  INITIAL_EMERGENCY_REQUESTS,
  INITIAL_ROAD_EDGES,
  INITIAL_SHELTERS,
  INITIAL_VEHICLES,
  INITIAL_WAREHOUSES,
  INITIAL_WEATHER_DATA,
  ROAD_NODES,
  SUPPLY_TYPES,
} from '../data/hyderabadScenario.js';
import { interpolateAlongPath } from '../utils/geo.js';
import { createUniqueId, sanitizeText } from '../utils/sanitize.js';
import { sumSupplyObject } from '../agents/demandAssessmentAgent.js';

/**
 * Appends a bounded activity log entry cleanly without duplication across callers.
 */
export function appendActivityLog(existingLogs, { category = 'system', agentName = 'System Kernel', status = 'success', message }) {
  const entry = {
    id: createUniqueId('LOG'),
    timestamp: new Date().toISOString(),
    category,
    agentName: sanitizeText(agentName, 64),
    status,
    message: sanitizeText(message, 240),
  };
  return [entry, ...(Array.isArray(existingLogs) ? existingLogs : [])].slice(0, 150);
}

/**
 * Creates a clean, deep-cloned initial application state for the Hyderabad flood scenario.
 */
export function createInitialState() {
  return {
    simulationStatus: 'idle', // 'idle' | 'running' | 'paused' | 'completed'
    tickCount: 0,
    disasters: INITIAL_DISASTERS.map((d) => ({ ...d })),
    shelters: INITIAL_SHELTERS.map((s) => ({ ...s })),
    warehouses: INITIAL_WAREHOUSES.map((w) => ({
      ...w,
      inventory: { ...w.inventory },
    })),
    vehicles: INITIAL_VEHICLES.map((v) => ({ ...v })),
    requests: INITIAL_EMERGENCY_REQUESTS.map((r) => ({
      ...r,
      requestedSupplies: { ...r.requestedSupplies },
      allocatedSupplies: { ...r.allocatedSupplies },
      deliveredSupplies: { ...r.deliveredSupplies },
    })),
    roadNodes: ROAD_NODES.map((n) => ({ ...n })),
    roadEdges: INITIAL_ROAD_EDGES.map((e) => ({ ...e })),
    weatherReports: INITIAL_WEATHER_DATA.map((w) => ({ ...w })),
    computedRoutes: [],
    allocations: [],
    alternativeRecommendations: [],
    deliveries: [],
    responsePlan: null,
    agentSnapshots: {},
    agentMessages: [],
    activityLogs: [
      {
        id: 'LOG-INIT-01',
        timestamp: new Date().toISOString(),
        category: 'system',
        agentName: 'System Kernel',
        status: 'success',
        message:
          'RESQNET AI initialized with Hyderabad Flood Emergency Scenario (4 zones, 3 warehouses, 6 vehicles).',
      },
    ],
    lastOrchestrationAt: null,
  };
}

/**
 * Advances active en_route vehicles deterministically along their Dijkstra waypoints.
 * Completes deliveries when progress >= 1.0 and updates request & fleet metrics.
 */
export function advanceSimulationTick(state, tickMinutes = 2.5) {
  const nextTick = (state.tickCount || 0) + 1;
  const newLogs = [];
  const newDeliveries = [...(state.deliveries || [])];
  const updatedRequests = state.requests.map((r) => ({
    ...r,
    deliveredSupplies: { ...r.deliveredSupplies },
    allocatedSupplies: { ...r.allocatedSupplies },
  }));
  const reqMap = new Map(updatedRequests.map((r) => [r.id, r]));

  const updatedVehicles = state.vehicles.map((veh) => {
    if (veh.status !== 'en_route' || !veh.assignedRoute?.waypoints?.length) {
      return veh;
    }

    const routeDistKm = Math.max(1, Number(veh.assignedRoute.distanceKm || 5));
    const speedKmPerMin = Math.max(0.3, Number(veh.speedKmh || 45) / 60);
    const stepDistance = speedKmPerMin * tickMinutes;
    const progressDelta = stepDistance / routeDistKm;
    const nextProgress = Math.min(1, Number(((veh.progress || 0) + progressDelta).toFixed(3)));
    const nextPos = interpolateAlongPath(veh.assignedRoute.waypoints, nextProgress);

    const remainingDist = routeDistKm * (1 - nextProgress);
    const nextEta =
      nextProgress >= 1 ? 0 : Math.max(1, Math.round(remainingDist / speedKmPerMin));

    if (nextProgress >= 1) {
      const req = reqMap.get(veh.assignedRequestId);
      if (req && veh.cargo) {
        SUPPLY_TYPES.forEach(({ key }) => {
          const deliveredQty = Math.max(0, Number(veh.cargo[key] || 0));
          req.deliveredSupplies[key] = Number(req.deliveredSupplies[key] || 0) + deliveredQty;
          req.allocatedSupplies[key] = Math.max(
            0,
            Number(req.allocatedSupplies[key] || 0) - deliveredQty
          );
        });

        const totalReq = sumSupplyObject(req.requestedSupplies);
        const totalDel = sumSupplyObject(req.deliveredSupplies);
        req.status = totalDel >= totalReq ? 'delivered' : 'partial';
        req.assignedVehicleId = null;
      }

      const destNodeId =
        veh.assignedRoute.nodeIds?.[veh.assignedRoute.nodeIds.length - 1] || veh.currentNodeId;

      newDeliveries.unshift({
        id: createUniqueId('DEL'),
        vehicleId: veh.id,
        vehicleName: veh.name,
        requestId: veh.assignedRequestId,
        warehouseId: veh.assignedWarehouseId,
        destinationName: veh.assignedDestinationName,
        cargoUnits: veh.cargoUnits || sumSupplyObject(veh.cargo),
        distanceKm: veh.assignedRoute.distanceKm,
        completedAt: new Date().toISOString(),
        status: 'delivered',
      });

      newLogs.push({
        id: createUniqueId('LOG-DEL'),
        timestamp: new Date().toISOString(),
        category: 'delivery',
        agentName: 'Fleet Coordination Agent',
        status: 'success',
        message: `${veh.name} completed delivery (${veh.cargoUnits || 0} units) to ${veh.assignedDestinationName}. Vehicle is now available.`,
      });

      return {
        ...veh,
        status: 'available',
        currentNodeId: destNodeId,
        lat: nextPos.lat,
        lng: nextPos.lng,
        progress: 0,
        etaMinutes: 0,
        assignedRequestId: null,
        assignedWarehouseId: null,
        assignedDestinationId: null,
        assignedDestinationName: null,
        assignedRoute: null,
        cargo: null,
        cargoUnits: 0,
      };
    }

    return {
      ...veh,
      lat: nextPos.lat,
      lng: nextPos.lng,
      progress: nextProgress,
      etaMinutes: nextEta,
    };
  });

  const anyActive = updatedVehicles.some((v) => v.status === 'en_route');
  const allDelivered =
    updatedRequests.length > 0 && updatedRequests.every((r) => r.status === 'delivered');

  return {
    ...state,
    tickCount: nextTick,
    vehicles: updatedVehicles,
    requests: updatedRequests,
    deliveries: newDeliveries.slice(0, 80),
    simulationStatus:
      state.simulationStatus === 'running' && !anyActive && allDelivered
        ? 'completed'
        : state.simulationStatus,
    activityLogs: [...newLogs, ...(state.activityLogs || [])].slice(0, 150),
  };
}

/**
 * Computes real-time aggregate metrics strictly from current application state.
 */
export function computeDashboardMetrics(state) {
  const activeDisasters = state.disasters.filter((d) => d.status !== 'resolved').length;
  const affectedPopulation = state.disasters.reduce(
    (s, d) => s + Number(d.estimatedAffectedPop || 0),
    0
  );
  const emergencyRequests = state.requests.length;
  const criticalEmergencies = state.requests.filter((r) => r.severity === 'Critical').length;
  const availableWarehouses = state.warehouses.filter(
    (w) => sumSupplyObject(w.inventory) > 0
  ).length;
  const activeVehicles = state.vehicles.filter((v) => v.status === 'en_route').length;

  const suppliesRequired = state.requests.reduce(
    (s, r) => s + sumSupplyObject(r.requestedSupplies),
    0
  );
  const suppliesAllocated = state.requests.reduce(
    (s, r) => s + sumSupplyObject(r.allocatedSupplies) + sumSupplyObject(r.deliveredSupplies),
    0
  );
  const successfulDeliveries = (state.deliveries || []).length;
  const pendingDeliveries = state.requests.filter(
    (r) => r.status !== 'delivered'
  ).length;
  const unfulfilledDemand = Math.max(0, suppliesRequired - suppliesAllocated);

  return {
    activeDisasters,
    affectedPopulation,
    emergencyRequests,
    criticalEmergencies,
    availableWarehouses,
    activeVehicles,
    suppliesRequired,
    suppliesAllocated,
    successfulDeliveries,
    pendingDeliveries,
    unfulfilledDemand,
  };
}
