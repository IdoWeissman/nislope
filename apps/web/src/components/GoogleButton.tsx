import googleG from '../assets/google-g.svg';
import { Button } from './Button';
import { useMessages } from '../lib/language';

/**
 * Continue with Google (rules §2 · 01): a secondary button with Google's "G" mark, per Google's
 * branding guidelines. The parent opens the popup and shows any error.
 */
export function GoogleButton({
  busy,
  disabled,
  onClick,
  label,
}: {
  /** "Opening Google…" / "Signing in…" while it works, or null. */
  busy: string | null;
  disabled?: boolean;
  onClick: () => void;
  label?: string;
}) {
  const t = useMessages();
  return (
    <Button
      variant="secondary"
      className="h-12"
      disabled={disabled || busy !== null}
      aria-busy={busy !== null}
      onClick={onClick}
    >
      <img src={googleG} alt="" aria-hidden className="size-[18px]" />
      {busy ?? label ?? t.common.continueWithGoogle}
    </Button>
  );
}
