'use strict';

const env = require('./env');

const BRAND = {
  background: '#0b1120',
  panel: '#111827',
  panelBorder: '#1f2937',
  text: '#e5e7eb',
  muted: '#94a3b8',
  accent: '#38bdf8',
  accentText: '#082f49',
  success: '#22c55e',
};

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => {
    const entities = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return entities[character];
  });
}

function renderLayout({ title, preheader = '', content }) {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)}</title>
  </head>
  <body style="margin:0;padding:0;background:${BRAND.background};color:${BRAND.text};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BRAND.background};padding:32px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:${BRAND.panel};border:1px solid ${BRAND.panelBorder};border-radius:14px;overflow:hidden;">
            <tr>
              <td style="padding:24px 28px;border-bottom:1px solid ${BRAND.panelBorder};">
                <div style="font-size:22px;font-weight:800;letter-spacing:-0.02em;color:${BRAND.accent};">BillAI</div>
                <div style="font-size:12px;color:${BRAND.muted};margin-top:2px;">AI Gateway &amp; Cost Dashboard</div>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <h1 style="margin:0 0 14px;font-size:20px;line-height:1.3;color:${BRAND.text};">${escapeHtml(title)}</h1>
                ${content}
              </td>
            </tr>
            <tr>
              <td style="padding:18px 28px;border-top:1px solid ${BRAND.panelBorder};font-size:12px;line-height:1.6;color:${BRAND.muted};">
                This is an automated message from BillAI. If you were not expecting it, you can safely ignore it.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function button(url, label) {
  return `<a href="${escapeHtml(url)}" style="display:inline-block;background:${BRAND.accent};color:${BRAND.accentText};text-decoration:none;font-weight:700;font-size:14px;padding:12px 20px;border-radius:8px;">${escapeHtml(label)}</a>`;
}

function codeBlock(value) {
  return `<div style="margin:12px 0;background:#020617;border:1px solid ${BRAND.panelBorder};border-radius:8px;padding:12px 14px;color:${BRAND.accent};font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:13px;word-break:break-all;">${escapeHtml(value)}</div>`;
}

