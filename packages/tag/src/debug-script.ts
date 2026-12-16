/**
 * The tag's debug panel as a script (D223): `actor-debug.js`, loaded by the
 * tag from beside itself only when the page or the person at the keyboard
 * asked for the panel. It reads what the tag holds and leaves its handle,
 * so the tag can take the panel away again.
 */

import type { TagDebugInfo } from './contract/index.js';

import { showDebug } from './debug.js';

const host = (window as unknown as Record<string, unknown>).__agentcrediaTag as
  | { info?: () => TagDebugInfo; panel?: { remove(): void } | null; want?: boolean }
  | undefined;
// Asked for and hidden again before this file arrived: the last word holds.
if (host && typeof host.info === 'function' && host.want !== false) {
  host.panel?.remove();
  host.panel = showDebug(host.info);
}
