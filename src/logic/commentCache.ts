import type { CommentPayload, CommentText } from '../types/comment'

/**
 * In-memory cache (WP4.4). The same payload values never trigger a second API call.
 * Only successful AI results are cached, so failed requests can be retried later.
 */
export class CommentCache {
  private readonly store = new Map<string, CommentText>()

  private keyOf(payload: CommentPayload): string {
    return JSON.stringify(payload)
  }

  get(payload: CommentPayload): CommentText | undefined {
    return this.store.get(this.keyOf(payload))
  }

  set(payload: CommentPayload, text: CommentText): void {
    this.store.set(this.keyOf(payload), text)
  }

  get size(): number {
    return this.store.size
  }
}
