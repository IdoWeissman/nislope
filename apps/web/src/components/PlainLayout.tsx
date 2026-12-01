import type { ReactNode } from 'react';
import { Logo } from './Logo';

/**
 * The plain public page (rules §2 · 17–18): the sign-blue header with the logo, then one white
 * reading column on the page background. Privacy policy and Delete account use it.
 */
export function PlainLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-bg">
      <header className="flex items-center bg-sign px-4 py-3 sm:px-8">
        <Logo onSign />
      </header>
      <main className="px-4 py-8 sm:px-8 sm:py-12">
        <div className="mx-auto flex max-w-[720px] flex-col gap-6 rounded-card border border-border bg-surface p-6 sm:p-10">
          {children}
        </div>
      </main>
    </div>
  );
}
