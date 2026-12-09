import React from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  Package,
  Truck,
  Users,
  Warehouse,
} from 'lucide-react';
import DisasterMapView from './DisasterMapView.jsx';
import StatusBadge from './StatusBadge.jsx';
import { formatNumber, formatTimestamp } from '../utils/geo.js';

export default function DashboardView({ state, metrics, onNavigate }) {
  const kpis = [
    { label: 'Active Disasters', value: metrics.activeDisasters, color: 'var(--red)', icon: AlertTriangle },
    { label: 'Affected Population', value: formatNumber(metrics.affectedPopulation), color: 'var(--orange)', icon: Users },
    { label: 'Emergency Requests', value: metrics.emergencyRequests, color: 'var(--cyan)', icon: Activity },
    { label: 'Critical Emergencies', value: metrics.criticalEmergencies, color: 'var(--red)', icon: AlertTriangle },
    { label: 'Available Warehouses', value: metrics.availableWarehouses, color: 'var(--cyan)', icon: Warehouse },
    { label: 'Active Vehicles', value: `${metrics.activeVehicles} / ${state.vehicles.length}`, color: 'var(--blue)', icon: Truck },
    { label: 'Supplies Required', value: formatNumber(metrics.suppliesRequired), color: 'var(--text-primary)', icon: Package },
    { label: 'Supplies Allocated', value: formatNumber(metrics.suppliesAllocated), color: 'var(--cyan)', icon: Package },
    { label: 'Successful Deliveries', value: metrics.successfulDeliveries, color: 'var(--green)', icon: CheckCircle2 },
    { label: 'Pending Deliveries', value: metrics.pendingDeliveries, color: 'var(--orange)', icon: Truck },
    { label: 'Unfulfilled Demand', value: formatNumber(metrics.unfulfilledDemand), color: metrics.unfulfilledDemand > 0 ? 'var(--red)' : 'var(--green)', icon: AlertTriangle },
  ];

  const agentsList = Object.values(state.agentSnapshots || {});

  return (
    <div>
      <section className="kpi-grid" aria-label="Operational Key Performance Indicators">
        {kpis.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className="kpi-card">
              <div className="kpi-label">
                <span>{item.label}</span>
                <Icon size={13} style={{ color: item.color }} aria-hidden="true" />
              </div>
              <div className="kpi-value mono" style={{ color: item.color }}>
                {item.value}
              </div>
            </div>
          );
        })}
      </section>

      <div className="grid-2" style={{ marginBottom: 14 }}>
        <section className="card" aria-labelledby="dash-map-heading">
          <div className="card-header">
            <h2 id="dash-map-heading" className="card-title">Live Tactical Map Preview</h2>
            <button type="button" className="btn btn-primary" onClick={() => onNavigate('map')}>
              Full Map View
            </button>
          </div>
          <DisasterMapView state={state} compact />
        </section>

        <section className="card" aria-labelledby="dash-swarm-heading">
          <div className="card-header">
            <h2 id="dash-swarm-heading" className="card-title">
              <Bot size={16} style={{ color: 'var(--cyan)' }} aria-hidden="true" />
              7-Agent Autonomous Swarm Status
            </h2>
            <button type="button" className="btn" onClick={() => onNavigate('agents')}>
              Inspect Swarm
            </button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {agentsList.length === 0 ? (
              <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>
                Click <strong>Start Simulation</strong> or <strong>Recalculate Routes</strong> to trigger the 7-agent orchestrator.
              </div>
            ) : (
              agentsList.map((ag) => (
                <div
                  key={ag.agentId}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 10px',
                    borderRadius: 7,
                    background: '#081020',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 12.5 }}>{ag.agentName}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                      {ag.messages?.[0]?.summary || ag.task}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0, marginLeft: 8 }}>
                    <StatusBadge value={ag.status} />
                    <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 3 }}>
                      {formatTimestamp(ag.timestamp)}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      <div className="grid-2">
        <section className="card" aria-labelledby="dash-priority-heading">
          <div className="card-header">
            <h2 id="dash-priority-heading" className="card-title">Priority Emergency Queue</h2>
            <button type="button" className="btn" onClick={() => onNavigate('demand')}>
              Priority Breakdown
            </button>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Shelter / Zone</th>
                  <th>Severity</th>
                  <th>Score</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {state.requests.slice(0, 6).map((r) => (
                  <tr key={r.id}>
                    <td className="mono">{r.id}</td>
                    <td>{r.locationName}</td>
                    <td>
                      <StatusBadge value={r.severity} />
                    </td>
                    <td className="mono">{r.priorityScore}/100</td>
                    <td>
                      <StatusBadge value={r.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card" aria-labelledby="dash-activity-heading">
          <div className="card-header">
            <h2 id="dash-activity-heading" className="card-title">Recent Swarm Activity Feed</h2>
            <button type="button" className="btn" onClick={() => onNavigate('logs')}>
              All Logs
            </button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7, maxHeight: 240, overflowY: 'auto' }}>
            {(state.activityLogs || []).slice(0, 8).map((log) => (
              <div
                key={log.id}
                style={{
                  fontSize: 12,
                  padding: '7px 9px',
                  borderRadius: 6,
                  background: '#081020',
                  borderLeft: `3px solid ${
                    log.status === 'error'
                      ? 'var(--red)'
                      : log.status === 'warning'
                        ? 'var(--orange)'
                        : 'var(--cyan)'
                  }`,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: 11 }}>
                  <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>{log.agentName}</span>
                  <span className="mono">{formatTimestamp(log.timestamp)}</span>
                </div>
                <div style={{ marginTop: 2 }}>{log.message}</div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
