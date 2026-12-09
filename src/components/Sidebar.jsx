import React from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bot,
  CloudRain,
  ClipboardList,
  LayoutDashboard,
  Map as MapIcon,
  Navigation,
  PackageCheck,
  Radio,
  Truck,
  Warehouse,
} from 'lucide-react';

export const NAV_MODULES = [
  { id: 'dashboard', label: 'Command Centre', icon: LayoutDashboard, group: 'Operations' },
  { id: 'map', label: 'Live Disaster Map', icon: MapIcon, group: 'Operations' },
  { id: 'agents', label: 'Multi-Agent AI Swarm', icon: Bot, group: 'Intelligence' },
  { id: 'demand', label: 'Demand Assessment', icon: AlertTriangle, group: 'Intelligence' },
  { id: 'weather', label: 'Weather & Risk', icon: CloudRain, group: 'Intelligence' },
  { id: 'routes', label: 'Route Optimization', icon: Navigation, group: 'Logistics' },
  { id: 'warehouses', label: 'Warehouses & Stock', icon: Warehouse, group: 'Logistics' },
  { id: 'fleet', label: 'Fleet Coordination', icon: Truck, group: 'Logistics' },
  { id: 'requests', label: 'Emergency Requests', icon: ClipboardList, group: 'Operations' },
  { id: 'deliveries', label: 'Delivery Tracking', icon: PackageCheck, group: 'Logistics' },
  { id: 'analytics', label: 'Analytics & Reports', icon: BarChart3, group: 'Telemetry' },
  { id: 'logs', label: 'Activity Logs', icon: Activity, group: 'Telemetry' },
];

export default function Sidebar({ activeTab, onSelectTab, metrics }) {
  const groups = ['Operations', 'Intelligence', 'Logistics', 'Telemetry'];

  const getBadge = (id) => {
    if (id === 'requests' && metrics.pendingDeliveries > 0) {
      return { text: metrics.pendingDeliveries, critical: metrics.criticalEmergencies > 0 };
    }
    if (id === 'fleet' && metrics.activeVehicles > 0) {
      return { text: `${metrics.activeVehicles} active`, critical: false };
    }
    if (id === 'deliveries' && metrics.successfulDeliveries > 0) {
      return { text: metrics.successfulDeliveries, critical: false };
    }
    return null;
  };

  return (
    <aside className="sidebar" aria-label="Application Sidebar">
      <div className="sidebar-brand">
        <div className="brand-mark" aria-hidden="true">
          <Radio size={18} />
        </div>
        <div>
          <div style={{ fontWeight: 700, fontSize: 15, letterSpacing: '0.02em' }}>
            RESQNET <span style={{ color: 'var(--cyan)' }}>AI</span>
          </div>
          <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
            Autonomous Logistics Swarm
          </div>
        </div>
      </div>

      <nav className="sidebar-nav" aria-label="Primary Modules">
        {groups.map((group) => (
          <div key={group}>
            <div className="nav-section-label">{group}</div>
            {NAV_MODULES.filter((m) => m.group === group).map((mod) => {
              const Icon = mod.icon;
              const badge = getBadge(mod.id);
              const isActive = activeTab === mod.id;
              return (
                <button
                  key={mod.id}
                  type="button"
                  className={`nav-btn ${isActive ? 'active' : ''}`}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => onSelectTab(mod.id)}
                >
                  <span className="nav-btn-left">
                    <Icon size={15} aria-hidden="true" />
                    <span>{mod.label}</span>
                  </span>
                  {badge && (
                    <span className={`nav-pill ${badge.critical ? 'critical' : ''}`}>
                      {badge.text}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      <div
        style={{
          padding: '12px 14px',
          borderTop: '1px solid var(--border-subtle)',
          fontSize: 11,
          color: 'var(--text-muted)',
        }}
      >
        <div>Scenario: Hyderabad Flood</div>
        <div className="mono" style={{ marginTop: 2, color: 'var(--text-secondary)' }}>
          7 Active Agents · LocalStorage Sync
        </div>
      </div>
    </aside>
  );
}
