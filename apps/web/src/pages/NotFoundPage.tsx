import { Link } from 'react-router';
import { EmptyState } from '../components/States';
import { useMessages } from '../lib/language';

export function NotFoundPage() {
  const t = useMessages();
  return (
    <main className="mx-auto max-w-xl px-4 py-24">
      <EmptyState
        title={t.shell.pageNotFound}
        body={t.shell.pageNotFoundBody}
        action={
          <Link to="/" className="font-semibold text-accent">
            {t.shell.backToTrips}
          </Link>
        }
      />
    </main>
  );
}
