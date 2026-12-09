/**
 * Weighted Road Graph & Dijkstra Route Optimization Engine.
 * Normalizes distance, estimated travel time, and weather/flood risk before combining.
 * Strictly excludes blocked roads and handles unreachable destinations cleanly.
 */

const WEIGHTS = {
  distance: 0.35,
  time: 0.30,
  risk: 0.35
};

/**
 * Compute deterministic edge metrics including weather-adjusted travel time and risk.
 * @param {Object} road
 * @param {Object} weatherRiskByZone - map of zone/nodeId -> riskScore (0..100)
 * @param {Map<string, Object>} nodeMap
 * @returns {Object}
 */
export function evaluateEdgeMetrics(road, weatherRiskByZone = {}, nodeMap = new Map()) {
  const fromNode = nodeMap.get(road.from);
  const toNode = nodeMap.get(road.to);

  const fromRisk = weatherRiskByZone[road.from]?.riskScore ?? weatherRiskByZone[fromNode?.zone]?.riskScore ?? 35;
  const toRisk = weatherRiskByZone[road.to]?.riskScore ?? weatherRiskByZone[toNode?.zone]?.riskScore ?? 35;
  const localWeatherRisk = (fromRisk + toRisk) / 2; // 0..100

  // Combine road's structural flood susceptibility with current weather risk
  const edgeRiskScore = Math.min(
    100,
    Number((localWeatherRisk * (0.45 + 0.55 * road.floodSusceptibility)).toFixed(2))
  );

  // Adverse weather slows down vehicles deterministically
  const speedPenaltyFactor = 1 - Math.min(0.6, (edgeRiskScore / 100) * 0.55);
  const effectiveSpeed = Math.max(10, road.baseSpeedKmph * speedPenaltyFactor);
  const travelTimeMinutes = Number(((road.distanceKm / effectiveSpeed) * 60).toFixed(2));

  return {
    ...road,
    edgeRiskScore,
    effectiveSpeed: Number(effectiveSpeed.toFixed(1)),
    travelTimeMinutes
  };
}

/**
 * Build adjacency list from unblocked roads with normalized composite weights.
 * @param {Array} nodes
 * @param {Array} roads
 * @param {Object} weatherRiskByZone
 * @param {Set<string>} penalizedRoadIds - used when computing alternative routes
 */
export function buildWeightedGraph(
  nodes,
  roads,
  weatherRiskByZone = {},
  penalizedRoadIds = new Set()
) {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const activeRoads = roads.filter((r) => !r.blocked);

  const evaluated = activeRoads.map((road) =>
    evaluateEdgeMetrics(road, weatherRiskByZone, nodeMap)
  );

  // Determine normalization maxima across active edges so factors are unit-balanced
  const maxDist = Math.max(1, ...evaluated.map((e) => e.distanceKm));
  const maxTime = Math.max(1, ...evaluated.map((e) => e.travelTimeMinutes));
  const maxRisk = 100;

  const adjacency = new Map();
  nodes.forEach((n) => adjacency.set(n.id, []));

  evaluated.forEach((edge) => {
    const normDist = edge.distanceKm / maxDist;
    const normTime = edge.travelTimeMinutes / maxTime;
    const normRisk = edge.edgeRiskScore / maxRisk;

    let compositeCost =
      WEIGHTS.distance * normDist +
      WEIGHTS.time * normTime +
      WEIGHTS.risk * normRisk;

    if (penalizedRoadIds.has(edge.id)) {
      compositeCost *= 2.75; // Discourage reusing exact same road when seeking alternative route
    }

    const forwardEdge = { ...edge, target: edge.to, compositeCost };
    const reverseEdge = { ...edge, target: edge.from, compositeCost };

    if (adjacency.has(edge.from)) adjacency.get(edge.from).push(forwardEdge);
    if (adjacency.has(edge.to)) adjacency.get(edge.to).push(reverseEdge);
  });

  return { adjacency, nodeMap, evaluatedRoads: evaluated };
}

/**
 * Run Dijkstra's shortest path algorithm over composite normalized weights.
 * @param {Array} nodes
 * @param {Array} roads
 * @param {string} startNodeId
 * @param {string} endNodeId
 * @param {Object} weatherRiskByZone
 * @param {Set<string>} penalizedRoadIds
 * @returns {Object}
 */
