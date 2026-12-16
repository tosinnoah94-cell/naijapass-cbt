import React, { useMemo } from 'react';
import MathText from './MathText';

interface RichExplanationRendererProps {
  content: string;
  className?: string;
}

type BlockNode =
  | { type: 'heading'; level: number; text: string }
  | { type: 'display-math'; latex: string }
  | { type: 'blockquote'; lines: string[] }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: { num: string; text: string }[] }
  | { type: 'paragraph'; text: string };

/**
 * Renders inline Markdown formatting (**bold**, `code`, *italic*) while preserving
 * LaTeX math expressions via <MathText /> so KaTeX never breaks on asterisks inside math.
 */
function renderInlineMarkdownWithMath(text: string): React.ReactNode {
  if (!text) return null;

  // Split by math delimiters first so we never parse ** or * inside LaTeX expressions
  const mathSplitter =
    /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$(?:\\.|[^$\n])+?\$)/g;
  const parts = text.split(mathSplitter);

  return parts.map((part, idx) => {
    if (!part) return null;
    const isMathToken =
      (part.startsWith('$$') && part.endsWith('$$')) ||
      (part.startsWith('\\[') && part.endsWith('\\]')) ||
      (part.startsWith('\\(') && part.endsWith('\\)')) ||
      (part.startsWith('$') && part.endsWith('$') && part.length > 2);

    if (isMathToken) {
      return <MathText key={`m-${idx}`} text={part} />;
    }

    // Parse **bold** and `inline code` cleanly outside math
    const inlineTokenRegex = /(\*\*[^*\n]+?\*\*|`[^`\n]+?`)/g;
    const inlineParts = part.split(inlineTokenRegex);

    return (
      <React.Fragment key={`t-${idx}`}>
        {inlineParts.map((token, tIdx) => {
          if (!token) return null;
          if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
            return (
              <strong
                key={tIdx}
                className="font-extrabold text-zinc-950 dark:text-white"
              >
                <MathText text={token.slice(2, -2)} />
              </strong>
            );
          }
          if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
            return (
              <code
                key={tIdx}
                className="px-1.5 py-0.5 rounded-md bg-zinc-100 dark:bg-white/10 border border-zinc-200 dark:border-white/10 font-mono text-[0.9em] text-emerald-700 dark:text-emerald-300"
              >
                {token.slice(1, -1)}
              </code>
            );
          }
          return <MathText key={tIdx} text={token} />;
        })}
      </React.Fragment>
    );
  });
}

function parseMarkdownBlocks(raw: string): BlockNode[] {
  const normalized = (raw || '').replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const lines = normalized.split('\n');
  const blocks: BlockNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Horizontal rules
    if (/^[-*_]{3,}$/.test(trimmed)) {
      i += 1;
      continue;
    }

    // Multi-line or single-line display math block $$...$$
    if (trimmed.startsWith('$$')) {
      if (trimmed.endsWith('$$') && trimmed.length > 4) {
        blocks.push({ type: 'display-math', latex: trimmed });
        i += 1;
        continue;
      }
      const mathLines = [trimmed];
      i += 1;
      while (i < lines.length) {
        mathLines.push(lines[i]);
        if (lines[i].trim().endsWith('$$')) {
          i += 1;
          break;
        }
        i += 1;
      }
      blocks.push({ type: 'display-math', latex: mathLines.join('\n') });
      continue;
    }

    // Markdown heading (#, ##, ###, ####)
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      blocks.push({
        type: 'heading',
        level: headingMatch[1].length,
        text: headingMatch[2].replace(/\*\*/g, '').trim(),
      });
      i += 1;
      continue;
    }

    // Standalone numbered/labeled section title like "**1. Core Concept & Intuition**" or "Core Concept & Simple Intuition:"
    const standaloneSectionMatch = trimmed.match(
      /^(?:\*\*)?(\d+\.\s+)?(Core Concept[^:\n]*|Step-by-Step[^:\n]*|Option-by-Option[^:\n]*|Key Takeaway[^:\n]*|JAMB\s*\/\s*WAEC[^:\n]*|Chief Examiner[^:\n]*|Deep First-Principles[^:\n]*|Common Mistakes[^:\n]*):?(?:\*\*)?$/i
    );
    if (standaloneSectionMatch) {
      const cleanTitle = trimmed
        .replace(/^\*\*/, '')
        .replace(/\*\*$/, '')
        .replace(/:$/, '')
        .trim();
      blocks.push({ type: 'heading', level: 3, text: cleanTitle });
      i += 1;
      continue;
    }

    // Blockquote lines (> ...)
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({ type: 'blockquote', lines: quoteLines });
      continue;
    }

    // Unordered list (- , * , • )
    if (/^(?:[-*•])\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length) {
        const cur = lines[i].trim();
        if (/^(?:[-*•])\s+/.test(cur)) {
          items.push(cur.replace(/^(?:[-*•])\s+/, ''));
          i += 1;
        } else if (
          cur &&
          !cur.startsWith('#') &&
          !cur.startsWith('>') &&
          !cur.startsWith('$$') &&
          !/^\d+[.)]\s+/.test(cur) &&
          lines[i].startsWith('  ') &&
          items.length > 0
        ) {
          items[items.length - 1] = `${items[items.length - 1]} ${cur}`;
          i += 1;
        } else {
          break;
        }
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    // Ordered list (1. , 2. , etc.)
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: { num: string; text: string }[] = [];
      while (i < lines.length) {
        const cur = lines[i].trim();
        const m = cur.match(/^(\d+)[.)]\s+(.+)$/);
        if (m) {
          items.push({ num: m[1], text: m[2] });
          i += 1;
        } else if (
          cur &&
          !cur.startsWith('#') &&
          !cur.startsWith('>') &&
          !cur.startsWith('$$') &&
          !/^(?:[-*•])\s+/.test(cur) &&
          lines[i].startsWith('  ') &&
          items.length > 0
        ) {
          items[items.length - 1].text = `${items[items.length - 1].text} ${cur}`;
          i += 1;
        } else {
          break;
        }
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    // Regular paragraph (group contiguous non-structural lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i].trim();
      if (
        !cur ||
        /^[-*_]{3,}$/.test(cur) ||
        cur.startsWith('#') ||
        cur.startsWith('>') ||
        cur.startsWith('$$') ||
        /^(?:[-*•])\s+/.test(cur) ||
        /^\d+[.)]\s+/.test(cur)
      ) {
        break;
      }
      paraLines.push(cur);
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: 'paragraph', text: paraLines.join('\n') });
    }
  }

  return blocks;
}

function getHeadingAccent(text: string): {
  badgeClass: string;
  titleClass: string;
} {
  const lower = text.toLowerCase();
  if (lower.includes('examiner') || lower.includes('trap') || lower.includes('mistake')) {
    return {
      badgeClass:
        'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300',
      titleClass: 'text-amber-800 dark:text-amber-300',
    };
  }
  if (lower.includes('option-by-option') || lower.includes('option')) {
    return {
      badgeClass:
        'bg-zinc-200/80 dark:bg-white/10 border-zinc-300 dark:border-white/20 text-zinc-800 dark:text-zinc-200',
      titleClass: 'text-zinc-950 dark:text-white',
    };
  }
  return {
    badgeClass:
      'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300',
    titleClass: 'text-emerald-800 dark:text-emerald-300',
  };
}

const RichExplanationRenderer = React.memo(function RichExplanationRenderer({
  content,
  className = '',
}: RichExplanationRendererProps) {
  const blocks = useMemo(() => parseMarkdownBlocks(content), [content]);

  if (blocks.length === 0) {
    return null;
  }

  return (
    <div
      className={`space-y-3.5 text-xs sm:text-sm leading-relaxed text-zinc-800 dark:text-zinc-200 break-words ${className}`}
    >
      {blocks.map((block, idx) => {
        if (block.type === 'heading') {
          const numbered = block.text.match(/^(\d+)\.\s+(.+)$/);
          const accent = getHeadingAccent(block.text);

          return (
            <div
              key={idx}
              className={`flex items-center gap-2 ${
                idx > 0
                  ? 'pt-3 mt-1 border-t border-zinc-200/80 dark:border-white/10'
                  : ''
              }`}
            >
              {numbered ? (
                <span
                  className={`inline-flex items-center justify-center w-5 h-5 rounded-md border text-[11px] font-black shrink-0 tabular-nums ${accent.badgeClass}`}
                >
                  {numbered[1]}
                </span>
              ) : null}
              <h4
                className={`text-xs sm:text-[13px] font-extrabold uppercase tracking-wider leading-snug ${accent.titleClass}`}
              >
                <MathText text={numbered ? numbered[2] : block.text} />
              </h4>
            </div>
          );
        }

        if (block.type === 'display-math') {
          return (
            <div
              key={idx}
              className="my-2 px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#09090B]/85 border border-zinc-200 dark:border-white/10 overflow-x-auto max-w-full"
            >
              <MathText text={block.latex} />
            </div>
          );
        }

        if (block.type === 'blockquote') {
          return (
            <blockquote
              key={idx}
              className="pl-3.5 pr-3 py-2.5 rounded-r-xl border-l-3 border-emerald-500 bg-emerald-50/70 dark:bg-emerald-500/[0.08] text-zinc-800 dark:text-zinc-100 space-y-1"
            >
              {block.lines.map((line, lIdx) => (
                <p key={lIdx} className="leading-relaxed">
                  {renderInlineMarkdownWithMath(line)}
                </p>
              ))}
            </blockquote>
          );
        }

        if (block.type === 'ul') {
          return (
            <ul key={idx} className="space-y-2">
              {block.items.map((item, iIdx) => {
                // Highlight Option A/B/C/D rows cleanly
                const optionMatch = item.match(
                  /^(?:\*\*)?Option\s+([A-D])(?:\*\*)?\s*[:\-—]\s*([\s\S]+)$/i
                );
                if (optionMatch) {
                  const optLetter = optionMatch[1].toUpperCase();
                  const optBody = optionMatch[2];
                  const isMarkedCorrect =
                    /\b(correct|right answer|correct option)\b/i.test(
                      optBody.slice(0, 75)
                    ) && !/\b(incorrect|not correct|wrong)\b/i.test(optBody.slice(0, 75));

                  return (
                    <li
                      key={iIdx}
                      className={`flex items-start gap-2.5 p-2.5 rounded-xl border ${
                        isMarkedCorrect
                          ? 'bg-emerald-50/80 dark:bg-emerald-500/[0.1] border-emerald-300 dark:border-emerald-500/35'
                          : 'bg-zinc-50/80 dark:bg-white/[0.03] border-zinc-200/80 dark:border-white/[0.08]'
                      }`}
                    >
                      <span
                        className={`inline-flex items-center justify-center w-6 h-6 rounded-lg text-[11px] font-black shrink-0 mt-0.5 ${
                          isMarkedCorrect
                            ? 'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-[#02130C]'
                            : 'bg-zinc-200 dark:bg-white/10 text-zinc-800 dark:text-zinc-200'
                        }`}
                      >
                        {optLetter}
                      </span>
                      <div className="min-w-0 flex-1 leading-relaxed">
                        {renderInlineMarkdownWithMath(optBody)}
                      </div>
                    </li>
                  );
                }

                return (
                  <li key={iIdx} className="flex items-start gap-2.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0 mt-2" />
                    <div className="min-w-0 flex-1 leading-relaxed">
                      {renderInlineMarkdownWithMath(item)}
                    </div>
                  </li>
                );
              })}
            </ul>
          );
        }

        if (block.type === 'ol') {
          return (
            <ol key={idx} className="space-y-2">
              {block.items.map((item, iIdx) => (
                <li key={iIdx} className="flex items-start gap-2.5">
                  <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1 rounded-md bg-emerald-500/12 border border-emerald-500/30 text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300 shrink-0 mt-0.5 tabular-nums">
                    {item.num}
                  </span>
                  <div className="min-w-0 flex-1 leading-relaxed">
                    {renderInlineMarkdownWithMath(item.text)}
                  </div>
                </li>
              ))}
            </ol>
          );
        }

        return (
          <p key={idx} className="leading-relaxed whitespace-pre-line">
            {renderInlineMarkdownWithMath(block.text)}
          </p>
        );
      })}
    </div>
  );
});

export default RichExplanationRenderer;
