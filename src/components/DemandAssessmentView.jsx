import React, { useState } from 'react';
import { AlertTriangle, PlusCircle } from 'lucide-react';
import StatusBadge from './StatusBadge.jsx';
import { formatNumber } from '../utils/geo.js';
import { calculateSupplyNeedsFromPopulation } from '../agents/demandAssessmentAgent.js';

export default function DemandAssessmentView({ state, onAddEmergencyRequest }) {
  const [selectedNodeId, setSelectedNodeId] = useState(state.roadNodes[5]?.id || 'NODE-TOLICHOWKI');
  const [locationName, setLocationName] = useState('');
  const [population, setPopulation] = useState('2500');
  const [severity, setSeverity] = useState('High');
  const [urgency, setUrgency] = useState('0.85');
  const [formError, setFormError] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    const popNum = Number(population);
    const urgNum = Number(urgency);
    if (!locationName.trim()) {
      setFormError('Location / shelter name is required.');
      return;
    }
    if (!Number.isFinite(popNum) || popNum <= 0 || popNum > 500000) {
      setFormError('Affected population must be between 1 and 500,000.');
      return;
    }
    if (!Number.isFinite(urgNum) || urgNum < 0 || urgNum > 1) {
      setFormError('Urgency must be between 0.0 and 1.0.');
      return;
    }
    setFormError('');
    const node = state.roadNodes.find((n) => n.id === selectedNodeId) || state.roadNodes[0];
    const requestedSupplies = calculateSupplyNeedsFromPopulation(popNum, severity);
    onAddEmergencyRequest({
      locationName: locationName.trim(),
      nodeId: node.id,
      lat: node.lat,
      lng: node.lng,
      affectedPopulation: Math.round(popNum),
      severity,
      urgency: urgNum,
      requestedSupplies,
    });
    setLocationName('');
  };

  return (
    <div>
      <div className="card" style={{ marginBottom: 14 }}>
        <div className="card-header">
          <div>
            <h3 className="card-title">
              <AlertTriangle size={16} style={{ color: 'var(--orange)' }} />
              Transparent Priority Scoring &amp; Supply Demand Ranking
            </h3>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>
              Weighted Formula: Severity (35%) + Affected Population (25%) + Urgency Factor (20%) + Supply Deficit Ratio (20%) = Score / 100
            </div>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Rank</th>
                <th>Request</th>
                <th>Location</th>
                <th>Affected Pop</th>
                <th>Severity</th>
                <th>Score Breakdown (Sev / Pop / Urg / Def)</th>
                <th>Priority</th>
                <th>Food</th>
                <th>Water (L)</th>
                <th>Med</th>
                <th>Rescue</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {state.requests.map((r, idx) => {
                const bd = r.priorityBreakdown || {};
                return (
                  <tr key={r.id}>
                    <td className="mono">#{idx + 1}</td>
                    <td className="mono">{r.id}</td>
                    <td>{r.locationName}</td>
                    <td className="mono">{formatNumber(r.affectedPopulation)}</td>
                    <td>
                      <StatusBadge value={r.severity} />
                    </td>
                    <td className="mono" style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                      {bd.severityPoints ?? '-'} / {bd.populationPoints ?? '-'} / {bd.urgencyPoints ?? '-'} / {bd.shortagePoints ?? '-'}
                    </td>
                    <td className="mono" style={{ fontWeight: 700, color: 'var(--cyan)' }}>
                      {r.priorityScore}
                    </td>
                    <td className="mono">{formatNumber(r.requestedSupplies?.food)}</td>
                    <td className="mono">{formatNumber(r.requestedSupplies?.water)}</td>
                    <td className="mono">{formatNumber(r.requestedSupplies?.medicine)}</td>
                    <td className="mono">{formatNumber(r.requestedSupplies?.rescue)}</td>
                    <td>
                      <StatusBadge value={r.status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">
            <PlusCircle size={16} style={{ color: 'var(--cyan)' }} />
            Trigger Custom Emergency Request (Auto-Assessed by Swarm)
          </h3>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            <div>
              <label className="field-label">Location / Relief Camp Name</label>
              <input
                className="input"
                style={{ width: '100%' }}
                placeholder="e.g., Kukatpally Relief Camp"
                value={locationName}
                onChange={(e) => setLocationName(e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Road Graph Sector</label>
              <select
                className="select"
                style={{ width: '100%' }}
                value={selectedNodeId}
                onChange={(e) => setSelectedNodeId(e.target.value)}
              >
                {state.roadNodes
                  .filter((n) => n.kind !== 'warehouse')
                  .map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.name} ({n.kind})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="field-label">Affected Population</label>
              <input
                type="number"
                className="input"
                style={{ width: '100%' }}
                min="1"
                max="500000"
                value={population}
                onChange={(e) => setPopulation(e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Severity</label>
              <select
                className="select"
                style={{ width: '100%' }}
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
              >
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>
            <div>
              <label className="field-label">Urgency (0.0 – 1.0)</label>
              <input
                type="number"
                step="0.05"
                min="0"
                max="1"
                className="input"
                style={{ width: '100%' }}
                value={urgency}
                onChange={(e) => setUrgency(e.target.value)}
              />
            </div>
          </div>

          {formError && (
            <div style={{ color: '#fca5a5', fontSize: 12, marginTop: 8 }}>{formError}</div>
          )}

          <div style={{ marginTop: 12 }}>
            <button type="submit" className="btn btn-primary">
              <PlusCircle size={13} />
              Dispatch Emergency &amp; Run Swarm Allocation
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
