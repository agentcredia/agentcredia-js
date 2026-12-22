// Copied from AgentCredia's contract (packages/contract/src/tag-path.ts) at release.
// Change it there, not here.

/**
 * The tag's files under a path of the customer's own site (plan 38 B1; D417
 * points 1 and 3): `<base>/tag/<version>/<file>`, the same layout the tag's
 * own address has (`tagScriptUrl`), so `actor.js` finds its later files
 * beside itself on any route.
 *
 * A forwarder serves the published files byte for byte, so the integrity
 * values hold (plan 38 S1): it fetches only a version of the shape below and
 * one of the three file names, from `TAG_CDN_ORIGIN`, and nothing else. In a
 * module of its own: the tag uses none of it.
 */

import { TAG_CDN_ORIGIN, TAG_DEBUG_FILE, TAG_RELEASE } from './tag.js';

/** The tag's script, the file a page names. */
export const TAG_SCRIPT_FILE = 'actor.js';
/** The tag's deferred part, loaded by the script from beside itself. */
export const TAG_DEFERRED_FILE = 'actor-deferred.js';

/** Every file a version of the tag has, and so every file a forwarder serves. */
export const TAG_FILES = [TAG_SCRIPT_FILE, TAG_DEFERRED_FILE, TAG_DEBUG_FILE] as const;
export type TagFile = (typeof TAG_FILES)[number];

/** The folder the versions are under, on our address and under a customer's base path. */
export const TAG_FILES_FOLDER = '/tag';

/** A published version's shape: three numbers with dots. */
export const TAG_VERSION_PATTERN = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;

/** A file of the tag, by its version and name. */
export interface TagFileRef {
  version: string;
  file: TagFile;
}

/** A file's path under a base: `/tag/<version>/<file>`. */
export function tagFilePath(
  file: TagFile = TAG_SCRIPT_FILE,
  version: string = TAG_RELEASE
): string {
  return `${TAG_FILES_FOLDER}/${version}/${file}`;
}

/** A base path a customer may give: `/_ac`, `/a/b`; letters, digits, `.`, `_`, `~` and `-` in each part. */
export const TAG_BASE_PATH_PATTERN = /^(?:\/[A-Za-z0-9._~-]+)+$/;

/** A base path as given, less one trailing slash; null when it is not one. */
export function readTagBasePath(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 128) {
    return null;
  }
  const base = value.replace(/\/$/, '');
  return TAG_BASE_PATH_PATTERN.test(base) ? base : null;
}

/**
 * The script's address on a customer's own site, under the base path their
 * forwarder serves (plan 38 C3): `<base>/tag/<version>/actor.js`. The element
 * that names it sets `data-collector` and `data-actor` to the same base and
 * keeps the integrity value, since the bytes are the published ones (S1).
 */
export function tagScriptPath(base: string, version: string = TAG_RELEASE): string {
  return `${base.replace(/\/$/, '')}${tagFilePath(TAG_SCRIPT_FILE, version)}`;
}

/** A file's address on ours, which is where a forwarder fetches it from. */
export function tagFileUrl(ref: TagFileRef): string {
  return `${TAG_CDN_ORIGIN}${tagFilePath(ref.file, ref.version)}`;
}

/**
 * The file a path under a base names, read strictly (plan 38 S1): exactly
 * `/tag/<version>/<file>`, a version of the shape above and one of the three
 * names. Null for anything else: a query, another folder, a dot segment, an
 * encoded character, a longer path. A forwarder fetches nothing for a null.
 */
export function readTagFilePath(path: unknown): TagFileRef | null {
  if (typeof path !== 'string' || path.length > 64) {
    return null;
  }
  const parts = path.split('/');
  if (parts.length !== 4 || parts[0] !== '' || `/${parts[1]}` !== TAG_FILES_FOLDER) {
    return null;
  }
  const version = parts[2]!;
  const file = parts[3]!;
  if (!TAG_VERSION_PATTERN.test(version) || !(TAG_FILES as readonly string[]).includes(file)) {
    return null;
  }
  return { version, file: file as TagFile };
}

/**
 * What a forwarder answers a file with, beside the bytes and our address's
 * content type: a version's files never change (D60), so a year, immutable.
 */
export const TAG_FILE_CACHE_CONTROL = 'public, max-age=31536000, immutable';
/** The content type of every file of the tag. */
export const TAG_FILE_CONTENT_TYPE = 'text/javascript; charset=utf-8';

/** How many versions' files a forwarder holds in memory at most; the oldest is dropped. */
export const TAG_FILE_VERSIONS_HELD = 4;
/** The largest file a forwarder holds: far above the tag's budget, far below a page. */
export const TAG_FILE_MAX_BYTES = 262_144;
