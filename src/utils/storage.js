/**
 * Safe LocalStorage persistence layer for RESQNET AI.
 * Handles browser storage and gracefully no-ops in headless Node test environments.
 */

const STORAGE_KEY = 'resqnet_ai_state_v1';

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

export function loadPersistedState() {
  const storage = getStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || parsed.schemaVersion !== 1) {
      return null;
    }
    return parsed.data || null;
  } catch {
    return null;
  }
}

export function savePersistedState(state) {
  const storage = getStorage();
  if (!storage || !state) return false;
  try {
    const payload = {
      schemaVersion: 1,
      savedAt: new Date().toISOString(),
      data: state,
    };
    storage.setItem(STORAGE_KEY, JSON.stringify(payload));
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
