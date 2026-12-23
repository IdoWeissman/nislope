import { RESET_LINK_MINUTES } from '../auth/passwordReset.js';
import type { Locale } from '../i18n/locale.js';
import { textFor } from '../i18n/text.js';
import type { MailMessage } from './mailer.js';

// Email clients ignore stylesheets, so the few Platform colours are inlined here.
const SIGN = '#0b2a6f';
const INK = '#111418';
const MUTED = '#5a6272';

const page = (body: string, locale: Locale) => `<!doctype html>
<html lang="${locale}" dir="${locale === 'he' ? 'rtl' : 'ltr'}"><body style="margin:0;padding:24px;background:#f2f4f8;font-family:Arial,Helvetica,sans-serif;color:${INK}">
<table role="presentation" width="100%" style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:12px">
<tr><td style="padding:28px">
<p style="margin:0 0 20px;font-size:18px;font-weight:800;color:${SIGN}">${textFor(locale).email.appName}</p>
${body}
</td></tr></table></body></html>`;

/** The reset-link email (GLOSSARY: Reset link). */
export function resetLinkEmail(to: string, link: string, locale: Locale = 'en'): MailMessage {
  const t = textFor(locale).email;
  return {
    to,
    subject: t.resetSubject,
    text: [t.resetAsked, '', t.resetChoose(RESET_LINK_MINUTES), link, '', t.resetIgnore].join('\n'),
    html: page(
      `
<h1 style="margin:0 0 12px;font-size:22px">${t.resetHeading}</h1>
<p style="margin:0 0 24px;font-size:15px;line-height:1.5">${t.resetAsked} ${t.resetLinkWorks(RESET_LINK_MINUTES)}</p>
<p style="margin:0 0 24px"><a href="${link}" style="display:inline-block;padding:14px 22px;border-radius:8px;background:${SIGN};color:#ffffff;font-weight:700;text-decoration:none">${t.resetButton}</a></p>
<p style="margin:0;font-size:13px;color:${MUTED};line-height:1.5">${t.resetIgnore}</p>`,
      locale,
    ),
  };
}

/** Sent after a successful reset: the alarm bell if it wasn't them. */
export function passwordChangedEmail(
  to: string,
  forgotUrl: string,
  locale: Locale = 'en',
): MailMessage {
  const t = textFor(locale).email;
  return {
    to,
    subject: t.changedSubject,
    text: [t.changedBody, '', t.changedNotYou(forgotUrl)].join('\n'),
    html: page(
      `
<h1 style="margin:0 0 12px;font-size:22px">${t.changedHeading}</h1>
<p style="margin:0 0 16px;font-size:15px;line-height:1.5">${t.changedBody}</p>
<p style="margin:0;font-size:15px;line-height:1.5">${t.changedNotYouBefore}<a href="${forgotUrl}" style="color:${SIGN};font-weight:700">${t.changedNotYouLink}</a>.</p>`,
      locale,
    ),
  };
}
