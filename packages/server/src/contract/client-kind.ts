// Copied from AgentCredia's contract (packages/contract/src/client-kind.ts) at release.
// Change it there, not here.

/**
 * Clients on neither list (D370, D372).
 *
 * A client whose User-Agent names no browser on our lists (`BROWSERS`) and
 * matches no agent list entry is an unlisted client. The console lists them
 * by the product token their User-Agent declares, each company's on its own
 * (D372), so a person can look each one up and say what kind of client it
 * is. The kind is recorded beside the token and changes nothing on its own:
 * a crawler or an agent still reaches the list through its entry editor,
 * and what the engine does with an HTTP library is D371's later work.
 *
 *   `browser`             a browser people use, missing from `BROWSERS`
 *   `automation_browser`  a browser built to be driven by code (Lightpanda)
 *   `http_library`        a runtime or HTTP library (node, Bun, python-requests);
 *                         anyone can send it and it names no operator
 *   `crawler`             a named crawler; its entry is the agent list's
 *   `ai_agent`            a named AI agent; its entry is the agent list's
 */

import { declaredProductToken } from './automation.js';

export const CLIENT_KINDS = [
  'browser',
  'automation_browser',
  'http_library',
  'crawler',
  'ai_agent',
] as const;
export type ClientKind = (typeof CLIENT_KINDS)[number];

export const isClientKind = (v: unknown): v is ClientKind =>
  (CLIENT_KINDS as readonly unknown[]).includes(v);

/** The longest token kept, as `declaredProductToken` reads one. */
export const UNLISTED_TOKEN_MAX_LENGTH = 60;

const BARE_TOKEN = /^[A-Za-z0-9][A-Za-z0-9._+-]{0,59}$/;

/**
 * The token an unlisted client is listed by: the product token its
 * User-Agent declares (`declaredProductToken`), else the whole User-Agent
 * when it is one bare word (`node`), lower case; null when there is neither.
 */
export function unlistedClientToken(userAgent: string): string | null {
  const declared = declaredProductToken(userAgent);
  if (declared) {
    return declared;
  }
  const bare = userAgent.trim();
  return BARE_TOKEN.test(bare) && bare.toLowerCase() !== 'mozilla' ? bare.toLowerCase() : null;
}
