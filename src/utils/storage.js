import {
  isValidCoordinatePair,
  safeJsonParse,
  sanitizeText,
} from './sanitize.js';

/**
 * Safe, schema-validated LocalStorage persistence layer for RESQNET AI.
 * Handles browser storage and gracefully no-ops in headless Node test environments.
 */

const STORAGE_KEY = 'resqnet_ai_state_v1';
const MAX_PERSISTED_BYTES = 2 * 1024 * 1024; // 2 MB cap
const VALID_SIM_STATUSES = new Set(['idle', 'running', 'paused', 'completed']);
const SUPPLY_KEYS = ['food', 'water', 'medicine', 'firstAid', 'rescue'];

function getStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function sanitizeSupplyMap(obj) {
  const clean = {};
  for (const key of SUPPLY_KEYS) {
    const val = Number(obj?.[key] ?? 0);
    clean[key] = Number.isFinite(val) && val >= 0 ? Math.min(10000000, Math.floor(val)) : 0;
  }
  return clean;
}

/**
 * Strictly validates and sanitizes persisted state loaded from LocalStorage.
 * Rejects tampered, corrupted, or structurally invalid payloads.
 */
export function validatePersistedState(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;

  const requiredArrays = [
    'disasters',
    'shelters',
    'warehouses',
    'vehicles',
    'requests',
    'roadNodes',
    'roadEdges',
    'weatherReports',
  ];

  for (const field of requiredArrays) {
    if (!Array.isArray(data[field]) || data[field].length === 0) {
      return null;
    }
  }

  const simulationStatus = VALID_SIM_STATUSES.has(data.simulationStatus)
    ? data.simulationStatus
    : 'idle';
  const tickCount =
    Number.isFinite(data.tickCount) && data.tickCount >= 0 ? Math.floor(data.tickCount) : 0;

  try {
    const disasters = data.disasters.map((d) => {
      if (!d || typeof d !== 'object' || !isValidCoordinatePair(Number(d.lat), Number(d.lng))) {
        throw new Error('Invalid disaster record');
      }
      return {
        ...d,
        id: sanitizeText(d.id, 32),
        name: sanitizeText(d.name, 100),
        zone: sanitizeText(d.zone, 80),
        estimatedAffectedPop: Math.max(0, Math.min(5000000, Number(d.estimatedAffectedPop || 0))),
      };
    });

    const warehouses = data.warehouses.map((w) => {
      if (!w || typeof w !== 'object' || !isValidCoordinatePair(Number(w.lat), Number(w.lng))) {
        throw new Error('Invalid warehouse record');
      }
      return {
        ...w,
        id: sanitizeText(w.id, 32),
        name: sanitizeText(w.name, 100),
        location: sanitizeText(w.location, 120),
        inventory: sanitizeSupplyMap(w.inventory),
      };
    });

    const requests = data.requests.map((r) => {
      if (!r || typeof r !== 'object' || !isValidCoordinatePair(Number(r.lat), Number(r.lng))) {
        throw new Error('Invalid request record');
      }
      return {
        ...r,
        id: sanitizeText(r.id, 32),
        locationName: sanitizeText(r.locationName, 120),
        affectedPopulation: Math.max(0, Math.min(5000000, Number(r.affectedPopulation || 0))),
        requestedSupplies: sanitizeSupplyMap(r.requestedSupplies),
        allocatedSupplies: sanitizeSupplyMap(r.allocatedSupplies),
        deliveredSupplies: sanitizeSupplyMap(r.deliveredSupplies),
      };
    });

    const vehicles = data.vehicles.map((v) => {
      if (!v || typeof v !== 'object' || !isValidCoordinatePair(Number(v.lat), Number(v.lng))) {
        throw new Error('Invalid vehicle record');
      }
      return {
        ...v,
        id: sanitizeText(v.id, 32),
        name: sanitizeText(v.name, 80),
        capacity: Math.max(1, Math.min(1000000, Number(v.capacity || 1000))),
        assignedDestinationName: v.assignedDestinationName
          ? sanitizeText(v.assignedDestinationName, 120)
          : null,
      };
    });

    return {
      ...data,
      simulationStatus,
      tickCount,
      disasters,
      warehouses,
      requests,
      vehicles,
      activityLogs: Array.isArray(data.activityLogs) ? data.activityLogs.slice(0, 150) : [],
      agentMessages: Array.isArray(data.agentMessages) ? data.agentMessages.slice(0, 100) : [],
      deliveries: Array.isArray(data.deliveries) ? data.deliveries.slice(0, 80) : [],
      allocations: Array.isArray(data.allocations) ? data.allocations.slice(0, 60) : [],
    };
  } catch {
    return null;
  }
}

export function loadPersistedState() {
  const storage = getStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw || raw.length > MAX_PERSISTED_BYTES) return null;
    const parsed = safeJsonParse(raw);
    if (!parsed || typeof parsed !== 'object' || parsed.schemaVersion !== 1) {
      return null;
    }
    return validatePersistedState(parsed.data);
  } catch {
    return null;
  }
}

export function savePersistedState(state) {
  const storage = getStorage();
  if (!storage || !state) return false;
  try {
    const payload = JSON.stringify({
      schemaVersion: 1,
      savedAt: new Date().toISOString(),
      data: state,
    });
    if (payload.length > MAX_PERSISTED_BYTES) {
      return false;
    }
    storage.setItem(STORAGE_KEY, payload);
    return true;
  } catch {
    return false;
  }
}

export function clearPersistedState() {
  const storage = getStorage();
  if (!storage) return false;
  try {
    storage.removeItem(STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}