export function findOptimalRouteDijkstra(
  nodes,
  roads,
  startNodeId,
  endNodeId,
  weatherRiskByZone = {},
  penalizedRoadIds = new Set()
) {
  const { adjacency, nodeMap } = buildWeightedGraph(
    nodes,
    roads,
    weatherRiskByZone,
    penalizedRoadIds
  );

  if (!nodeMap.has(startNodeId) || !nodeMap.has(endNodeId)) {
    return {
      feasible: false,
      unreachable: true,
      reason: 'Invalid start or destination node.',
      pathNodeIds: [],
      roadIds: [],
      roadNames: [],
      coordinates: [],
      totalDistanceKm: 0,
      estimatedTimeMinutes: 0,
      avgRiskScore: 0,
      maxRiskScore: 0,
      compositeCost: Infinity
    };
  }

  if (startNodeId === endNodeId) {
    const node = nodeMap.get(startNodeId);
    return {
      feasible: true,
      unreachable: false,
      pathNodeIds: [startNodeId],
      roadIds: [],
      roadNames: [],
      coordinates: [[node.lat, node.lng]],
      totalDistanceKm: 0,
      estimatedTimeMinutes: 0,
      avgRiskScore: 0,
      maxRiskScore: 0,
      compositeCost: 0
    };
  }

  const distances = new Map();
  const previous = new Map();
  const unvisited = new Set();

  nodes.forEach((node) => {
    distances.set(node.id, Infinity);
    unvisited.add(node.id);
  });
  distances.set(startNodeId, 0);

  while (unvisited.size > 0) {
    let currentId = null;
    let lowestCost = Infinity;

    for (const candidateId of unvisited) {
      const candidateDist = distances.get(candidateId);
      if (candidateDist < lowestCost) {
        lowestCost = candidateDist;
        currentId = candidateId;
      }
    }

    if (currentId === null || lowestCost === Infinity) {
      break; // Remaining nodes are unreachable
    }

    if (currentId === endNodeId) {
      break;
    }

    unvisited.delete(currentId);

    const neighbors = adjacency.get(currentId) || [];
    for (const edge of neighbors) {
      if (!unvisited.has(edge.target)) continue;
      const alt = lowestCost + edge.compositeCost;
      if (alt < distances.get(edge.target)) {
        distances.set(edge.target, alt);
        previous.set(edge.target, { from: currentId, edge });
      }
    }
  }

  if (!previous.has(endNodeId)) {
    return {
      feasible: false,
      unreachable: true,
      reason: `All corridors to ${nodeMap.get(endNodeId)?.name || endNodeId} are blocked or disconnected.`,
      pathNodeIds: [],
      roadIds: [],
      roadNames: [],
      coordinates: [],
      totalDistanceKm: 0,
      estimatedTimeMinutes: 0,
      avgRiskScore: 0,
      maxRiskScore: 0,
      compositeCost: Infinity
    };
  }

  const pathNodeIds = [];
  const edgesUsed = [];
  let cursor = endNodeId;

  while (cursor !== startNodeId) {
    pathNodeIds.unshift(cursor);
    const step = previous.get(cursor);
    if (!step) break;
    edgesUsed.unshift(step.edge);
    cursor = step.from;
  }
  pathNodeIds.unshift(startNodeId);

  const totalDistanceKm = Number(
    edgesUsed.reduce((sum, e) => sum + e.distanceKm, 0).toFixed(2)
  );
  const estimatedTimeMinutes = Math.ceil(
    edgesUsed.reduce((sum, e) => sum + e.travelTimeMinutes, 0)
  );
  const avgRiskScore = Number(
    (
      edgesUsed.reduce((sum, e) => sum + e.edgeRiskScore, 0) /
      Math.max(1, edgesUsed.length)
    ).toFixed(1)
  );
  const maxRiskScore = Math.max(...edgesUsed.map((e) => e.edgeRiskScore), 0);

  return {
    feasible: true,
    unreachable: false,
    pathNodeIds,
    roadIds: edgesUsed.map((e) => e.id),
    roadNames: edgesUsed.map((e) => e.name),
    coordinates: pathNodeIds.map((id) => {
      const n = nodeMap.get(id);
      return [n.lat, n.lng];
    }),
    totalDistanceKm,
    estimatedTimeMinutes,
    avgRiskScore,
    maxRiskScore,
    compositeCost: Number(distances.get(endNodeId).toFixed(4))
  };
}

/**
 * Find primary optimal route plus up to 2 distinct alternative feasible routes.
 * @param {Array} nodes
 * @param {Array} roads
 * @param {string} startNodeId
 * @param {string} endNodeId
 * @param {Object} weatherRiskByZone
 * @returns {{ primary: Object, alternatives: Array }}
 */
export function findRouteWithAlternatives(
  nodes,
  roads,
  startNodeId,
  endNodeId,
  weatherRiskByZone = {}
) {
  const primary = findOptimalRouteDijkstra(
    nodes,
    roads,
    startNodeId,
    endNodeId,
    weatherRiskByZone
  );

  if (!primary.feasible || primary.roadIds.length === 0) {
    return { primary, alternatives: [] };
  }

  const alternatives = [];
  const seenSignatures = new Set([primary.roadIds.join('>')]);

  // Generate candidate alternatives by penalizing individual segments or full primary route
  const penaltySets = [
    new Set(primary.roadIds),
    ...primary.roadIds.map((id) => new Set([id]))
  ];

  for (const penaltySet of penaltySets) {
    if (alternatives.length >= 2) break;
    const alt = findOptimalRouteDijkstra(
      nodes,
      roads,
      startNodeId,
      endNodeId,
      weatherRiskByZone,
      penaltySet
    );
    if (alt.feasible) {
      const sig = alt.roadIds.join('>');
      if (!seenSignatures.has(sig)) {
        seenSignatures.add(sig);
        alternatives.push(alt);
      }
    }
  }

  return { primary, alternatives };
}
