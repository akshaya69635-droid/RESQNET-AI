import React, { useMemo, useState } from 'react';
import { CheckCircle2, Navigation, ShieldAlert, Unlock } from 'lucide-react';
import { findOptimalAndAlternativeRoutes } from '../agents/routeOptimizationAgent.js';
import StatusBadge from './StatusBadge.jsx';

export default function RouteOptimizationView({ state, onToggleRoadBlock }) {
  const warehouses = state.warehouses || [];
  const shelters = state.shelters || [];

  const [originNodeId, setOriginNodeId] = useState(warehouses[0]?.nodeId || 'NODE-SHAMSHABAD');
  const [destNodeId, setDestNodeId] = useState(shelters[0]?.nodeId || 'NODE-MALAKPET');

  const zoneRiskMap = useMemo(
    () => Object.fromEntries((state.weatherReports || []).map((w) => [w.zoneId, w.riskScore])),
    [state.weatherReports]
  );

  const evaluation = useMemo(
    () =>
      findOptimalAndAlternativeRoutes({
        nodes: state.roadNodes || [],
        edges: state.roadEdges || [],
        startNodeId: originNodeId,
        endNodeId: destNodeId,
        zoneRiskMap,
      }),
    [state.roadNodes, state.roadEdges, originNodeId, destNodeId, zoneRiskMap]
  );

  return (
    <div>
      <section className="card" style={{ marginBottom: 14 }} aria-labelledby="route-optimizer-heading">
        <div className="card-header">
          <div>
            <h2 id="route-optimizer-heading" className="card-title">
              <Navigation size={16} style={{ color: 'var(--cyan)' }} aria-hidden="true" />
              Dijkstra Weighted Route Optimizer &amp; Alternative Comparison
            </h2>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>
              Normalized Composite Weight: 30% Distance + 30% Weather-Adjusted Time + 40% Corridor Risk (Blocked roads strictly excluded)
            </div>
          </div>
        </div>

        <div className="form-grid" style={{ marginBottom: 14 }}>
          <div>
            <label htmlFor="route-origin-select" className="field-label">Origin Depot</label>
            <select
              id="route-origin-select"
              className="select"
              style={{ width: '100%' }}
              value={originNodeId}
              onChange={(e) => setOriginNodeId(e.target.value)}
            >
              {warehouses.map((w) => (
                <option key={w.id} value={w.nodeId}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="route-dest-select" className="field-label">Destination Shelter / Disaster Sector</label>
            <select
              id="route-dest-select"
              className="select"
              style={{ width: '100%' }}
              value={destNodeId}
              onChange={(e) => setDestNodeId(e.target.value)}
            >
              {shelters.map((s) => (
                <option key={s.id} value={s.nodeId}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {!evaluation.feasible ? (
          <div
            role="alert"
            className="alert-banner"
            style={{ borderColor: 'rgba(239,68,68,0.5)', background: 'rgba(239,68,68,0.12)', color: '#fecaca' }}
          >
            <span>
              <strong>Destination Unreachable:</strong> {evaluation.reason} Reopen a connecting road corridor below to restore routing.
            </span>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Selection</th>
                  <th>Strategy</th>
                  <th>Distance</th>
                  <th>Est. Time</th>
                  <th>Avg Risk</th>
                  <th>Composite Cost</th>
                  <th>Path Corridors</th>
                </tr>
              </thead>
              <tbody>
                {evaluation.alternatives.map((alt, idx) => {
                  const isSelected =
                    evaluation.selectedRoute?.nodeIds.join('->') === alt.nodeIds.join('->') &&
                    idx === 0;
                  return (
                    <tr key={`${alt.strategy}-${idx}`}>
                      <td>
                        {isSelected ? (
                          <span className="badge badge-success">
                            <CheckCircle2 size={11} aria-hidden="true" /> Selected
                          </span>
                        ) : (
                          <span className="badge badge-muted">Alternative</span>
                        )}
                      </td>
                      <td style={{ fontWeight: 600 }}>{alt.strategy}</td>
                      <td className="mono">{alt.distanceKm} km</td>
                      <td className="mono">{alt.etaMinutes} min</td>
                      <td>
                        <StatusBadge
                          value={
                            alt.avgRiskScore >= 65
                              ? 'Critical'
                              : alt.avgRiskScore >= 40
                                ? 'High'
                                : 'Low'
                          }
                          label={`${alt.avgRiskScore}/100`}
                        />
                      </td>
                      <td className="mono">{alt.compositeCost}</td>
                      <td style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                        {alt.roadNames.join(' → ')}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card" aria-labelledby="road-segments-heading">
        <div className="card-header">
          <h2 id="road-segments-heading" className="card-title">
            Road Network Segments (Toggle Blockages to Test Dynamic Rerouting)
          </h2>
          <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
            {(state.roadEdges || []).filter((e) => e.blocked).length} / {(state.roadEdges || []).length} blocked
          </span>
        </div>
        <div className="table-wrap" style={{ maxHeight: 360, overflowY: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Edge ID</th>
                <th>Road Corridor</th>
                <th>Distance</th>
                <th>Base Time</th>
                <th>Base Risk</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {(state.roadEdges || []).map((edge) => (
                <tr key={edge.id}>
                  <td className="mono">{edge.id}</td>
                  <td>{edge.roadName}</td>
                  <td className="mono">{edge.distanceKm} km</td>
                  <td className="mono">{edge.baseTimeMin} min</td>
                  <td className="mono">{Math.round(edge.baseRisk * 100)}/100</td>
                  <td>
                    <StatusBadge
                      value={edge.blocked ? 'Critical' : 'success'}
                      label={edge.blocked ? 'BLOCKED' : 'OPEN'}
                    />
                  </td>
                  <td>
                    <button
                      type="button"
                      className={`btn ${edge.blocked ? 'btn-success' : 'btn-danger'}`}
                      style={{ padding: '4px 9px', fontSize: 11.5 }}
                      aria-label={`${edge.blocked ? 'Reopen' : 'Block'} ${edge.roadName}`}
                      onClick={() => onToggleRoadBlock(edge.id)}
                    >
                      {edge.blocked ? <Unlock size={12} aria-hidden="true" /> : <ShieldAlert size={12} aria-hidden="true" />}
                      {edge.blocked ? 'Reopen' : 'Block Road'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
