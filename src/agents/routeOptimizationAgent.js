import { clamp } from '../utils/geo.js';
import { sanitizeErrorMessage } from '../utils/sanitize.js';
import { createAgentMessage, createAgentResponse } from './agentBase.js';

export const AGENT_ID = 'AGENT-05';
export const AGENT_NAME = 'Route Optimization Agent';

const DEFAULT_WEIGHTS = {
  distance: 0.3,
  time: 0.3,
  risk: 0.4,
};

/**
 * Computes normalized edge metrics incorporating live weather risk per corridor.
 */
function buildAdjacencyGraph(nodes, edges, zoneRiskMap = {}, penalizedEdgeIds = new Set(), weights = DEFAULT_WEIGHTS) {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const openEdges = edges.filter(
    (e) =>
      e &&
      !e.blocked &&
      Number.isFinite(Number(e.distanceKm)) &&
      Number(e.distanceKm) > 0 &&
      Number.isFinite(Number(e.baseTimeMin)) &&
      Number(e.baseTimeMin) > 0
  );

  const maxDistance = Math.max(1, ...openEdges.map((e) => Number(e.distanceKm || 1)));
  const maxTime = Math.max(1, ...openEdges.map((e) => Number(e.baseTimeMin || 1) * 1.6));

  const adj = new Map();
  nodes.forEach((n) => adj.set(n.id, []));

  openEdges.forEach((edge) => {
    const zoneRisk = clamp(Number(zoneRiskMap[edge.zoneId] ?? 30) / 100, 0, 1);
    const combinedRisk = clamp(Number(edge.baseRisk || 0.2) * 0.55 + zoneRisk * 0.45, 0, 1);
    const effectiveTimeMin = Number((edge.baseTimeMin * (1 + zoneRisk * 0.55)).toFixed(1));

    const normDist = clamp(edge.distanceKm / maxDistance, 0, 1);
    const normTime = clamp(effectiveTimeMin / maxTime, 0, 1);
    const normRisk = combinedRisk;

    let cost =
      weights.distance * normDist + weights.time * normTime + weights.risk * normRisk;

    if (penalizedEdgeIds.has(edge.id)) {
      cost *= 4.5;
    }

    const edgeData = {
      ...edge,
      effectiveTimeMin,
      combinedRisk: Number((combinedRisk * 100).toFixed(1)),
      cost: Number(cost.toFixed(4)),
    };

    if (adj.has(edge.from) && adj.has(edge.to)) {
      adj.get(edge.from).push({ neighbor: edge.to, edge: edgeData });
      adj.get(edge.to).push({ neighbor: edge.from, edge: edgeData });
    }
  });

  return { adj, nodeMap };
}

/**
 * Standard Dijkstra's shortest-weighted-path algorithm on the unblocked road graph.
 */
