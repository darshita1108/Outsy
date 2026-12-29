import { env } from '../config/env';

/**
 * Sends transactional email via Resend when RESEND_API_KEY is configured,
 * and logs cleanly in development if no email provider key is set.
 */
export async function sendTransactionalEmail(params: {
  to: string;
  subject: string;
  text: string;
  html?: string;
}): Promise<{ delivered: boolean; mode: 'resend' | 'dev_log' }> {
  if (!env.email.resendApiKey) {
    if (!env.isProd) {
      console.log(`[OUTSY Email Dev Log] To: ${params.to} | Subject: ${params.subject} | ${params.text}`);
    }
    return { delivered: false, mode: 'dev_log' };
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.email.resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: env.email.from,
      to: [params.to],
      subject: params.subject,
      text: params.text,
      ...(params.html ? { html: params.html } : {}),
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Email delivery failed (${res.status}): ${body}`);
  }

  return { delivered: true, mode: 'resend' };
}
