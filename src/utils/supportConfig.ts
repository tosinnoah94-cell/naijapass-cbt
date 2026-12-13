export interface SupportContacts {
  whatsappDigits: string | null;
  email: string | null;
  hasAnyContact: boolean;
  buildWhatsAppUrl: (prefillMessage?: string) => string | null;
  buildMailtoUrl: (subject?: string, body?: string) => string | null;
}

const DEFAULT_WHATSAPP_MESSAGE =
  'Hello NaijaPass CBT Support, I need assistance with my account or practice session.';

export function getSupportContacts(): SupportContacts {
  const rawWhatsapp = (import.meta.env.VITE_SUPPORT_WHATSAPP || '').trim();
  const whatsappDigits = rawWhatsapp.replace(/\D/g, '');
  const validWhatsapp = whatsappDigits.length >= 7 ? whatsappDigits : null;

  const rawEmail = (import.meta.env.VITE_SUPPORT_EMAIL || '').trim();
  const validEmail =
    rawEmail.includes('@') && rawEmail.includes('.') ? rawEmail : null;

  return {
    whatsappDigits: validWhatsapp,
    email: validEmail,
    hasAnyContact: Boolean(validWhatsapp || validEmail),
    buildWhatsAppUrl(prefillMessage?: string): string | null {
      if (!validWhatsapp) return null;
      const text = (prefillMessage || DEFAULT_WHATSAPP_MESSAGE).trim();
      return `https://wa.me/${validWhatsapp}?text=${encodeURIComponent(text)}`;
    },
    buildMailtoUrl(subject?: string, body?: string): string | null {
      if (!validEmail) return null;
      const params: string[] = [];
      if (subject?.trim()) {
        params.push(`subject=${encodeURIComponent(subject.trim())}`);
      }
      if (body?.trim()) {
        params.push(`body=${encodeURIComponent(body.trim())}`);
      }
      return params.length > 0
        ? `mailto:${validEmail}?${params.join('&')}`
        : `mailto:${validEmail}`;
    },
  };
}
