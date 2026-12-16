/**
 * The IDs the tag makes (D154; the contract's sender ID shape): 16 random
 * bytes in base64url, 22 characters. From the browser's `getRandomValues`,
 * which every page the tag supports has (`crypto.randomUUID` is missing on
 * pages not served over HTTPS).
 */

import { base64urlEncode } from './contract/index.js';

export function newId(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return base64urlEncode(bytes);
}
