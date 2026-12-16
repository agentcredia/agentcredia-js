/**
 * The tag's deferred part as a script (plan 05 D7; D56, D82):
 * `actor-deferred.js`, loaded by the tag after the page, in measurement mode
 * only, so the first script stays small and reads no device surface. It
 * reads the surfaces (`surfaces.ts`) and hands their classes to the tag.
 */

import { readSurfaces } from './surfaces.js';

const host = (window as unknown as Record<string, unknown>).__agentcrediaTag as
  | { deferred?: (flags: ReturnType<typeof readSurfaces>) => void }
  | undefined;
if (typeof host?.deferred === 'function') {
  host.deferred(readSurfaces());
}
