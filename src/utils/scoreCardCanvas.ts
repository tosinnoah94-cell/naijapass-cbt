export interface ExamScoreCardSubjectRow {
  subject: string;
  score: number;
  maxScore: number; // 100 for UTME or percentage
  correct: number;
  total: number;
}

export interface ExamScoreCardData {
  variant: 'exam';
  studentName: string;
  classLevel: string;
  examTitle: string;
  isUtmeMock: boolean;
  utmeAggregate?: number | null;
  utmeRemark?: string;
  percentage: number;
  correctCount: number;
  totalQuestions: number;
  timeSpentLabel: string;
  subjectRows: ExamScoreCardSubjectRow[];
  dateLabel?: string;
}

export interface LeaderboardScoreCardData {
  variant: 'leaderboard';
  studentName: string;
  classLevel: string;
  department: string;
  periodTitle: string; // e.g. "Chart of the Week" | "Chart of the Month"
  scopeLabel: string; // e.g. "All Classes" | "SS3"
  rank: number;
  totalPoints: number;
  averageScore: number;
  bestScore: number;
  examsCompleted: number;
  dateLabel?: string;
}

export type ScoreCardData = ExamScoreCardData | LeaderboardScoreCardData;

const CARD_WIDTH = 1080;
const CARD_HEIGHT = 1350;
const NAVY = '#123D83';
const NAVY_DARK = '#0B2757';
const GREEN = '#19A66A';
const GREEN_LIGHT = '#34D399';
const SLATE_900 = '#0F172A';
const SLATE_600 = '#475569';
const SLATE_400 = '#94A3B8';
const SLATE_200 = '#E2E8F0';
const SLATE_100 = '#F1F5F9';
const BRAND_URL = 'naijapass-cbt.vercel.app';

const FONT_FAMILY =
  "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  const cleaned = text.trim();
  if (ctx.measureText(cleaned).width <= maxWidth) return cleaned;
  let end = cleaned.length;
  while (end > 1 && ctx.measureText(`${cleaned.slice(0, end)}…`).width > maxWidth) {
    end -= 1;
  }
  return `${cleaned.slice(0, end).trimEnd()}…`;
}

function drawGraduationCapBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number
): void {
  // Emerald rounded square
  drawRoundedRect(ctx, x, y, size, size, size * 0.24);
  ctx.fillStyle = GREEN;
  ctx.fill();

  const cx = x + size / 2;
  const cy = y + size / 2;
  const s = size * 0.34;

  // Mortarboard diamond
  ctx.beginPath();
  ctx.moveTo(cx, cy - s * 0.72);
  ctx.lineTo(cx + s * 1.1, cy - s * 0.12);
  ctx.lineTo(cx, cy + s * 0.45);
  ctx.lineTo(cx - s * 1.1, cy - s * 0.12);
  ctx.closePath();
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  // Crown under-cap
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.62, cy + s * 0.22);
  ctx.lineTo(cx - s * 0.62, cy + s * 0.62);
  ctx.quadraticCurveTo(cx, cy + s * 0.95, cx + s * 0.62, cy + s * 0.62);
  ctx.lineTo(cx + s * 0.62, cy + s * 0.22);
  ctx.lineTo(cx, cy + s * 0.56);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.fill();

  // Tassel line
  ctx.beginPath();
  ctx.moveTo(cx + s * 0.95, cy - s * 0.04);
  ctx.lineTo(cx + s * 0.95, cy + s * 0.62);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = Math.max(2, size * 0.045);
  ctx.lineCap = 'round';
  ctx.stroke();
}

function drawStatTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  value: string,
  accentColor: string = NAVY
): void {
  drawRoundedRect(ctx, x, y, w, h, 24);
  ctx.fillStyle = SLATE_100;
  ctx.fill();
  ctx.strokeStyle = SLATE_200;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = SLATE_600;
  ctx.font = `700 22px ${FONT_FAMILY}`;
  ctx.textAlign = 'left';
  ctx.fillText(label.toUpperCase(), x + 28, y + 48);

  ctx.fillStyle = accentColor;
  ctx.font = `800 44px ${FONT_FAMILY}`;
  ctx.fillText(truncateText(ctx, value, w - 56), x + 28, y + 106);
}

