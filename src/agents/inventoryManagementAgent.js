import { haversineDistanceKm } from '../utils/geo.js';
import { createUniqueId, sanitizeErrorMessage } from '../utils/sanitize.js';
import { SUPPLY_TYPES } from '../data/hyderabadScenario.js';
import { sumSupplyObject } from './demandAssessmentAgent.js';
import { createAgentMessage, createAgentResponse } from './agentBase.js';

export const AGENT_ID = 'AGENT-03';
export const AGENT_NAME = 'Inventory Management Agent';

function cloneWarehouses(warehouses) {
  return warehouses.map((wh) => ({
    ...wh,
    inventory: { ...wh.inventory },
  }));
}

/**
 * Scores a warehouse for a specific request using:
 * - Stock coverage ratio (0..1, weight 65%)
 * - Proximity bonus (inverse distance, weight 35%)
 */
function scoreWarehouseCandidate(warehouse, remainingNeed, request) {
  let totalNeeded = 0;
  let totalCoverable = 0;

  SUPPLY_TYPES.forEach(({ key }) => {
    const need = Math.max(0, Number(remainingNeed[key] || 0));
    const stock = Math.max(0, Number(warehouse.inventory[key] || 0));
    totalNeeded += need;
    totalCoverable += Math.min(need, stock);
  });

  const coverageRatio = totalNeeded > 0 ? totalCoverable / totalNeeded : 0;
  const distKm = haversineDistanceKm(warehouse.lat, warehouse.lng, request.lat, request.lng);
  const proximityScore = 1 / (1 + distKm / 15);
  const compositeScore = coverageRatio * 0.65 + proximityScore * 0.35;

  return {
    warehouse,
    distKm,
    coverageRatio,
    totalCoverable,
    compositeScore,
  };
}

/**
 * Agent 3 execution function.
 * @param {{ rankedRequests: Array, warehouses: Array }} input
 */
