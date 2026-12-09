import React, { useState } from 'react';
import { Truck } from 'lucide-react';
import StatusBadge from './StatusBadge.jsx';
import { formatNumber } from '../utils/geo.js';

export default function FleetCoordinationView({ state, onManualAssignVehicle }) {
  const [selectedVehicleId, setSelectedVehicleId] = useState(
    state.vehicles.find((v) => v.status === 'available')?.id || state.vehicles[0]?.id || ''
  );
  const [selectedRequestId, setSelectedRequestId] = useState(
    state.requests.find((r) => r.status === 'pending' || r.status === 'partial')?.id ||
      state.requests[0]?.id ||
      ''
  );
  const [assignError, setAssignError] = useState('');

  const handleManualAssign = (e) => {
    e.preventDefault();
    const res = onManualAssignVehicle(selectedVehicleId, selectedRequestId);
    if (res && !res.ok) {
      setAssignError(res.error);
    } else {
      setAssignError('');
    }
  };

  return (
    <div>
      <div className="card" style={{ marginBottom: 14 }}>
        <div className="card-header">
          <div>
            <h3 className="card-title">
              <Truck size={16} style={{ color: 'var(--blue)' }} />
              Autonomous Fleet &amp; Vehicle Coordination
            </h3>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>
              Enforces zero double-assignments, strict capacity boundaries, and dynamic rerouting on corridor closures.
            </div>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Vehicle ID</th>
                <th>Unit &amp; Type</th>
                <th>Current Sector</th>
                <th>Capacity</th>
                <th>Load</th>
                <th>Status</th>
                <th>Assigned Destination</th>
                <th>Progress</th>
                <th>ETA</th>
              </tr>
            </thead>
            <tbody>
              {state.vehicles.map((v) => {
                const loadPct = v.capacity > 0 ? Math.min(100, Math.round(((v.cargoUnits || 0) / v.capacity) * 100)) : 0;
                return (
                  <tr key={v.id}>
                    <td className="mono">{v.id}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{v.name}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{v.type}</div>
                    </td>
                    <td className="mono" style={{ fontSize: 11.5 }}>
                      {v.currentNodeId}
                    </td>
                    <td className="mono">{formatNumber(v.capacity)}</td>
                    <td className="mono">
                      {formatNumber(v.cargoUnits || 0)} ({loadPct}%)
                    </td>
                    <td>
                      <StatusBadge value={v.status} />
                    </td>
                    <td>{v.assignedDestinationName || 'Standby'}</td>
                    <td style={{ minWidth: 110 }}>
                      <div className="progress-track">
                        <div className="progress-fill" style={{ width: `${Math.round((v.progress || 0) * 100)}%` }} />
                      </div>
                    </td>
                    <td className="mono">{v.etaMinutes > 0 ? `${v.etaMinutes} min` : '-'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">Manual Vehicle Override Dispatch (Capacity &amp; Conflict Validated)</h3>
        </div>
        <form onSubmit={handleManualAssign}>
          <div className="form-grid">
            <div>
              <label className="field-label">Select Vehicle</label>
              <select
                className="select"
                style={{ width: '100%' }}
                value={selectedVehicleId}
                onChange={(e) => setSelectedVehicleId(e.target.value)}
              >
                {state.vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.status} · Cap {formatNumber(v.capacity)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label">Target Emergency Request</label>
              <select
                className="select"
                style={{ width: '100%' }}
                value={selectedRequestId}
                onChange={(e) => setSelectedRequestId(e.target.value)}
              >
                {state.requests.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.id} — {r.locationName} ({r.status})
                  </option>
                ))}
              </select>
            </div>
          </div>
          {assignError && <div style={{ color: '#fca5a5', fontSize: 12, marginTop: 8 }}>{assignError}</div>}
          <div style={{ marginTop: 12 }}>
            <button type="submit" className="btn btn-primary">
              Dispatch Selected Vehicle
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
