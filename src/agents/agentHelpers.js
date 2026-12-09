/**
 * Shared agent contract, validation, and structured execution wrapper.
 */

export function createAgentResult({
  agentId,
  agentName,
  status,
  task,
  inputSummary,
  output = null,
  error = null,
  durationMs = 0,
  messages = []
}) {
  return {
    agentId,
    agentName,
    status, // 'success' | 'failed' | 'idle' | 'running'
    timestamp: new Date().toISOString(),
    durationMs,
    task,
    inputSummary,
    output,
    error,
    messages
  };
}

/**
 * Execute an agent deterministically with validation, error handling, and timing.
 */
export async function executeAgent({
  agentId,
  agentName,
  task,
  input,
  validate,
  process
}) {
  const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
  try {
    if (validate) {
      const validationError = validate(input);
      if (validationError) {
        const elapsed = Math.round(
          (typeof performance !== 'undefined' ? performance.now() : Date.now()) - start
        );
        return createAgentResult({
          agentId,
          agentName,
          status: 'failed',
          task,
          inputSummary: summarizeInput(input),
          error: validationError,
          durationMs: elapsed,
          messages: [
            {
              from: agentName,
              to: 'Swarm Orchestrator Agent',
              type: 'VALIDATION_ERROR',
              summary: validationError
            }
          ]
        });
      }
    }

    const result = await process(input);
    const elapsed = Math.max(
      1,
      Math.round(
        (typeof performance !== 'undefined' ? performance.now() : Date.now()) - start
      )
    );

    return createAgentResult({
      agentId,
      agentName,
      status: 'success',
      task,
      inputSummary: summarizeInput(input),
      output: result.output,
      durationMs: elapsed,
      messages: result.messages || []
    });
  } catch (err) {
    const elapsed = Math.max(
      1,
      Math.round(
        (typeof performance !== 'undefined' ? performance.now() : Date.now()) - start
      )
    );
    return createAgentResult({
      agentId,
      agentName,
      status: 'failed',
      task,
      inputSummary: summarizeInput(input),
      error: err?.message || 'Unexpected agent execution failure.',
      durationMs: elapsed,
      messages: [
        {
          from: agentName,
          to: 'Swarm Orchestrator Agent',
          type: 'EXECUTION_ERROR',
          summary: err?.message || 'Execution error'
        }
      ]
    });
  }
}

function summarizeInput(input) {
  if (!input || typeof input !== 'object') return 'No input';
  const parts = [];
  for (const [key, val] of Object.entries(input)) {
    if (Array.isArray(val)) {
      parts.push(`${key}: ${val.length} items`);
    } else if (val && typeof val === 'object') {
      parts.push(`${key}: object`);
    } else if (val !== undefined) {
      parts.push(`${key}: ${String(val)}`);
    }
  }
  return parts.join(' | ');
}
