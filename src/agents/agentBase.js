/**
 * Shared agent contract helper for RESQNET AI Multi-Agent Swarm.
 * Ensures every agent produces a validated, timestamped, structured response.
 */

export function createAgentResponse({
  agentId,
  agentName,
  status = 'success',
  task,
  startedAt,
  inputSummary,
  output,
  metrics = {},
  messages = [],
  error = null,
}) {
  const finishedAt = Date.now();
  return {
    agentId,
    agentName,
    status,
    task,
    timestamp: new Date().toISOString(),
    durationMs: Math.max(1, finishedAt - startedAt),
    inputSummary,
    output,
    metrics,
    messages,
    error,
  };
}

export function createAgentMessage({ fromAgent, toAgent, type, summary, payload }) {
  return {
    id: `MSG-${Date.now()}-${fromAgent}-${toAgent}`,
    timestamp: new Date().toISOString(),
    fromAgent,
    toAgent,
    type,
    summary,
    payload,
  };
}
