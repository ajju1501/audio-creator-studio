/** An error whose message is safe and clear enough to show to a visitor. */
export class AppError extends Error {
  constructor(readonly status: number, message: string, readonly retryAfter?: number) {
    super(message);
    this.name = 'AppError';
  }
}
