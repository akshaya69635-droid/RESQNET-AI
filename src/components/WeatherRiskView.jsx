import React from 'react';
import { CloudLightning, CloudRain, RefreshCw, Wind } from 'lucide-react';
import StatusBadge from './StatusBadge.jsx';
import { formatTimestamp } from '../utils/geo.js';

export default function WeatherRiskView({
  state,
  onFetchLiveWeather,
  onSimulateWeatherChange,
  isOrchestrating,
}) {
  const weatherList = state.weatherReports || [];

  return (
    <section className="card" style={{ marginBottom: 14 }} aria-labelledby="weather-risk-heading">
      <div className="card-header">
        <div>
          <h2 id="weather-risk-heading" className="card-title">
            <CloudRain size={16} style={{ color: 'var(--cyan)' }} aria-hidden="true" />
            Hyderabad Weather &amp; Corridor Risk Monitoring
          </h2>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>
            Integrates Open-Meteo real-time forecast API with clearly labelled deterministic simulation fallback when offline or during storm stress-testing.
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={onFetchLiveWeather}
            disabled={isOrchestrating}
          >
            <RefreshCw size={13} aria-hidden="true" />
            Fetch Live Open-Meteo Weather
          </button>
          <button
            type="button"
            className="btn btn-warning"
            onClick={onSimulateWeatherChange}
            disabled={isOrchestrating}
          >
            <CloudLightning size={13} aria-hidden="true" />
            Simulate Storm Escalation
          </button>
        </div>
      </div>

      <div className="grid-3">
        {weatherList.map((w) => {
          const isSimulated = String(w.source || '').toLowerCase().includes('simulated');
          return (
            <div
              key={w.zoneId}
              style={{
                background: '#081020',
                border: `1px solid ${
                  w.riskScore >= 75
                    ? 'rgba(239,68,68,0.45)'
                    : w.riskScore >= 55
                      ? 'rgba(245,158,11,0.4)'
                      : 'var(--border-subtle)'
                }`,
                borderRadius: 9,
                padding: 13,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 13.5 }}>{w.zoneName}</div>
                  <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {w.zoneId} ({w.lat.toFixed(3)}, {w.lng.toFixed(3)})
                  </div>
                </div>
                <StatusBadge value={w.riskLevel} label={`${w.riskLevel} (${w.riskScore})`} />
              </div>

              <div style={{ marginTop: 10, fontSize: 12.5, color: 'var(--text-primary)' }}>
                {w.condition}
              </div>

              <div style={{ display: 'flex', gap: 16, marginTop: 10, fontSize: 12, color: 'var(--text-secondary)' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  <CloudRain size={13} style={{ color: 'var(--cyan)' }} aria-hidden="true" />
                  <span className="mono">{w.precipitationMm} mm/h</span>
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  <Wind size={13} style={{ color: 'var(--blue)' }} aria-hidden="true" />
                  <span className="mono">{w.windSpeedKmh} km/h</span>
                </span>
              </div>

              <div style={{ marginTop: 10 }}>
                <div
                  className="progress-track"
                  role="progressbar"
                  aria-label={`${w.zoneName} weather risk score`}
                  aria-valuenow={Math.round(w.riskScore)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className="progress-fill"
                    style={{
                      width: `${w.riskScore}%`,
                      background:
                        w.riskScore >= 75
                          ? 'var(--red)'
                          : w.riskScore >= 55
                            ? 'var(--orange)'
                            : 'var(--cyan)',
                    }}
                  />
                </div>
              </div>

              <div
                style={{
                  marginTop: 8,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: 11,
                }}
              >
                <span className={isSimulated ? 'badge badge-high' : 'badge badge-success'}>
                  {w.source}
                </span>
                <span className="mono" style={{ color: 'var(--text-muted)' }}>
                  {formatTimestamp(w.updatedAt)}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
