import { SUPPLY_KEYS } from './constants.js';

/**
 * Validates non-negative integer supply quantities.
 */
export function validateSupplyUpdate(supplies) {
  const errors = [];
  if (!supplies || typeof supplies !== 'object') {
    return { valid: false, errors: ['Supply payload must be an object.'] };
  }

  for (const key of SUPPLY_KEYS) {
    const value = Number(supplies[key]);
    if (!Number.isFinite(value) || value < 0 || !Number.isInteger(value)) {
      errors.push(`Supply "${key}" must be a non-negative integer.`);
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Validates a new emergency request submission.
 */
export function validateEmergencyInput(input) {
  const errors = [];
  if (!input || typeof input !== 'object') {
    return { valid: false, errors: ['Emergency input is required.'] };
  }

  if (!input.locationName || String(input.locationName).trim().length < 3) {
    errors.push('Location name must be at least 3 characters.');
  }

  const pop = Number(input.affectedPopulation);
  if (!Number.isFinite(pop) || pop < 50 || pop > 500000) {
    errors.push('Affected population must be between 50 and 500,000.');
  }

  const waterLevel = Number(input.floodDepthMeters ?? 1.2);
  if (!Number.isFinite(waterLevel) || waterLevel < 0 || waterLevel > 15) {
    errors.push('Flood depth / hazard intensity must be between 0 and 15 meters.');
  }

  const urgency = Number(input.urgencyHours ?? 6);
  if (!Number.isFinite(urgency) || urgency < 1 || urgency > 72) {
    errors.push('Urgency window must be between 1 and 72 hours.');
  }

  const lat = Number(input.lat);
  const lng = Number(input.lng);
  if (!Number.isFinite(lat) || lat < 16.5 || lat > 18.5) {
    errors.push('Latitude must be within the Hyderabad operational region (16.5 to 18.5).');
  }
  if (!Number.isFinite(lng) || lng < 77.5 || lng > 79.5) {
    errors.push('Longitude must be within the Hyderabad operational region (77.5 to 79.5).');
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Validates manual vehicle assignment parameters.
 */
export function validateVehicleAssignment(vehicle, loadUnits, destinationNodeId) {
  const errors = [];
  if (!vehicle) {
    errors.push('Vehicle not found.');
    return { valid: false, errors };
  }
  if (!vehicle.available) {
    errors.push(`Vehicle ${vehicle.id} is already assigned or unavailable.`);
  }
  if (!destinationNodeId) {
    errors.push('Target destination node is required.');
  }
  const units = Number(loadUnits);
  if (!Number.isFinite(units) || units <= 0) {
    errors.push('Cargo load must be greater than 0 units.');
  } else if (units > vehicle.capacity) {
    errors.push(`Cargo load (${units}) exceeds vehicle ${vehicle.id} capacity (${vehicle.capacity}).`);
  }
  return { valid: errors.length === 0, errors };
}
