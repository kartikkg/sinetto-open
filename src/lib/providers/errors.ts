/** An upstream provider call that failed with an HTTP status. */
export class ProviderError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
    this.name = "ProviderError";
  }
}
