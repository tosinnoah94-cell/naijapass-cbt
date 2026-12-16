export const FRIENDLY_AI_BUSY_MESSAGE =
  'AI Teacher is busy right now — tap Retry in a few seconds.';

export const FRIENDLY_AI_TIMEOUT_MESSAGE =
  'The AI Teacher took a little too long reading that image. Please tap Generate again or upload a tighter crop of the notes.';

/**
 * Safely unwraps any Error, raw JSON string (e.g. `{"error":{"code":503,...}}`),
 * or HTTP status into a clean student-facing message. Raw JSON is never returned.
 */
export function formatFriendlyAiError(
  input: unknown,
  options?: {
    statusCode?: number;
    fallbackMessage?: string;
    timeoutMessage?: string;
  }
): string {
  const statusCode = options?.statusCode;
  const fallback =
    options?.fallbackMessage ||
    'The AI Teacher could not complete this request right now. Please tap Retry in a few seconds.';

  if (statusCode === 503) {
    return FRIENDLY_AI_BUSY_MESSAGE;
  }

  if (statusCode === 504 || statusCode === 408) {
    return options?.timeoutMessage || FRIENDLY_AI_TIMEOUT_MESSAGE;
  }

  let raw = '';
  if (input instanceof Error) {
    raw = input.message || '';
  } else if (typeof input === 'string') {
    raw = input;
  } else if (typeof input === 'object' && input !== null) {
    const rec = input as Record<string, unknown>;
    if (typeof rec.error === 'string') {
      raw = rec.error;
    } else if (typeof rec.message === 'string') {
      raw = rec.message;
    } else if (typeof rec.error === 'object' && rec.error !== null) {
      const inner = rec.error as Record<string, unknown>;
      raw =
        (typeof inner.message === 'string' && inner.message) ||
        (typeof inner.status === 'string' && inner.status) ||
        '';
    }
  }

  let text = raw.trim();

  // Safely unwrap nested JSON strings like `{"error":{"code":503,"message":"...","status":"UNAVAILABLE"}}`
  for (let depth = 0; depth < 2; depth += 1) {
    if (text.startsWith('{') && text.endsWith('}')) {
      try {
        const parsed = JSON.parse(text) as {
          error?:
            | string
            | { code?: number; status?: string; message?: string };
          code?: number;
          status?: string;
          message?: string;
        };

        if (typeof parsed.error === 'string') {
          text = parsed.error.trim();
          continue;
        }
        const inner =
          parsed.error && typeof parsed.error === 'object'
            ? parsed.error
            : parsed;

        if (inner.code === 503 || inner.status === 'UNAVAILABLE') {
          return FRIENDLY_AI_BUSY_MESSAGE;
        }
        if (typeof inner.message === 'string' && inner.message.trim()) {
          text = inner.message.trim();
          continue;
        }
        text = '';
      } catch {
        break;
      }
    } else {
      break;
    }
  }

  // Detect 503 / UNAVAILABLE / high demand / overloaded anywhere in the text
  if (
    /\b503\b|UNAVAILABLE|high demand|overloaded|temporarily busy|temporarily unavailable|RESOURCE_EXHAUSTED/i.test(
      text
    )
  ) {
    return FRIENDLY_AI_BUSY_MESSAGE;
  }

  if (/\b(504|408)\b|DEADLINE_EXCEEDED|gateway timeout/i.test(text)) {
    return options?.timeoutMessage || FRIENDLY_AI_TIMEOUT_MESSAGE;
  }

  // Never show raw JSON or raw HTML error pages to students
  if (
    !text ||
    /^\s*[\[{<]/.test(text) ||
    /"error"\s*:\s*\{/i.test(text) ||
    /<html|<!doctype/i.test(text)
  ) {
    return fallback;
  }

  return text;
}
