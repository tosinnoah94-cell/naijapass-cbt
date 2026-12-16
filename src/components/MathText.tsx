import React, { useMemo } from 'react';
import katex from 'katex';

interface MathTextProps {
  text: string;
  className?: string;
  /** Render the whole string as a formula when it contains no explicit delimiters and no English prose. */
  asFormula?: boolean;
  /** Render standalone formulas in KaTeX display mode. */
  block?: boolean;
}

interface TextSegment {
  type: 'text' | 'math';
  content: string;
  displayMode?: boolean;
}

const KNOWN_LATEX_COMMANDS = new Set([
  'vec',
  'hat',
  'bar',
  'overline',
  'underline',
  'tilde',
  'dot',
  'ddot',
  'mathbf',
  'mathrm',
  'mathit',
  'mathcal',
  'mathbb',
  'text',
  'textbf',
  'textrm',
  'textit',
  'ce',
  'frac',
  'dfrac',
  'tfrac',
  'sqrt',
  'sum',
  'prod',
  'int',
  'iint',
  'oint',
  'lim',
  'sin',
  'cos',
  'tan',
  'csc',
  'sec',
  'cot',
  'arcsin',
  'arccos',
  'arctan',
  'sinh',
  'cosh',
  'tanh',
  'log',
  'ln',
  'exp',
  'alpha',
  'beta',
  'gamma',
  'delta',
  'epsilon',
  'varepsilon',
  'zeta',
  'eta',
  'theta',
  'vartheta',
  'iota',
  'kappa',
  'lambda',
  'mu',
  'nu',
  'xi',
  'pi',
  'rho',
  'sigma',
  'tau',
  'upsilon',
  'phi',
  'varphi',
  'chi',
  'psi',
  'omega',
  'Gamma',
  'Delta',
  'Theta',
  'Lambda',
  'Xi',
  'Pi',
  'Sigma',
  'Phi',
  'Psi',
  'Omega',
  'cdot',
  'cdots',
  'ldots',
  'times',
  'div',
  'pm',
  'mp',
  'leq',
  'le',
  'geq',
  'ge',
  'neq',
  'ne',
  'approx',
  'equiv',
  'propto',
  'infty',
  'partial',
  'nabla',
  'angle',
  'triangle',
  'perp',
  'parallel',
  'circ',
  'degree',
  'rightarrow',
  'leftarrow',
  'leftrightarrow',
  'Rightarrow',
  'Leftarrow',
  'Leftrightarrow',
  'downarrow',
  'uparrow',
  'updownarrow',
  'Downarrow',
  'Uparrow',
  'to',
  'mapsto',
  'implies',
  'iff',
  'therefore',
  'because',
  'in',
  'notin',
  'subset',
  'subseteq',
  'cup',
  'cap',
  'left',
  'right',
  'big',
  'Big',
  'binom',
  'begin',
  'end',
  'quad',
  'qquad',
  'hbar',
  'ell',
  'rightleftharpoons',
  'longrightarrow',
  'longleftarrow',
  'simeq',
  'cong',
  'sim',
  'operatorname',
]);

