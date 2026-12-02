# Contributing

Thanks for helping. Bug reports, ideas and pull requests are all welcome.

## Reporting a bug or asking for a feature

Open an issue with what you did, what you expected, and what happened instead. Screenshots help.
For a security problem, don't open a public issue: use **Security → Report a vulnerability** on the
repository so it stays private until it's fixed.

## Making a change

1. Fork the repository and create a branch from `main`.
2. Set it up as in the README's **Run it locally** section.
3. Make your change. Keep each pull request to one idea.
4. Run the checks before you push:

   ```bash
   npm run typecheck
   npm run lint
   npm run test:unit
   ```

   If you changed how something behaves, run the end-to-end suites too (`npm run test:e2e`, see
   the README), or add to them.
5. Open a pull request that says what changed and why. CI runs the same checks.

## Guidelines

- **No secrets in commits.** Keys and tokens belong in `.env.local`, which git ignores.
- **No hard-coded app name.** Use `APP_NAME` from [`src/lib/brand.ts`](src/lib/brand.ts), so
  people running their own copy under another name don't have to edit code.
- **Database changes** go in [`prisma/schema.prisma`](prisma/schema.prisma). Say in the pull
  request if a change would drop or rebuild a table, since live sites have to apply it by hand.
- **Keep the TMDB attribution** in the footer. Their terms require it.

By contributing, you agree that your contributions are licensed under the [MIT License](LICENSE).
