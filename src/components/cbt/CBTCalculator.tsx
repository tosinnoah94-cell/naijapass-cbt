import React, { useCallback, useEffect, useState } from 'react';
import { Calculator, Delete, X, RotateCcw } from 'lucide-react';

interface CBTCalculatorProps {
  isOpen: boolean;
  onClose: () => void;
}

type AngleMode = 'DEG' | 'RAD';

type CalcToken =
  | { type: 'number'; value: number }
  | { type: 'ident'; value: string }
  | { type: 'op'; value: '+' | '-' | '*' | '/' | '^' | '%' }
  | { type: 'lparen' }
  | { type: 'rparen' };

function tokenizeExpression(input: string): CalcToken[] {
  const cleaned = input
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/π/g, 'pi')
    .replace(/√/g, 'sqrt')
    .trim();

  const rawTokens: CalcToken[] = [];
  let i = 0;

  while (i < cleaned.length) {
    const ch = cleaned[i];

    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    // Number literal (supports decimals & scientific notation like 1.6e-19)
    if (/[0-9.]/.test(ch)) {
      let start = i;
      let hasDot = ch === '.';
      i += 1;
      while (i < cleaned.length) {
        const c = cleaned[i];
        if (/[0-9]/.test(c)) {
          i += 1;
        } else if (c === '.' && !hasDot) {
          hasDot = true;
          i += 1;
        } else {
          break;
        }
      }

      // Optional exponent part e.g. 1.5e-3 or 2E+5
      if (i < cleaned.length && (cleaned[i] === 'e' || cleaned[i] === 'E')) {
        let expIdx = i + 1;
        if (
          expIdx < cleaned.length &&
          (cleaned[expIdx] === '+' || cleaned[expIdx] === '-')
        ) {
          expIdx += 1;
        }
        let digitStart = expIdx;
        while (expIdx < cleaned.length && /[0-9]/.test(cleaned[expIdx])) {
          expIdx += 1;
        }
        if (expIdx > digitStart) {
          i = expIdx;
        }
      }

      const numStr = cleaned.slice(start, i);
      const val = Number(numStr);
      if (!Number.isFinite(val)) {
        throw new Error('Invalid number');
      }
      rawTokens.push({ type: 'number', value: val });
      continue;
    }

    // Identifiers (sin, cos, tan, log, ln, sqrt, pi, e, ANS)
    if (/[a-zA-Z]/.test(ch)) {
      let start = i;
      i += 1;
      while (i < cleaned.length && /[a-zA-Z]/.test(cleaned[i])) {
        i += 1;
      }
      rawTokens.push({
        type: 'ident',
        value: cleaned.slice(start, i).toLowerCase(),
      });
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^' || ch === '%') {
      rawTokens.push({ type: 'op', value: ch });
      i += 1;
      continue;
    }

    if (ch === '(') {
      rawTokens.push({ type: 'lparen' });
      i += 1;
      continue;
    }

    if (ch === ')') {
      rawTokens.push({ type: 'rparen' });
      i += 1;
      continue;
    }

    throw new Error(`Unexpected symbol "${ch}"`);
  }

  // Insert implicit multiplication: e.g. 2pi, 3(4+5), (2+1)(3+4), 2sin(30), 2ans
  const withImplicitMul: CalcToken[] = [];
  for (let idx = 0; idx < rawTokens.length; idx += 1) {
    const curr = rawTokens[idx];
    const prev = withImplicitMul[withImplicitMul.length - 1];

    if (prev) {
      const prevIsValueEnd =
        prev.type === 'number' ||
        prev.type === 'rparen' ||
        (prev.type === 'op' && prev.value === '%') ||
        (prev.type === 'ident' &&
          (prev.value === 'pi' || prev.value === 'e' || prev.value === 'ans'));

      const currIsValueStart =
        curr.type === 'lparen' ||
        curr.type === 'ident' ||
        curr.type === 'number';

      if (prevIsValueEnd && currIsValueStart) {
        withImplicitMul.push({ type: 'op', value: '*' });
      }
    }

    withImplicitMul.push(curr);
  }

  return withImplicitMul;
}

