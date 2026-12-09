import React from 'react';
import {
  AlertOctagon,
  CloudLightning,
  FileText,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Route,
  ShieldAlert,
} from 'lucide-react';

export default function Header({
  simulationStatus,
  tickCount,
  isOrchestrating,
  onStart,
  onPause,
  onResume,
  onReset,
  onTriggerEmergency,
  onSimulateRoadBlockage,
  onSimulateWeatherChange,
  onRecalculateRoutes,
  onGenerateResponsePlan,
}) {
  return (
    <header className="topbar">
      <div className="topbar-title-group">
        <div>
          <div style={{ fontSize: 14, fontWeight: 700, letterSpacing: '0.01em' }}>
            Emergency Operations Command Centre
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
            Hyderabad Flood Relief Corridor · Simulated Telemetry &amp; Autonomous Dispatch
          </div>
        </div>

        <span className={`sim-status-pill ${simulationStatus}`}>
          <span className="pulse-dot" />
          <span>{simulationStatus}</span>
          <span className="mono" style={{ opacity: 0.75 }}>
            T+{tickCount}
          </span>
        </span>
      </div>

      <div className="controls-bar">
        {simulationStatus === 'idle' || simulationStatus === 'completed' ? (
          <button type="button" className="btn btn-success" onClick={onStart} disabled={isOrchestrating}>
            <Play size={13} />
            Start Simulation
          </button>
        ) : simulationStatus === 'running' ? (
          <button type="button" className="btn btn-warning" onClick={onPause}>
            <Pause size={13} />
            Pause Simulation
          </button>
        ) : (
          <button type="button" className="btn btn-success" onClick={onResume}>
            <Play size={13} />
            Resume Simulation
          </button>
        )}

        <button type="button" className="btn" onClick={onReset} title="Reset scenario & clear persisted overrides">
          <RotateCcw size={13} />
          Reset
        </button>

        <button type="button" className="btn btn-danger" onClick={onTriggerEmergency} disabled={isOrchestrating}>
          <AlertOctagon size={13} />
          Trigger Emergency
        </button>

        <button type="button" className="btn btn-warning" onClick={onSimulateRoadBlockage} disabled={isOrchestrating}>
          <ShieldAlert size={13} />
          Simulate Road Blockage
        </button>

        <button type="button" className="btn btn-blue" onClick={onSimulateWeatherChange} disabled={isOrchestrating}>
          <CloudLightning size={13} />
          Simulate Weather Change
        </button>

        <button type="button" className="btn btn-primary" onClick={onRecalculateRoutes} disabled={isOrchestrating}>
          {isOrchestrating ? <RefreshCw size={13} className="spin" /> : <Route size={13} />}
          Recalculate Routes
        </button>

        <button type="button" className="btn btn-primary" onClick={onGenerateResponsePlan} disabled={isOrchestrating}>
          <FileText size={13} />
          Generate Response Plan
        </button>
      </div>
    </header>
  );
}
