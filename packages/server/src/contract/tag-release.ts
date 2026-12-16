// Copied from AgentCredia's contract (packages/contract/src/tag-release.ts) at release.
// Change it there, not here.

/**
 * The published tag's integrity value (plan 10 F4; D57, D60), in a module of
 * its own on purpose: the tag bundles `tag.ts`, and a bundler's output
 * follows the text of the modules it bundles, so a value kept there would
 * change the very file it is the hash of. Nothing the tag uses is declared
 * here, so this module is never in the tag.
 */

/**
 * The integrity value (SHA-384) of `actor.js` as published for `TAG_RELEASE`
 * (plan 10 F4; D57, D60): what a page that pins the script names beside its
 * address, and what the install screens give. A version's files never change
 * once published, so this value changes only together with `TAG_RELEASE`. The
 * tag's build test holds it to the file the build gives, and the upload to
 * the tag's address refuses a file that is not it.
 */
export const TAG_RELEASE_INTEGRITY =
  'sha384-LMeCmjWjD0ffR4ETYpWpXg4Wuq1eZAvMqYR7q2X6IZMWRYud41jI/3XUd9tW9PFi';
