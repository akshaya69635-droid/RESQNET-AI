import React from 'react';
import { ClipboardList } from 'lucide-react';
import StatusBadge from './StatusBadge.jsx';
import { formatNumber, formatTimestamp } from '../utils/geo.js';
import { sumSupplyObject } from '../agents/demandAssessmentAgent.js';

export default function EmergencyRequestsView({ state }) {
  return (
    <section className="card" aria-labelledby="emergency-requests-heading">
      <div className="card-header">
        <div>
          <h2 id="emergency-requests-heading" className="card-title">
            <ClipboardList size={16} style={{ color: 'var(--cyan)' }} aria-hidden="true" />
            Emergency Relief Requests Lifecycle
          </h2>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>
            Real-time tracking of requested, allocated, delivered, and unfulfilled supply quantities across all Hyderabad sectors.
          </div>
        </div>
      </div>

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Request ID</th>
              <th>Location</th>
              <th>Severity</th>
              <th>Priority</th>
              <th>Requested Units</th>
              <th>Allocated Units</th>
              <th>Delivered Units</th>
              <th>Unfulfilled</th>
              <th>Assigned Hub / Vehicle</th>
              <th>Status</th>
              <th>Logged</th>
            </tr>
          </thead>
          <tbody>
            {state.requests.map((req) => {
              const reqTotal = sumSupplyObject(req.requestedSupplies);
              const allocTotal = sumSupplyObject(req.allocatedSupplies);
              const delivTotal = sumSupplyObject(req.deliveredSupplies);
              const unfulfilled = Math.max(0, reqTotal - allocTotal - delivTotal);

              return (
                <tr key={req.id}>
                  <td className="mono">{req.id}</td>
                  <td>{req.locationName}</td>
                  <td>
                    <StatusBadge value={req.severity} />
                  </td>
                  <td className="mono" style={{ fontWeight: 700, color: 'var(--cyan)' }}>
                    {req.priorityScore}/100
                  </td>
                  <td className="mono">{formatNumber(reqTotal)}</td>
                  <td className="mono" style={{ color: '#93c5fd' }}>
                    {formatNumber(allocTotal)}
                  </td>
                  <td className="mono" style={{ color: 'var(--green)' }}>
                    {formatNumber(delivTotal)}
                  </td>
                  <td className="mono" style={{ color: unfulfilled > 0 ? 'var(--red)' : 'var(--text-muted)' }}>
                    {formatNumber(unfulfilled)}
                  </td>
                  <td className="mono" style={{ fontSize: 11.5 }}>
                    {req.assignedWarehouseId || '-'} / {req.assignedVehicleId || '-'}
                  </td>
                  <td>
                    <StatusBadge value={req.status} />
                  </td>
                  <td className="mono" style={{ fontSize: 11.5 }}>
                    {formatTimestamp(req.createdAt)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
