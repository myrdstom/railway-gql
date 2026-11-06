/** An error that carries the HTTP status the API should respond with. */
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    /** Sent as a Retry-After header (seconds), e.g. when rate limited. */
    public retryAfterSeconds?: number,
  ) {
    super(message);
  }
}
