/**
 * Core domain constants for RESQNET AI.
 * Keeps supply categories, scoring weights, status enums, and thresholds centralized.
 */

export const SUPPLY_CATEGORIES = [
  { key: 'food', label: 'Food Packs', unit: 'packs' },
  { key: 'water', label: 'Drinking Water', unit: 'liters' },
  { key: 'medicine', label: 'Medical Kits', unit: 'kits' },
  { key: 'firstAid', label: 'First-Aid Kits', unit: 'kits' },
  { key: 'rescue', label: 'Rescue Supplies', unit: 'units' },
];

export const SUPPLY_KEYS = SUPPLY_CATEGORIES.map((c) => c.key);

export const SEVERITY_LEVELS = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  CRITICAL: 'Critical',
};

export const SEVERITY_BASE_SCORE = {
  Low: 25,
  Medium: 50,
  High: 75,
  Critical: 95,
};

/**
 * Transparent weights for Emergency Priority Scoring (sum = 1.00)
 */
export const PRIORITY_WEIGHTS = {
  severity: 0.35,
  population: 0.25,
  urgency: 0.25,
  shortage: 0.15,
};

/**
 * Route cost normalization weights (sum = 1.00)
 */
export const ROUTE_COST_WEIGHTS = {
  distance: 0.35,
  time: 0.35,
  risk: 0.30,
};

export const AGENT_IDS = {
  DISASTER_MONITORING: 'agent-1-disaster-monitoring',
  DEMAND_ASSESSMENT: 'agent-2-demand-assessment',
  INVENTORY_MANAGEMENT: 'agent-3-inventory-management',
  WEATHER_RISK: 'agent-4-weather-risk',
  ROUTE_OPTIMIZATION: 'agent-5-route-optimization',
  FLEET_COORDINATION: 'agent-6-fleet-coordination',
  SWARM_ORCHESTRATOR: 'agent-7-swarm-orchestrator',
};

export const AGENT_STATUS = {
  IDLE: 'IDLE',
  RUNNING: 'RUNNING',
  SUCCESS: 'SUCCESS',
  WARNING: 'WARNING',
  ERROR: 'ERROR',
};

export const WEATHER_RISK_THRESHOLD = 70; // Risk >= 70 flags dangerous delivery corridor

export const STORAGE_KEY = 'resqnet_ai_state_v1';