function evaluateMathExpression(
  expression: string,
  angleMode: AngleMode,
  lastAnswer: number
): number {
  const tokens = tokenizeExpression(expression);
  if (tokens.length === 0) {
    return 0;
  }

  let pos = 0;

  const peek = (): CalcToken | undefined => tokens[pos];
  const consume = (): CalcToken => tokens[pos++];

  const toRadians = (val: number): number =>
    angleMode === 'DEG' ? (val * Math.PI) / 180 : val;
  const fromRadians = (val: number): number =>
    angleMode === 'DEG' ? (val * 180) / Math.PI : val;

  function parseAddSub(): number {
    let left = parseMulDiv();
    while (true) {
      const tok = peek();
      if (tok && tok.type === 'op' && (tok.value === '+' || tok.value === '-')) {
        consume();
        const right = parseMulDiv();
        left = tok.value === '+' ? left + right : left - right;
      } else {
        break;
      }
    }
    return left;
  }

  function parseMulDiv(): number {
    let left = parseUnary();
    while (true) {
      const tok = peek();
      if (tok && tok.type === 'op' && (tok.value === '*' || tok.value === '/')) {
        consume();
        const right = parseUnary();
        if (tok.value === '/') {
          if (right === 0) throw new Error('Cannot divide by zero');
          left /= right;
        } else {
          left *= right;
        }
      } else {
        break;
      }
    }
    return left;
  }

  function parseUnary(): number {
    const tok = peek();
    if (tok && tok.type === 'op' && (tok.value === '+' || tok.value === '-')) {
      consume();
      const val = parseUnary();
      return tok.value === '-' ? -val : val;
    }
    return parsePower();
  }

  function parsePower(): number {
    let base = parsePostfix();
    const tok = peek();
    if (tok && tok.type === 'op' && tok.value === '^') {
      consume();
      const exponent = parseUnary();
      const result = Math.pow(base, exponent);
      if (!Number.isFinite(result)) {
        throw new Error('Math domain error');
      }
      base = result;
    }
    return base;
  }

  function parsePostfix(): number {
    let val = parsePrimary();
    while (true) {
      const tok = peek();
      if (tok && tok.type === 'op' && tok.value === '%') {
        consume();
        val /= 100;
      } else {
        break;
      }
    }
    return val;
  }

  function parsePrimary(): number {
    const tok = peek();
    if (!tok) {
      throw new Error('Incomplete expression');
    }

    if (tok.type === 'number') {
      consume();
      return tok.value;
    }

    if (tok.type === 'lparen') {
      consume();
      const val = parseAddSub();
      const close = peek();
      if (!close || close.type !== 'rparen') {
        throw new Error('Missing closing parenthesis');
      }
      consume();
      return val;
    }

    if (tok.type === 'ident') {
      consume();
      const name = tok.value;
      if (name === 'pi') return Math.PI;
      if (name === 'e') return Math.E;
      if (name === 'ans') return lastAnswer;

      // Scientific function call: supports f(x) or f x
      let arg: number;
      if (peek()?.type === 'lparen') {
        consume();
        arg = parseAddSub();
        if (peek()?.type === 'rparen') {
          consume();
        }
      } else {
        arg = parseUnary();
      }

      switch (name) {
        case 'sin':
          return Math.sin(toRadians(arg));
        case 'cos':
          return Math.cos(toRadians(arg));
        case 'tan': {
          const rad = toRadians(arg);
          if (Math.abs(Math.cos(rad)) < 1e-12) {
            throw new Error('Undefined tan value');
          }
          return Math.tan(rad);
        }
        case 'asin':
          if (arg < -1 || arg > 1) throw new Error('Domain error');
          return fromRadians(Math.asin(arg));
        case 'acos':
          if (arg < -1 || arg > 1) throw new Error('Domain error');
          return fromRadians(Math.acos(arg));
        case 'atan':
          return fromRadians(Math.atan(arg));
        case 'sqrt':
          if (arg < 0) throw new Error('Square root of negative');
          return Math.sqrt(arg);
        case 'log':
          if (arg <= 0) throw new Error('Logarithm domain error');
          return Math.log10(arg);
        case 'ln':
          if (arg <= 0) throw new Error('Ln domain error');
          return Math.log(arg);
        case 'abs':
          return Math.abs(arg);
        default:
          throw new Error(`Unknown function "${name}"`);
      }
    }

    throw new Error('Syntax error');
  }

  const finalVal = parseAddSub();
  if (pos < tokens.length) {
    throw new Error('Unexpected token');
  }
  if (!Number.isFinite(finalVal)) {
    throw new Error('Math error');
  }

  // Eliminate tiny floating-point noise like sin(30°) = 0.49999999999999994
  const rounded = Number(finalVal.toPrecision(10));
  return Math.abs(rounded) < 1e-12 ? 0 : rounded;
}

