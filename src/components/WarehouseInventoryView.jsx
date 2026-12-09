import React, { useState } from 'react';
import { PackagePlus, Warehouse } from 'lucide-react';
import { SUPPLY_TYPES } from '../data/hyderabadScenario.js';
import { formatNumber, formatTimestamp } from '../utils/geo.js';
import StatusBadge from './StatusBadge.jsx';

export default function WarehouseInventoryView({ state, onUpdateInventory }) {
  const [editingWhId, setEditingWhId] = useState(null);
  const [draftInv, setDraftInv] = useState({});
  const [errorMsg, setErrorMsg] = useState('');

  const startEdit = (wh) => {
    setEditingWhId(wh.id);
    setDraftInv({ ...wh.inventory });
    setErrorMsg('');
  };

  const handleSave = (whId) => {
    const validated = {};
    for (const { key, label } of SUPPLY_TYPES) {
      const val = Number(draftInv[key]);
      if (!Number.isFinite(val) || val < 0 || val > 10000000) {
        setErrorMsg(`${label} quantity must be between 0 and 10,000,000.`);
        return;
      }
      validated[key] = Math.floor(val);
    }
    setErrorMsg('');
    onUpdateInventory(whId, validated);
    setEditingWhId(null);
  };

  return (
    <div>
      <div className="grid-3" style={{ marginBottom: 14 }}>
        {state.warehouses.map((wh) => {
          const isEditing = editingWhId === wh.id;
          return (
            <section key={wh.id} className="card" aria-label={`Warehouse ${wh.name}`}>
              <div className="card-header">
                <div>
                  <h2 className="card-title">
                    <Warehouse size={15} style={{ color: 'var(--cyan)' }} aria-hidden="true" />
                    {wh.name}
                  </h2>
                  <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>
                    {wh.id} · {wh.location}
                  </div>
                </div>
                {!isEditing ? (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => startEdit(wh)}
                    aria-label={`Update stock for ${wh.name}`}
                  >
                    <PackagePlus size={13} aria-hidden="true" />
                    Update Stock
                  </button>
                ) : (
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" className="btn btn-success" onClick={() => handleSave(wh.id)}>
                      Save
                    </button>
                    <button type="button" className="btn" onClick={() => setEditingWhId(null)}>
                      Cancel
                    </button>
                  </div>
                )}
              </div>

              {isEditing && errorMsg && (
                <div role="alert" style={{ color: '#fecaca', fontSize: 12, marginBottom: 8 }}>
                  {errorMsg}
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {SUPPLY_TYPES.map(({ key, label, unit }) => {
                  const inputId = `wh-${wh.id}-${key}`;
                  return (
                    <div
                      key={key}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '6px 9px',
                        background: '#081020',
                        borderRadius: 6,
                      }}
                    >
                      <label htmlFor={isEditing ? inputId : undefined} style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                        {label}
                      </label>
                      {isEditing ? (
                        <input
                          id={inputId}
                          type="number"
                          min="0"
                          max="10000000"
                          aria-label={`${wh.name} ${label}`}
                          className="input mono"
                          style={{ width: 110, padding: '4px 8px', textAlign: 'right' }}
                          value={draftInv[key] ?? 0}
                          onChange={(e) =>
                            setDraftInv((prev) => ({ ...prev, [key]: e.target.value }))
                          }
                        />
                      ) : (
                        <span className="mono" style={{ fontWeight: 600 }}>
                          {formatNumber(wh.inventory[key])} <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{unit}</span>
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      <div className="grid-2">
        <section className="card" aria-labelledby="allocation-ledger-heading">
          <div className="card-header">
            <h2 id="allocation-ledger-heading" className="card-title">Supply Allocation Ledger</h2>
            <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
              {(state.allocations || []).length} batches
            </span>
          </div>
          {(state.allocations || []).length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>
              No allocations executed yet. Start simulation or run the swarm to allocate warehouse stock.
            </div>
          ) : (
            <div className="table-wrap" style={{ maxHeight: 280, overflowY: 'auto' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Request</th>
                    <th>Warehouse</th>
                    <th>Destination</th>
                    <th>Units</th>
                    <th>Time</th>
                  </tr>
                </thead>
                <tbody>
                  {state.allocations.slice(0, 15).map((al) => (
                    <tr key={al.id}>
                      <td className="mono">{al.requestId}</td>
                      <td className="mono">{al.warehouseId}</td>
                      <td>{al.locationName}</td>
                      <td className="mono" style={{ color: 'var(--cyan)' }}>
                        {formatNumber(al.totalUnits)}
                      </td>
                      <td className="mono" style={{ fontSize: 11.5 }}>
                        {formatTimestamp(al.timestamp)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card" aria-labelledby="shortage-advisories-heading">
          <div className="card-header">
            <h2 id="shortage-advisories-heading" className="card-title">
              Alternative Warehouse &amp; Shortage Advisories
            </h2>
          </div>
          {(state.alternativeRecommendations || []).length === 0 ? (
            <div style={{ color: 'var(--green)', fontSize: 13 }}>
              All active requests are covered by primary warehouse stock without unfulfilled shortages.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {state.alternativeRecommendations.map((rec, i) => (
                <div
                  key={`${rec.requestId}-${i}`}
                  style={{
                    padding: '9px 11px',
                    background: '#081020',
                    borderRadius: 7,
                    borderLeft: '3px solid var(--orange)',
                    fontSize: 12.5,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                    <span className="mono" style={{ fontWeight: 700 }}>
                      {rec.requestId} → {rec.alternativeWarehouseName}
                    </span>
                    <StatusBadge value="warning" label={`${rec.distanceKm} km`} />
                  </div>
                  <div style={{ color: 'var(--text-secondary)' }}>{rec.reason}</div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