const STRIPPED_BRACE_COMMANDS =
  /(^|[^\\a-zA-Z])(frac|dfrac|tfrac|sqrt|text|textbf|textrm|textit|mathrm|mathbf|overline|underline|vec|hat|bar|tilde|dot|ddot|binom)\s*\{/g;

const STRIPPED_SYMBOL_COMMANDS =
  /(^|[^\\a-zA-Z])(times|div|rightarrow|leftarrow|leftrightarrow|rightleftharpoons|longrightarrow|longleftarrow|Rightarrow|Leftarrow|Leftrightarrow|downarrow|uparrow|updownarrow|cdot|cdots|ldots|pm|mp|leq|geq|neq|approx|equiv|propto|infty|circ|alpha|beta|gamma|delta|epsilon|theta|lambda|mu|nu|pi|rho|sigma|tau|phi|omega|Gamma|Delta|Theta|Lambda|Sigma|Omega)\b/g;

/**
 * Defensive client-side repair for control characters or stripped backslashes
 * (e.g. from cached localStorage entries or older API payloads).
 */
function repairIncomingLatexText(input: string): string {
  if (!input) return '';
  let text = input;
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
  return text;
}

function normalizeMathExpression(rawLatex: string): string {
  let expr = rawLatex.trim();
  // Repair control characters & stripped backslashes inside math
  expr = expr.replace(/\n(eq|e|abla|u|otin|ot)\b/g, '\\n$1');
  expr = expr.replace(STRIPPED_BRACE_COMMANDS, '$1\\$2{');
  expr = expr.replace(STRIPPED_SYMBOL_COMMANDS, '$1\\$2');
  // KaTeX core does not include mhchem (\ce{...}); convert safely to \text{...}
  expr = expr.replace(/\\ce\{/g, '\\text{');
  // Replace \degree with ^\circ so KaTeX renders cleanly without unknown command
  expr = expr.replace(/\\degree\b/g, '^{\\circ}');
  return expr;
}

const SUPERSCRIPT_MAP: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '+': '⁺',
  '-': '⁻',
  '=': '⁼',
  '(': '⁽',
  ')': '⁾',
  n: 'ⁿ',
};

const SUBSCRIPT_MAP: Record<string, string> = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
  '+': '₊',
  '-': '₋',
  '=': '₌',
  '(': '₍',
  ')': '₎',
};

function toMappedScript(str: string, map: Record<string, string>): string | null {
  let result = '';
  for (const ch of str) {
    if (!map[ch]) return null;
    result += map[ch];
  }
  return result;
}

/**
 * Clean readable Unicode fallback whenever a malformed LaTeX segment fails KaTeX parsing.
 * Ensures we NEVER display red KaTeX error strings or raw broken backslashes/dollar signs.
 */
function latexToReadablePlainText(raw: string): string {
  let out = raw.replace(/\$/g, '');

  // Unwrap \text{...}, \mathrm{...}, \mathbf{...}, \textbf{...}, \ce{...}
  for (let i = 0; i < 3; i += 1) {
    out = out.replace(
      /\\(?:text|textbf|textrm|textit|mathrm|mathbf|mathit|ce|operatorname)\{([^{}]*)\}/g,
      '$1'
    );
    out = out.replace(
      /\\(?:frac|dfrac|tfrac)\{([^{}]+)\}\{([^{}]+)\}/g,
      '($1)/($2)'
    );
    out = out.replace(/\\sqrt\{([^{}]+)\}/g, '√($1)');
  }

  const symbolMap: Array<[RegExp, string]> = [
    [/\\rightleftharpoons\b/g, '⇌'],
    [/\\longrightarrow\b/g, '→'],
    [/\\longleftarrow\b/g, '←'],
    [/\\leftrightarrow\b/g, '↔'],
    [/\\Leftrightarrow\b/g, '⇔'],
    [/\\Rightarrow\b/g, '⇒'],
    [/\\Leftarrow\b/g, '⇐'],
    [/\\rightarrow\b|\\to\b/g, '→'],
    [/\\leftarrow\b/g, '←'],
    [/\\downarrow\b/g, '↓'],
    [/\\uparrow\b/g, '↑'],
    [/\\times\b/g, '×'],
    [/\\cdot\b/g, '·'],
    [/\\div\b/g, '÷'],
    [/\\pm\b/g, '±'],
    [/\\mp\b/g, '∓'],
    [/\\leq?\b/g, '≤'],
    [/\\geq?\b/g, '≥'],
    [/\\neq?\b/g, '≠'],
    [/\\approx\b/g, '≈'],
    [/\\equiv\b/g, '≡'],
    [/\\propto\b/g, '∝'],
    [/\\infty\b/g, '∞'],
    [/\\circ\b|\\degree\b/g, '°'],
    [/\\alpha\b/g, 'α'],
    [/\\beta\b/g, 'β'],
    [/\\gamma\b/g, 'γ'],
    [/\\delta\b/g, 'δ'],
    [/\\Delta\b/g, 'Δ'],
    [/\\theta\b/g, 'θ'],
    [/\\lambda\b/g, 'λ'],
    [/\\mu\b/g, 'μ'],
    [/\\pi\b/g, 'π'],
    [/\\rho\b/g, 'ρ'],
    [/\\sigma\b/g, 'σ'],
    [/\\Sigma\b/g, 'Σ'],
    [/\\omega\b/g, 'ω'],
    [/\\Omega\b/g, 'Ω'],
    [/\\left|\\right/g, ''],
    [/\\quad|\\qquad|\\,|\\;|\\!/g, ' '],
  ];

  for (const [pattern, replacement] of symbolMap) {
    out = out.replace(pattern, replacement);
  }

  // Convert simple _{...} and ^{...} to Unicode subscripts/superscripts where possible
  out = out.replace(/_\{([^{}]+)\}/g, (_, g: string) => toMappedScript(g, SUBSCRIPT_MAP) ?? g);
  out = out.replace(/_([0-9])/g, (_, d: string) => SUBSCRIPT_MAP[d] ?? d);
  out = out.replace(/\^\{([^{}]+)\}/g, (_, g: string) => toMappedScript(g, SUPERSCRIPT_MAP) ?? `^(${g})`);
  out = out.replace(/\^([0-9+-])/g, (_, d: string) => SUPERSCRIPT_MAP[d] ?? `^${d}`);

  // Strip any remaining unknown backslash command prefixes and stray braces
  out = out.replace(/\\([a-zA-Z]+)/g, '$1');
  out = out.replace(/[{}]/g, '');
  return out.replace(/\s{2,}/g, ' ').trim();
}

