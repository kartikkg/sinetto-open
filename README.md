# Sinetto

Track what you watch, and talk about it with people who love films and series as much as you do.

Sinetto is a free, open-source film and series tracker with a community built in: an alternative to
TV Time. Run it for yourself, for your friends, or under your own name as your own app.

**Use it free:** [sinetto.vercel.app](https://sinetto.vercel.app) · **License:** [MIT](LICENSE)

**Run your own:** [![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fkartikkg%2Fsinetto-open&project-name=sinetto&repository-name=sinetto&env=TURSO_DATABASE_URL%2CTURSO_AUTH_TOKEN%2CAUTH_SECRET%2CTMDB_API_KEY&envDescription=Your%20Turso%20database%20URL%20and%20token%2C%20a%20random%20secret%20for%20sign-ins%2C%20and%20a%20TMDB%20API%20key.%20The%20README%20explains%20where%20to%20get%20each.&envLink=https%3A%2F%2Fgithub.com%2Fkartikkg%2Fsinetto-open%23deploy-to-vercel-in-a-few-clicks)
(free, about 10 minutes, no coding: [how it works](#deploy-to-vercel-in-a-few-clicks))

## An alternative to TV Time

TV Time was one of the biggest show trackers, with more than 26 million downloads. It shut down on
July 15, 2026, and its users' watch histories went with it. Sinetto gives them somewhere to go,
in two ways:

- **Use it for free** at [sinetto.vercel.app](https://sinetto.vercel.app). There's no paid tier.
- **Run your own.** The code is MIT-licensed, so anyone can host their own tracker, change it,
  or rename it. Because the code is open, no company can switch it off for you. The
  [Deploy button](#deploy-to-vercel-in-a-few-clicks) sets one up for free without writing any code.

**Bring your history with you.** If you saved your TV Time data export before the shutdown, open
*Settings → Your data → Import from TV Time or Letterboxd* and choose the ZIP. Your watched episodes, films and watchlist come
across. Letterboxd exports work too.

*Sinetto isn't affiliated with TV Time or Whip Media.*

## Features

- **Tracking:** a watchlist, watched and in-progress status, episode-by-episode progress, ratings,
  rewatches, private notes and favourites. It works without an account too, saving to the browser.
- **Discovery:** trending and popular rows, genre browsing with endless scrolling, and "For you"
  recommendations based on what you've watched.
- **Calendar:** upcoming episodes and releases you follow, with a private calendar feed you can
  subscribe to from Google Calendar, Apple Calendar or Outlook.
- **Statistics:** watch time, genres, people, and a yearly **Wrapped** story with shareable cards.
- **Community:** profiles, follows, a feed, posts with spoiler shields, reviews, comments,
  reactions, shared lists (with collaborators), clubs, challenges and badges.
- **Messages and notifications:** direct messages, and notifications with per-type settings.
- **Your data:** import from Letterboxd or TV Time exports, and export everything as JSON.
- **Moderation:** reporting, blocking, and an admin page to review reports and suspend accounts.
- **Installable:** a progressive web app with an offline page and link previews for profiles,
  lists and reviews.

## Tech stack

[Next.js 15](https://nextjs.org) (App Router) · React 19 · TypeScript · Tailwind CSS ·
[Prisma](https://www.prisma.io) on SQLite (or [Turso](https://turso.tech) for serverless hosts) ·
[Auth.js](https://authjs.dev) (email and password, optional Google sign-in) ·
[TMDB](https://www.themoviedb.org) for film and series data · optional [OMDb](https://www.omdbapi.com)
for IMDb ratings · optional [Resend](https://resend.com) for password-reset emails.

## Run it locally

You need [Node.js](https://nodejs.org) 22 or later and a free
[TMDB API key](https://www.themoviedb.org/settings/api).

```bash
git clone https://github.com/kartikkg/sinetto-open.git
cd sinetto-open
npm install
cp .env.example .env.local   # then fill in AUTH_SECRET and a TMDB key
npx prisma db push           # creates prisma/dev.db
npm run dev
```

Open <http://localhost:3000> and create an account. To make yourself a moderator, put your email in
`ADMIN_EMAILS`.

## Make it your own

Everything that names the app or the people running it is a setting, so you can run your own copy
without changing code.

1. **Name:** set `NEXT_PUBLIC_APP_NAME` (for example `"Reelbox"`). It's used in page titles,
   navigation, emails, share cards, the legal pages and the installed app. It's read at build time,
   so rebuild after changing it.
2. **Logo and icons:** replace the PNGs in [`public/images`](public/images) (`favicon-32`,
   `apple-touch-icon`, `icon-192`, `icon-512` and the two `icon-maskable` files), keeping the same
   names and sizes.
3. **Who runs it:** set `CONTACT_EMAIL`, and optionally `CONTACT_NAME`, `CONTACT_ADDRESS` and
   `CONTACT_PHONE`. They appear on the Contact, Terms and Privacy pages.
4. **Legal pages:** read [Terms](src/app/(main)/terms/page.tsx) and
   [Privacy](src/app/(main)/privacy/page.tsx) and adjust them for your service and your country.
   They're a starting point, not legal advice.
5. **Colours:** the theme lives in [`tailwind.config.ts`](tailwind.config.ts) and
   [`src/app/globals.css`](src/app/globals.css).

**Keep the TMDB credit.** TMDB's terms require their logo and the line "This product uses the TMDB
API but is not endorsed or certified by TMDB" wherever their data appears. The footer already shows
both, so leave it in place.

## Configuration

All settings are environment variables. [`.env.example`](.env.example) lists every one, with notes.

| Variable | Needed | What it's for |
| --- | --- | --- |
| `AUTH_SECRET` | Yes | Signs sessions. Generate one with `openssl rand -base64 32`. |
| `AUTH_URL` | Yes, except on Vercel | The site's public address, e.g. `https://reelbox.example`. On Vercel it defaults to the production address. |
| `TMDB_API_KEY` or `TMDB_ACCESS_TOKEN` | Yes | Film and series data. |
| `DATABASE_URL` | Yes, except with Turso | The SQLite file (`file:./dev.db` locally). |
| `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` | On Vercel | A hosted database for hosts with no lasting disk. |
| `NEXT_PUBLIC_APP_NAME` | No | The app's name. Defaults to Sinetto. |
| `CONTACT_EMAIL` and other `CONTACT_*` | Before launch | Shown on the Contact, Terms and Privacy pages. |
| `ADMIN_EMAILS` | No | Comma-separated emails that can open `/admin`. |
| `RESEND_API_KEY`, `EMAIL_FROM` | No | Password-reset emails. |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | No | "Sign in with Google". |
| `OMDB_API_KEY` | No | IMDb ratings on title pages. |
| `TRUST_PROXY_HEADERS` | Behind a proxy | Set to `1` on Railway or behind your own proxy so rate limits work per visitor. Automatic on Vercel. |
| `TMDB_DNS_SERVERS` | Rarely | Resolve TMDB through other DNS servers if your ISP blocks it. |

## Deploy

### Deploy to Vercel in a few clicks

Free on Vercel's Hobby plan and Turso's free plan, with no coding or terminal needed. You need a
GitHub account.

1. **Get a TMDB API key.** Sign up at [themoviedb.org](https://www.themoviedb.org/signup), then
   request a key under [Settings → API](https://www.themoviedb.org/settings/api). Copy the
   **API Key**.
2. **Create a Turso database.** Sign up at [turso.tech](https://turso.tech) and create a database.
   Pick a US East location, since that's where Vercel runs the app by default. Copy its URL
   (it starts with `libsql://`) and create an auth token for it.
3. **Make a sign-in secret:** any long random string. Get one from
   [generate-secret.vercel.app/32](https://generate-secret.vercel.app/32), or run
   `openssl rand -base64 32`.
4. **Click** [![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fkartikkg%2Fsinetto-open&project-name=sinetto&repository-name=sinetto&env=TURSO_DATABASE_URL%2CTURSO_AUTH_TOKEN%2CAUTH_SECRET%2CTMDB_API_KEY&envDescription=Your%20Turso%20database%20URL%20and%20token%2C%20a%20random%20secret%20for%20sign-ins%2C%20and%20a%20TMDB%20API%20key.%20The%20README%20explains%20where%20to%20get%20each.&envLink=https%3A%2F%2Fgithub.com%2Fkartikkg%2Fsinetto-open%23deploy-to-vercel-in-a-few-clicks).
   Vercel copies this repository to your GitHub account and asks for four values:
   `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `AUTH_SECRET` and `TMDB_API_KEY`. Paste them in and
   press **Deploy**.

The first deploy creates the database tables. When it finishes, open your new site and sign up.

**Afterwards (optional):** in Vercel, go to your project's *Settings → Environment Variables*
and add:
- `ADMIN_EMAILS` (your email) to moderate,
- `NEXT_PUBLIC_APP_NAME` to rename it,
- the `CONTACT_*` settings for the legal pages,
- `OMDB_API_KEY`, `AUTH_GOOGLE_ID`/`AUTH_GOOGLE_SECRET` or the Resend settings.

Then redeploy so they take effect. To use a custom domain, add it under *Settings → Domains*.
Your copy is a separate repository, so it won't change when this one does. To take later
improvements, merge them in yourself.

### Vercel by hand

The same setup, step by step, for an existing fork. Vercel keeps no files between requests, so the
database lives on [Turso](https://turso.tech) (hosted SQLite) instead of in `prisma/dev.db`. When
`TURSO_DATABASE_URL` is set, the app talks to it through libSQL
([`src/lib/db/client.ts`](src/lib/db/client.ts)). Without it, everything uses the SQLite file.

1. **Turso:** create a database, ideally in the region your Vercel functions run in, and an auth
   token for it.
2. **Vercel:** import your fork. [`vercel.json`](vercel.json) sets the build command. Every push
   to `main` then deploys. On the Hobby plan, Vercel only deploys commits whose author is the
   Vercel account's own GitHub user, so commit with that account's address (e.g. its
   `<id>+<login>@users.noreply.github.com` no-reply address). To run the app nearer your
   database, add `"regions": ["<region>"]` to `vercel.json`, since each query is a round trip.
3. **Environment variables:** `TURSO_DATABASE_URL` (the `libsql://…` address),
   `TURSO_AUTH_TOKEN`, `AUTH_SECRET`, and `TMDB_API_KEY` or `TMDB_ACCESS_TOKEN`. Everything else
   is optional. `AUTH_URL` defaults to the project's production address, and Vercel's
   forwarding headers are trusted without `TRUST_PROXY_HEADERS`. Leave `TMDB_DNS_SERVERS` unset.
4. **Tables:** each production deploy brings the database's tables in line with
   [`prisma/schema.prisma`](prisma/schema.prisma) before building (preview deploys leave them
   alone). A change that would drop or rebuild a table stops the deploy instead of deleting data.
   Apply those from your computer: put the two `TURSO_*` values in `.env.vercel` (ignored by git;
   not `.env.local`, or your local dev server would use the live database), check the SQL with
   `npm run db:turso -- --dry-run`, then run `npm run db:turso -- --accept-data-loss`.

### Railway

- **Railway** deploys `main` with [`railway.json`](railway.json): it builds, updates the database
  schema when the server starts (volumes aren't attached during Railway's pre-deploy step), and
  checks `/api/health`. Turn on **Wait for CI** in the service's settings so a commit is only
  deployed once its checks pass.
- **The database** lives on a volume: mount one (at `/data`, say) and set
  `DATABASE_URL=file:/data/app.db`. Without a volume the database is wiped on every deploy.
- A schema change that would delete data stops the deploy (`prisma db push` refuses it) rather than
  losing anything. Handle those by hand.

Never commit real values: `.env` and `.env.*` are ignored by git.

## Checks and tests

| Command | What it does |
| --- | --- |
| `npm run typecheck` | TypeScript, without building |
| `npm run lint` | ESLint |
| `npm run test:unit` | Unit tests (`tests/unit`), no server needed |
| `npm run test:e2e` | End-to-end suites (`tests/e2e`) against a running server |

The end-to-end suites create their own accounts, so they work on an empty database. The server they
test needs `TRUST_PROXY_HEADERS=1`, `EMAIL_LOG_ONLY=1` and `ADMIN_EMAILS=moderator@e2e.sinetto.test`,
and a TMDB key. They read the server's database directly (`DATABASE_URL`, or `E2E_DATABASE_URL`);
`E2E_BASE_URL` points them at another address. Run some with `npm run test:e2e -- posts clubs`.

Every push to `main` and every pull request runs [`.github/workflows/ci.yml`](.github/workflows/ci.yml)
on GitHub Actions: install, type-check, lint, unit tests, a production build, then the end-to-end
suites against that build on a throwaway database. To run the end-to-end step on your fork, add
`TMDB_API_KEY` under *Settings → Secrets and variables → Actions*. Without it that step is skipped
with a warning.

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Credits

Film and series data and images come from [TMDB](https://www.themoviedb.org). IMDb ratings come from
[OMDb](https://www.omdbapi.com). This product uses the TMDB API but is not endorsed or certified by
TMDB.

## License

[MIT](LICENSE). You can use, change and host it, including commercially, as long as you keep the
copyright notice.
