import { haversineDistanceKm } from '../utils/geo.js';
import { sanitizeErrorMessage } from '../utils/sanitize.js';
import { SUPPLY_TYPES } from '../data/hyderabadScenario.js';
import { findOptimalAndAlternativeRoutes } from './routeOptimizationAgent.js';
import { createAgentMessage, createAgentResponse } from './agentBase.js';

export const AGENT_ID = 'AGENT-06';
export const AGENT_NAME = 'Fleet Coordination Agent';

function scaleCargoToCapacity(supplies, maxCapacity) {
  const safeCap = Math.max(1, Number(maxCapacity || 1));
  const total = SUPPLY_TYPES.reduce((s, t) => s + Math.max(0, Number(supplies?.[t.key] || 0)), 0);
  if (total <= safeCap || total === 0) {
    return { carried: { ...supplies }, overflowUnits: 0, carriedTotal: total };
  }
  const ratio = safeCap / total;
  const carried = {};
  let running = 0;
  SUPPLY_TYPES.forEach(({ key }, idx) => {
    if (idx === SUPPLY_TYPES.length - 1) {
      carried[key] = Math.max(0, safeCap - running);
    } else {
      const qty = Math.floor(Math.max(0, Number(supplies?.[key] || 0)) * ratio);
      carried[key] = qty;
      running += qty;
    }
  });
  return {
    carried,
    overflowUnits: Math.max(0, total - running),
    carriedTotal: running,
  };
}

/**
 * Checks if a route's edges contain any currently blocked road or extreme risk.
 */
function isRouteCompromised(route, edges, zoneRiskMap) {
  if (!route || !Array.isArray(route.edgeIds) || route.edgeIds.length === 0) return false;
  const edgeMap = new Map(edges.map((e) => [e.id, e]));
  for (const edgeId of route.edgeIds) {
    const edge = edgeMap.get(edgeId);
    if (!edge || edge.blocked) return true;
    const zRisk = Number(zoneRiskMap[edge.zoneId] ?? 0);
    if (zRisk >= 92 && edge.baseRisk >= 0.55) return true;
  }
  return false;
}

/**
 * Agent 6 execution function.
 * - Dynamically reroutes active en_route / blocked_hold vehicles when corridors change
 * - Assigns available vehicles to newly allocated shipments respecting strict capacity & no-double-assignment rules
 */
