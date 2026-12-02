"use client";

/**
 * Last resort, when the root layout itself fails. It replaces the whole
 * document, so it can't rely on the app's CSS, fonts or providers.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#090a0e",
          color: "#fafafa",
          fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
          textAlign: "center",
          padding: 24,
        }}
      >
        <div>
          <p style={{ color: "#f59e0b", fontWeight: 800, letterSpacing: "-0.03em", fontSize: 28, margin: 0 }}>SINETTO</p>
          <h1 style={{ fontSize: 22, margin: "24px 0 8px" }}>Something went wrong</h1>
          <p style={{ color: "#a3a3a3", fontSize: 14, margin: 0 }}>Please try again in a moment.</p>
          <button
            onClick={reset}
            style={{
              marginTop: 24,
              minHeight: 44,
              padding: "0 20px",
              border: 0,
              borderRadius: 4,
              background: "#f59e0b",
              color: "#141414",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Try again
          </button>
          {error.digest && <p style={{ color: "#737373", fontSize: 12, marginTop: 24 }}>Error reference: {error.digest}</p>}
        </div>
      </body>
    </html>
  );
}
