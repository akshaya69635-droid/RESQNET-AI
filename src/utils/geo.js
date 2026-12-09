/**
 * Geographic and deterministic formatting utilities for RESQNET AI.
 */

const EARTH_RADIUS_KM = 6371;

function toRadians(deg) {
  return (deg * Math.PI) / 180;
}

/**
 * Computes deterministic great-circle distance in kilometers between two coordinates.
 * @param {number} lat1
 * @param {number} lng1
 * @param {number} lat2
 * @param {number} lng2
 * @returns {number}
 */
export function haversineDistanceKm(lat1, lng1, lat2, lng2) {
  if (
    !Number.isFinite(lat1) ||
    !Number.isFinite(lng1) ||
    !Number.isFinite(lat2) ||
    !Number.isFinite(lng2)
  ) {
    return 0;
  }
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((EARTH_RADIUS_KM * c).toFixed(2));
}

/**
 * Interpolates a [lat, lng] position along an array of coordinate waypoints
 * given normalized progress in [0, 1].
 * @param {Array<{lat: number, lng: number}>} waypoints
 * @param {number} progress
 * @returns {{lat: number, lng: number}}
 */
export function interpolateAlongPath(waypoints, progress) {
  if (!Array.isArray(waypoints) || waypoints.length === 0) {
    return { lat: 17.385, lng: 78.4867 };
  }
  if (waypoints.length === 1 || progress <= 0) {
    return { lat: waypoints[0].lat, lng: waypoints[0].lng };
  }
  if (progress >= 1) {
    const last = waypoints[waypoints.length - 1];
    return { lat: last.lat, lng: last.lng };
  }

  const segmentLengths = [];
  let totalLength = 0;
  for (let i = 0; i < waypoints.length - 1; i++) {
    const len = haversineDistanceKm(
      waypoints[i].lat,
      waypoints[i].lng,
      waypoints[i + 1].lat,
      waypoints[i + 1].lng
    );
    segmentLengths.push(len);
    totalLength += len;
  }

  if (totalLength <= 0) {
    return { lat: waypoints[0].lat, lng: waypoints[0].lng };
  }

  let targetDistance = totalLength * progress;
  for (let i = 0; i < segmentLengths.length; i++) {
    const segLen = segmentLengths[i];
    if (targetDistance <= segLen || i === segmentLengths.length - 1) {
      const ratio = segLen > 0 ? Math.min(1, Math.max(0, targetDistance / segLen)) : 0;
      const start = waypoints[i];
      const end = waypoints[i + 1];
      return {
        lat: Number((start.lat + (end.lat - start.lat) * ratio).toFixed(6)),
        lng: Number((start.lng + (end.lng - start.lng) * ratio).toFixed(6)),
      };
    }
    targetDistance -= segLen;
  }

  const last = waypoints[waypoints.length - 1];
  return { lat: last.lat, lng: last.lng };
}

export function formatTimestamp(isoString) {
  if (!isoString) return '--:--:--';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '--:--:--';
  return d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function formatNumber(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '0';
  return num.toLocaleString('en-IN');
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