export function runFleetCoordinationAgent(input) {
  const startedAt = Date.now();
  try {
    if (!input || !Array.isArray(input.vehicles) || !Array.isArray(input.requests)) {
      throw new Error('Invalid input: vehicles and requests arrays are required.');
    }

    const nodes = input.nodes || [];
    const edges = input.edges || [];
    const zoneRiskMap = input.zoneRiskMap || {};
    const allocations = Array.isArray(input.allocations) ? input.allocations : [];
    const routeResults = Array.isArray(input.computedRoutes) ? input.computedRoutes : [];

    const routeByPair = new Map(
      routeResults.map((r) => [`${r.warehouseId || ''}::${r.requestId || ''}`, r])
    );

    const updatedVehicles = input.vehicles.map((v) => ({
      ...v,
      cargo: v.cargo ? { ...v.cargo } : null,
    }));
    const updatedRequests = input.requests.map((r) => ({ ...r }));
    const requestMap = new Map(updatedRequests.map((r) => [r.id, r]));

    const assignedVehicleIds = new Set(
      updatedVehicles
        .filter((v) => v.status === 'assigned' || v.status === 'en_route' || v.status === 'blocked_hold')
        .map((v) => v.id)
    );
    const assignedRequestIds = new Set(
      updatedVehicles
        .filter(
          (v) =>
            (v.status === 'assigned' || v.status === 'en_route' || v.status === 'blocked_hold') &&
            v.assignedRequestId
        )
        .map((v) => v.assignedRequestId)
    );

    const reroutedEvents = [];
    const assignmentEvents = [];
    const capacityWarnings = [];
    const unreachableAlerts = [];

    // 1. Dynamic Rerouting Check for active & held vehicles
    updatedVehicles.forEach((veh) => {
      if (veh.status !== 'en_route' && veh.status !== 'assigned' && veh.status !== 'blocked_hold') {
        return;
      }
      if (!veh.assignedRoute) return;

      const compromised =
        veh.status === 'blocked_hold' || isRouteCompromised(veh.assignedRoute, edges, zoneRiskMap);

      if (compromised) {
        const currentWaypointNodeId =
          veh.assignedRoute.nodeIds?.[
            Math.min(
              veh.assignedRoute.nodeIds.length - 1,
              Math.floor((veh.progress || 0) * veh.assignedRoute.nodeIds.length)
            )
          ] ||
          veh.currentNodeId ||
          veh.assignedRoute.nodeIds?.[0];

        const destNodeId =
          veh.assignedRoute.nodeIds?.[veh.assignedRoute.nodeIds.length - 1];

        const reroute = findOptimalAndAlternativeRoutes({
          nodes,
          edges,
          startNodeId: currentWaypointNodeId,
          endNodeId: destNodeId,
          zoneRiskMap,
        });

        if (reroute.feasible && reroute.selectedRoute) {
          const oldEta = veh.etaMinutes;
          veh.status = 'en_route';
          veh.assignedRoute = reroute.selectedRoute;
          veh.etaMinutes = Math.max(
            2,
            Math.round((reroute.selectedRoute.distanceKm / Math.max(20, veh.speedKmh)) * 60)
          );
          veh.progress = 0;
          const matchedReq = requestMap.get(veh.assignedRequestId);
          if (matchedReq && matchedReq.status === 'unreachable') {
            matchedReq.status = 'en_route';
          }
          reroutedEvents.push({
            vehicleId: veh.id,
            vehicleName: veh.name,
            requestId: veh.assignedRequestId,
            newPath: reroute.selectedRoute.nodeIds,
            oldEta,
            newEta: veh.etaMinutes,
          });
        } else {
          veh.status = 'blocked_hold';
          const matchedReq = requestMap.get(veh.assignedRequestId);
          if (matchedReq) {
            matchedReq.status = 'unreachable';
          }
          unreachableAlerts.push({
            vehicleId: veh.id,
            requestId: veh.assignedRequestId,
            reason: 'Active delivery corridor blocked with no alternate path.',
          });
        }
      }
    });

    // 2. Assign available vehicles to newly allocated dispatch batches (highest priority first)
    const sortedAllocations = [...allocations].sort(
      (a, b) => (b.priorityScore || 0) - (a.priorityScore || 0)
    );

    sortedAllocations.forEach((alloc) => {
      const req = requestMap.get(alloc.requestId);
      if (!req) return;

      // Prevent duplicate vehicle assignment for an already-dispatched request
      if (assignedRequestIds.has(alloc.requestId) || req.assignedVehicleId) {
        return;
      }

      const pairKey = `${alloc.warehouseId}::${alloc.requestId}`;
      let routeEval = routeByPair.get(pairKey);
      if (!routeEval) {
        routeEval = findOptimalAndAlternativeRoutes({
          nodes,
          edges,
          startNodeId: alloc.warehouseNodeId,
          endNodeId: alloc.destinationNodeId,
          zoneRiskMap,
        });
      }

      if (!routeEval || !routeEval.feasible || !routeEval.selectedRoute) {
        req.status = 'unreachable';
        unreachableAlerts.push({
          requestId: req.id,
          warehouseId: alloc.warehouseId,
          reason: routeEval?.reason || 'No unblocked route available to destination.',
        });
        return;
      }

      // Select best available vehicle: strictly 'available' and not already assigned
      const availablePool = updatedVehicles.filter(
        (v) => v.status === 'available' && !assignedVehicleIds.has(v.id)
      );

      if (availablePool.length === 0) {
        return;
      }

      const warehouseNode = nodes.find((n) => n.id === alloc.warehouseNodeId);
      const whLat = warehouseNode?.lat ?? alloc.destinationLat;
      const whLng = warehouseNode?.lng ?? alloc.destinationLng;

      const rankedVehicles = [...availablePool].sort((a, b) => {
        const aFits = a.capacity >= alloc.totalUnits ? 1 : 0;
        const bFits = b.capacity >= alloc.totalUnits ? 1 : 0;
        if (bFits !== aFits) return bFits - aFits;
        const distA = haversineDistanceKm(a.lat, a.lng, whLat, whLng);
        const distB = haversineDistanceKm(b.lat, b.lng, whLat, whLng);
        if (Math.abs(distA - distB) > 0.5) return distA - distB;
        return b.capacity - a.capacity;
      });

      const chosen = rankedVehicles[0];
      const { carried, overflowUnits, carriedTotal } = scaleCargoToCapacity(
        alloc.supplies,
        chosen.capacity
      );

      if (overflowUnits > 0) {
        capacityWarnings.push({
          vehicleId: chosen.id,
          requestId: req.id,
          vehicleCapacity: chosen.capacity,
          requestedLoad: alloc.totalUnits,
          loadedUnits: carriedTotal,
          deferredUnits: overflowUnits,
        });
      }

      const route = routeEval.selectedRoute;
      const speed = Math.max(20, Number(chosen.speedKmh || 45));
      const weatherSlowdown = 1 + (route.avgRiskScore / 100) * 0.35;
      const computedEta = Math.max(
        3,
        Math.round(((route.distanceKm / speed) * 60 * weatherSlowdown) || route.etaMinutes)
      );

      assignedVehicleIds.add(chosen.id);
      assignedRequestIds.add(req.id);

      chosen.status = 'en_route';
      chosen.assignedRequestId = req.id;
      chosen.assignedWarehouseId = alloc.warehouseId;
      chosen.assignedDestinationId = req.shelterId || req.id;
      chosen.assignedDestinationName = req.locationName;
      chosen.assignedRoute = route;
      chosen.etaMinutes = computedEta;
      chosen.progress = 0.05;
      chosen.cargo = carried;
      chosen.cargoUnits = carriedTotal;
      chosen.currentNodeId = alloc.warehouseNodeId;
      chosen.lat = whLat;
      chosen.lng = whLng;

      req.assignedVehicleId = chosen.id;
      req.assignedWarehouseId = alloc.warehouseId;
      req.status = 'en_route';

      assignmentEvents.push({
        vehicleId: chosen.id,
        vehicleName: chosen.name,
        requestId: req.id,
        warehouseId: alloc.warehouseId,
        destination: req.locationName,
        cargoUnits: carriedTotal,
        etaMinutes: computedEta,
        routeDistanceKm: route.distanceKm,
      });
    });

    const activeCount = updatedVehicles.filter((v) => v.status === 'en_route').length;
    const availableCount = updatedVehicles.filter((v) => v.status === 'available').length;

    const message = createAgentMessage({
      fromAgent: AGENT_NAME,
      toAgent: 'Swarm Orchestrator Agent',
      type: 'FLEET_DISPATCH_REPORT',
      summary: `Dispatched ${assignmentEvents.length} new vehicles, rerouted ${reroutedEvents.length} active units. Active fleet: ${activeCount}/${updatedVehicles.length}.`,
      payload: {
        newDispatches: assignmentEvents.length,
        reroutedCount: reroutedEvents.length,
        unreachableAlerts,
        capacityWarnings,
      },
    });

    return createAgentResponse({
      agentId: AGENT_ID,
      agentName: AGENT_NAME,
      status: unreachableAlerts.length > 0 || capacityWarnings.length > 0 ? 'warning' : 'success',
      task: 'Assign capacity-verified vehicles and dynamically reroute active fleet',
      startedAt,
      inputSummary: `${updatedVehicles.length} vehicles, ${allocations.length} allocation batches`,
      output: {
        updatedVehicles,
        updatedRequests,
        assignmentEvents,
        reroutedEvents,
        capacityWarnings,
        unreachableAlerts,
      },
      metrics: {
        activeVehicles: activeCount,
        availableVehicles: availableCount,
        newDispatches: assignmentEvents.length,
        reroutedVehicles: reroutedEvents.length,
      },
      messages: [message],
    });
  } catch (err) {
    return createAgentResponse({
      agentId: AGENT_ID,
      agentName: AGENT_NAME,
      status: 'error',
      task: 'Assign capacity-verified vehicles and dynamically reroute active fleet',
      startedAt,
      inputSummary: 'Fleet coordination failed',
      output: null,
      error: sanitizeErrorMessage(err),
    });
  }
}