function formatResult(value: number): string {
  if (!Number.isFinite(value)) return 'Error';
  if (Math.abs(value) >= 1e10 || (Math.abs(value) > 0 && Math.abs(value) < 1e-6)) {
    return value.toExponential(6).replace(/\.?0+e/, 'e');
  }
  return String(Number(value.toPrecision(10)));
}

export default function CBTCalculator({ isOpen, onClose }: CBTCalculatorProps) {
  const [expression, setExpression] = useState<string>('');
  const [resultDisplay, setResultDisplay] = useState<string>('0');
  const [lastAnswer, setLastAnswer] = useState<number>(0);
  const [angleMode, setAngleMode] = useState<AngleMode>('DEG');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [justEvaluated, setJustEvaluated] = useState<boolean>(false);

  const handleAppend = useCallback(
    (token: string, isOperator = false) => {
      setErrorMsg(null);
      setExpression((prev) => {
        if (justEvaluated) {
          setJustEvaluated(false);
          if (isOperator) {
            return `ANS${token}`;
          }
          return token;
        }
        return prev + token;
      });
    },
    [justEvaluated]
  );

  const handleClear = useCallback(() => {
    setExpression('');
    setResultDisplay('0');
    setErrorMsg(null);
    setJustEvaluated(false);
  }, []);

  const handleBackspace = useCallback(() => {
    setErrorMsg(null);
    setJustEvaluated(false);
    setExpression((prev) => {
      if (!prev) return '';
      const fnMatch = prev.match(/(sin\(|cos\(|tan\(|log\(|ln\(|sqrt\(|ANS)$/);
      if (fnMatch) {
        return prev.slice(0, prev.length - fnMatch[0].length);
      }
      return prev.slice(0, -1);
    });
  }, []);

  const handleEvaluate = useCallback(() => {
    const trimmed = expression.trim();
    if (!trimmed) return;

    // Auto-close any unclosed parentheses for student convenience
    const openCount = (trimmed.match(/\(/g) || []).length;
    const closeCount = (trimmed.match(/\)/g) || []).length;
    const balanced =
      openCount > closeCount
        ? trimmed + ')'.repeat(openCount - closeCount)
        : trimmed;

    try {
      const value = evaluateMathExpression(balanced, angleMode, lastAnswer);
      const formatted = formatResult(value);
      setLastAnswer(value);
      setResultDisplay(formatted);
      setExpression(balanced);
      setErrorMsg(null);
      setJustEvaluated(true);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Syntax Error');
    }
  }, [expression, angleMode, lastAnswer]);

  const handleReciprocal = useCallback(() => {
    setErrorMsg(null);
    setJustEvaluated(false);
    setExpression((prev) => (prev ? `1/(${prev})` : '1/('));
  }, []);

  const handleToggleSign = useCallback(() => {
    setErrorMsg(null);
    if (justEvaluated) {
      const negated = -lastAnswer;
      setLastAnswer(negated);
      setResultDisplay(formatResult(negated));
      setExpression(formatResult(negated));
      return;
    }
    setExpression((prev) => {
      if (!prev) return '-';
      if (prev.startsWith('-')) return prev.slice(1);
      return `-${prev}`;
    });
  }, [justEvaluated, lastAnswer]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'Enter' || e.key === '=') {
        e.preventDefault();
        handleEvaluate();
        return;
      }
      if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
        return;
      }
      if (e.key === 'Delete') {
        e.preventDefault();
        handleClear();
        return;
      }
      if (/^[0-9.]$/.test(e.key)) {
        e.preventDefault();
        handleAppend(e.key);
        return;
      }
      if (e.key === '+' || e.key === '-' || e.key === '^' || e.key === '%') {
        e.preventDefault();
        handleAppend(e.key, true);
        return;
      }
      if (e.key === '*') {
        e.preventDefault();
        handleAppend('×', true);
        return;
      }
      if (e.key === '/') {
        e.preventDefault();
        handleAppend('÷', true);
        return;
      }
      if (e.key === '(' || e.key === ')') {
        e.preventDefault();
        handleAppend(e.key);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, handleEvaluate, handleBackspace, handleClear, handleAppend]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-label="JAMB CBT Scientific Calculator"
      className="fixed bottom-4 right-4 z-50 w-[336px] sm:w-[364px] max-w-[calc(100vw-24px)] liquid-glass-elevated rounded-3xl overflow-hidden animate-modal-in"
    >
      {/* Calculator Header */}
      <div className="bg-zinc-100 dark:bg-[#09090B] border-b border-zinc-200 dark:border-white/10 text-zinc-950 dark:text-white px-4 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-500/[0.14] border border-emerald-500/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <Calculator className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs font-extrabold leading-none">CBT Calculator</p>
            <p className="text-[10px] text-zinc-500 dark:text-zinc-400 mt-0.5">
              Maths • Physics • Chemistry
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              setAngleMode((prev) => (prev === 'DEG' ? 'RAD' : 'DEG'))
            }
            className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/[0.14] hover:bg-emerald-100 dark:hover:bg-emerald-500/25 border border-emerald-500/40 text-[10px] font-mono font-extrabold text-emerald-700 dark:text-emerald-300 transition-colors"
            title="Toggle Degrees / Radians"
          >
            {angleMode}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close calculator"
            className="p-1.5 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* LCD Display */}
      <div className="p-4 bg-zinc-950 dark:bg-[#050507] border-b border-zinc-200 dark:border-white/10 text-right space-y-1">
        <div className="min-h-[20px] text-xs font-mono text-zinc-400 truncate">
          {expression || '0'}
        </div>
        <div
          className={`text-2xl font-mono font-extrabold tracking-tight tabular-nums truncate ${
            errorMsg ? 'text-red-400 text-base' : 'text-emerald-400'
          }`}
        >
          {errorMsg || resultDisplay}
        </div>
      </div>

      {/* Scientific Function Keys */}
      <div className="p-3 bg-zinc-50 dark:bg-[#121216] space-y-2">
        <div className="grid grid-cols-5 gap-1.5 text-[11px] font-extrabold">
          {[
            { label: 'sin', onClick: () => handleAppend('sin(') },
            { label: 'cos', onClick: () => handleAppend('cos(') },
            { label: 'tan', onClick: () => handleAppend('tan(') },
            { label: 'log', onClick: () => handleAppend('log(') },
            { label: 'ln', onClick: () => handleAppend('ln(') },
            { label: '√', onClick: () => handleAppend('sqrt(') },
            { label: 'x²', onClick: () => handleAppend('^2', true) },
            { label: 'xʸ', onClick: () => handleAppend('^', true) },
            { label: '1/x', onClick: handleReciprocal },
            { label: 'π', onClick: () => handleAppend('π') },
          ].map((btn) => (
            <button
              key={btn.label}
              type="button"
              onClick={btn.onClick}
              className="py-2 rounded-xl bg-white dark:bg-white/[0.06] hover:bg-emerald-50 dark:hover:bg-emerald-500/[0.14] text-zinc-800 dark:text-zinc-200 hover:text-emerald-700 dark:hover:text-emerald-300 border border-zinc-200 dark:border-white/10 hover:border-emerald-500/40 transition-colors"
            >
              {btn.label}
            </button>
          ))}
        </div>

        {/* Main Keypad */}
        <div className="grid grid-cols-4 gap-1.5 text-sm font-extrabold">
          <button
            type="button"
            onClick={handleClear}
            className="py-2.5 rounded-xl bg-red-500/12 dark:bg-red-500/18 hover:bg-red-500/25 border border-red-500/35 text-red-600 dark:text-red-300 flex items-center justify-center gap-1 text-xs transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>AC</span>
          </button>
          <button
            type="button"
            onClick={() => handleAppend('(')}
            className="py-2.5 rounded-xl bg-white dark:bg-white/[0.07] hover:bg-zinc-100 dark:hover:bg-white/[0.14] border border-zinc-200 dark:border-white/10 text-zinc-800 dark:text-zinc-200 transition-colors"
          >
            (
          </button>
          <button
            type="button"
            onClick={() => handleAppend(')')}
            className="py-2.5 rounded-xl bg-white dark:bg-white/[0.07] hover:bg-zinc-100 dark:hover:bg-white/[0.14] border border-zinc-200 dark:border-white/10 text-zinc-800 dark:text-zinc-200 transition-colors"
          >
            )
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            aria-label="Backspace"
            className="py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-700 dark:text-amber-300 flex items-center justify-center transition-colors"
          >
            <Delete className="w-4 h-4" />
          </button>

          {['7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => handleAppend(digit)}
              className="py-2.5 rounded-xl bg-white dark:bg-white/[0.08] hover:bg-zinc-100 dark:hover:bg-white/[0.16] text-zinc-950 dark:text-white border border-zinc-200 dark:border-white/12 font-mono transition-colors"
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleAppend('÷', true)}
            className="py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/[0.14] hover:bg-emerald-100 dark:hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 transition-colors"
          >
            ÷
          </button>

          {['4', '5', '6'].map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => handleAppend(digit)}
              className="py-2.5 rounded-xl bg-white dark:bg-white/[0.08] hover:bg-zinc-100 dark:hover:bg-white/[0.16] text-zinc-950 dark:text-white border border-zinc-200 dark:border-white/12 font-mono transition-colors"
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleAppend('×', true)}
            className="py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/[0.14] hover:bg-emerald-100 dark:hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 transition-colors"
          >
            ×
          </button>

          {['1', '2', '3'].map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => handleAppend(digit)}
              className="py-2.5 rounded-xl bg-white dark:bg-white/[0.08] hover:bg-zinc-100 dark:hover:bg-white/[0.16] text-zinc-950 dark:text-white border border-zinc-200 dark:border-white/12 font-mono transition-colors"
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleAppend('-', true)}
            className="py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/[0.14] hover:bg-emerald-100 dark:hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 transition-colors"
          >
            −
          </button>

          <button
            type="button"
            onClick={handleToggleSign}
            className="py-2.5 rounded-xl bg-white dark:bg-white/[0.08] hover:bg-zinc-100 dark:hover:bg-white/[0.16] text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-white/12 text-xs transition-colors"
          >
            +/−
          </button>
          <button
            type="button"
            onClick={() => handleAppend('0')}
            className="py-2.5 rounded-xl bg-white dark:bg-white/[0.08] hover:bg-zinc-100 dark:hover:bg-white/[0.16] text-zinc-950 dark:text-white border border-zinc-200 dark:border-white/12 font-mono transition-colors"
          >
            0
          </button>
          <button
            type="button"
            onClick={() => handleAppend('.')}
            className="py-2.5 rounded-xl bg-white dark:bg-white/[0.08] hover:bg-zinc-100 dark:hover:bg-white/[0.16] text-zinc-950 dark:text-white border border-zinc-200 dark:border-white/12 font-mono transition-colors"
          >
            .
          </button>
          <button
            type="button"
            onClick={() => handleAppend('+', true)}
            className="py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/[0.14] hover:bg-emerald-100 dark:hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 transition-colors"
          >
            +
          </button>

          <button
            type="button"
            onClick={() => handleAppend('ANS')}
            className="py-2.5 rounded-xl bg-white dark:bg-white/[0.07] hover:bg-zinc-100 dark:hover:bg-white/[0.14] border border-zinc-200 dark:border-white/10 text-zinc-800 dark:text-zinc-200 text-xs transition-colors"
          >
            ANS
          </button>
          <button
            type="button"
            onClick={() => handleAppend('%', true)}
            className="py-2.5 rounded-xl bg-white dark:bg-white/[0.07] hover:bg-zinc-100 dark:hover:bg-white/[0.14] border border-zinc-200 dark:border-white/10 text-zinc-800 dark:text-zinc-200 text-xs transition-colors"
          >
            %
          </button>
          <button
            type="button"
            onClick={handleEvaluate}
            className="liquid-btn-primary col-span-2 py-2.5 rounded-xl font-mono"
          >
            =
          </button>
        </div>

        <p className="text-[10px] text-zinc-500 dark:text-zinc-400 text-center font-semibold">
          Press <strong className="text-zinc-900 dark:text-zinc-200 font-mono">Esc</strong> to close • Exam shortcuts pause while open
        </p>
      </div>
    </div>
  );
}
