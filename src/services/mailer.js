'use strict';

// Envío de correos (docs/EMAIL.md). Dos proveedores, se elige solo por las variables de entorno:
//  - Resend (RESEND_API_KEY): API HTTP, pide verificar el dominio del remitente.
//  - SMTP (SMTP_USER + SMTP_PASS): por defecto Gmail (smtp.gmail.com:465) con una
//    «contraseña de aplicación» de la cuenta. Sin ninguno de los dos, no se envía nada.
// En las pruebas se pasa `transport` (una función que recibe el mensaje) en lugar de un proveedor real.

function mailConfig(env = process.env) {
  const smtpUser = env.SMTP_USER || '';
  const resendKey = env.RESEND_API_KEY || '';
  const provider = resendKey ? 'resend' : (smtpUser && env.SMTP_PASS ? 'smtp' : '');
  const fromAddr = env.MAIL_FROM || (smtpUser ? `Play Crípticos <${smtpUser}>` : '');
  return {
    provider,
    from: fromAddr,
    replyTo: env.MAIL_REPLY_TO || '',
    resendKey,
    smtp: {
      host: env.SMTP_HOST || 'smtp.gmail.com',
      port: Number(env.SMTP_PORT) || 465,
      user: smtpUser,
      pass: (env.SMTP_PASS || '').replace(/\s+/g, ''), // Google muestra la contraseña de aplicación con espacios
    },
  };
}

const configured = (mail) => !!(mail && (mail.transport || (mail.provider && mail.from)));

let smtpTransport = null;
async function sendSmtp(mail, msg) {
  if (!smtpTransport) {
    const nodemailer = require('nodemailer');
    smtpTransport = nodemailer.createTransport({
      host: mail.smtp.host, port: mail.smtp.port, secure: mail.smtp.port === 465,
      auth: { user: mail.smtp.user, pass: mail.smtp.pass },
    });
  }
  const r = await smtpTransport.sendMail(msg);
  return { id: r.messageId || null };
}

async function sendResend(mail, msg, fetchImpl = fetch) {
  const res = await fetchImpl('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${mail.resendKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: msg.from, to: [msg.to], subject: msg.subject, text: msg.text, html: msg.html,
      reply_to: msg.replyTo || undefined, headers: msg.headers }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`resend ${res.status}: ${body.message || body.name || 'error'}`);
  return { id: body.id || null };
}

// msg: { to, subject, text, html, headers }
async function send(mail, msg) {
  if (!configured(mail)) throw new Error('mail_not_configured');
  const full = { from: mail.from, replyTo: mail.replyTo || undefined, ...msg };
  if (mail.transport) return mail.transport(full);
  if (mail.provider === 'resend') return sendResend(mail, full, mail.fetchImpl);
  return sendSmtp(mail, full);
}

module.exports = { mailConfig, configured, send };
