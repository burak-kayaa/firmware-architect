// Browser storage: localStorage when available (it can be blocked in private modes or file:// pages),
// an in-memory fallback otherwise, and a single-tab lock so two tabs never overwrite each other's save.

import { memoryKV, type KV } from '../core/game/save.ts';

export function browserKV(): { kv: KV; persistent: boolean } {
  try {
    const ls = window.localStorage;
    const probe = 'firmware-architect/probe';
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    return { kv: ls, persistent: true };
  } catch {
    return { kv: memoryKV(), persistent: false };
  }
}

const LOCK_KEY = 'firmware-architect/lock';
const LOCK_TTL_MS = 5000;
const HEARTBEAT_MS = 1500;

interface Lock { id: string; t: number }

/**
 * One tab plays at a time. The active tab refreshes a heartbeat; a second tab sees a fresh heartbeat
 * and offers to take over. When another tab takes over, `onLost` runs and the old tab stops.
 * A tab only writes the save while it owns the lock (Actions checks `owns()`), so a tab that wakes up
 * from a long sleep can never overwrite progress made in a newer tab.
 */
export class TabLock {
  readonly id = Math.random().toString(36).slice(2);
  private timer: number | undefined;
  private readonly listener: (e: StorageEvent) => void;

  private readonly kv: KV;
  private readonly onLost: () => void;

  constructor(kv: KV, onLost: () => void) {
    this.kv = kv;
    this.onLost = onLost;
    this.listener = (e) => {
      if (e.key !== LOCK_KEY || !e.newValue) return;
      const l = parse(e.newValue);
      if (l && l.id !== this.id) { this.stop(); this.onLost(); }
    };
  }

  /** True if another tab holds a fresh lock. */
  otherActive(now = Date.now()): boolean {
    const l = parse(safeGet(this.kv, LOCK_KEY));
    return !!l && l.id !== this.id && now - l.t < LOCK_TTL_MS;
  }

  /** True unless another tab has written its own id since we last held the lock. */
  owns(): boolean {
    const l = parse(safeGet(this.kv, LOCK_KEY));
    return !l || l.id === this.id;
  }

  /** Take the lock (unconditionally: also used to take over from another tab). */
  acquire(): void {
    this.stop();
    this.write();
    window.addEventListener('storage', this.listener);
    this.timer = window.setInterval(() => this.beat(), HEARTBEAT_MS);
  }

  stop(): void {
    if (this.timer !== undefined) window.clearInterval(this.timer);
    this.timer = undefined;
    window.removeEventListener('storage', this.listener);
  }

  release(): void {
    this.stop();
    const l = parse(safeGet(this.kv, LOCK_KEY));
    if (l?.id === this.id) try { this.kv.removeItem(LOCK_KEY); } catch { /* ignore */ }
  }

  private beat(): void {
    if (!this.owns()) { this.stop(); this.onLost(); return; }
    this.write();
  }

  private write(): void {
    try { this.kv.setItem(LOCK_KEY, JSON.stringify({ id: this.id, t: Date.now() } satisfies Lock)); } catch { /* ignore */ }
  }
}

function parse(v: string | null): Lock | null {
  if (!v) return null;
  try {
    const o = JSON.parse(v);
    return typeof o?.id === 'string' && typeof o?.t === 'number' ? o : null;
  } catch { return null; }
}

function safeGet(kv: KV, k: string): string | null {
  try { return kv.getItem(k); } catch { return null; }
}
