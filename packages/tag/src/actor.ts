/**
 * Proof of Actor's browser tag, as a script (plan 05; D17, D56, D60, S10):
 *
 *   <script async src="https://cdn.agentcredia.com/tag/<version>/actor.js"
 *           data-key="ac_pk_..." data-mode="protection"></script>
 *
 * One script with no runtime dependency (esbuild bundles what it uses of the
 * contract, D161). It reads its settings from its own attributes and loads
 * its deferred part from beside itself, by the integrity value built into it
 * (row E1), and its debug panel the same way, only when asked for (D223).
 * Everything else is `boot.ts`.
 */

import { TAG_DEBUG_FILE } from './contract/index.js';

import { boot, TAG_HOST } from './boot.js';
import { readConfig } from './config.js';

/** The deferred part's and the debug panel's integrity values, set by the build (row E1). */
declare const __DEFERRED_INTEGRITY__: string;
declare const __DEBUG_INTEGRITY__: string;

const config = readConfig(document.currentScript);
if (config) {
  const src = config.scriptSrc;
  /** Loads a file built beside this one, exactly that file (row E1, D60); a failure costs the page nothing. */
  const beside = (name: string, integrity: string): void => {
    try {
      const s = document.createElement('script');
      s.async = true;
      s.src = new URL(name, src).href;
      if (integrity) {
        s.integrity = integrity;
        s.crossOrigin = 'anonymous';
      }
      document.head.appendChild(s);
    } catch {
      // No such part: the surfaces are simply not read, or no panel shows.
    }
  };
  boot(
    config,
    src
      ? (onFlags) => {
          TAG_HOST.deferred = onFlags;
          beside('actor-deferred.js', __DEFERRED_INTEGRITY__);
        }
      : null,
    src ? () => beside(TAG_DEBUG_FILE, __DEBUG_INTEGRITY__) : null
  );
}
