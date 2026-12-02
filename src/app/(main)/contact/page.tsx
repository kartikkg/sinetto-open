import { APP_NAME } from "@/lib/brand";
import Link from "next/link";
import { CONTACT, CONTACT_EMAIL, LegalPage } from "@/components/legal/legal-page";

export const metadata = { title: "Contact", description: `How to reach the people who run ${APP_NAME}.` };

export default function ContactPage() {
  const operator = [CONTACT.name, CONTACT.address, CONTACT.phone].some(Boolean);
  return (
    <LegalPage title="Contact us" updated="19 September 2026">
      <section>
        <p>Questions, problems with your account or a payment, or an idea for {APP_NAME}? We read every message.</p>
        {CONTACT_EMAIL ? (
          <p>
            Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
          </p>
        ) : (
          <p>Our contact address is being set up.</p>
        )}
      </section>

      <section>
        <h2>Other things</h2>
        <ul>
          <li>
            To report a review, comment, list or profile, use <strong>Report</strong> on it. Moderators see reports
            straight away.
          </li>
          <li>
            You can download your data or delete your account yourself, from <Link href="/settings#data">Settings</Link>.
          </li>
        </ul>
      </section>

      {operator && (
        <section>
          <h2>Who runs {APP_NAME}</h2>
          <address className="not-italic">
            {CONTACT.name && <p>{CONTACT.name}</p>}
            {CONTACT.address && <p className="whitespace-pre-line">{CONTACT.address}</p>}
            {CONTACT.phone && (
              <p>
                Phone: <a href={`tel:${CONTACT.phone.replace(/[^\d+]/g, "")}`}>{CONTACT.phone}</a>
              </p>
            )}
          </address>
        </section>
      )}
    </LegalPage>
  );
}
