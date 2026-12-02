/**
 * The app's name, wherever it introduces itself: page titles, navigation,
 * emails, share cards, legal pages and the installable app.
 *
 * To run your own copy under another name, set NEXT_PUBLIC_APP_NAME. It's read
 * when the app is built (client components need it too), so rebuild after
 * changing it.
 */
export const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME?.trim() || "Sinetto";

/** The name in lowercase with dashes, for file names such as data exports. */
export const APP_SLUG =
  APP_NAME.toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "app";
