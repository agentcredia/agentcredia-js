/**
 * Node's crypto on a platform (plan 07 G2, G3; D190). The SDK makes its
 * one-way codes and checks the result token's signature with `node:crypto`
 * (request.ts, identifiers.ts, client.ts, token.ts). Vercel's Routing
 * Middleware runs on Node.js by default; Cloudflare Workers offers
 * `node:crypto` with the `nodejs_compat` flag. Where a runtime offers the
 * module only as stubs, the wrapper stops at start with a plain message
 * instead of failing on a visitor's request.
 */

import { createHash, createHmac, createPublicKey, verify } from 'node:crypto';

import { AgentCrediaConfigError } from './config.js';

/** Throws `AgentCrediaConfigError` naming the fix when Node's crypto cannot be used here. */
export function requireNodeCrypto(fix: string): void {
  try {
    createHash('sha256').update('agentcredia').digest('base64url');
    createHmac('sha256', 'agentcredia').update('agentcredia').digest('base64url');
    if (typeof createPublicKey !== 'function' || typeof verify !== 'function') {
      throw new Error('missing');
    }
  } catch {
    throw new AgentCrediaConfigError(
      `this runtime does not offer Node's crypto (node:crypto), which the SDK needs: ${fix}`
    );
  }
}
