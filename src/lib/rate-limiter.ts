/**
 * Simple rate limiter that enforces a minimum delay between calls.
 */
export class RateLimiter {
  private lastCall = 0;

  constructor(private delayMs: number) {}

  async wait(): Promise<void> {
    const now = Date.now();
    const elapsed = now - this.lastCall;
    if (elapsed < this.delayMs) {
      await new Promise(r => setTimeout(r, this.delayMs - elapsed));
    }
    this.lastCall = Date.now();
  }
}