function readBraceGroup(str: string, start: number): number {
  if (str[start] !== '{') return start;
  let depth = 0;
  for (let i = start; i < str.length; i += 1) {
    if (str[i] === '\\' && i + 1 < str.length) {
      i += 1;
      continue;
    }
    if (str[i] === '{') depth += 1;
    else if (str[i] === '}') {
      depth -= 1;
      if (depth === 0) return i + 1;
    }
  }
  return str.length;
}

function readBracketGroup(str: string, start: number): number {
  if (str[start] !== '[') return start;
  let depth = 0;
  for (let i = start; i < str.length; i += 1) {
    if (str[i] === '[') depth += 1;
    else if (str[i] === ']') {
      depth -= 1;
      if (depth === 0) return i + 1;
    }
  }
  return start;
}

function readLatexCommand(str: string, start: number): { name: string; end: number } | null {
  if (str[start] !== '\\') return null;
  let i = start + 1;
  while (i < str.length && /[a-zA-Z]/.test(str[i])) {
    i += 1;
  }
  if (i === start + 1) return null;
  const name = str.slice(start + 1, i);
  if (!KNOWN_LATEX_COMMANDS.has(name)) return null;
  return { name, end: i };
}

function consumeMathAtom(str: string, start: number): number {
  let pos = start;

  const cmd = readLatexCommand(str, pos);
  if (cmd) {
    pos = cmd.end;

    if (cmd.name === 'begin' && str[pos] === '{') {
      const envEnd = readBraceGroup(str, pos);
      const envName = str.slice(pos + 1, envEnd - 1);
      const closeTag = `\\end{${envName}}`;
      const closeIdx = str.indexOf(closeTag, envEnd);
      if (closeIdx !== -1) {
        return closeIdx + closeTag.length;
      }
      return envEnd;
    }

    if (str[pos] === '[') {
      const brEnd = readBracketGroup(str, pos);
      if (brEnd > pos) pos = brEnd;
    }
    while (str[pos] === '{') {
      pos = readBraceGroup(str, pos);
    }
    if (
      /^(sin|cos|tan|csc|sec|cot|log|ln|exp|lim)$/.test(cmd.name) &&
      pos < str.length
    ) {
      let look = pos;
      while (look < str.length && str[look] === ' ') look += 1;
      const nextCmd = readLatexCommand(str, look);
      if (nextCmd) {
        pos = consumeMathAtom(str, look);
      } else if (
        look < str.length &&
        /[a-zA-Z0-9(]/.test(str[look]) &&
        !/^[a-zA-Z]{2,}/.test(str.slice(look))
      ) {
        if (str[look] === '(') {
          const closeParen = str.indexOf(')', look);
          if (closeParen !== -1 && closeParen - look <= 24) {
            pos = closeParen + 1;
          }
        } else {
          pos = look + 1;
        }
      }
    }
  } else if (str[pos] === '{') {
    pos = readBraceGroup(str, pos);
  } else if (str[pos] === '|') {
    pos += 1;
  } else if (/[0-9]/.test(str[pos])) {
    while (pos < str.length && /[0-9.]/.test(str[pos])) pos += 1;
  } else if (/[a-zA-Z]/.test(str[pos]) && !/^[a-zA-Z]{2,}/.test(str.slice(pos))) {
    pos += 1;
  } else {
    return start;
  }

  while (pos < str.length && (str[pos] === '^' || str[pos] === '_')) {
    const marker = pos;
    pos += 1;
    if (pos >= str.length) {
      pos = marker;
      break;
    }
    if (str[pos] === '{') {
      pos = readBraceGroup(str, pos);
    } else if (str[pos] === '\\') {
      const subCmd = readLatexCommand(str, pos);
      if (subCmd) {
        pos = subCmd.end;
        while (str[pos] === '{') pos = readBraceGroup(str, pos);
      } else {
        pos = marker;
        break;
      }
    } else if (/[a-zA-Z0-9+-]/.test(str[pos])) {
      pos += 1;
    } else {
      pos = marker;
      break;
    }
  }

  return pos;
}

/**
 * Finds undelimited raw LaTeX expressions (e.g. \vec{AB}, \sqrt{x^2 + y^2},
 * \frac{360}{2 \times 96500}, \text{PbS}\downarrow) inside plain text.
 */
function splitRawLatexInPlainText(plain: string): TextSegment[] {
  if (!plain) return [];

  const hasBackslash = plain.includes('\\');
  const hasCaretMath = /[A-Za-z0-9)\]]\^(?:\{[^}]+\}|[0-9+-]+)/.test(plain);
  if (!hasBackslash && !hasCaretMath) {
    return [{ type: 'text', content: plain }];
  }

  const segments: TextSegment[] = [];
  let cursor = 0;

  while (cursor < plain.length) {
    let matchStart = -1;
    let isCaretOnly = false;

    for (let i = cursor; i < plain.length; i += 1) {
      if (plain[i] === '\\' && readLatexCommand(plain, i)) {
        matchStart = i;
        break;
      }
      if (
        plain[i] === '^' &&
        i > cursor &&
        /[A-Za-z0-9)\]]/.test(plain[i - 1]) &&
        i + 1 < plain.length &&
        (plain[i + 1] === '{' || /[0-9+-]/.test(plain[i + 1]))
      ) {
        let baseStart = i - 1;
        if (/[0-9]/.test(plain[baseStart])) {
          while (baseStart > cursor && /[0-9.]/.test(plain[baseStart - 1])) {
            baseStart -= 1;
          }
        } else if (/[A-Za-z]/.test(plain[baseStart])) {
          if (baseStart > cursor && /[A-Za-z]/.test(plain[baseStart - 1])) {
            let wordStart = baseStart;
            while (wordStart > cursor && /[A-Za-z]/.test(plain[wordStart - 1])) {
              wordStart -= 1;
            }
            const word = plain.slice(wordStart, i);
            if (word.length <= 3) {
              baseStart = wordStart;
            } else {
              continue;
            }
          }
        }
        matchStart = baseStart;
        isCaretOnly = true;
        break;
      }
    }

    if (matchStart === -1) {
      segments.push({ type: 'text', content: plain.slice(cursor) });
      break;
    }

    let exprStart = matchStart;
    if (!isCaretOnly) {
      let back = exprStart;
      while (back > cursor) {
        const ch = plain[back - 1];
        if (ch === '|' || ch === '-' || ch === '+' || ch === '(') {
          if (ch === '(') break;
          back -= 1;
          continue;
        }
        if (/[0-9]/.test(ch)) {
          let numStart = back - 1;
          while (numStart > cursor && /[0-9.]/.test(plain[numStart - 1])) {
            numStart -= 1;
          }
          if (numStart === cursor || /[\s(=+\-*/|,;:]/.test(plain[numStart - 1])) {
            back = numStart;
            continue;
          }
          break;
        }
        const beforeSlice = plain.slice(cursor, back);
        const eqMatch = beforeSlice.match(
          /(?:^|[\s(:;,])((?:\|[^|\s]{1,16}\||[A-Za-z](?:_[A-Za-z0-9]+)?)\s*=\s*)$/
        );
        if (eqMatch) {
          back -= eqMatch[1].length;
          continue;
        }
        break;
      }
      exprStart = back;
    }

    let exprEnd = isCaretOnly
      ? (() => {
          const caretIdx = plain.indexOf('^', matchStart);
          if (caretIdx === -1) return matchStart + 1;
          if (plain[caretIdx + 1] === '{') {
            return readBraceGroup(plain, caretIdx + 1);
          }
          let e = caretIdx + 1;
          while (e < plain.length && /[0-9+-]/.test(plain[e])) e += 1;
          return e;
        })()
      : consumeMathAtom(plain, matchStart);

    while (exprEnd < plain.length) {
      const next = exprEnd;

      if (plain[next] === '|') {
        exprEnd = next + 1;
        continue;
      }

      if (plain[next] === '\\' && readLatexCommand(plain, next)) {
        const after = consumeMathAtom(plain, next);
        if (after > next) {
          exprEnd = after;
          continue;
        }
      }

      let ws = next;
      while (ws < plain.length && plain[ws] === ' ') ws += 1;

      if (ws < plain.length && /[=+\-*/<>]/.test(plain[ws])) {
        let afterOp = ws + 1;
        while (afterOp < plain.length && plain[afterOp] === ' ') afterOp += 1;
        if (
          afterOp < plain.length &&
          (plain[afterOp] === '\\' ||
            plain[afterOp] === '|' ||
            /[0-9(]/.test(plain[afterOp]) ||
            (/[a-zA-Z]/.test(plain[afterOp]) &&
              !/^[a-zA-Z]{2,}/.test(plain.slice(afterOp))))
        ) {
          if (plain[afterOp] === '(') {
            const closeIdx = plain.indexOf(')', afterOp);
            if (closeIdx !== -1 && closeIdx - afterOp <= 36) {
              exprEnd = closeIdx + 1;
              continue;
            }
          }
          const consumed = consumeMathAtom(plain, afterOp);
          if (consumed > afterOp) {
            exprEnd = consumed;
            continue;
          }
        }
        break;
      }

      if (ws < plain.length && plain[ws] === '\\' && readLatexCommand(plain, ws)) {
        const after = consumeMathAtom(plain, ws);
        if (after > ws) {
          exprEnd = after;
          continue;
        }
      }

      break;
    }

    if (exprStart > cursor) {
      segments.push({ type: 'text', content: plain.slice(cursor, exprStart) });
    }

    const rawMath = plain.slice(exprStart, exprEnd).trim();
    if (rawMath) {
      segments.push({ type: 'math', content: rawMath, displayMode: false });
    }

    cursor = exprEnd;
  }

  return segments;
}

function looksLikePureFormula(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (
    trimmed.includes('$') ||
    trimmed.includes('\\(') ||
    trimmed.includes('\\[')
  ) {
    return false;
  }
  if (/^[A-Za-z][A-Za-z\s]{2,}:\s/.test(trimmed)) return false;
  if (
    /\b(?:where|when|with|from|that|this|into|then|and|for|the|gives|equals)\b/i.test(
      trimmed
    )
  ) {
    return false;
  }
  return /\\[a-zA-Z]+|[=^_]/.test(trimmed);
}

function parseMathSegments(
  input: string,
  asFormula = false,
  block = false
): TextSegment[] {
  const text = repairIncomingLatexText(input || '');
  if (!text.trim()) return [{ type: 'text', content: text }];

  if (asFormula && looksLikePureFormula(text)) {
    return [{ type: 'math', content: text.trim(), displayMode: block }];
  }

  // Match explicit delimiters in priority order: $$...$$, \[...\], \(...\), $...$
  // Supports multi-token chemistry formulas & fractions inside $...$ (including optional inner padding)
  const delimiterRegex =
    /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$(?:\\.|[^$\n])+?\$)/g;

  const segments: TextSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = delimiterRegex.exec(text)) !== null) {
    const token = match[0];

    // Guard against accidental currency matching like "$50 to $100" or empty "$ $"
    if (token.startsWith('$') && !token.startsWith('$$')) {
      const inner = token.slice(1, -1).trim();
      if (!inner || /^\d[\d,.]*\s+[a-zA-Z]{2,}/.test(inner)) {
        continue;
      }
      // If it starts/ends with space AND has no math signal (no \, ^, _, =, +, -, /, *), skip as plain prose
      const hasOuterPad = /^\s|\s$/.test(token.slice(1, -1));
      if (hasOuterPad && !/[\\^_=+\-*/()[\]{}]/.test(inner)) {
        continue;
      }
    }

    if (match.index > lastIndex) {
      segments.push(
        ...splitRawLatexInPlainText(text.slice(lastIndex, match.index))
      );
    }

    if (token.startsWith('$$') && token.endsWith('$$')) {
      segments.push({
        type: 'math',
        content: token.slice(2, -2).trim(),
        displayMode: true,
      });
    } else if (token.startsWith('\\[') && token.endsWith('\\]')) {
      segments.push({
        type: 'math',
        content: token.slice(2, -2).trim(),
        displayMode: true,
      });
    } else if (token.startsWith('\\(') && token.endsWith('\\)')) {
      segments.push({
        type: 'math',
        content: token.slice(2, -2).trim(),
        displayMode: false,
      });
    } else if (token.startsWith('$') && token.endsWith('$')) {
      segments.push({
        type: 'math',
        content: token.slice(1, -1).trim(),
        displayMode: false,
      });
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    segments.push(...splitRawLatexInPlainText(text.slice(lastIndex)));
  }

  return segments;
}

