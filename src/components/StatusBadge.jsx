import React from 'react';

const CLASS_MAP = {
  Critical: 'badge-critical',
  critical: 'badge-critical',
  error: 'badge-critical',
  unreachable: 'badge-critical',
  blocked_hold: 'badge-critical',
  High: 'badge-high',
  high: 'badge-high',
  warning: 'badge-high',
  partial: 'badge-high',
  Medium: 'badge-medium',
  medium: 'badge-medium',
  en_route: 'badge-cyan',
  allocated: 'badge-medium',
  Low: 'badge-low',
  low: 'badge-low',
  success: 'badge-success',
  delivered: 'badge-success',
  fulfilled: 'badge-success',
  available: 'badge-success',
  pending: 'badge-muted',
  unfulfilled: 'badge-critical',
  idle: 'badge-muted',
};

export default function StatusBadge({ value, label }) {
  const key = String(value || 'idle');
  const cls = CLASS_MAP[key] || 'badge-muted';
  return <span className={`badge ${cls}`}>{label || key}</span>;
}
