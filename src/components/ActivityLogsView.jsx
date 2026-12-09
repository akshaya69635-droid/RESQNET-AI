import React, { useState } from 'react';
import { Activity } from 'lucide-react';
import StatusBadge from './StatusBadge.jsx';
import { formatTimestamp } from '../utils/geo.js';

export default function ActivityLogsView({ state }) {
  const [filterCategory, setFilterCategory] = useState('all');

  const logs = (state.activityLogs || []).filter(
    (l) => filterCategory === 'all' || l.category === filterCategory
  );

  const categories = ['all', 'orchestrator', 'agent', 'delivery', 'event', 'system', 'error'];

  return (
    <section className="card" aria-labelledby="activity-logs-heading">
      <div className="card-header">
        <div>
          <h2 id="activity-logs-heading" className="card-title">
            <Activity size={16} style={{ color: 'var(--cyan)' }} aria-hidden="true" />
            System &amp; Autonomous Agent Audit Logs
          </h2>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>
            Real-time chronological record of agent executions, dynamic rerouting events, weather updates, and deliveries.
          </div>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }} role="group" aria-label="Log Category Filter">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`btn ${filterCategory === cat ? 'btn-primary' : ''}`}
              style={{ padding: '4px 9px', fontSize: 11.5, textTransform: 'capitalize' }}
              aria-pressed={filterCategory === cat}
              onClick={() => setFilterCategory(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Time</th>
              <th>Category</th>
              <th>Source / Agent</th>
              <th>Status</th>
              <th>Event Details</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((log) => (
              <tr key={log.id}>
                <td className="mono" style={{ fontSize: 11.5, whiteSpace: 'nowrap' }}>
                  {formatTimestamp(log.timestamp)}
                </td>
                <td>
                  <span className="badge badge-muted mono">{log.category}</span>
                </td>
                <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{log.agentName}</td>
                <td>
                  <StatusBadge value={log.status} />
                </td>
                <td style={{ fontSize: 12.5 }}>{log.message}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
