import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { PlainLayout } from '../components/PlainLayout';

export const PRIVACY_UPDATED = 'December 22, 2026';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-[19px] font-bold">{title}</h2>
      <div className="flex flex-col gap-2 text-[15px] leading-relaxed text-ink-secondary">
        {children}
      </div>
    </section>
  );
}

/**
 * Privacy policy — rules §2 · 17. Public, linked from sign in, the phone app and the Google Play
 * listing. It describes what the code actually does; change it in the same change as the code.
 */
export function PrivacyPage() {
  return (
    <PlainLayout>
      <div className="flex flex-col gap-2">
        <h1 className="text-headline-sm font-extrabold tracking-[-0.02em]">Privacy policy</h1>
        <p className="text-sm text-ink-muted">Last updated {PRIVACY_UPDATED}</p>
      </div>
      <p className="text-[15px] leading-relaxed text-ink-secondary">
        Nislope helps groups plan trips together: a shared itinerary, ideas to vote on, bookings and
        shared expenses. This policy covers the Nislope website and the Nislope app for Android.
        Nislope is made by an independent developer. Questions and requests about your data go to
        the developer email shown on Nislope&apos;s Google Play listing.
      </p>

      <Section title="What we collect">
        <ul className="flex list-disc flex-col gap-1.5 ps-5">
          <li>
            <strong className="text-ink">Your account:</strong> your name, email address and
            password. The password is stored only as a secure hash.
          </li>
          <li>
            <strong className="text-ink">What you add to trips:</strong> plans, ideas and votes,
            expenses and how they are split, bookings (confirmation codes, times, places, the names
            of travellers on them) and the documents you upload, such as tickets and confirmation
            emails.
          </li>
          <li>
            <strong className="text-ink">Photos and files you choose:</strong> the app uses the
            camera or your photos only when you choose to add a ticket or confirmation, and only the
            picture or file you pick is uploaded.
          </li>
          <li>
            <strong className="text-ink">Google Wallet payments, only if you turn it on:</strong>{' '}
            the Android app can read Google Wallet&apos;s payment notifications (the amount, the
            shop, the card name and the time) to suggest expenses. It skips every other app&apos;s
            notifications. Payments stay on your phone, and nothing is sent to us until you add one
            as an expense or let Nislope add them without asking. You can turn this off in Settings
            at any time.
          </li>
          <li>
            <strong className="text-ink">Technical data:</strong> a sign-in token kept on your
            device, and the server logs our hosting provider keeps (such as IP addresses) to run and
            protect the service.
          </li>
        </ul>
        <p>
          We don&apos;t collect your location, contacts or advertising ID. Nislope has no ads and no
          tracking or analytics tools, and we never sell your data.
        </p>
      </Section>

      <Section title="How it is used">
        <p>
          Only to run Nislope for you and your group: showing your trips, sending the reminder
          emails you turn on, and the features below that use other services.
        </p>
        <ul className="flex list-disc flex-col gap-1.5 ps-5">
          <li>
            <strong className="text-ink">Reading bookings:</strong> when you import a confirmation,
            its text or file is sent to Anthropic&apos;s AI service to read the booking details.
          </li>
          <li>
            <strong className="text-ink">Trip assistant and AI connections:</strong> questions you
            ask and the trip details needed to answer them are sent to Anthropic and Voyage AI.
          </li>
          <li>
            <strong className="text-ink">Places and maps:</strong> place searches and maps use
            Google Maps Platform.
          </li>
        </ul>
        <p>Each provider handles that data under its own privacy terms.</p>
      </Section>

      <Section title="Who can see it">
        <p>
          What you add to a trip is visible to the people on that trip, except your personal
          expenses and personal budget, which only you can see. Your name and email are shown to the
          people you share trips with. Besides the services above, your data is stored with our
          hosting, database and file storage providers, and reminder emails go through an email
          provider.
        </p>
      </Section>

      <Section title="How long we keep it">
        <p>
          Your data stays until you delete it. Deleting a trip removes everything in it, its files
          included, for everyone. Copies in backups are removed within a limited time. Google Wallet
          payments you haven&apos;t added are deleted from your phone 7 days after the trip ends, or
          when you sign out.
        </p>
      </Section>

      <Section title="Deleting your account">
        <p>
          Delete your account in the app (Your trips → Delete account) or on the web at{' '}
          <Link to="/delete-account" className="font-bold">
            Delete your account
          </Link>
          . Your name, email and password are erased and every session is signed out. Trips where
          you are the only member are deleted with their files. In trips you share, you leave the
          trip, ownership passes to the next member, your personal expenses there are deleted, and
          what you shared stays for the group, shown as &ldquo;Deleted user&rdquo;. Settle any open
          balance first.
        </p>
      </Section>

      <Section title="Security">
        <p>
          Connections use HTTPS, passwords are hashed, and uploaded documents are only shared
          through short-lived links.
        </p>
      </Section>

      <Section title="Children">
        <p>Nislope is not meant for children under 13.</p>
      </Section>

      <Section title="Changes">
        <p>When this policy changes, the date at the top changes.</p>
      </Section>
    </PlainLayout>
  );
}
