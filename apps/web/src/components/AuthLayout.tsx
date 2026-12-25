import type { ReactNode } from 'react';
import { Logo } from './Logo';
import { useMessages } from '../lib/language';
import { useLocale, applyLanguage } from '../lib/language';
import { LANGUAGE_NAMES } from '../lib/i18n/languages';

/** Signed out there is no Settings page yet: one tap shows the other language. */
function LanguageSwitch() {
  const other = useLocale() === 'he' ? 'en' : 'he';
  return (
    <button
      type="button"
      lang={other}
      onClick={() => applyLanguage(other === 'he' ? 'HE' : 'EN')}
      className="flex min-h-11 items-center justify-center self-center rounded-control px-3 text-sm font-semibold text-ink-muted hover:text-ink"
    >
      {LANGUAGE_NAMES[other]}
    </button>
  );
}

/** Shared field look on the signed-out screens (sign in, sign up, password reset). */
export const authInputCls =
  'h-12 rounded-control border border-border-input bg-surface px-3.5 text-[15px] font-normal text-ink placeholder:text-ink-muted aria-[invalid=true]:border-negative';

/**
 * The signed-out split layout — rules §2 · 01: the form panel (first on phones) beside the sign
 * panel that says what Ogdan is. Sign in, sign up and the password-reset screens share it.
 */
export function AuthLayout({ label, children }: { label: string; children: ReactNode }) {
  const t = useMessages();
  const a = t.auth;
  return (
    <div className="flex min-h-screen flex-wrap bg-surface">
      {/* Form first on mobile (rules §2 · Sign in) */}
      <section
        aria-label={label}
        className="order-1 flex flex-[1_1_480px] items-center justify-center px-8 py-12 md:order-2"
      >
        <div className="flex w-full max-w-[400px] flex-col gap-5">
          <div className="md:hidden">
            <Logo />
          </div>
          {children}
          <LanguageSwitch />
        </div>
      </section>

      <section
        aria-label={a.aboutLabel}
        className="order-2 flex flex-[1_1_480px] flex-col justify-between gap-12 bg-sign px-8 py-12 text-white md:order-1 md:px-16"
      >
        <div className="flex flex-col gap-1">
          <Logo onSign large />
          <p className="text-[15px] font-semibold text-sign-ink-soft">{t.common.tagline}</p>
        </div>
        <div className="flex max-w-[520px] flex-col gap-8">
          <h2 className="text-4xl leading-[1.08] font-extrabold tracking-[-0.025em] text-white md:text-[52px]">
            {a.pitch}
          </h2>
          <ul className="flex flex-col gap-4.5">
            {a.points.map((p) => (
              <li key={p.t} className="flex items-start gap-3.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-control bg-sign-raised text-white">
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M5 12l5 5 9-10" />
                  </svg>
                </span>
                <span className="flex flex-col gap-0.5">
                  <strong className="font-bold text-white">{p.t}</strong>
                  <span className="text-[15px] text-sign-ink-soft">{p.d}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-[13px] text-sign-ink-soft">{a.footer}</p>
      </section>
    </div>
  );
}
