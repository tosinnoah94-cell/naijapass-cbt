export interface AdminSignupAlertPayload {
  fullName: string;
  email: string;
  classLevel: string;
  department: string;
}

export interface AdminFeedbackAlertPayload {
  studentName: string;
  email?: string | null;
  category: string;
  subject?: string | null;
  topic?: string | null;
  message: string;
  pageUrl?: string | null;
}

function fireAndForgetPost(endpoint: string, payload: unknown): void {
  if (typeof fetch !== 'function') return;
  try {
    void fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => {
      // Never block or surface errors to the student if admin email fails
    });
  } catch {
    // Ignore synchronous fetch exceptions
  }
}

export function notifyAdminSignup(payload: AdminSignupAlertPayload): void {
  fireAndForgetPost('/api/notify/signup', payload);
}

export function notifyAdminFeedback(payload: AdminFeedbackAlertPayload): void {
  fireAndForgetPost('/api/notify/feedback', payload);
}
