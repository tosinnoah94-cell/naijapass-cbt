/**
 * Repairs accidentally unescaped JSON control characters and stripped LaTeX
 * backslashes inside Gemini JSON string outputs before sending to the client.
 *
 * When an LLM emits "\frac", "\times", "\text", "\rightarrow", "\beta" inside
 * JSON without double-escaping, JSON.parse turns:
 *   \f -> U+000C (form feed)  => "\x0Crac"
 *   \t -> U+0009 (tab)        => "\x09ext", "\x09imes", "\x09heta"
 *   \r -> U+000D (CR)         => "\x0Dightarrow", "\x0Dho"
 *   \b -> U+0008 (backspace)  => "\x08eta", "\x08egin", "\x08ar"
 */

const STRIPPED_BRACE_COMMANDS =
  /(^|[^\\a-zA-Z])(frac|dfrac|tfrac|sqrt|text|textbf|textrm|textit|mathrm|mathbf|overline|underline|vec|hat|bar|tilde|dot|ddot|binom)\s*\{/g;

const STRIPPED_SYMBOL_COMMANDS =
  /(^|[^\\a-zA-Z])(times|div|rightarrow|leftarrow|leftrightarrow|rightleftharpoons|longrightarrow|longleftarrow|Rightarrow|Leftarrow|Leftrightarrow|downarrow|uparrow|updownarrow|cdot|cdots|ldots|pm|mp|leq|geq|neq|approx|equiv|propto|infty|circ|alpha|beta|gamma|delta|epsilon|theta|lambda|mu|nu|pi|rho|sigma|tau|phi|omega|Gamma|Delta|Theta|Lambda|Sigma|Omega)\b/g;

function repairMathSegment(mathContent: string): string {
  let out = mathContent;

  // Repair \n eaten from \neq, \ne, \nabla, \nu, \notin inside single-line math
  out = out.replace(/\n(eq|e|abla|u|otin|ot)\b/g, '\\n$1');

  // Repair brace-taking commands that lost their leading backslash
  out = out.replace(STRIPPED_BRACE_COMMANDS, '$1\\$2{');

  // Repair symbol/arrow commands that lost their leading backslash
  out = out.replace(STRIPPED_SYMBOL_COMMANDS, '$1\\$2');

  // Normalize accidental double-space after repaired arrows
  return out;
}

export function sanitizeLatexInText(input: string): string {
  if (!input || typeof input !== 'string') return input;

  let text = input;

  // 1. Repair control characters produced by single-backslash JSON escapes anywhere
  text = text.replace(
    /\t(ext(?:bf|it|rm)?|imes|heta|au|o|an|frac|riangle|ilde|op)\b/g,
    '\\t$1'
  );
  text = text.replace(/\f(rac|orall)\b/g, '\\f$1');
  text = text.replace(
    /\r(ightarrow|ightleftharpoons|ight|ho|angle)\b/g,
    '\\r$1'
  );
  text = text.replace(
    /\x08(eta|ar|egin|inom|ig|ullet|oldsymbol|ot)\b/g,
    '\\b$1'
  );

  // 2. Repair stripped backslashes inside explicit $$...$$ and $...$ math blocks
  text = text.replace(
    /(\$\$[\s\S]+?\$\$|\$(?:\\.|[^$\n])+?\$)/g,
    (match) => {
      if (match.startsWith('$$') && match.endsWith('$$')) {
        const inner = match.slice(2, -2);
        return `$$${repairMathSegment(inner)}$$`;
      }
      if (match.startsWith('$') && match.endsWith('$')) {
        const inner = match.slice(1, -1);
        // Guard against currency ranges like "$50 to $100"
        if (/^\d[\d,.]*\s+[a-zA-Z]{2,}/.test(inner.trim())) {
          return match;
        }
        return `$${repairMathSegment(inner)}$`;
      }
      return match;
    }
  );

  return text;
}

export function sanitizeLatexFields<T>(value: T): T {
  if (typeof value === 'string') {
    return sanitizeLatexInText(value) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeLatexFields(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = sanitizeLatexFields(v);
    }
    return out as T;
  }
  return value;
}
