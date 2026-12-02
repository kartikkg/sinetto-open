import { APP_NAME } from "@/lib/brand";
import Link from "next/link";
import { ContactLine, LegalPage } from "@/components/legal/legal-page";

export const metadata = { title: "Terms of Service" };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service" updated="19 September 2026">
      <section>
        <p>
          These terms apply when you use {APP_NAME}. By creating an account or using the service, you agree to them.
        </p>
      </section>

      <section>
        <h2>The service</h2>
        <p>
          {APP_NAME} lets you keep a list of films and series, record what you&apos;ve watched, and discover new
          titles. It doesn&apos;t stream or host any films or episodes.
        </p>
        <p>
          Title information, artwork and episode data come from The Movie Database (TMDB), and IMDb ratings from
          OMDb. {APP_NAME} uses the TMDB API but is not endorsed or certified by TMDB. We can&apos;t guarantee that
          this information is complete, accurate or up to date, including air and release dates.
        </p>
      </section>

      <section>
        <h2>Your account</h2>
        <ul>
          <li>Give an email address you control, and keep your password to yourself.</li>
          <li>You&apos;re responsible for what happens under your account.</li>
          <li>One person per account; don&apos;t create accounts automatically or in bulk.</li>
        </ul>
      </section>

      <section>
        <h2>Acceptable use</h2>
        <p>Don&apos;t:</p>
        <ul>
          <li>try to access other people&apos;s accounts or data, or get around a block;</li>
          <li>disrupt the service, overload it, or get around its limits;</li>
          <li>scrape or copy the service or its data in bulk, or use it to build a competing database;</li>
          <li>use it for anything unlawful.</li>
        </ul>
      </section>

      <section>
        <h2>What you post</h2>
        <p>
          You own what you post on {APP_NAME}: lists, reviews, comments, your bio. By posting it publicly you let
          {APP_NAME} store it and show it to other people, on the site and in link previews, for as long as it&apos;s
          up. Deleting it, or your account, ends that.
        </p>
        <p>Be decent. Don&apos;t post:</p>
        <ul>
          <li>harassment, threats, or attacks on people for who they are;</li>
          <li>spam, advertising, or links to scams;</li>
          <li>sexual content, graphic violence, or anything illegal;</li>
          <li>major spoilers without marking the review as containing spoilers;</li>
          <li>content pretending to be someone else, or anything you don&apos;t have the right to share.</li>
        </ul>
        <p>
          The same goes for private messages and profile photos. People who don&apos;t follow you can send you a
          message request, which stays hidden until you accept it; you can block anyone at any time.
        </p>
        <p>
          You can report anything that breaks these rules. Moderators may remove content and suspend accounts that
          break them, with or without a report.
        </p>
      </section>

      <section>
        <h2>Your data</h2>
        <p>
          Your tracking is yours. We use it only to run {APP_NAME} for you, as described in our{" "}
          <Link href="/privacy">Privacy Policy</Link>. You can download everything you&apos;ve put into {APP_NAME}, or
          delete your account and data, at any time from <Link href="/settings#data">Settings</Link>.
        </p>
      </section>

      <section>
        <h2>Availability and changes</h2>
        <p>
          We work to keep {APP_NAME} running, but it&apos;s provided as it is and as available, without warranties.
          Features may change, and we may suspend or end the service. If we close accounts or the service, we&apos;ll
          give reasonable notice where we can.
        </p>
        <p>
          We may suspend or close accounts that break these terms. To the extent the law allows, {APP_NAME} isn&apos;t
          liable for indirect or consequential losses arising from your use of the service.
        </p>
      </section>

      <section>
        <h2>Changes to these terms</h2>
        <p>
          If we change these terms in a way that matters, we&apos;ll update the date above and, for significant
          changes, let you know in the app. Continuing to use {APP_NAME} after that means you accept the new terms.
        </p>
        <ContactLine topic="these terms" />
      </section>
    </LegalPage>
  );
}