function runDijkstra(nodes, edges, startNodeId, endNodeId, zoneRiskMap, penalizedEdgeIds, weights) {
  if (!startNodeId || !endNodeId) return null;
  const { adj, nodeMap } = buildAdjacencyGraph(nodes, edges, zoneRiskMap, penalizedEdgeIds, weights);

  if (!adj.has(startNodeId) || !adj.has(endNodeId)) return null;

  if (startNodeId === endNodeId) {
    const n = nodeMap.get(startNodeId);
    return {
      nodeIds: [startNodeId],
      edgeIds: [],
      roadNames: [],
      waypoints: [{ lat: n.lat, lng: n.lng, name: n.name, id: n.id }],
      distanceKm: 0,
      etaMinutes: 0,
      avgRiskScore: 0,
      maxRiskScore: 0,
      compositeCost: 0,
    };
  }

  const dist = new Map();
  const prevNode = new Map();
  const prevEdge = new Map();
  const unvisited = new Set();

  nodes.forEach((n) => {
    dist.set(n.id, Infinity);
    unvisited.add(n.id);
  });
  dist.set(startNodeId, 0);

  while (unvisited.size > 0) {
    let current = null;
    let smallest = Infinity;
    for (const id of unvisited) {
      const d = dist.get(id);
      if (d < smallest) {
        smallest = d;
        current = id;
      }
    }

    if (current === null || smallest === Infinity) break;
    if (current === endNodeId) break;
    unvisited.delete(current);

    const neighbors = adj.get(current) || [];
    for (const { neighbor, edge } of neighbors) {
      if (!unvisited.has(neighbor)) continue;
      const alt = smallest + edge.cost;
      if (alt < dist.get(neighbor)) {
        dist.set(neighbor, alt);
        prevNode.set(neighbor, current);
        prevEdge.set(neighbor, edge);
      }
    }
  }

  if (dist.get(endNodeId) === Infinity) {
    return null;
  }

  const nodeIds = [];
  const usedEdges = [];
  let cursor = endNodeId;
  while (cursor) {
    nodeIds.unshift(cursor);
    const e = prevEdge.get(cursor);
    if (e) usedEdges.unshift(e);
    cursor = prevNode.get(cursor);
  }

  const totalDistance = Number(
    usedEdges.reduce((sum, e) => sum + Number(e.distanceKm || 0), 0).toFixed(2)
  );
  const totalEta = Math.max(
    1,
    Math.round(usedEdges.reduce((sum, e) => sum + Number(e.effectiveTimeMin || 0), 0))
  );
  const avgRisk =
    usedEdges.length > 0
      ? Number(
          (
            usedEdges.reduce((sum, e) => sum + Number(e.combinedRisk || 0), 0) / usedEdges.length
          ).toFixed(1)
        )
      : 0;
  const maxRisk =
    usedEdges.length > 0 ? Math.max(...usedEdges.map((e) => Number(e.combinedRisk || 0))) : 0;

  return {
    nodeIds,
    edgeIds: usedEdges.map((e) => e.id),
    roadNames: usedEdges.map((e) => e.roadName),
    waypoints: nodeIds.map((id) => {
      const n = nodeMap.get(id);
      return { id: n.id, name: n.name, lat: n.lat, lng: n.lng };
    }),
    distanceKm: totalDistance,
    etaMinutes: totalEta,
    avgRiskScore: avgRisk,
    maxRiskScore: maxRisk,
    compositeCost: Number(dist.get(endNodeId).toFixed(4)),
  };
}

/**
 * Computes optimal safest-feasible route and up to 3 distinct alternative routes for comparison.
 */
export function findOptimalAndAlternativeRoutes({
  nodes,
  edges,
  startNodeId,
  endNodeId,
  zoneRiskMap = {},
}) {
  const optimal = runDijkstra(
    nodes,
    edges,
    startNodeId,
    endNodeId,
    zoneRiskMap,
    new Set(),
    DEFAULT_WEIGHTS
  );

  if (!optimal) {
    return {
      feasible: false,
      startNodeId,
      endNodeId,
      selectedRoute: null,
      alternatives: [],
      reason: 'Unreachable destination: all connecting road corridors are blocked.',
    };
  }

  const variants = [
    { ...optimal, strategy: 'Safest Balanced (Primary)' },
  ];
  const seenSignatures = new Set([optimal.nodeIds.join('->')]);

  // Alternative 1: Shortest distance priority
  const fastest = runDijkstra(nodes, edges, startNodeId, endNodeId, zoneRiskMap, new Set(), {
    distance: 0.7,
    time: 0.25,
    risk: 0.05,
  });
  if (fastest && !seenSignatures.has(fastest.nodeIds.join('->'))) {
    seenSignatures.add(fastest.nodeIds.join('->'));
    variants.push({ ...fastest, strategy: 'Shortest Distance Alt' });
  }

  // Alternative 2: Detour avoiding primary middle edges
  if (optimal.edgeIds.length > 0) {
    const midIndex = Math.floor(optimal.edgeIds.length / 2);
    const penaltySet = new Set([optimal.edgeIds[midIndex]]);
    const detour = runDijkstra(
      nodes,
      edges,
      startNodeId,
      endNodeId,
      zoneRiskMap,
      penaltySet,
      DEFAULT_WEIGHTS
    );
    if (detour && !seenSignatures.has(detour.nodeIds.join('->'))) {
      seenSignatures.add(detour.nodeIds.join('->'));
      variants.push({ ...detour, strategy: 'Corridor Detour Alt' });
    }
  }

  // Alternative 3: Ultra-conservative lowest risk
  const ultraSafe = runDijkstra(nodes, edges, startNodeId, endNodeId, zoneRiskMap, new Set(), {
    distance: 0.1,
    time: 0.1,
    risk: 0.8,
  });
  if (ultraSafe && !seenSignatures.has(ultraSafe.nodeIds.join('->'))) {
    seenSignatures.add(ultraSafe.nodeIds.join('->'));
    variants.push({ ...ultraSafe, strategy: 'Lowest Risk Corridor' });
  }

  // Select safest feasible route (tie-break by composite cost)
  const sorted = [...variants].sort((a, b) => {
    if (a.avgRiskScore > 70 && b.avgRiskScore <= 70) return 1;
    if (b.avgRiskScore > 70 && a.avgRiskScore <= 70) return -1;
    return a.compositeCost - b.compositeCost;
  });

  const selectedRoute = sorted[0];

  return {
    feasible: true,
    startNodeId,
    endNodeId,
    selectedRoute,
    alternatives: variants,
    reason: null,
  };
}

