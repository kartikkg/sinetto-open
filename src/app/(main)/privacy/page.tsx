import { APP_NAME } from "@/lib/brand";
import Link from "next/link";
import { ContactLine, LegalPage } from "@/components/legal/legal-page";

export const metadata = { title: "Privacy Policy" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="19 September 2026">
      <section>
        <p>
          {APP_NAME} helps you keep track of the films and series you watch. This policy explains what we store about
          you, why, who else is involved, and what you can do about it.
        </p>
      </section>

      <section>
        <h2>What we store</h2>
        <ul>
          <li>
            <strong>Your account:</strong> your name, email address and password. Passwords are stored only as a
            one-way hash; nobody at {APP_NAME} can read them. If you sign in with Google, we also store your Google
            account ID and the name, email address and profile picture Google shares with us.
          </li>
          <li>
            <strong>Your tracking:</strong> titles on your list, films and episodes you mark as watched and when,
            statuses such as on hold or stopped, favourites, ratings and reactions.
          </li>
          <li>
            <strong>What you share:</strong> your username, profile photo and bio, posts and replies, lists, reviews,
            comments, likes and reposts, the clubs and challenges you start or join, who you follow and who you
            block, and any reports you make.
          </li>
          <li>
            <strong>Messages:</strong> private messages you send and receive, and when each person last read their
            conversation. Only the people in a conversation can read it; we don&apos;t read them or use them for
            anything else, and moderators don&apos;t see them.
          </li>
          <li>
            <strong>Technical data:</strong> your IP address and browser details reach our servers with every request.
            We use them to keep the service running and to limit abuse, such as repeated sign-in attempts.
          </li>
        </ul>
        <p>
          If you use {APP_NAME} without an account, your tracking stays in your browser&apos;s storage on that device.
          When you sign in or create an account, it&apos;s added to your account and removed from the device.
        </p>
      </section>

      <section>
        <h2>What&apos;s public</h2>
        <p>
          Until you choose a username, nothing about you is public. Once you do, you have a community profile, and
          anyone (including people who aren&apos;t signed in) can see:
        </p>
        <ul>
          <li>your username, name, bio and profile photo, and who you follow and who follows you;</li>
          <li>your posts, replies and reposts, your public lists, reviews and comments, and the lists and reviews you like;</li>
          <li>the clubs you belong to;</li>
          <li>
            what you watch and rate, your badges, your watchlist and your favourites, unless you switch these off
            in <Link href="/settings#profile">Settings</Link>.
          </li>
        </ul>
        <p>Reactions to films and episodes are shown only as counts, never with your name.</p>
        <p>
          Private lists are visible only to you and people you invite to edit them. Your email address is never shown.
          If you block someone, neither of you can see the other&apos;s profile or posts. Reports you make are
          private.
        </p>
      </section>

      <section>
        <h2>Cookies and local storage</h2>
        <ul>
          <li>Sign-in cookies that keep you signed in and protect forms against forgery.</li>
          <li>A cookie with your time zone, so dates and your viewing history appear in your local time.</li>
          <li>
            When you share a public list, profile or review, the preview image is made by our server; nothing about
            the person viewing it is recorded.
          </li>
          <li>Browser storage for signed-out tracking, and a cache so pages load quickly and work offline.</li>
        </ul>
        <p>We don&apos;t use advertising or cross-site tracking cookies.</p>
      </section>

      <section>
        <h2>Who else is involved</h2>
        <ul>
          <li>
            <strong>The Movie Database (TMDB)</strong> provides titles, artwork and episode information. Posters and
            images load directly from TMDB&apos;s servers, so your browser&apos;s requests for them reach TMDB. We
            don&apos;t send TMDB your account details.
          </li>
          <li>
            <strong>OMDb</strong> provides IMDb ratings. Our server looks them up by title; nothing about you is
            sent.
          </li>
          <li>
            <strong>Our hosting provider</strong> runs the servers and database that store your data.
          </li>
          <li>
            <strong>Resend</strong> delivers account emails, such as password reset links, and receives your email address to do so.
          </li>
          <li>
            <strong>Google</strong>, only if you choose to sign in with Google.
          </li>
          <li>
            <strong>YouTube</strong>, only if you choose to open a trailer, which takes you to YouTube.
          </li>
        </ul>
        <p>We don&apos;t sell your personal information or share it for advertising.</p>
      </section>

      <section>
        <h2>How long we keep it</h2>
        <p>
          We keep your account and tracking for as long as you have an account. When you delete your account,
          everything tied to it is deleted.
        </p>
      </section>

      <section>
        <h2>Your choices</h2>
        <ul>
          <li>
            Change what you track at any time. Unmarking a title or episode removes it from your history.
          </li>
          <li>
            Delete your account from <Link href="/settings">Settings</Link>. This permanently removes your account,
            your tracking, and everything you&apos;ve posted: posts, lists, reviews, comments, likes and
            reactions. Clubs you run pass to one of their moderators or members, or close if nobody else is in them.
          </li>
          <li>
            Download a copy of everything you&apos;ve put into {APP_NAME} from <Link href="/settings#data">Settings</Link>,
            or ask us to correct it.
          </li>
          <li>
            If you use the calendar feed, its link is private: anyone with it can see what you&apos;re watching next.
            You can replace or turn off the link in Settings at any time.
          </li>
        </ul>
      </section>

      <section>
        <h2>Changes</h2>
        <p>
          If we change this policy in a way that matters, we&apos;ll update the date above and, for significant
          changes, let you know in the app.
        </p>
        <ContactLine topic="privacy" />
      </section>
    </LegalPage>
  );
}
