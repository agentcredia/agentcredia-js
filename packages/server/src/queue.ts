/**
 * The bounded queue and its batches (plan 04 G1; D58, S12; stage review
 * point 1).
 *
 * Each event is serialized once, when it is queued, and its bytes counted,
 * so a batch is cut by bytes as well as by count: it never passes the
 * collector's `maxBatchBytes` (200 KiB) whatever its count, since 100
 * events at the facts limit would be refused whole as `413 too_large`. An
 * event that alone cannot fit in an envelope is not queued; a full queue
 * takes no more. Both are dropped and counted by the caller.
 */

const encoder = new TextEncoder();

/** Bytes of a string as UTF-8. */
export const utf8Bytes = (s: string): number => encoder.encode(s).byteLength;

export interface QueueLimits {
  /** Events the queue holds before it drops. */
  maxQueued: number;
  /** Events in one batch (S12: 100). */
  maxEvents: number;
  /** Bytes of one envelope as sent (S12: 200 KiB). */
  maxBatchBytes: number;
}

export interface Batch {
  /** Each event as JSON, in the order it was queued. */
  events: string[];
  /** How many times each was sent before (a retried rejection, G4). */
  attempts: number[];
  /** Bytes of the events with the commas between them. */
  bytes: number;
}

export type PushOutcome = 'queued' | 'queue_full' | 'too_large';

export class EventQueue {
  private readonly items: Array<{ json: string; bytes: number; attempts: number }> = [];
  private queuedBytes = 0;

  /**
   * @param limits the queue's bounds
   * @param envelopeBytes bytes of an envelope with no events, as the sender builds it
   */
  constructor(
    private readonly limits: QueueLimits,
    private readonly envelopeBytes: number
  ) {}

  get size(): number {
    return this.items.length;
  }

  /** The bytes an event may take: the envelope's room, less nothing else. */
  get roomPerBatch(): number {
    return this.limits.maxBatchBytes - this.envelopeBytes;
  }

  push(json: string): PushOutcome {
    const bytes = utf8Bytes(json);
    if (bytes > this.roomPerBatch) {
      return 'too_large';
    }
    if (this.items.length >= this.limits.maxQueued) {
      return 'queue_full';
    }
    this.items.push({ json, bytes, attempts: 0 });
    this.queuedBytes += bytes;
    return 'queued';
  }

  /** Puts events back at the front, in order, to be sent again (G4); a full queue still takes them. */
  requeue(events: ReadonlyArray<{ json: string; attempts: number }>): void {
    const items = events.map((e) => ({
      json: e.json,
      bytes: utf8Bytes(e.json),
      attempts: e.attempts,
    }));
    this.items.unshift(...items);
    this.queuedBytes += items.reduce((n, i) => n + i.bytes, 0);
  }

  /** True when the queue holds at least one full batch, by count or by bytes. */
  hasFullBatch(): boolean {
    return (
      this.items.length >= this.limits.maxEvents ||
      this.queuedBytes + Math.max(0, this.items.length - 1) > this.roomPerBatch
    );
  }

  /** Takes the next batch: as many events as fit by count and by bytes, at least one. */
  take(): Batch | null {
    if (this.items.length === 0) {
      return null;
    }
    const events: string[] = [];
    const attempts: number[] = [];
    let bytes = 0;
    while (events.length < this.limits.maxEvents && this.items.length > 0) {
      const next = this.items[0]!;
      const added = next.bytes + (events.length > 0 ? 1 : 0);
      if (events.length > 0 && bytes + added > this.roomPerBatch) {
        break;
      }
      this.items.shift();
      this.queuedBytes -= next.bytes;
      events.push(next.json);
      attempts.push(next.attempts);
      bytes += added;
    }
    return { events, attempts, bytes };
  }

  /** Empties the queue; returns how many events it held. */
  clear(): number {
    const n = this.items.length;
    this.items.length = 0;
    this.queuedBytes = 0;
    return n;
  }
}
