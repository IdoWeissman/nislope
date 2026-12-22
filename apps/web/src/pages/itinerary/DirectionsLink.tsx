import { ExternalIcon } from '../../components/Icons';
import { useMessages } from '../../lib/language';

/** Directions on what's happening now or next: the way there, one tap from the day. */
export function DirectionsLink({ href, title }: { href: string; title: string }) {
  const msgs = useMessages();
  const t = msgs.itinerary.sheet;
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="relative z-10 -mb-2 flex min-h-11 items-center gap-1.5 self-start text-sm font-bold text-accent-strong underline-offset-2 hover:underline"
    >
      {msgs.overview.directions}
      <ExternalIcon size={14} />
      <span className="sr-only">
        {t.directionsFor(title)}
        {t.opensNewTab}
      </span>
    </a>
  );
}
