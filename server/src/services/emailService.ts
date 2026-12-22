/**
 * emailService.ts
 * Sends transactional emails using nodemailer.
 *
 * Configuration (via environment variables):
 *   SMTP_HOST      — e.g. smtp.gmail.com          (default: smtp.gmail.com)
 *   SMTP_PORT      — e.g. 587                       (default: 587)
 *   SMTP_USER      — sender email address
 *   SMTP_PASS      — app password / SMTP password
 *   SMTP_FROM      — display name + address, e.g. "Olai <noreply@example.com>"
 *
 * Development only: without SMTP_HOST (or with SMTP_HOST=ethereal) an Ethereal test account is
 * created and the preview URL is logged. In production (NODE_ENV=production) SMTP is REQUIRED:
 * mail is never sent through Ethereal and the OTP is never logged.
 */

import nodemailer from 'nodemailer';

let _transporter: nodemailer.Transporter | null = null;

async function getTransporter(): Promise<nodemailer.Transporter> {
  if (_transporter) return _transporter;

  const host = process.env.SMTP_HOST || '';
  const useEthereal = !host || host.toLowerCase() === 'ethereal';

  if (useEthereal && process.env.NODE_ENV === 'production') {
    console.error('[emailService] SMTP_HOST is required in production. Recovery emails cannot be sent.');
    throw new Error('SMTP is not configured.');
  }

  if (useEthereal) {
    // Development fallback: Ethereal catches the email without sending it
    const testAccount = await nodemailer.createTestAccount();
    _transporter = nodemailer.createTransport({
      host: 'smtp.ethereal.email',
      port: 587,
      secure: false,
      auth: { user: testAccount.user, pass: testAccount.pass },
    });
    console.log('[emailService] Using Ethereal test account:', testAccount.user);
  } else {
    _transporter = nodemailer.createTransport({
      host,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT || 587) === 465,
      auth: {
        user: process.env.SMTP_USER || '',
        pass: process.env.SMTP_PASS || '',
      },
    });
  }

  return _transporter;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function sendOtpEmail(toEmail: string, otp: string, userName: string): Promise<void> {
  const transporter = await getTransporter();
  const from = process.env.SMTP_FROM || 'Olai <noreply@example.com>';

  const info = await transporter.sendMail({
    from,
    to: toEmail,
    subject: 'Your Olai PIN Recovery Code',
    text: [
      `Hi ${userName},`,
      '',
      `Your PIN recovery code is: ${otp}`,
      '',
      'This code expires in 10 minutes.',
      '',
      'If you did not request this, you can safely ignore this email.',
      '',
      '— Olai',
    ].join('\n'),
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px">
        <h2 style="color:#667eea;margin-bottom:8px">PIN Recovery</h2>
        <p>Hi <strong>${escapeHtml(userName)}</strong>,</p>
        <p>Your one-time PIN recovery code is:</p>
        <div style="font-size:36px;font-weight:bold;letter-spacing:8px;color:#333;
                    background:#f5f5f5;border-radius:8px;padding:16px 24px;
                    text-align:center;margin:16px 0">${escapeHtml(otp)}</div>
        <p style="color:#666;font-size:14px">This code expires in <strong>10 minutes</strong>.</p>
        <p style="color:#999;font-size:12px">If you did not request this, you can safely ignore this email.</p>
      </div>
    `,
  });

  // In dev (Ethereal), log the preview URL so the developer can inspect the email
  const previewUrl = nodemailer.getTestMessageUrl(info);
  if (previewUrl) {
    console.log('[emailService] Preview URL:', previewUrl);
  }
}
