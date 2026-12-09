import React, { useState } from 'react';
import { ArrowRight, Bot, CheckCircle2, Play, XCircle, AlertTriangle } from 'lucide-react';
import StatusBadge from './StatusBadge.jsx';
import { formatTimestamp } from '../utils/geo.js';

const AGENT_DEFINITIONS = [
  {
    id: 'AGENT-01',
    name: 'Disaster Monitoring Agent',
    module: 'src/agents/disasterMonitoringAgent.js',
    defaultTask: 'Detect disasters, classify severity, estimate affected population',
  },
  {
    id: 'AGENT-02',
    name: 'Demand Assessment Agent',
    module: 'src/agents/demandAssessmentAgent.js',
    defaultTask: 'Calculate supply demand, priority scores, and rank urgent locations',
  },
  {
    id: 'AGENT-03',
    name: 'Inventory Management Agent',
    module: 'src/agents/inventoryManagementAgent.js',
    defaultTask: 'Allocate warehouse stock by distance and priority without negative stock',
  },
  {
    id: 'AGENT-04',
    name: 'Weather & Risk Analysis Agent',
    module: 'src/agents/weatherRiskAgent.js',
    defaultTask: 'Analyze Open-Meteo / weather telemetry and flag dangerous corridors',
  },
  {
    id: 'AGENT-05',
    name: 'Route Optimization Agent',
    module: 'src/agents/routeOptimizationAgent.js',
    defaultTask: 'Calculate safest feasible routes via weighted Dijkstra avoiding blockages',
  },
  {
    id: 'AGENT-06',
    name: 'Fleet Coordination Agent',
    module: 'src/agents/fleetCoordinationAgent.js',
    defaultTask: 'Assign capacity-verified vehicles and dynamically reroute active fleet',
  },
  {
    id: 'AGENT-07',
    name: 'Swarm Orchestrator Agent',
    module: 'src/agents/swarmOrchestratorAgent.js',
    defaultTask: 'Coordinate all 6 agents, exchange payloads, and compile Response Plan',
  },
];

export default function MultiAgentView({ state, onRunSwarm, isOrchestrating }) {
  const [expandedAgentId, setExpandedAgentId] = useState('AGENT-07');

  const snapshots = state.agentSnapshots || {};
  const messages = state.agentMessages || [];

  return (
    <div>
      <section className="card" style={{ marginBottom: 14 }} aria-labelledby="swarm-agents-heading">
        <div className="card-header">
          <div>
            <h2 id="swarm-agents-heading" className="card-title">
              <Bot size={16} style={{ color: 'var(--cyan)' }} aria-hidden="true" />
              Autonomous 7-Agent Logistics Swarm
            </h2>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>
              Pipeline: Disaster Detection → Demand Assessment → Inventory Allocation → Weather Risk → Dijkstra Routing → Fleet Coordination → Orchestrator Plan
            </div>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={onRunSwarm}
            disabled={isOrchestrating}
          >
            <Play size={13} aria-hidden="true" />
            Execute Full Swarm Cycle
          </button>
        </div>

        <div className="grid-2">
          {AGENT_DEFINITIONS.map((def) => {
            const snap = snapshots[def.id];
            const status = snap?.status || 'idle';
            const isExpanded = expandedAgentId === def.id;

            return (
              <div
                key={def.id}
                style={{
                  background: '#081020',
                  border: `1px solid ${
                    status === 'error'
                      ? 'rgba(239,68,68,0.45)'
                      : status === 'success'
                        ? 'rgba(6,182,212,0.3)'
                        : 'var(--border-subtle)'
                  }`,
                  borderRadius: 9,
                  padding: 13,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                      <span className="mono" style={{ fontSize: 11, color: 'var(--cyan)' }}>
                        {def.id}
                      </span>
                      <span style={{ fontWeight: 700, fontSize: 13.5 }}>{def.name}</span>
                    </div>
                    <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 2 }}>
                      {def.module}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {status === 'success' && <CheckCircle2 size={14} style={{ color: 'var(--green)' }} aria-hidden="true" />}
                    {status === 'warning' && <AlertTriangle size={14} style={{ color: 'var(--orange)' }} aria-hidden="true" />}
                    {status === 'error' && <XCircle size={14} style={{ color: 'var(--red)' }} aria-hidden="true" />}
                    <StatusBadge value={status} />
                  </div>
                </div>

                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 8 }}>
                  <strong>Task:</strong> {snap?.task || def.defaultTask}
                </div>

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginTop: 8,
                    fontSize: 11.5,
                    color: 'var(--text-muted)',
                  }}
                >
                  <span className="mono">
                    Last Run: {snap ? `${formatTimestamp(snap.timestamp)} (${snap.durationMs}ms)` : 'Not yet run'}
                  </span>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '3px 8px', fontSize: 11 }}
                    aria-expanded={isExpanded}
                    onClick={() => setExpandedAgentId(isExpanded ? null : def.id)}
                  >
                    {isExpanded ? 'Hide Output' : 'Inspect Output'}
                  </button>
                </div>

                {snap?.error && (
                  <div role="alert" style={{ marginTop: 8, fontSize: 12, color: '#fecaca' }}>
                    Error: {snap.error}
                  </div>
                )}

                {snap?.metrics && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                    {Object.entries(snap.metrics).map(([k, v]) => (
                      <span key={k} className="badge badge-muted mono">
                        {k}: {String(v)}
                      </span>
                    ))}
                  </div>
                )}

                {isExpanded && snap && (
                  <pre
                    className="mono"
                    style={{
                      marginTop: 10,
                      padding: 9,
                      background: '#050a14',
                      borderRadius: 6,
                      fontSize: 11,
                      color: '#cbd5e1',
                      maxHeight: 190,
                      overflow: 'auto',
                    }}
                  >
                    {JSON.stringify(
                      {
                        inputSummary: snap.inputSummary,
                        metrics: snap.metrics,
                        latestMessage: snap.messages?.[0] || null,
                      },
                      null,
                      2
                    )}
                  </pre>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="card" aria-labelledby="agent-bus-heading">
        <div className="card-header">
          <h2 id="agent-bus-heading" className="card-title">Live Inter-Agent Communication Bus</h2>
          <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
            {messages.length} structured messages exchanged
          </span>
        </div>
        {messages.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>
            Execute the swarm to observe structured agent-to-agent payloads.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 320, overflowY: 'auto' }}>
            {messages.map((msg) => (
              <div
                key={msg.id}
                style={{
                  padding: '9px 12px',
                  background: '#081020',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 7,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12.5, fontWeight: 600 }}>
                    <span style={{ color: 'var(--cyan)' }}>{msg.fromAgent}</span>
                    <ArrowRight size={13} style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
                    <span style={{ color: '#93c5fd' }}>{msg.toAgent}</span>
                    <span className="badge badge-muted mono">{msg.type}</span>
                  </div>
                  <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {formatTimestamp(msg.timestamp)}
                  </span>
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--text-primary)', marginTop: 4 }}>{msg.summary}</div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