export function runInventoryManagementAgent(input) {
  const startedAt = Date.now();
  try {
    if (!input || !Array.isArray(input.rankedRequests) || !Array.isArray(input.warehouses)) {
      throw new Error('Invalid input: rankedRequests and warehouses arrays are required.');
    }

    const updatedWarehouses = cloneWarehouses(input.warehouses);
    // Validate no negative stock exists initially
    updatedWarehouses.forEach((wh) => {
      SUPPLY_TYPES.forEach(({ key }) => {
        const val = Number(wh.inventory[key] ?? 0);
        wh.inventory[key] = Number.isFinite(val) && val > 0 ? Math.floor(val) : 0;
      });
    });

    const newAllocations = [];
    const alternativeRecommendations = [];
    const processedRequestIds = new Set();

    const updatedRequests = input.rankedRequests.map((req) => {
      if (!req || !req.id) {
        throw new Error('Encountered malformed request without ID.');
      }

      // Guard: prevent duplicate allocations within the same cycle or on already fulfilled/en-route/delivered requests
      if (processedRequestIds.has(req.id)) {
        return req;
      }
      processedRequestIds.add(req.id);

      const alreadyAllocatedTotal = sumSupplyObject(req.allocatedSupplies);
      const alreadyDeliveredTotal = sumSupplyObject(req.deliveredSupplies);
      const requestedTotal = sumSupplyObject(req.requestedSupplies);

      // If already in transit, delivered, or fully allocated, do not double-allocate
      if (
        req.status === 'delivered' ||
        req.status === 'en_route' ||
        req.status === 'allocated' ||
        alreadyAllocatedTotal + alreadyDeliveredTotal >= requestedTotal
      ) {
        return {
          ...req,
          unfulfilledUnits: Math.max(
            0,
            requestedTotal - alreadyAllocatedTotal - alreadyDeliveredTotal
          ),
        };
      }

      // Compute exact remaining need
      const remainingNeed = {};
      SUPPLY_TYPES.forEach(({ key }) => {
        const reqQty = Math.max(0, Number(req.requestedSupplies?.[key] || 0));
        const allocQty = Math.max(0, Number(req.allocatedSupplies?.[key] || 0));
        const delivQty = Math.max(0, Number(req.deliveredSupplies?.[key] || 0));
        remainingNeed[key] = Math.max(0, reqQty - allocQty - delivQty);
      });

      if (sumSupplyObject(remainingNeed) === 0) {
        return {
          ...req,
          status: 'fulfilled',
          unfulfilledUnits: 0,
        };
      }

      // Rank candidate warehouses by stock coverage & proximity
      const candidates = updatedWarehouses
        .map((wh) => scoreWarehouseCandidate(wh, remainingNeed, req))
        .filter((c) => c.totalCoverable > 0)
        .sort((a, b) => b.compositeScore - a.compositeScore);

      const allocatedNow = { food: 0, water: 0, medicine: 0, firstAid: 0, rescue: 0 };
      let primaryWarehouseId = req.assignedWarehouseId || null;

      // Primary allocation from best candidate; fallback split across secondary warehouses if partial
      candidates.forEach((candidate) => {
        const wh = candidate.warehouse;
        const batch = { food: 0, water: 0, medicine: 0, firstAid: 0, rescue: 0 };
        let batchUnits = 0;

        SUPPLY_TYPES.forEach(({ key }) => {
          const need = remainingNeed[key];
          const available = Math.max(0, Number(wh.inventory[key] || 0));
          if (need > 0 && available > 0) {
            const take = Math.min(need, available);
            wh.inventory[key] = Math.max(0, available - take); // Never negative
            remainingNeed[key] -= take;
            allocatedNow[key] += take;
            batch[key] = take;
            batchUnits += take;
          }
        });

        if (batchUnits > 0) {
          if (!primaryWarehouseId) {
            primaryWarehouseId = wh.id;
          } else if (wh.id !== primaryWarehouseId) {
            alternativeRecommendations.push({
              requestId: req.id,
              primaryWarehouseId,
              alternativeWarehouseId: wh.id,
              alternativeWarehouseName: wh.name,
              distanceKm: candidate.distKm,
              reason: 'Primary warehouse insufficient; split allocation from alternative hub.',
              suppliedUnits: batchUnits,
            });
          }

          newAllocations.push({
            id: createUniqueId(`ALLOC-${req.id}-${wh.id}`),
            requestId: req.id,
            locationName: req.locationName,
            destinationNodeId: req.nodeId,
            destinationLat: req.lat,
            destinationLng: req.lng,
            warehouseId: wh.id,
            warehouseName: wh.name,
            warehouseNodeId: wh.nodeId,
            priorityScore: req.priorityScore,
            severity: req.severity,
            supplies: batch,
            totalUnits: batchUnits,
            timestamp: new Date().toISOString(),
          });
        }
      });

      const updatedAllocatedSupplies = {};
      SUPPLY_TYPES.forEach(({ key }) => {
        updatedAllocatedSupplies[key] =
          Number(req.allocatedSupplies?.[key] || 0) + allocatedNow[key];
      });

      const unfulfilledUnits = sumSupplyObject(remainingNeed);
      const totalAllocatedForReq = sumSupplyObject(updatedAllocatedSupplies) + alreadyDeliveredTotal;

      let nextStatus = req.status;
      if (totalAllocatedForReq === 0 && unfulfilledUnits > 0) {
        nextStatus = 'unfulfilled';
      } else if (unfulfilledUnits > 0) {
        nextStatus = 'partial';
      } else {
        nextStatus = 'allocated';
      }

      if (unfulfilledUnits > 0) {
        const nearestHub = [...updatedWarehouses].sort(
          (a, b) =>
            haversineDistanceKm(a.lat, a.lng, req.lat, req.lng) -
            haversineDistanceKm(b.lat, b.lng, req.lat, req.lng)
        )[0];

        if (nearestHub) {
          alternativeRecommendations.push({
            requestId: req.id,
            primaryWarehouseId: primaryWarehouseId || nearestHub.id,
            alternativeWarehouseId: nearestHub.id,
            alternativeWarehouseName: nearestHub.name,
            distanceKm: haversineDistanceKm(nearestHub.lat, nearestHub.lng, req.lat, req.lng),
            reason: `Shortage of ${unfulfilledUnits.toLocaleString()} units remains across all regional warehouses.`,
            suppliedUnits: 0,
            shortageRemaining: { ...remainingNeed },
          });
        }
      }

      return {
        ...req,
        allocatedSupplies: updatedAllocatedSupplies,
        remainingNeed,
        unfulfilledUnits,
        assignedWarehouseId: primaryWarehouseId,
        status: nextStatus,
      };
    });

    const totalAllocatedUnits = updatedRequests.reduce(
      (sum, r) => sum + sumSupplyObject(r.allocatedSupplies),
      0
    );
    const totalUnfulfilledUnits = updatedRequests.reduce(
      (sum, r) => sum + Math.max(0, Number(r.unfulfilledUnits || 0)),
      0
    );

    const message = createAgentMessage({
      fromAgent: AGENT_NAME,
      toAgent: 'Fleet Coordination Agent',
      type: 'SUPPLY_ALLOCATION_PLAN',
      summary: `Created ${newAllocations.length} warehouse dispatch batches (${totalAllocatedUnits.toLocaleString()} total units allocated, ${totalUnfulfilledUnits.toLocaleString()} unfulfilled).`,
      payload: {
        allocationCount: newAllocations.length,
        totalAllocatedUnits,
        totalUnfulfilledUnits,
        alternativeRecommendations,
      },
    });

    return createAgentResponse({
      agentId: AGENT_ID,
      agentName: AGENT_NAME,
      status: totalUnfulfilledUnits > 0 ? 'warning' : 'success',
      task: 'Allocate warehouse stock by distance and priority without negative stock',
      startedAt,
      inputSummary: `${input.rankedRequests.length} requests across ${input.warehouses.length} warehouses`,
      output: {
        updatedWarehouses,
        updatedRequests,
        newAllocations,
        alternativeRecommendations,
        totalAllocatedUnits,
        totalUnfulfilledUnits,
      },
      metrics: {
        dispatchBatches: newAllocations.length,
        totalAllocatedUnits,
        totalUnfulfilledUnits,
      },
      messages: [message],
    });
  } catch (err) {
    return createAgentResponse({
      agentId: AGENT_ID,
      agentName: AGENT_NAME,
      status: 'error',
      task: 'Allocate warehouse stock by distance and priority without negative stock',
      startedAt,
      inputSummary: 'Validation failed',
      output: null,
      error: sanitizeErrorMessage(err),
    });
  }
}
