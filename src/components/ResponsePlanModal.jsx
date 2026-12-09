import React, { useEffect } from 'react';
import { Download, X } from 'lucide-react';
import StatusBadge from './StatusBadge.jsx';
import { formatTimestamp } from '../utils/geo.js';
import { sanitizeFileName } from '../utils/sanitize.js';

export default function ResponsePlanModal({ plan, onClose }) {
  useEffect(() => {
    if (!plan) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [plan, onClose]);

  if (!plan) return null;

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(plan, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${sanitizeFileName(plan.planId, 'resqnet-response-plan')}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="response-plan-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="card-header">
          <div>
            <h2 id="response-plan-title" className="card-title" style={{ fontSize: 16 }}>
              Autonomous Swarm Emergency Response Plan
            </h2>
            <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 3 }}>
              {plan.planId} · Generated {formatTimestamp(plan.generatedAt)} · Trigger: {plan.triggerReason}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-primary" onClick={handleDownloadJson}>
              <Download size={13} aria-hidden="true" /> Export JSON
            </button>
            <button
              type="button"
              className="btn"
              onClick={onClose}
              aria-label="Close response plan modal"
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
          <div className="kpi-card">
            <span className="kpi-label">Active Disasters</span>
            <span className="kpi-value">{plan.summary.activeDisasters}</span>
          </div>
          <div className="kpi-card">
            <span className="kpi-label">Active Dispatches</span>
            <span className="kpi-value" style={{ color: 'var(--cyan)' }}>
              {plan.summary.activeDispatches}
            </span>
          </div>
          <div className="kpi-card">
            <span className="kpi-label">Critical Priorities</span>
            <span className="kpi-value" style={{ color: 'var(--red)' }}>
              {plan.summary.criticalEmergencies}
            </span>
          </div>
        </div>

        <h3 style={{ margin: '12px 0 8px', fontSize: 13 }}>Priority Emergency Queue</h3>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Request</th>
                <th>Location</th>
                <th>Severity</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Vehicle</th>
              </tr>
            </thead>
            <tbody>
              {plan.priorityQueue.map((item) => (
                <tr key={item.id}>
                  <td className="mono">{item.id}</td>
                  <td>{item.locationName}</td>
                  <td>
                    <StatusBadge value={item.severity} />
                  </td>
                  <td className="mono">{item.priorityScore}/100</td>
                  <td>
                    <StatusBadge value={item.status} />
                  </td>
                  <td className="mono">{item.assignedVehicleId || 'Unassigned'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h3 style={{ margin: '16px 0 8px', fontSize: 13 }}>Fleet Dispatch Manifest</h3>
        {plan.dispatchManifest.length === 0 ? (
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
            No vehicles currently en route.
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Vehicle</th>
                  <th>Destination</th>
                  <th>Distance</th>
                  <th>ETA</th>
                  <th>Risk</th>
                  <th>Corridor</th>
                </tr>
              </thead>
              <tbody>
                {plan.dispatchManifest.map((d) => (
                  <tr key={d.vehicleId}>
                    <td className="mono">{d.vehicleName}</td>
                    <td>{d.destination}</td>
                    <td className="mono">{d.distanceKm} km</td>
                    <td className="mono">{d.etaMinutes} min</td>
                    <td className="mono">{d.routeRisk}/100</td>
                    <td style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{d.corridor}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {plan.weatherAdvisories.length > 0 && (
          <>
            <h3 style={{ margin: '16px 0 8px', fontSize: 13 }}>High-Risk Weather Advisories</h3>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {plan.weatherAdvisories.map((w) => (
                <div key={w.zoneName} className="badge badge-high" style={{ padding: '6px 10px' }}>
                  {w.zoneName}: {w.condition} (Risk {w.riskScore}/100)
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
