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
      if (!Number.isFinite(val) || val < 0) {
        setErrorMsg(`${label} quantity must be a valid non-negative number.`);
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
            <div key={wh.id} className="card">
              <div className="card-header">
                <div>
                  <h3 className="card-title">
                    <Warehouse size={15} style={{ color: 'var(--cyan)' }} />
                    {wh.name}
                  </h3>
                  <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>
                    {wh.id} · {wh.location}
                  </div>
                </div>
                {!isEditing ? (
                  <button type="button" className="btn" onClick={() => startEdit(wh)}>
                    <PackagePlus size={13} />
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
                <div style={{ color: '#fca5a5', fontSize: 12, marginBottom: 8 }}>{errorMsg}</div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {SUPPLY_TYPES.map(({ key, label, unit }) => (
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
                    <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>{label}</span>
                    {isEditing ? (
                      <input
                        type="number"
                        min="0"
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
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Supply Allocation Ledger</h3>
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
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Alternative Warehouse &amp; Shortage Advisories</h3>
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
        </div>
      </div>
    </div>
  );
}