const KatexSpan = React.memo(function KatexSpan({
  latex,
  displayMode = false,
}: {
  latex: string;
  displayMode?: boolean;
}) {
  const rendered = useMemo<{ html: string | null; fallback: string }>(() => {
    const normalized = normalizeMathExpression(latex);
    if (!normalized) {
      return { html: null, fallback: '' };
    }
    try {
      // First validate cleanly with throwOnError: true so broken LaTeX never prints red KaTeX errors
      const html = katex.renderToString(normalized, {
        displayMode,
        throwOnError: true,
        strict: false,
        trust: false,
      });
      return { html, fallback: '' };
    } catch {
      // Attempt a lightweight brace-balance rescue if a trailing } was omitted
      const openCount = (normalized.match(/(?<!\\)\{/g) || []).length;
      const closeCount = (normalized.match(/(?<!\\)\}/g) || []).length;
      if (openCount > closeCount && openCount - closeCount <= 2) {
        try {
          const balanced = normalized + '}'.repeat(openCount - closeCount);
          const html = katex.renderToString(balanced, {
            displayMode,
            throwOnError: true,
            strict: false,
            trust: false,
          });
          return { html, fallback: '' };
        } catch {
          // Fall through to clean Unicode plain text fallback
        }
      }
      return { html: null, fallback: latexToReadablePlainText(normalized) };
    }
  }, [latex, displayMode]);

  if (rendered.html) {
    return (
      <span
        className={
          displayMode ? 'block my-2 overflow-x-auto max-w-full' : 'inline'
        }
        dangerouslySetInnerHTML={{ __html: rendered.html }}
      />
    );
  }

  return (
    <span
      className={
        displayMode
          ? 'block my-2 font-mono text-sm tracking-tight'
          : 'inline font-medium'
      }
    >
      {rendered.fallback}
    </span>
  );
});

const MathText = React.memo(function MathText({
  text,
  className,
  asFormula = false,
  block = false,
}: MathTextProps) {
  const segments = useMemo(
    () => parseMathSegments(text, asFormula, block),
    [text, asFormula, block]
  );

  return (
    <span className={className}>
      {segments.map((seg, idx) =>
        seg.type === 'math' ? (
          <KatexSpan
            key={idx}
            latex={seg.content}
            displayMode={Boolean(seg.displayMode)}
          />
        ) : (
          <React.Fragment key={idx}>{seg.content}</React.Fragment>
        )
      )}
    </span>
  );
});

export default MathText;
