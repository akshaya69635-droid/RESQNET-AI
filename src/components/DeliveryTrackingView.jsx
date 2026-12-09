import React from 'react';
import { CheckCircle2, Navigation, PackageCheck } from 'lucide-react';
import StatusBadge from './StatusBadge.jsx';
import { formatNumber, formatTimestamp } from '../utils/geo.js';

export default function DeliveryTrackingView({ state }) {
  const activeDeliveries = state.vehicles.filter(
    (v) => v.status === 'en_route' || v.status === 'assigned' || v.status === 'blocked_hold'
  );
  const completedDeliveries = state.deliveries || [];

  return (
    <div>
      <section className="card" style={{ marginBottom: 14 }} aria-labelledby="active-deliveries-heading">
        <div className="card-header">
          <h2 id="active-deliveries-heading" className="card-title">
            <Navigation size={16} style={{ color: 'var(--cyan)' }} aria-hidden="true" />
            Active In-Transit Relief Shipments
          </h2>
          <span className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            {activeDeliveries.length} active convoys
          </span>
        </div>

        {activeDeliveries.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>
            No vehicles currently en route. Start simulation or trigger an emergency request to dispatch convoys.
          </div>
        ) : (
          <div className="grid-2">
            {activeDeliveries.map((veh) => {
              const pct = Math.round((veh.progress || 0) * 100);
              return (
                <div
                  key={veh.id}
                  style={{
                    padding: 13,
                    borderRadius: 8,
                    background: '#081020',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <span style={{ fontWeight: 700 }}>{veh.name}</span>{' '}
                      <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        ({veh.assignedRequestId})
                      </span>
                    </div>
                    <StatusBadge value={veh.status} />
                  </div>

                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 6 }}>
                    {veh.assignedWarehouseId} → <strong>{veh.assignedDestinationName}</strong>
                  </div>

                  <div style={{ marginTop: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 4 }}>
                      <span className="mono">Progress: {pct}%</span>
                      <span className="mono" style={{ color: 'var(--cyan)' }}>
                        ETA: {veh.etaMinutes} min · {veh.assignedRoute?.distanceKm || 0} km
                      </span>
                    </div>
                    <div
                      className="progress-track"
                      role="progressbar"
                      aria-label={`${veh.name} shipment progress`}
                      aria-valuenow={pct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div className="progress-fill" style={{ width: `${pct}%` }} />
                    </div>
                  </div>

                  {veh.assignedRoute?.roadNames?.length > 0 && (
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 8 }}>
                      Route: {veh.assignedRoute.roadNames.join(' → ')}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="card" aria-labelledby="completed-deliveries-heading">
        <div className="card-header">
          <h2 id="completed-deliveries-heading" className="card-title">
            <PackageCheck size={16} style={{ color: 'var(--green)' }} aria-hidden="true" />
            Completed Delivery Confirmations
          </h2>
          <span className="mono" style={{ fontSize: 12, color: 'var(--green)' }}>
            {completedDeliveries.length} delivered
          </span>
        </div>

        {completedDeliveries.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>
            No completed deliveries recorded yet. Run simulation ticks to complete active shipments.
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Delivery ID</th>
                  <th>Vehicle</th>
                  <th>Request</th>
                  <th>Origin Depot</th>
                  <th>Destination</th>
                  <th>Cargo Units</th>
                  <th>Distance</th>
                  <th>Completed At</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {completedDeliveries.map((del) => (
                  <tr key={del.id}>
                    <td className="mono" style={{ fontSize: 11.5 }}>{del.id}</td>
                    <td className="mono">{del.vehicleName}</td>
                    <td className="mono">{del.requestId}</td>
                    <td className="mono">{del.warehouseId}</td>
                    <td>{del.destinationName}</td>
                    <td className="mono">{formatNumber(del.cargoUnits)}</td>
                    <td className="mono">{del.distanceKm} km</td>
                    <td className="mono" style={{ fontSize: 11.5 }}>{formatTimestamp(del.completedAt)}</td>
                    <td>
                      <span className="badge badge-success">
                        <CheckCircle2 size={11} aria-hidden="true" /> Delivered
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
