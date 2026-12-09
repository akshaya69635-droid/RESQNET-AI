import { clamp } from '../utils/geo.js';
import {
  isValidCoordinatePair,
  sanitizeErrorMessage,
  validateExternalHttpsUrl,
} from '../utils/sanitize.js';
import { INITIAL_WEATHER_DATA, WEATHER_ZONES } from '../data/hyderabadScenario.js';
import { createAgentMessage, createAgentResponse } from './agentBase.js';

export const AGENT_ID = 'AGENT-04';
export const AGENT_NAME = 'Weather & Risk Analysis Agent';

const ALLOWED_WEATHER_HOSTS = ['api.open-meteo.com'];

const WMO_DESCRIPTIONS = {
  0: 'Clear Sky',
  1: 'Mainly Clear',
  2: 'Partly Cloudy',
  3: 'Overcast',
  45: 'Fog',
  51: 'Light Drizzle',
  53: 'Moderate Drizzle',
  55: 'Dense Drizzle',
  61: 'Light Rain',
  63: 'Moderate Rain',
  65: 'Heavy Rain',
  80: 'Rain Showers',
  81: 'Heavy Rain Showers',
  82: 'Violent Rain Showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm with Hail',
  99: 'Severe Hailstorm',
};

/**
 * Deterministic weather risk score (0-100) from precipitation, wind speed, and WMO weather code.
 */
export function calculateWeatherRiskScore({ precipitationMm = 0, windSpeedKmh = 0, weatherCode = 0 }) {
  const rainVal = Number.isFinite(Number(precipitationMm)) ? Math.max(0, Number(precipitationMm)) : 0;
  const windVal = Number.isFinite(Number(windSpeedKmh)) ? Math.max(0, Number(windSpeedKmh)) : 0;
  const codeVal = Number.isFinite(Number(weatherCode)) ? Number(weatherCode) : 0;

  const rainScore = clamp((rainVal / 50) * 55, 0, 55);
  const windScore = clamp((windVal / 60) * 25, 0, 25);
  const codePenalty =
    codeVal >= 95 ? 20 : codeVal >= 80 ? 15 : codeVal >= 63 ? 12 : codeVal >= 51 ? 6 : 2;

  const riskScore = Number(clamp(rainScore + windScore + codePenalty, 0, 100).toFixed(1));
  const riskLevel =
    riskScore >= 75 ? 'Critical' : riskScore >= 55 ? 'High' : riskScore >= 35 ? 'Medium' : 'Low';

  return { riskScore, riskLevel };
}

/**
 * Fetches live Open-Meteo data for Hyderabad weather zones with URL validation & deterministic fallback.
 * @param {{ zones?: Array, useLiveApi?: boolean, currentWeather?: Array, customApiUrl?: string }} input
 */
