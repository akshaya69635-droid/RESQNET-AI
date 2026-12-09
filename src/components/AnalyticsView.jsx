import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import { SUPPLY_TYPES } from '../data/hyderabadScenario.js';

const TOOLTIP_STYLE = {
  backgroundColor: '#0d1526',
  border: '1px solid rgba(6,182,212,0.35)',
  borderRadius: 6,
  color: '#f1f5f9',
  fontSize: 12,
};

const PIE_COLORS = ['#ef4444', '#f59e0b', '#3b82f6', '#10b981', '#06b6d4', '#a855f7'];

export default function AnalyticsView({ state }) {
  const priorityData = useMemo(
    () =>
      state.requests.map((r) => ({
        name: r.id,
        priority: r.priorityScore || 0,
        severity: r.severity,
      })),
    [state.requests]
  );

  const supplyAllocationData = useMemo(
    () =>
      SUPPLY_TYPES.map(({ key, label }) => {
        const required = state.requests.reduce(
          (s, r) => s + Number(r.requestedSupplies?.[key] || 0),
          0
        );
        const allocated = state.requests.reduce(
          (s, r) => s + Number(r.allocatedSupplies?.[key] || 0),
          0
        );
        const delivered = state.requests.reduce(
          (s, r) => s + Number(r.deliveredSupplies?.[key] || 0),
          0
        );
        return { name: label.split(' ')[0], required, allocated, delivered };
      }),
    [state.requests]
  );

  const warehouseStockData = useMemo(
    () =>
      state.warehouses.map((wh) => ({
        name: wh.id.replace('WH-HYD-', 'WH-'),
        food: wh.inventory.food,
        water: wh.inventory.water,
        medical: wh.inventory.medicine + wh.inventory.firstAid,
        rescue: wh.inventory.rescue,
      })),
    [state.warehouses]
  );

  const fleetUtilData = useMemo(
    () =>
      state.vehicles.map((v) => ({
        name: v.id,
        capacity: v.capacity,
        loaded: v.cargoUnits || 0,
      })),
    [state.vehicles]
  );

  const deliveryStatusData = useMemo(() => {
    const counts = {};
    state.requests.forEach((r) => {
      counts[r.status] = (counts[r.status] || 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [state.requests]);

  const routeRiskData = useMemo(() => {
    const routes = (state.computedRoutes || []).filter((r) => r.feasible && r.selectedRoute);
    if (routes.length === 0) {
      return state.weatherReports.map((w) => ({
        name: w.zoneId.replace('ZONE-', ''),
        risk: w.riskScore,
        rain: w.precipitationMm,
      }));
    }
    return routes.map((r) => ({
      name: r.requestId || r.pairId,
      risk: r.selectedRoute.avgRiskScore,
      distance: r.selectedRoute.distanceKm,
      eta: r.selectedRoute.etaMinutes,
    }));
  }, [state.computedRoutes, state.weatherReports]);

  return (
    <div>
      <section className="card" style={{ marginBottom: 14 }} aria-labelledby="analytics-overview-heading">
        <div className="card-header">
          <div>
            <h2 id="analytics-overview-heading" className="card-title">
              <BarChart3 size={16} style={{ color: 'var(--cyan)' }} aria-hidden="true" />
              Live Operational Analytics &amp; Supply Chain Telemetry
            </h2>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>
              All 6 charts update dynamically from live agent outputs, warehouse inventory, fleet assignments, and route calculations.
            </div>
          </div>
        </div>
      </section>

      <div className="grid-2">
        <section className="card" aria-label="Emergency Priority Distribution Chart">
          <div className="card-header">
            <h3 className="card-title">1. Emergency Priority Distribution</h3>
          </div>
          <div style={{ width: '100%', height: 240 }}>
            <ResponsiveContainer>
              <BarChart data={priorityData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="name" stroke="#cbd5e1" fontSize={12} />
                <YAxis domain={[0, 100]} stroke="#cbd5e1" fontSize={12} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="priority" name="Priority Score" fill="#06b6d4" radius={[4, 4, 0, 0]}>
                  {priorityData.map((entry) => (
                    <Cell
                      key={entry.name}
                      fill={
                        entry.severity === 'Critical'
                          ? '#ef4444'
                          : entry.severity === 'High'
                            ? '#f59e0b'
                            : '#3b82f6'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="card" aria-label="Supply Allocation Chart">
          <div className="card-header">
            <h3 className="card-title">2. Supply Allocation (Required vs Allocated vs Delivered)</h3>
          </div>
          <div style={{ width: '100%', height: 240 }}>
            <ResponsiveContainer>
              <BarChart data={supplyAllocationData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="name" stroke="#cbd5e1" fontSize={12} />
                <YAxis stroke="#cbd5e1" fontSize={12} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend />
                <Bar dataKey="required" name="Required" fill="#64748b" />
                <Bar dataKey="allocated" name="In-Transit / Allocated" fill="#3b82f6" />
                <Bar dataKey="delivered" name="Delivered" fill="#10b981" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="card" aria-label="Warehouse Remaining Stock Chart">
          <div className="card-header">
            <h3 className="card-title">3. Warehouse Remaining Stock</h3>
          </div>
          <div style={{ width: '100%', height: 240 }}>
            <ResponsiveContainer>
              <BarChart data={warehouseStockData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="name" stroke="#cbd5e1" fontSize={12} />
                <YAxis stroke="#cbd5e1" fontSize={12} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend />
                <Bar dataKey="food" name="Food" fill="#06b6d4" />
                <Bar dataKey="water" name="Water" fill="#3b82f6" />
                <Bar dataKey="medical" name="Med + FirstAid" fill="#10b981" />
                <Bar dataKey="rescue" name="Rescue" fill="#f59e0b" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="card" aria-label="Fleet Capacity vs Active Load Chart">
          <div className="card-header">
            <h3 className="card-title">4. Fleet Capacity vs Active Load</h3>
          </div>
          <div style={{ width: '100%', height: 240 }}>
            <ResponsiveContainer>
              <BarChart data={fleetUtilData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="name" stroke="#cbd5e1" fontSize={12} />
                <YAxis stroke="#cbd5e1" fontSize={12} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend />
                <Bar dataKey="capacity" name="Max Capacity" fill="#334155" />
                <Bar dataKey="loaded" name="Loaded Cargo" fill="#06b6d4" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="card" aria-label="Delivery and Request Status Chart">
          <div className="card-header">
            <h3 className="card-title">5. Delivery &amp; Request Status Breakdown</h3>
          </div>
          <div style={{ width: '100%', height: 240 }}>
            <ResponsiveContainer>
              <PieChart>
                <Pie
                  data={deliveryStatusData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={80}
                  label={({ name, value }) => `${name}: ${value}`}
                >
                  {deliveryStatusData.map((entry, idx) => (
                    <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={TOOLTIP_STYLE} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="card" aria-label="Route Risk Comparison Chart">
          <div className="card-header">
            <h3 className="card-title">6. Route Risk Comparison (Normalized Score / 100)</h3>
          </div>
          <div style={{ width: '100%', height: 240 }}>
            <ResponsiveContainer>
              <BarChart data={routeRiskData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="name" stroke="#cbd5e1" fontSize={12} />
                <YAxis domain={[0, 100]} stroke="#cbd5e1" fontSize={12} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend />
                <Bar dataKey="risk" name="Corridor Risk Score" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
    </div>
  );
}
