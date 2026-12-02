export async function register() {
  // Node-only setup lives in its own module so the edge build never bundles it.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./instrumentation.node");
  }
}
