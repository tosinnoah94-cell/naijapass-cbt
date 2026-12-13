import React, { useLayoutEffect, useMemo, useRef } from 'react';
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
  'to',
  'mapsto',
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
  'simeq',
  'cong',
  'sim',
  'operatorname',
]);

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

  // Command with optional [...] and zero or more {...} arguments
  const cmd = readLatexCommand(str, pos);
  if (cmd) {
    pos = cmd.end;

    // Handle \begin{env}...\end{env}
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
    // Trig/log/operator followed immediately by another command or single var (e.g. \cos\theta, \sin x)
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

  // Consume any trailing subscripts / superscripts (e.g. ^2, _{i}, ^\circ)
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
 * Finds undelimited raw LaTeX expressions (e.g. \vec{AB}, \sqrt{x^2 + y^2 + z^2},
 * |\vec{a}| = \sqrt{a_x^2 + a_y^2}, \frac{\vec{a}}{|\vec{a}|}, \cos\theta) inside plain text.
 */
function splitRawLatexInPlainText(plain: string): TextSegment[] {
  if (!plain) return [];

  // Quick exit if no backslash and no simple superscript/subscript math
  const hasBackslash = plain.includes('\\');
  const hasCaretMath = /[A-Za-z0-9)\]]\^(?:\{[^}]+\}|[0-9+-]+)/.test(plain);
  if (!hasBackslash && !hasCaretMath) {
    return [{ type: 'text', content: plain }];
  }

  const segments: TextSegment[] = [];
  let cursor = 0;

  while (cursor < plain.length) {
    // Find next LaTeX command or caret expression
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
        // Walk back to start of base token (single var or number, not long English word)
        let baseStart = i - 1;
        if (/[0-9]/.test(plain[baseStart])) {
          while (baseStart > cursor && /[0-9.]/.test(plain[baseStart - 1])) {
            baseStart -= 1;
          }
        } else if (/[A-Za-z]/.test(plain[baseStart])) {
          // Ensure it isn't the end of a multi-letter word like "area^2" unless unit like "cm^2" / "m/s^2"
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

    // Expand backwards across tightly attached math prefixes like |, -, +, 2, single-var =
    let exprStart = matchStart;
    if (!isCaretOnly) {
      let back = exprStart;
      while (back > cursor) {
        const ch = plain[back - 1];
        if (ch === '|' || ch === '-' || ch === '+' || ch === '(') {
          // Include '(' only if matching ')' appears in the expression later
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
        // Handle preceding "= " with a single variable or |...| on the left (e.g. "u = \frac{...}")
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

    // Expand forwards across math atoms and operators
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

    // Continue consuming chained math tokens (operators, |, adjacent commands, single vars, numbers)
    while (exprEnd < plain.length) {
      let next = exprEnd;

      // Immediate closing vertical bar for magnitude |\vec{a}|
      if (plain[next] === '|') {
        exprEnd = next + 1;
        continue;
      }

      // Immediate adjacent command or math atom without space (e.g. |\vec{a}||\vec{b}|\cos\theta)
      if (plain[next] === '\\' && readLatexCommand(plain, next)) {
        const after = consumeMathAtom(plain, next);
        if (after > next) {
          exprEnd = after;
          continue;
        }
      }

      // Spaces followed by an operator or another LaTeX command
      let ws = next;
      while (ws < plain.length && plain[ws] === ' ') ws += 1;

      if (ws < plain.length && /[=+\-*/<>]/.test(plain[ws])) {
        // Avoid consuming hyphenated English prose like "\theta - based"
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
  // If it already contains explicit delimiters, let the delimiter parser handle it
  if (
    trimmed.includes('$') ||
    trimmed.includes('\\(') ||
    trimmed.includes('\\[')
  ) {
    return false;
  }
  // If it has a "Label: equation" prefix or long English prose words, use mixed parser
  if (/^[A-Za-z][A-Za-z\s]{2,}:\s/.test(trimmed)) return false;
  if (/\b(?:where|when|with|from|that|this|into|then|and|for|the|gives|equals)\b/i.test(trimmed)) {
    return false;
  }
  // Must contain some math indicator (LaTeX command, =, ^, _, |...|)
  return /\\[a-zA-Z]+|[=^_]/.test(trimmed);
}

function parseMathSegments(
  input: string,
  asFormula = false,
  block = false
): TextSegment[] {
  const text = input || '';
  if (!text.trim()) return [{ type: 'text', content: text }];

  if (asFormula && looksLikePureFormula(text)) {
    return [{ type: 'math', content: text.trim(), displayMode: block }];
  }

  // Match explicit delimiters in priority order: $$...$$, \[...\], \(...\), $...$
  const delimiterRegex =
    /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$(?!\s)(?:\\.|[^$\\])+?(?<!\s)\$)/g;

  const segments: TextSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = delimiterRegex.exec(text)) !== null) {
    const token = match[0];

    // Guard against accidental currency matching like "$50 to $100"
    if (token.startsWith('$') && !token.startsWith('$$')) {
      const inner = token.slice(1, -1);
      if (/\n/.test(inner) || /^\d[\d,.]*\s+[a-zA-Z]{2,}/.test(inner)) {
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

function KatexSpan({
  latex,
  displayMode = false,
}: {
  latex: string;
  displayMode?: boolean;
}) {
  const containerRef = useRef<HTMLSpanElement | null>(null);

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    try {
      katex.render(latex, el, {
        displayMode,
        throwOnError: false,
        strict: 'ignore',
        trust: false,
      });
    } catch {
      el.textContent = latex;
    }
  }, [latex, displayMode]);

  return (
    <span
      ref={containerRef}
      className={
        displayMode ? 'block my-2 overflow-x-auto max-w-full' : 'inline'
      }
    />
  );
}

export default function MathText({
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
}
