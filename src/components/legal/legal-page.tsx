/** Where legal and privacy questions go; set CONTACT_EMAIL before launch. */
export const CONTACT_EMAIL = process.env.CONTACT_EMAIL?.trim() || null;

/**
 * Who runs Sinetto, for the Contact page. Payment providers ask for a legal
 * name, an address and a phone number there before they switch payments on.
 * In .env the address can use \n for line breaks.
 */
export const CONTACT = {
  name: process.env.CONTACT_NAME?.trim() || null,
  address: process.env.CONTACT_ADDRESS?.trim().replace(/\\n/g, "\n") || null,
  phone: process.env.CONTACT_PHONE?.trim() || null,
};

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <article className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-bold">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">Last updated {updated}</p>
      <div className="mt-8 space-y-8 text-[15px] leading-relaxed text-white/80 [&_a]:text-white [&_a]:underline [&_a]:underline-offset-2 [&_h2]:mb-3 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-white [&_li]:mt-1.5 [&_p+p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5">
        {children}
      </div>
    </article>
  );
}

export function ContactLine({ topic }: { topic: string }) {
  if (!CONTACT_EMAIL) return null;
  return (
    <p>
      Questions about {topic}? Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
    </p>
  );
}