async function sendEmail({ to, subject, html, text, tags = [], replyTo }) {
  if (!env.BREVO_API_KEY) {
    console.warn('[mailer] BREVO_API_KEY is not configured; email was not sent.');
    console.log(`[mailer:console] To: ${to}`);
    console.log(`[mailer:console] Subject: ${subject}`);
    console.log(`[mailer:console] Preview: ${html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 500)}`);
    return {
      success: false,
      provider: 'console',
      error: 'BREVO_API_KEY is not configured',
    };
  }

  const payload = {
    sender: {
      name: env.BREVO_SENDER_NAME,
      email: env.BREVO_SENDER_EMAIL,
    },
    to: [{ email: to }],
    subject,
    htmlContent: html,
    textContent: text || html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
    tags,
  };

  const replyToAddress = replyTo || env.BREVO_REPLY_TO;
  if (replyToAddress) payload.replyTo = { email: replyToAddress };

  try {
    const response = await fetch(env.BREVO_API_URL, {
      method: 'POST',
      headers: {
        'api-key': env.BREVO_API_KEY,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(env.BREVO_TIMEOUT_MS),
    });

    const raw = await response.text();
    let body = null;
    try {
      body = raw ? JSON.parse(raw) : null;
    } catch (_) {
      body = null;
    }

    if (!response.ok) {
      const message =
        body?.message ||
        body?.error ||
        `Brevo API responded with HTTP ${response.status}`;
      console.error(`[mailer] Brevo rejected email to ${to}: ${message}`);
      return {
        success: false,
        provider: 'brevo',
        statusCode: response.status,
        error: message,
      };
    }

    return {
      success: true,
      provider: 'brevo',
      messageId: body?.messageId || null,
    };
  } catch (error) {
    console.error(`[mailer] Failed to send email to ${to}:`, error.message);
    return {
      success: false,
      provider: 'brevo',
      error: error.name === 'TimeoutError' ? 'Email provider timed out' : error.message,
    };
  }
}

async function sendVerificationEmail({ to, token, name }) {
  const verifyUrl = `${env.CLIENT_URL}/verify?token=${encodeURIComponent(token)}`;
  const greeting = name ? `Hi ${escapeHtml(name)},` : 'Welcome to BillAI!';

  const result = await sendEmail({
    to,
    subject: 'Verify your BillAI admin account',
    tags: ['billai', 'verification'],
    html: renderLayout({
      title: 'Verify your email address',
      preheader: 'Confirm your email to activate your BillAI dashboard.',
      content: `
        <p style="margin:0 0 14px;color:${BRAND.text};font-size:15px;line-height:1.6;">${greeting}</p>
        <p style="margin:0 0 20px;color:${BRAND.muted};font-size:14px;line-height:1.6;">
          Confirm this email address to activate your BillAI admin account. This link expires in 24 hours.
        </p>
        <p style="margin:0 0 18px;">${button(verifyUrl, 'Verify email address')}</p>
        <p style="margin:0;color:${BRAND.muted};font-size:12px;line-height:1.6;">If the button does not work, open this link:</p>
        ${codeBlock(verifyUrl)}
      `,
    }),
  });

  if (!env.isProduction) {
    console.log(`[mailer] Verification link (development only): ${verifyUrl}`);
  }

  return { ...result, verifyUrl };
}

async function sendPasswordResetEmail({ to, token, name }) {
  const resetUrl = `${env.CLIENT_URL}/verify?reset=${encodeURIComponent(token)}`;
  const greeting = name ? `Hi ${escapeHtml(name)},` : 'Hello,';

  const result = await sendEmail({
    to,
    subject: 'Reset your BillAI password',
    tags: ['billai', 'password-reset'],
    html: renderLayout({
      title: 'Reset your password',
      preheader: 'Use this link to choose a new BillAI password.',
      content: `
        <p style="margin:0 0 14px;color:${BRAND.text};font-size:15px;line-height:1.6;">${greeting}</p>
        <p style="margin:0 0 20px;color:${BRAND.muted};font-size:14px;line-height:1.6;">
          We received a request to reset your BillAI password. This link expires in 1 hour.
        </p>
        <p style="margin:0 0 18px;">${button(resetUrl, 'Reset password')}</p>
        <p style="margin:0;color:${BRAND.muted};font-size:12px;line-height:1.6;">If the button does not work, open this link:</p>
        ${codeBlock(resetUrl)}
      `,
    }),
  });

  if (!env.isProduction) {
    console.log(`[mailer] Password reset link (development only): ${resetUrl}`);
  }

  return { ...result, resetUrl };
}

async function sendInviteEmail({
  to,
  billaiKey,
  inviteToken,
  teamName,
  projectName,
  orgName,
}) {
  const inviteUrl = `${env.CLIENT_URL}/accept-invite?token=${encodeURIComponent(inviteToken)}`;
  const gatewayUrl = env.GATEWAY_URL;
  const scope = [orgName, projectName].filter(Boolean).join(' / ');
  const testSnippet = `$headers = @{
  "X-BillAI-Key"  = "${billaiKey}"
  "Authorization" = "Bearer YOUR_PROVIDER_API_KEY"
}
$body = @{
  model    = "openai/gpt-oss-20b"
  messages = @(@{ role = "user"; content = "Hello BillAI" })
} | ConvertTo-Json -Depth 10

Invoke-RestMethod -Method Post -Uri "${gatewayUrl}" -Headers $headers -ContentType "application/json" -Body $body`;

  const result = await sendEmail({
    to,
    subject: `You have been invited to ${teamName || 'a team'} on BillAI`,
    tags: ['billai', 'invitation'],
    html: renderLayout({
      title: `You're invited to ${teamName || 'a team'}`,
      preheader: 'Accept your invitation and retrieve your BillAI gateway key.',
      content: `
        <p style="margin:0 0 14px;color:${BRAND.text};font-size:15px;line-height:1.6;">
          Your organization${scope ? ` (${escapeHtml(scope)})` : ''} added you to
          <strong>${escapeHtml(teamName || 'a team')}</strong> on BillAI.
        </p>
        <p style="margin:0 0 20px;color:${BRAND.muted};font-size:14px;line-height:1.6;">
          Accept the invitation to activate your access. This invitation expires in 7 days.
        </p>
        <p style="margin:0 0 20px;">${button(inviteUrl, 'Accept invitation')}</p>
        <p style="margin:0 0 8px;color:${BRAND.muted};font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;">Your BillAI gateway key</p>
        ${codeBlock(billaiKey)}
        <p style="margin:18px 0 8px;color:${BRAND.muted};font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;">Quick test (Windows PowerShell)</p>
        <pre style="margin:0;background:#020617;border:1px solid ${BRAND.panelBorder};border-radius:8px;padding:14px;color:#f8fafc;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;line-height:1.5;white-space:pre-wrap;word-break:break-all;">${escapeHtml(testSnippet)}</pre>
        <p style="margin:12px 0 0;color:${BRAND.muted};font-size:12px;line-height:1.6;">
          Paste the whole block into PowerShell. Replace
          <code style="color:${BRAND.accent};">YOUR_PROVIDER_API_KEY</code> with your own Groq, OpenAI, Anthropic, or Gemini key (the key must match the provider in the URL).
        </p>
      `,
    }),
  });

  if (!env.isProduction) {
    console.log(`[mailer] Invitation link (development only): ${inviteUrl}`);
  }

  return { ...result, inviteUrl };
}

module.exports = {
  sendEmail,
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendInviteEmail,
};
