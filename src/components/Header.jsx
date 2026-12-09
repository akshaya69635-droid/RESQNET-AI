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
          <h1 className="topbar-heading">Emergency Operations Command Centre</h1>
          <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
            Hyderabad Flood Relief Corridor · Simulated Telemetry &amp; Autonomous Dispatch
          </div>
        </div>

        <span
          className={`sim-status-pill ${simulationStatus}`}
          role="status"
          aria-live="polite"
          aria-label={`Simulation status ${simulationStatus}, tick ${tickCount}`}
        >
          <span className="pulse-dot" aria-hidden="true" />
          <span>{simulationStatus}</span>
          <span className="mono" style={{ opacity: 0.85 }}>
            T+{tickCount}
          </span>
        </span>
      </div>

      <div className="controls-bar" role="toolbar" aria-label="Simulation and Emergency Controls">
        {simulationStatus === 'idle' || simulationStatus === 'completed' ? (
          <button
            type="button"
            className="btn btn-success"
            onClick={onStart}
            disabled={isOrchestrating}
          >
            <Play size={13} aria-hidden="true" />
            Start Simulation
          </button>
        ) : simulationStatus === 'running' ? (
          <button type="button" className="btn btn-warning" onClick={onPause}>
            <Pause size={13} aria-hidden="true" />
            Pause Simulation
          </button>
        ) : (
          <button type="button" className="btn btn-success" onClick={onResume}>
            <Play size={13} aria-hidden="true" />
            Resume Simulation
          </button>
        )}

        <button
          type="button"
          className="btn"
          onClick={onReset}
          title="Reset scenario & clear persisted overrides"
          aria-label="Reset Simulation"
        >
          <RotateCcw size={13} aria-hidden="true" />
          Reset
        </button>

        <button
          type="button"
          className="btn btn-danger"
          onClick={onTriggerEmergency}
          disabled={isOrchestrating}
        >
          <AlertOctagon size={13} aria-hidden="true" />
          Trigger Emergency
        </button>

        <button
          type="button"
          className="btn btn-warning"
          onClick={onSimulateRoadBlockage}
          disabled={isOrchestrating}
        >
          <ShieldAlert size={13} aria-hidden="true" />
          Simulate Road Blockage
        </button>

        <button
          type="button"
          className="btn btn-blue"
          onClick={onSimulateWeatherChange}
          disabled={isOrchestrating}
        >
          <CloudLightning size={13} aria-hidden="true" />
          Simulate Weather Change
        </button>

        <button
          type="button"
          className="btn btn-primary"
          onClick={onRecalculateRoutes}
          disabled={isOrchestrating}
        >
          {isOrchestrating ? (
            <RefreshCw size={13} className="spin" aria-hidden="true" />
          ) : (
            <Route size={13} aria-hidden="true" />
          )}
          Recalculate Routes
        </button>

        <button
          type="button"
          className="btn btn-primary"
          onClick={onGenerateResponsePlan}
          disabled={isOrchestrating}
        >
          <FileText size={13} aria-hidden="true" />
          Generate Response Plan
        </button>
      </div>
    </header>
  );
}
