const DEFAULT_SUPPORT_WHATSAPP = '2349012329777';
const DEFAULT_SUPPORT_EMAIL = 'cbtnaija1795pass@gmail.com';

export interface StudentSupportContext {
  studentName?: string | null;
  classLevel?: string | null;
  section?: string | null;
  extraDetail?: string | null;
}

export interface SupportContacts {
  whatsappDigits: string;
  email: string;
  hasAnyContact: boolean;
  buildWhatsAppUrl: (prefillMessage?: string) => string;
  buildMailtoUrl: (subject?: string, body?: string) => string;
  buildStudentWhatsAppUrl: (context?: StudentSupportContext) => string;
  buildStudentEmailUrl: (context?: StudentSupportContext) => string;
}

const SECTION_LABELS: Record<string, string> = {
  dashboard: 'Dashboard',
  'practice-cbt': 'Practice CBT',
  compete: 'Compete Leaderboard',
  'mistake-bank': 'Mistake Bank',
  'study-assistant': 'Study Assistant',
  subjects: 'Subjects',
  'my-results': 'My Results',
  bookmarks: 'Bookmarks',
  subscription: 'Subscription',
  settings: 'Settings',
};

export function formatSupportSectionLabel(section?: string | null): string {
  if (!section || !section.trim()) return 'NaijaPass CBT';
  const key = section.trim().toLowerCase();
  return SECTION_LABELS[key] || section.trim();
}

export function getSupportContacts(): SupportContacts {
  const rawWhatsapp = (import.meta.env.VITE_SUPPORT_WHATSAPP || '').trim();
  const parsedDigits = rawWhatsapp.replace(/\D/g, '');
  const whatsappDigits =
    parsedDigits.length >= 7 ? parsedDigits : DEFAULT_SUPPORT_WHATSAPP;

  const rawEmail = (import.meta.env.VITE_SUPPORT_EMAIL || '').trim();
  const email =
    rawEmail.includes('@') && rawEmail.includes('.')
      ? rawEmail
      : DEFAULT_SUPPORT_EMAIL;

  const buildWhatsAppUrl = (prefillMessage?: string): string => {
    const text = (
      prefillMessage ||
      'Hi NaijaPass Support, I need help with my account or practice session.'
    ).trim();
    return `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(text)}`;
  };

  const buildMailtoUrl = (subject?: string, body?: string): string => {
    const params: string[] = [];
    if (subject?.trim()) {
      params.push(`subject=${encodeURIComponent(subject.trim())}`);
    }
    if (body?.trim()) {
      params.push(`body=${encodeURIComponent(body.trim())}`);
    }
    return params.length > 0
      ? `mailto:${email}?${params.join('&')}`
      : `mailto:${email}`;
  };

  const buildStudentWhatsAppUrl = (context?: StudentSupportContext): string => {
    const name = (context?.studentName || '').trim() || 'a NaijaPass student';
    const cls = (context?.classLevel || '').trim();
    const section = formatSupportSectionLabel(context?.section);
    const identity = cls ? `${name} (${cls})` : name;
    const extra = context?.extraDetail?.trim();

    const message = extra
      ? `Hi NaijaPass Support, I'm ${identity}. I need help with ${section} (${extra}).`
      : `Hi NaijaPass Support, I'm ${identity}. I need help with ${section}.`;

    return buildWhatsAppUrl(message);
  };

  const buildStudentEmailUrl = (context?: StudentSupportContext): string => {
    const name = (context?.studentName || '').trim() || 'NaijaPass Student';
    const cls = (context?.classLevel || '').trim();
    const section = formatSupportSectionLabel(context?.section);
    const subject = cls
      ? `NaijaPass CBT Support — ${name} (${cls}) · ${section}`
      : `NaijaPass CBT Support — ${name} · ${section}`;
    const body = `Hi NaijaPass Support,\n\nName: ${name}${
      cls ? `\nClass: ${cls}` : ''
    }\nSection: ${section}${
      context?.extraDetail?.trim() ? `\nDetails: ${context.extraDetail.trim()}` : ''
    }\n\nHow can we help?\n`;
    return buildMailtoUrl(subject, body);
  };

  return {
    whatsappDigits,
    email,
    hasAnyContact: true,
    buildWhatsAppUrl,
    buildMailtoUrl,
    buildStudentWhatsAppUrl,
    buildStudentEmailUrl,
  };
}