export async function runWeatherRiskAgent(input = {}) {
  const startedAt = Date.now();
  try {
    const zones = Array.isArray(input.zones) && input.zones.length > 0 ? input.zones : WEATHER_ZONES;
    zones.forEach((z) => {
      if (!isValidCoordinatePair(Number(z.lat), Number(z.lng))) {
        throw new Error(`Weather zone ${z.id || 'unknown'} has invalid coordinates.`);
      }
    });

    const useLiveApi = Boolean(input.useLiveApi);
    let weatherReports = [];
    let apiFallbackUsed = false;

    if (useLiveApi && typeof fetch === 'function') {
      try {
        const lats = zones.map((z) => Number(z.lat).toFixed(4)).join(',');
        const lngs = zones.map((z) => Number(z.lng).toFixed(4)).join(',');
        const candidateUrl =
          input.customApiUrl ||
          `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lats)}&longitude=${encodeURIComponent(lngs)}&current=precipitation,rain,wind_speed_10m,weather_code&timezone=Asia%2FKolkata`;

        const validatedUrl = validateExternalHttpsUrl(candidateUrl, ALLOWED_WEATHER_HOSTS);

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        const res = await fetch(validatedUrl, {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });
        clearTimeout(timer);

        if (!res.ok) {
          throw new Error(`Open-Meteo HTTP ${res.status}`);
        }
        const raw = await res.json();
        const items = Array.isArray(raw) ? raw : [raw];
        if (items.length === 0 || typeof items[0]?.current !== 'object') {
          throw new Error('Malformed Open-Meteo telemetry payload.');
        }

        weatherReports = zones.map((zone, idx) => {
          const item = items[idx] || items[0];
          const current = item?.current || {};
          const rawRain = Number(current.precipitation ?? current.rain ?? 0);
          const rawWind = Number(current.wind_speed_10m ?? 12);
          const rawCode = Number(current.weather_code ?? 61);

          const precipitationMm = Number.isFinite(rawRain) ? Math.max(0, rawRain) : 0;
          const windSpeedKmh = Number.isFinite(rawWind) ? Math.max(0, rawWind) : 12;
          const weatherCode = Number.isFinite(rawCode) ? rawCode : 61;

          const { riskScore, riskLevel } = calculateWeatherRiskScore({
            precipitationMm,
            windSpeedKmh,
            weatherCode,
          });

          return {
            zoneId: zone.id,
            zoneName: zone.name,
            lat: zone.lat,
            lng: zone.lng,
            precipitationMm: Number(precipitationMm.toFixed(1)),
            windSpeedKmh: Number(windSpeedKmh.toFixed(1)),
            weatherCode,
            condition: WMO_DESCRIPTIONS[weatherCode] || `Weather Code ${weatherCode}`,
            riskScore,
            riskLevel,
            source: 'Open-Meteo Live API',
            updatedAt: new Date().toISOString(),
          };
        });
      } catch (apiErr) {
        apiFallbackUsed = true;
        const safeReason = sanitizeErrorMessage(apiErr, 'API unavailable');
        const baseList =
          Array.isArray(input.currentWeather) && input.currentWeather.length > 0
            ? input.currentWeather
            : INITIAL_WEATHER_DATA;

        weatherReports = baseList.map((w) => {
          const { riskScore, riskLevel } = calculateWeatherRiskScore(w);
          return {
            ...w,
            riskScore,
            riskLevel,
            source: `Simulated Fallback (${safeReason})`,
            updatedAt: new Date().toISOString(),
          };
        });
      }
    } else {
      const baseList =
        Array.isArray(input.currentWeather) && input.currentWeather.length > 0
          ? input.currentWeather
          : INITIAL_WEATHER_DATA;

      weatherReports = baseList.map((w) => {
        const { riskScore, riskLevel } = calculateWeatherRiskScore(w);
        return {
          ...w,
          riskScore,
          riskLevel,
          updatedAt: new Date().toISOString(),
        };
      });
    }

    const dangerousZones = weatherReports.filter((w) => w.riskScore >= 55);
    const zoneRiskMap = Object.fromEntries(weatherReports.map((w) => [w.zoneId, w.riskScore]));

    const message = createAgentMessage({
      fromAgent: AGENT_NAME,
      toAgent: 'Route Optimization Agent',
      type: 'WEATHER_RISK_UPDATE',
      summary: `${weatherReports.length} zones analyzed (${dangerousZones.length} high/critical risk).${apiFallbackUsed ? ' Open-Meteo unavailable; using clearly labelled simulated fallback.' : ''
        }`,
      payload: {
        dangerousZoneIds: dangerousZones.map((z) => z.zoneId),
        zoneRiskMap,
        apiFallbackUsed,
      },
    });

    return createAgentResponse({
      agentId: AGENT_ID,
      agentName: AGENT_NAME,
      status: apiFallbackUsed || dangerousZones.length > 0 ? 'warning' : 'success',
      task: 'Analyze Open-Meteo / weather telemetry and flag dangerous corridors',
      startedAt,
      inputSummary: `${zones.length} weather zones (${useLiveApi ? 'Open-Meteo Live' : 'Scenario Telemetry'})`,
      output: {
        weatherReports,
        dangerousZones,
        zoneRiskMap,
        apiFallbackUsed,
      },
      metrics: {
        zonesMonitored: weatherReports.length,
        dangerousZones: dangerousZones.length,
        maxRiskScore: Math.max(0, ...weatherReports.map((w) => w.riskScore)),
      },
      messages: [message],
    });
  } catch (err) {
    return createAgentResponse({
      agentId: AGENT_ID,
      agentName: AGENT_NAME,
      status: 'error',
      task: 'Analyze Open-Meteo / weather telemetry and flag dangerous corridors',
      startedAt,
      inputSummary: 'Weather processing error',
      output: null,
      error: sanitizeErrorMessage(err),
    });
  }
}