/**
 * Agent 5 execution function.
 * Computes optimal routes for allocations and active vehicle routes.
 */
export function runRouteOptimizationAgent(input) {
  const startedAt = Date.now();
  try {
    if (!input || !Array.isArray(input.nodes) || !Array.isArray(input.edges)) {
      throw new Error('Invalid input: road graph nodes and edges are required.');
    }

    const zoneRiskMap = input.zoneRiskMap || {};
    const routePairs = Array.isArray(input.routePairs) ? input.routePairs : [];
    const blockedCount = input.edges.filter((e) => e.blocked).length;

    const computedRoutes = routePairs.map((pair) => {
      const result = findOptimalAndAlternativeRoutes({
        nodes: input.nodes,
        edges: input.edges,
        startNodeId: pair.fromNodeId,
        endNodeId: pair.toNodeId,
        zoneRiskMap,
      });
      return {
        pairId: pair.id || `${pair.fromNodeId}->${pair.toNodeId}`,
        requestId: pair.requestId || null,
        warehouseId: pair.warehouseId || null,
        ...result,
      };
    });

    const feasibleCount = computedRoutes.filter((r) => r.feasible).length;
    const unreachableCount = computedRoutes.filter((r) => !r.feasible).length;

    const message = createAgentMessage({
      fromAgent: AGENT_NAME,
      toAgent: 'Fleet Coordination Agent',
      type: 'OPTIMIZED_ROUTES_READY',
      summary: `Evaluated ${computedRoutes.length} routes (${feasibleCount} feasible, ${unreachableCount} unreachable) avoiding ${blockedCount} blocked roads.`,
      payload: {
        feasibleCount,
        unreachableCount,
        blockedCount,
      },
    });

    return createAgentResponse({
      agentId: AGENT_ID,
      agentName: AGENT_NAME,
      status: unreachableCount > 0 ? 'warning' : 'success',
      task: 'Calculate safest feasible routes via weighted Dijkstra avoiding blockages',
      startedAt,
      inputSummary: `${input.nodes.length} nodes, ${input.edges.length} roads (${blockedCount} blocked), ${routePairs.length} target corridors`,
      output: {
        computedRoutes,
        feasibleCount,
        unreachableCount,
        blockedRoadCount: blockedCount,
      },
      metrics: {
        routesComputed: computedRoutes.length,
        feasibleRoutes: feasibleCount,
        unreachableRoutes: unreachableCount,
        blockedRoadsAvoided: blockedCount,
      },
      messages: [message],
    });
  } catch (err) {
    return createAgentResponse({
      agentId: AGENT_ID,
      agentName: AGENT_NAME,
      status: 'error',
      task: 'Calculate safest feasible routes via weighted Dijkstra avoiding blockages',
      startedAt,
      inputSummary: 'Graph validation failed',
      output: null,
      error: sanitizeErrorMessage(err),
    });
  }
}
