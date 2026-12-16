import type { GoogleGenAI } from '@google/genai';

export const GEMINI_PRIMARY_MODEL =
  (process.env.GEMINI_MODEL || '').trim() || 'gemini-3.5-flash-lite';

export const GEMINI_FALLBACK_MODELS: readonly string[] = Array.from(
  new Set([
    GEMINI_PRIMARY_MODEL,
    'gemini-3.5-flash-lite',
    'gemini-4-hydrogen',
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite',
  ])
);

const FALLBACK_DELAY_MS = 700;

export const BUSY_AI_TEACHER_MESSAGE =
  'The AI Teacher is temporarily busy due to high demand. Please tap Retry in a few seconds.';

export class GeminiAllModelsBusyError extends Error {
  public readonly status = 503;

  constructor(message = BUSY_AI_TEACHER_MESSAGE) {
    super(message);
    this.name = 'GeminiAllModelsBusyError';
  }
}

type GenerateContentParams = Parameters<GoogleGenAI['models']['generateContent']>[0];
type GenerateContentResult = Awaited<
  ReturnType<GoogleGenAI['models']['generateContent']>
>;

export type FallbackGenerateParams = Omit<GenerateContentParams, 'model'> & {
  model?: string;
  /**
   * When true, disables thinking budget on Gemini 2.5 models (`thinkingBudget: 0`)
   * for lowest-latency JSON responses without breaking Gemini 3.5 / 4 models.
   */
  disableThinking?: boolean;
};

function extractErrorDetails(err: unknown): {
  status?: number;
  text: string;
} {
  let status: number | undefined;
  let text = '';

  if (typeof err === 'object' && err !== null) {
    const rec = err as Record<string, unknown>;
    if (typeof rec.status === 'number') {
      status = rec.status;
    } else if (typeof rec.code === 'number') {
      status = rec.code;
    }
    if (typeof rec.message === 'string') {
      text = rec.message;
    }
  }

  if (!text) {
    text = err instanceof Error ? err.message : String(err ?? '');
  }

  // Unwrap raw JSON error strings from @google/genai if present
  const trimmed = text.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as {
        error?: { code?: number; status?: string; message?: string };
        code?: number;
        status?: string;
        message?: string;
      };
      const inner = parsed.error || parsed;
      if (typeof inner.code === 'number' && !status) {
        status = inner.code;
      }
      const parts = [
        typeof inner.status === 'string' ? inner.status : '',
        typeof inner.message === 'string' ? inner.message : '',
      ].filter(Boolean);
      if (parts.length > 0) {
        text = parts.join(': ');
      }
    } catch {
      // Keep original text if not valid JSON
    }
  }

  return { status, text };
}

function isFallbackEligibleError(err: unknown): {
  shouldFallback: boolean;
  isBusyOrQuota: boolean;
  shortReason: string;
} {
  const { status, text } = extractErrorDetails(err);

  // Never fallback on missing API key or invalid credentials
  if (
    /GEMINI_API_KEY is not configured|API_KEY_INVALID|PERMISSION_DENIED|\b403\b/i.test(
      text
    ) ||
    status === 401 ||
    status === 403
  ) {
    return {
      shouldFallback: false,
      isBusyOrQuota: false,
      shortReason: text.slice(0, 120),
    };
  }

  const isBusyOrQuota =
    status === 503 ||
    status === 429 ||
    /\b(503|429)\b|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded|temporarily unavailable|too many requests|capacity/i.test(
      text
    );

  const isTransientOrMissingModel =
    isBusyOrQuota ||
    status === 500 ||
    status === 502 ||
    status === 504 ||
    status === 404 ||
    /\b(500|502|504|404)\b|NOT_FOUND|INTERNAL|DEADLINE_EXCEEDED|fetch failed|ECONNRESET|ETIMEDOUT/i.test(
      text
    );

  return {
    shouldFallback: isTransientOrMissingModel,
    isBusyOrQuota,
    shortReason: status
      ? `HTTP ${status} ${text.slice(0, 90)}`
      : text.slice(0, 110),
  };
}

/**
 * Shared resilient Gemini call helper with automatic 700ms retry + multi-model fallback
 * on 503 / 429 / UNAVAILABLE / "high demand" / "overloaded" spikes.
 */
