import { Link } from 'react-router';
import { useMessages } from '../lib/language';

/**
 * Wordmark with the app icon (the folder, cropped closer so it reads at 32px). `onSign` sets the
 * word in white for the teal rail and header; `large` shows the whole picture above the word, big
 * enough to see the passport and tickets (the signed-out sign panels).
 */
export function Logo({
  onSign = false,
  compact = false,
  large = false,
}: {
  onSign?: boolean;
  compact?: boolean;
  large?: boolean;
}) {
  const t = useMessages();
  return (
    <Link
      to="/"
      aria-label={compact ? t.common.logoHome : undefined}
      className={`flex min-h-11 shrink-0 text-xl font-extrabold tracking-[-0.01em] no-underline ${
        large ? 'flex-col items-start gap-4 self-start' : 'items-center gap-2.5'
      } ${onSign ? 'text-white hover:text-white' : 'text-sign hover:text-sign'}`}
    >
      {large ? (
        <img src="/picture.webp" alt="" width={112} height={112} className="size-28 rounded-card" />
      ) : (
        <img src="/logo.png" alt="" width={32} height={32} className="size-8 rounded-control" />
      )}
      {!compact && t.common.appName}
    </Link>
  );
}