export function renderScoreCardToDataUrl(data: ScoreCardData): string {
  const canvas = document.createElement('canvas');
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize HTML5 canvas for score card.');
  }

  // 1. Background Navy Gradient
  const bgGrad = ctx.createLinearGradient(0, 0, CARD_WIDTH, CARD_HEIGHT);
  bgGrad.addColorStop(0, NAVY);
  bgGrad.addColorStop(1, NAVY_DARK);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // Subtle decorative geometry
  ctx.save();
  ctx.fillStyle = 'rgba(25, 166, 106, 0.14)';
  ctx.beginPath();
  ctx.arc(CARD_WIDTH - 90, 120, 260, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
  ctx.beginPath();
  ctx.arc(110, CARD_HEIGHT - 160, 290, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Top Emerald Accent Strip
  ctx.fillStyle = GREEN;
  ctx.fillRect(0, 0, CARD_WIDTH, 14);

  // 2. Brand Header
  drawGraduationCapBadge(ctx, 68, 62, 74);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `900 40px ${FONT_FAMILY}`;
  ctx.fillText('NaijaPass', 162, 104);
  const npWidth = ctx.measureText('NaijaPass ').width;
  ctx.fillStyle = GREEN_LIGHT;
  ctx.fillText('CBT', 162 + npWidth, 104);

  ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
  ctx.font = `600 22px ${FONT_FAMILY}`;
  ctx.fillText(
    data.variant === 'leaderboard'
      ? 'NATIONAL SCHOLAR LEADERBOARD'
      : 'VERIFIED CBT SCORE CARD',
    162,
    134
  );

  // Date on top-right
  const displayDate =
    data.dateLabel ||
    new Date().toLocaleDateString('en-NG', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(226, 232, 240, 0.9)';
  ctx.font = `700 22px ${FONT_FAMILY}`;
  ctx.fillText(displayDate, CARD_WIDTH - 68, 112);

  // 3. Main White Card Surface
  const cardX = 56;
  const cardY = 178;
  const cardW = CARD_WIDTH - 112;
  const cardH = 1018;

  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 40);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  // Student Identity Row inside Card
  const innerX = cardX + 52;
  const innerW = cardW - 104;

  ctx.textAlign = 'left';
  ctx.fillStyle = GREEN;
  ctx.font = `800 22px ${FONT_FAMILY}`;
  const kicker =
    data.variant === 'leaderboard'
      ? `${data.periodTitle.toUpperCase()}  ·  ${data.scopeLabel.toUpperCase()}`
      : data.examTitle.toUpperCase();
  ctx.fillText(truncateText(ctx, kicker, innerW), innerX, cardY + 64);

  ctx.fillStyle = SLATE_900;
  ctx.font = `900 46px ${FONT_FAMILY}`;
  ctx.fillText(
    truncateText(ctx, data.studentName || 'NaijaPass Scholar', innerW),
    innerX,
    cardY + 122
  );

  ctx.fillStyle = SLATE_600;
  ctx.font = `600 24px ${FONT_FAMILY}`;
  const subMeta =
    data.variant === 'leaderboard'
      ? `${data.classLevel}  ·  ${data.department}`
      : `${data.classLevel} Candidate  ·  NaijaPass CBT`;
  ctx.fillText(truncateText(ctx, subMeta, innerW), innerX, cardY + 160);

  // 4. Hero Score / Rank Banner inside Card
  const heroX = innerX;
  const heroY = cardY + 194;
  const heroW = innerW;
  const heroH = 264;

  drawRoundedRect(ctx, heroX, heroY, heroW, heroH, 32);
  const heroGrad = ctx.createLinearGradient(heroX, heroY, heroX + heroW, heroY + heroH);
  heroGrad.addColorStop(0, NAVY);
  heroGrad.addColorStop(1, '#1A4FA3');
  ctx.fillStyle = heroGrad;
  ctx.fill();

  // Subtle emerald stripe on left of hero banner
  drawRoundedRect(ctx, heroX, heroY, 16, heroH, 8);
  ctx.fillStyle = GREEN;
  ctx.fill();

  if (data.variant === 'exam') {
    if (data.isUtmeMock && typeof data.utmeAggregate === 'number') {
      ctx.textAlign = 'left';
      ctx.fillStyle = GREEN_LIGHT;
      ctx.font = `800 22px ${FONT_FAMILY}`;
      ctx.fillText('JAMB UTME AGGREGATE SCORE', heroX + 48, heroY + 56);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = `900 108px ${FONT_FAMILY}`;
      const aggText = `${data.utmeAggregate}`;
      ctx.fillText(aggText, heroX + 48, heroY + 168);
      const aggW = ctx.measureText(aggText).width;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.font = `800 48px ${FONT_FAMILY}`;
      ctx.fillText(' / 400', heroX + 52 + aggW, heroY + 168);

      ctx.fillStyle = '#E2E8F0';
      ctx.font = `700 24px ${FONT_FAMILY}`;
      const remark =
        data.utmeRemark || `${data.percentage}% Overall Accuracy`;
      ctx.fillText(
        truncateText(
          ctx,
          `${remark}  ·  ${data.correctCount}/${data.totalQuestions} Correct`,
          heroW - 96
        ),
        heroX + 48,
        heroY + 224
      );
    } else {
      ctx.textAlign = 'left';
      ctx.fillStyle = GREEN_LIGHT;
      ctx.font = `800 22px ${FONT_FAMILY}`;
      ctx.fillText('OVERALL CBT SCORE', heroX + 48, heroY + 56);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = `900 112px ${FONT_FAMILY}`;
      ctx.fillText(`${data.percentage}%`, heroX + 48, heroY + 170);

      const primarySubject =
        data.subjectRows.length === 1
          ? data.subjectRows[0].subject
          : `${data.subjectRows.length} Subjects Tested`;

      ctx.fillStyle = '#E2E8F0';
      ctx.font = `700 25px ${FONT_FAMILY}`;
      ctx.fillText(
        truncateText(
          ctx,
          `${primarySubject}  ·  ${data.correctCount}/${data.totalQuestions} Correct  ·  ${data.timeSpentLabel}`,
          heroW - 96
        ),
        heroX + 48,
        heroY + 224
      );
    }
  } else {
    // Leaderboard Standing Hero
    ctx.textAlign = 'left';
    ctx.fillStyle = GREEN_LIGHT;
    ctx.font = `800 22px ${FONT_FAMILY}`;
    ctx.fillText('CURRENT NATIONAL STANDING', heroX + 48, heroY + 56);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `900 114px ${FONT_FAMILY}`;
    ctx.fillText(`#${data.rank}`, heroX + 48, heroY + 174);

    // Points block on right of hero
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
    ctx.font = `700 22px ${FONT_FAMILY}`;
    ctx.fillText('TOTAL POINTS', heroX + heroW - 48, heroY + 88);

    ctx.fillStyle = GREEN_LIGHT;
    ctx.font = `900 64px ${FONT_FAMILY}`;
    ctx.fillText(
      data.totalPoints.toLocaleString(),
      heroX + heroW - 48,
      heroY + 162
    );

    ctx.textAlign = 'left';
    ctx.fillStyle = '#E2E8F0';
    ctx.font = `700 24px ${FONT_FAMILY}`;
    ctx.fillText(
      `${data.periodTitle}  ·  ${data.examsCompleted} ${
        data.examsCompleted === 1 ? 'Exam' : 'Exams'
      } Completed`,
      heroX + 48,
      heroY + 226
    );
  }

  // 5. Breakdown / Stats Section
  const sectionY = heroY + heroH + 46;

  if (data.variant === 'exam' && data.subjectRows.length > 1) {
    ctx.textAlign = 'left';
    ctx.fillStyle = SLATE_600;
    ctx.font = `800 22px ${FONT_FAMILY}`;
    ctx.fillText(
      data.isUtmeMock
        ? '4-SUBJECT UTME BREAKDOWN (/100 EACH)'
        : 'SUBJECT PERFORMANCE BREAKDOWN',
      innerX,
      sectionY + 22
    );

    const rowsToShow = data.subjectRows.slice(0, 4);
    const rowHeight = 96;
    const rowGap = 18;

    rowsToShow.forEach((row, index) => {
      const ry = sectionY + 46 + index * (rowHeight + rowGap);
      drawRoundedRect(ctx, innerX, ry, innerW, rowHeight, 22);
      ctx.fillStyle = SLATE_100;
      ctx.fill();
      ctx.strokeStyle = SLATE_200;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Subject name
      ctx.textAlign = 'left';
      ctx.fillStyle = NAVY;
      ctx.font = `800 28px ${FONT_FAMILY}`;
      ctx.fillText(
        truncateText(ctx, row.subject, innerW - 240),
        innerX + 28,
        ry + 44
      );

      // Score right-aligned
      ctx.textAlign = 'right';
      ctx.fillStyle = GREEN;
      ctx.font = `900 32px ${FONT_FAMILY}`;
      const scoreLabel = data.isUtmeMock
        ? `${row.score} / 100`
        : `${row.score}%`;
      ctx.fillText(scoreLabel, innerX + innerW - 28, ry + 44);

      // Progress bar track
      const barX = innerX + 28;
      const barY = ry + 64;
      const barW = innerW - 56;
      const barH = 14;
      drawRoundedRect(ctx, barX, barY, barW, barH, 7);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();

      const fillPct = Math.max(4, Math.min(100, row.score));
      drawRoundedRect(ctx, barX, barY, (barW * fillPct) / 100, barH, 7);
      ctx.fillStyle = GREEN;
      ctx.fill();
    });
  } else if (data.variant === 'exam') {
    ctx.textAlign = 'left';
    ctx.fillStyle = SLATE_600;
    ctx.font = `800 22px ${FONT_FAMILY}`;
    ctx.fillText('PERFORMANCE HIGHLIGHTS', innerX, sectionY + 22);

    const tileGap = 24;
    const tileW = (innerW - tileGap) / 2;
    const tileH = 152;
    const row1Y = sectionY + 50;
    const row2Y = row1Y + tileH + tileGap;

    const subjectName = data.subjectRows[0]?.subject || 'CBT Practice';
    drawStatTile(ctx, innerX, row1Y, tileW, tileH, 'Subject', subjectName, NAVY);
    drawStatTile(
      ctx,
      innerX + tileW + tileGap,
      row1Y,
      tileW,
      tileH,
      'Score',
      `${data.correctCount} / ${data.totalQuestions}`,
      GREEN
    );
    drawStatTile(
      ctx,
      innerX,
      row2Y,
      tileW,
      tileH,
      'Accuracy Rate',
      `${data.percentage}%`,
      GREEN
    );
    drawStatTile(
      ctx,
      innerX + tileW + tileGap,
      row2Y,
      tileW,
      tileH,
      'Time Spent',
      data.timeSpentLabel,
      NAVY
    );
  } else {
    ctx.textAlign = 'left';
    ctx.fillStyle = SLATE_600;
    ctx.font = `800 22px ${FONT_FAMILY}`;
    ctx.fillText('SCHOLAR PERFORMANCE STATS', innerX, sectionY + 22);

    const tileGap = 24;
    const tileW = (innerW - tileGap) / 2;
    const tileH = 152;
    const row1Y = sectionY + 50;
    const row2Y = row1Y + tileH + tileGap;

    const avgLabel = Number.isInteger(data.averageScore)
      ? `${data.averageScore}%`
      : `${data.averageScore.toFixed(1)}%`;
    const bestLabel = Number.isInteger(data.bestScore)
      ? `${data.bestScore}%`
      : `${data.bestScore.toFixed(1)}%`;

    drawStatTile(
      ctx,
      innerX,
      row1Y,
      tileW,
      tileH,
      'Average Score',
      avgLabel,
      GREEN
    );
    drawStatTile(
      ctx,
      innerX + tileW + tileGap,
      row1Y,
      tileW,
      tileH,
      'Best Score',
      bestLabel,
      NAVY
    );
    drawStatTile(
      ctx,
      innerX,
      row2Y,
      tileW,
      tileH,
      'Exams Completed',
      String(data.examsCompleted),
      NAVY
    );
    drawStatTile(
      ctx,
      innerX + tileW + tileGap,
      row2Y,
      tileW,
      tileH,
      'Class Scope',
      data.scopeLabel,
      GREEN
    );
  }

  // Subtle verification line at bottom of white card
  ctx.textAlign = 'center';
  ctx.fillStyle = SLATE_400;
  ctx.font = `600 20px ${FONT_FAMILY}`;
  ctx.fillText(
    'Generated on NaijaPass CBT — Nigerian JAMB UTME, WAEC & NECO Practice Platform',
    CARD_WIDTH / 2,
    cardY + cardH - 36
  );

  // 6. Brand Footer on Navy Canvas
  ctx.textAlign = 'center';
  ctx.fillStyle = GREEN_LIGHT;
  ctx.font = `900 34px ${FONT_FAMILY}`;
  ctx.fillText(BRAND_URL, CARD_WIDTH / 2, CARD_HEIGHT - 84);

  ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
  ctx.font = `600 22px ${FONT_FAMILY}`;
  ctx.fillText(
    'Prepare Smarter. Practise Better. Pass with Confidence.',
    CARD_WIDTH / 2,
    CARD_HEIGHT - 44
  );

  return canvas.toDataURL('image/png');
}

export async function dataUrlToPngFile(
  dataUrl: string,
  filename: string
): Promise<File> {
  const response = await fetch(dataUrl);
  const blob = await response.blob();
  return new File([blob], filename, { type: 'image/png' });
}

export function buildWhatsAppShareText(data: ScoreCardData): string {
  if (data.variant === 'exam') {
    if (data.isUtmeMock && typeof data.utmeAggregate === 'number') {
      const breakdown = data.subjectRows
        .map((r) => `• ${r.subject}: ${r.score}/100`)
        .join('\n');
      return `I just scored ${data.utmeAggregate}/400 on the NaijaPass JAMB UTME 4-Subject Mock!\n\n${breakdown}\n\nTry a free timed CBT mock at https://${BRAND_URL}`;
    }

    const subj =
      data.subjectRows.length === 1
        ? data.subjectRows[0].subject
        : `${data.subjectRows.length} subjects`;
    return `I just scored ${data.percentage}% (${data.correctCount}/${data.totalQuestions}) in ${subj} on NaijaPass CBT!\n\nPractise past questions & timed mocks at https://${BRAND_URL}`;
  }

  return `I'm ranked #${data.rank} on the NaijaPass CBT ${data.periodTitle} (${data.totalPoints.toLocaleString()} pts, ${data.averageScore}% avg)!\n\nJoin the leaderboard at https://${BRAND_URL}`;
}