export async function generateWithFallback(
  ai: GoogleGenAI,
  params: FallbackGenerateParams
): Promise<GenerateContentResult & { usedModel: string }> {
  const { model: requestedModel, disableThinking, config, ...restParams } = params;

  const modelChain = Array.from(
    new Set(
      [
        requestedModel?.trim() || '',
        ...GEMINI_FALLBACK_MODELS,
      ].filter(Boolean)
    )
  );

  let lastError: unknown;
  let sawBusyOrQuotaError = false;

  for (let i = 0; i < modelChain.length; i += 1) {
    const candidateModel = modelChain[i];

    // Apply thinkingBudget: 0 ONLY on Gemini 2.5 models when requested
    let effectiveConfig = config;
    if (disableThinking && candidateModel.startsWith('gemini-2.5')) {
      effectiveConfig = {
        ...(config || {}),
        thinkingConfig: { thinkingBudget: 0 },
      };
    }

    try {
      const response = await ai.models.generateContent({
        ...restParams,
        model: candidateModel,
        config: effectiveConfig,
      });

      if (i > 0) {
        console.log(
          `[Gemini Fallback] Switched to ${candidateModel} (primary ${modelChain[0]} unavailable)`
        );
      }

      return Object.assign(response, { usedModel: candidateModel });
    } catch (err: unknown) {
      lastError = err;
      const { shouldFallback, isBusyOrQuota, shortReason } =
        isFallbackEligibleError(err);

      if (isBusyOrQuota) {
        sawBusyOrQuotaError = true;
      }

      if (!shouldFallback) {
        throw err;
      }

      const nextModel = modelChain[i + 1];
      if (nextModel) {
        console.warn(
          `[Gemini Fallback] ${candidateModel} hit ${shortReason}. Waiting ${FALLBACK_DELAY_MS}ms before trying ${nextModel}...`
        );
        await new Promise((resolve) => setTimeout(resolve, FALLBACK_DELAY_MS));
        continue;
      }

      if (sawBusyOrQuotaError) {
        throw new GeminiAllModelsBusyError(BUSY_AI_TEACHER_MESSAGE);
      }
      throw err;
    }
  }

  if (sawBusyOrQuotaError) {
    throw new GeminiAllModelsBusyError(BUSY_AI_TEACHER_MESSAGE);
  }
  throw lastError ?? new GeminiAllModelsBusyError(BUSY_AI_TEACHER_MESSAGE);
}

export function formatGeminiError(err: unknown): {
  status: number;
  message: string;
} {
  if (err instanceof GeminiAllModelsBusyError) {
    return {
      status: 503,
      message: BUSY_AI_TEACHER_MESSAGE,
    };
  }

  const { status, text } = extractErrorDetails(err);

  if (/GEMINI_API_KEY is not configured/i.test(text)) {
    return {
      status: 500,
      message:
        'Gemini API key is not configured on the server. Please check your API key in Settings > Secrets.',
    };
  }

  if (
    status === 401 ||
    status === 403 ||
    /API_KEY_INVALID|PERMISSION_DENIED|\b403\b/i.test(text)
  ) {
    return {
      status: 403,
      message:
        'Your Gemini API key was rejected. Please verify your API key in Settings > Secrets.',
    };
  }

  if (
    status === 503 ||
    status === 429 ||
    /\b(503|429)\b|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded|temporarily unavailable|temporarily busy/i.test(
      text
    )
  ) {
    return {
      status: 503,
      message: BUSY_AI_TEACHER_MESSAGE,
    };
  }

  if (status === 504 || /DEADLINE_EXCEEDED|\b504\b/i.test(text)) {
    return {
      status: 504,
      message:
        'The AI Teacher took a little too long to respond. Please tap Retry in a few seconds.',
    };
  }

  // Never leak raw JSON blobs or verbose technical traces to students
  const looksLikeRawJsonOrHtml =
    /^\s*[\[{<]/.test(text) || /"error"\s*:\s*\{/i.test(text);
  if (!text || looksLikeRawJsonOrHtml) {
    return {
      status: 503,
      message: BUSY_AI_TEACHER_MESSAGE,
    };
  }

  return {
    status: status && status >= 400 && status < 600 ? status : 500,
    message: text.slice(0, 260),
  };
}
