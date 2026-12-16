// Copied from AgentCredia's contract (packages/contract/src/facts.ts) at release.
// Change it there, not here.

/**
 * Fact codes and reason codes (D13, D31, D33, D34, D36; plan 04 B1).
 *
 * The engine works in two steps (D31): it turns observations into facts,
 * each with a stable code and a tier, then applies a fixed precedence of
 * tiers. This module is the registry of the fact codes and the shape of the
 * reason codes. It classifies nothing (D36): codes, tiers and wording only.
 *
 * - A **fact code** names one thing observed or checked, in a namespace that
 *   says where it comes from: `check.<check>.<outcome>` for the four named
 *   checks (Verified tier, D02, D07, D08), `declared.<where>.<what>` for what
 *   a client states about itself (Declared tier, D34).
 * - A **reason code** is a rule's ID (D36): `rule.<tier>.<name>`. The rules
 *   and their IDs live in the engine's rule bundle; a result's `reasons` are
 *   the IDs of the rules that decided it (D13).
 *
 * Codes are stable: a code is never renamed, and a code that is removed moves
 * to `RETIRED_CODES` and is never given to anything again. The tests hold the
 * registered list, so a removal or a rename fails them.
 *
 * Each fact carries its plain wording as `label`, in English. The wording is
 * also its key in the app's catalogue (`t(fact.label)`), as every string of
 * the web app is keyed by its English text; the catalogue generator scans
 * this file for it. The wording says what was seen, never how sure we are
 * (D34: no strength adjectives).
 *
 * Stage 2 registers the Verified and Declared facts a server can observe.
 * Stage 3 (plan 05 F1) registers what the browser tag's summary shows: what
 * the browser itself states (Declared), and the input and environment
 * indicators (Inferred), each with its family (D31, D34) and the side it
 * points to (D15: an indicator that is present supports one side; an absent
 * one supports nothing). Which indicators a qualifier cancels, and the
 * thresholds, are the engine's (`packages/engine/src/input.ts`).
 */

import type { Check, CheckOutcome } from './result.js';

/** The tiers a fact can belong to, in their precedence (D31, D34). */
export const FACT_TIERS = ['verified', 'declared', 'inferred'] as const;
export type FactTier = (typeof FACT_TIERS)[number];

/**
 * The families of the inferred facts (D31, D34). Two indicators are
 * independent only when their families differ (and they come from different
 * raw observations, share no innocent cause and no collection fault).
 * `pointer` reads the mouse or pen (moves and clicks), `keyboard` the keys,
 * `touch` a finger's contact, `field` a form field's value, `environment`
 * the browser's own state, `device` the rendering and device surfaces the
 * deferred part reduces to classes (D82; plan 05 D7, F4), `wheel` the
 * scroll wheel or a trackpad's scroll (D228), `network` the type of the
 * network the address belongs to (D226; plan 13), appended.
 */
export const FACT_FAMILIES = [
  'pointer',
  'keyboard',
  'touch',
  'field',
  'environment',
  'device',
  'wheel',
  'network',
  // Plan 29 (D378, D379), appended: `client` the request's own headers
  // against the browser its User-Agent names, `tag` whether the browser tag
  // served on an earlier page reported.
  'client',
  'tag',
] as const;
export type FactFamily = (typeof FACT_FAMILIES)[number];

/**
 * The side an inferred fact points to: positive evidence of a person (D38),
 * or an agent-side indicator (D39). Nothing points to a side by being absent.
 */
export const FACT_SIDES = ['person', 'agent'] as const;
export type FactSide = (typeof FACT_SIDES)[number];

/** One registered fact. */
export interface FactDefinition {
  readonly code: string;
  readonly tier: FactTier;
  /** The plain wording, in English, which is also its catalogue key. */
  readonly label: string;
  /** For an inferred fact: its family (D31). */
  readonly family?: FactFamily;
  /** For an inferred fact: the side it points to (D15, D38, D39). */
  readonly side?: FactSide;
}

/** The longest code, fact or reason, in characters. */
export const CODE_MAX_LENGTH = 64;

/** Lower-case segments of letters, digits and `_`, joined by dots: at least three. */
/** The shape every fact and reason code has: lower-case segments, at least three. */
export const CODE_SHAPE_PATTERN = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){2,}$/;
const CODE_SHAPE = CODE_SHAPE_PATTERN;

/**
 * The registered facts. Append only: a new fact goes at the end of its tier,
 * and a removed one moves to `RETIRED_CODES`.
 */
export const FACTS = [
  // Verified tier: the four named checks (D02, D07). A check that was not
  // made is no fact: it stays `not_checked` on the result's check list (D08).
  // "Refuted" exists only where the operator says the check is always
  // present (D08, D46).
  {
    code: 'check.signature.confirmed',
    tier: 'verified',
    label: 'The request was signed with a key the operator publishes, and the signature matched.',
  },
  {
    code: 'check.signature.refuted',
    tier: 'verified',
    label: 'The operator signs every request, and this request had no signature that matched.',
  },
  {
    code: 'check.address_range.confirmed',
    tier: 'verified',
    label: 'The request came from an address in a range the operator publishes.',
  },
  {
    code: 'check.address_range.refuted',
    tier: 'verified',
    label:
      'The operator sends only from the ranges it publishes, and this address is outside them.',
  },
  {
    code: 'check.reverse_dns.confirmed',
    tier: 'verified',
    label:
      "The address resolves to the operator's host name, and that name resolves back to the address.",
  },
  {
    code: 'check.reverse_dns.refuted',
    tier: 'verified',
    label: "The operator's addresses always resolve to its host name, and this one does not.",
  },
  {
    code: 'check.client_certificate.confirmed',
    tier: 'verified',
    label:
      "Your endpoint validated a client certificate issued under the operator's published authority.",
  },
  {
    code: 'check.client_certificate.refuted',
    tier: 'verified',
    label:
      'The operator presents a client certificate on every request, and your endpoint validated none.',
  },
  // The operator's own network (plan 19 D2; D314): it confirms only, so it has no refuted fact.
  {
    code: 'check.operator_asn.confirmed',
    tier: 'verified',
    label:
      'The request came from a network the operator owns and nobody else runs code on (operator scope).',
  },

  // Declared tier: what the client states about itself, checked by nothing
  // (D34). Any client can send any of these.
  {
    code: 'declared.user_agent.agent_token',
    tier: 'declared',
    label: 'The User-Agent header names an agent on our list.',
  },
  {
    code: 'declared.user_agent.vendor_sdk',
    tier: 'declared',
    label: "The User-Agent header matches an AI vendor's SDK or an agent framework.",
  },
  {
    code: 'declared.headers.generated_sdk',
    tier: 'declared',
    label: "The request carries the headers an AI vendor's generated SDK adds.",
  },
  {
    code: 'declared.headers.accept_markdown',
    tier: 'declared',
    label: 'The request asks for Markdown, as the fetch tools of coding agents do.',
  },
  {
    code: 'declared.signature.present',
    tier: 'declared',
    label: 'The request carries signature headers, before any check of them.',
  },
  // What the browser states about itself, read by the tag (plan 05 F1; the
  // catalogue rates these Declared): it names no operator.
  {
    code: 'declared.browser.webdriver',
    tier: 'declared',
    label: 'The browser says it is remote controlled.',
  },
  {
    code: 'declared.browser.agent_invoked',
    tier: 'declared',
    label: 'The browser says an agent submitted a form.',
  },
  {
    code: 'declared.browser.page_tool',
    tier: 'declared',
    label: "The browser says an agent used one of the page's tools.",
  },

  // Inferred tier (plan 05 F1): the tag's summary, one fact per indicator
  // that reached its minimum in a segment with no qualifier that explains it.
  // Positive evidence of a person (D38, R07 H1 to H5).
  {
    code: 'inferred.pointer.device_rate_stream',
    tier: 'inferred',
    family: 'pointer',
    side: 'person',
    label:
      "A pointer movement arrived at the device's own rate: five or more moves, each carrying two or more samples.",
  },
  {
    code: 'inferred.pointer.curved_path',
    tier: 'inferred',
    family: 'pointer',
    side: 'person',
    label: 'A pointer path of ten or more samples was not a straight, evenly stepped line.',
  },
  {
    code: 'inferred.keyboard.varied_holds',
    tier: 'inferred',
    family: 'keyboard',
    side: 'person',
    label: 'Eight or more keys were each held over 20 ms, and the holds were not all alike.',
  },
  {
    code: 'inferred.keyboard.overlapping_keys',
    tier: 'inferred',
    family: 'keyboard',
    side: 'person',
    label: 'Character keys overlapped, one pressed before the last was released, twice or more.',
  },
  {
    code: 'inferred.touch.contact_duration',
    tier: 'inferred',
    family: 'touch',
    side: 'person',
    label: 'A touch lasted 30 ms or more, away from the exact center of its target.',
  },
  // Agent-side indicators that rest on a physical constraint (D39, R07 G1 to G9).
  {
    code: 'inferred.keyboard.zero_holds',
    tier: 'inferred',
    family: 'keyboard',
    side: 'agent',
    label: 'Five or more keys were released the moment they were pressed.',
  },
  {
    code: 'inferred.keyboard.fast_gaps',
    tier: 'inferred',
    family: 'keyboard',
    side: 'agent',
    label: 'Twenty or more keys came less than 30 ms apart.',
  },
  {
    code: 'inferred.keyboard.equal_intervals',
    tier: 'inferred',
    family: 'keyboard',
    side: 'agent',
    label: 'Eight or more gaps between keys in a row agreed within 2 ms.',
  },
  {
    code: 'inferred.pointer.collinear_steps',
    tier: 'inferred',
    family: 'pointer',
    side: 'agent',
    label: 'Ten or more pointer steps in a row were equal and on one line.',
  },
  {
    code: 'inferred.pointer.click_without_travel',
    tier: 'inferred',
    family: 'pointer',
    side: 'agent',
    label: 'A click landed more than 50 px from the pointer, with at most one move between.',
  },
  {
    code: 'inferred.pointer.center_clicks',
    tier: 'inferred',
    family: 'pointer',
    side: 'agent',
    label: 'Three or more clicks landed within 1 px of the center of their target.',
  },
  {
    code: 'inferred.pointer.zero_press_clicks',
    tier: 'inferred',
    family: 'pointer',
    side: 'agent',
    label: 'Three or more clicks were released within 2 ms of the press.',
  },
  {
    code: 'inferred.field.value_without_input',
    tier: 'inferred',
    family: 'field',
    side: 'agent',
    label: "A field's value changed with no key, paste, drop, composition or autofill.",
  },
  {
    code: 'inferred.pointer.early_action',
    tier: 'inferred',
    family: 'pointer',
    side: 'agent',
    label: 'An element was pressed within 100 ms of appearing, by a pointer that was elsewhere.',
  },
  // The browser's own state (D160's protection signals), agent side.
  {
    code: 'inferred.environment.automation_globals',
    tier: 'inferred',
    family: 'environment',
    side: 'agent',
    label: 'The page holds the globals of a known automation framework.',
  },
  {
    code: 'inferred.environment.injected_script',
    tier: 'inferred',
    family: 'environment',
    side: 'agent',
    label: 'The page holds the bindings a known browser driver injects.',
  },
  {
    code: 'inferred.environment.native_tampering',
    tier: 'inferred',
    family: 'environment',
    side: 'agent',
    label: "A built-in browser function no longer reads as the browser's own.",
  },
  {
    code: 'inferred.environment.permissions_mismatch',
    tier: 'inferred',
    family: 'environment',
    side: 'agent',
    label: "The browser's notification permission disagrees with itself.",
  },
  // The device surfaces, as the deferred part reduces them (D82; plan 05 F4):
  // flags, never an identifier; counted one way.
  {
    code: 'inferred.device.software_renderer',
    tier: 'inferred',
    family: 'device',
    side: 'agent',
    label: 'The browser draws with a software renderer, as servers and virtual machines do.',
  },
  {
    code: 'inferred.device.pointer_contradiction',
    tier: 'inferred',
    family: 'device',
    side: 'agent',
    label: 'Pointer input arrived while the browser said it has no pointing device.',
  },
  // Appended after the device facts (the registry only grows at its end).
  // What the customer's own code states about its AI feature (D42; plan 05
  // H3): a fact about the customer's app, not a classification of the
  // visitor. It changes no visible class until a person's evidence counts (D162).
  {
    code: 'declared.customer_app.ai_feature',
    tier: 'declared',
    label: "The customer's app says its own AI feature acted.",
  },
  // Appended after it. A varied wheel (D228; R07's H10): person-side, in a
  // family of its own, and unlike H1 to H5 it rests on a typical range, so a
  // rule that reads it ships in shadow. There is no agent-side wheel fact:
  // equal steps are a notched wheel's too.
  {
    code: 'inferred.wheel.varied_steps',
    tier: 'inferred',
    family: 'wheel',
    side: 'person',
    label:
      'A scroll of eight or more wheel steps took five or more different sizes, as a trackpad or a free wheel gives.',
  },
  // Appended after it. A header beside the User-Agent by which a listed
  // client names itself (plan 09 B6; D265): declared, like the User-Agent's
  // token, and read only by a rule set that names it.
  {
    code: 'declared.header.agent_name',
    tier: 'declared',
    label: 'A request header other than the User-Agent names an agent on our list.',
  },
  // Appended after it. A hosting network (D226; plan 13 S15): agent-side, in
  // a family of its own, given only where `hostingCount` in network.ts says
  // hosting counts (D291, D292), never alone (D34), and kept from a visible
  // result until a rule set's `decides` names `network` (D290).
  {
    code: 'inferred.network.hosting',
    tier: 'inferred',
    family: 'network',
    side: 'agent',
    label:
      "The address is on a hosting provider's network, and no VPN, relay or network that carries people was flagged.",
  },
  // Appended after it (plan 29; D377, D378, D379). A browser's name with
  // none of a browser's headers: agent-side, decisive by how it works (D34).
  {
    code: 'inferred.client.browser_headers_missing',
    tier: 'inferred',
    family: 'client',
    side: 'agent',
    label:
      'Its user agent names a browser, but it did not send the headers that browser sends when it loads a page.',
  },
  // The browser tag served on an earlier page of the same client was not
  // reported: agent-side and supporting only (D379).
  {
    code: 'inferred.tag.not_reported',
    tier: 'inferred',
    family: 'tag',
    side: 'agent',
    label: 'An earlier page served the browser tag to this client, and the tag never reported.',
  },
  // A User-Agent that names a code library, by the kind a person gave its
  // token (D370, D371, D377): declared, as the client states it.
  {
    code: 'declared.client.http_library',
    tier: 'declared',
    label: 'Its user agent names a code library, not a browser or a listed agent.',
  },
  // A browser version more than a year behind its release on the day it was
  // received (plan 30 D2; D385): agent-side and supporting only.
  {
    code: 'inferred.client.browser_version_stale',
    tier: 'inferred',
    family: 'client',
    side: 'agent',
    label:
      "Its user agent names a browser version more than a year older than that browser's release on the day it was received.",
  },
] as const satisfies readonly FactDefinition[];

export type FactCode = (typeof FACTS)[number]['code'];

/** Every registered fact code, in registry order. */
export const FACT_CODES: readonly FactCode[] = FACTS.map((f) => f.code);

/**
 * Codes that were registered once and removed. A retired code is never given
 * to a new fact or a new rule.
 */
export const RETIRED_CODES: readonly string[] = [];

const FACT_BY_CODE: ReadonlyMap<string, FactDefinition> = new Map(FACTS.map((f) => [f.code, f]));

/** True when the value is a registered fact code. */
export function isFactCode(value: unknown): value is FactCode {
  return typeof value === 'string' && FACT_BY_CODE.has(value);
}

/** The registered fact for a code, or undefined. */
export function factDefinition(code: string): FactDefinition | undefined {
  return FACT_BY_CODE.get(code);
}

/** The fact code for a check's outcome; `not_checked` has none (D08). */
export function checkFactCode(
  check: Check,
  outcome: Exclude<CheckOutcome, 'not_checked'>
): FactCode {
  return `check.${check}.${outcome}` as FactCode;
}

/**
 * The context facts (plan 22 C1; D327, D356): what the visit was seen in,
 * not evidence of either side. Each decides nothing alone and sits in no
 * tier of D31's precedence: a rule set that gives levels reads them beside
 * the absence of any sign of automation. The engine gives one only under a
 * rule set whose `decides` names what it reads (plan 22 C2).
 *
 *   - `context.tag.reported`: the browser tag reported this event; a
 *     server's request alone never has it, so it is never Medium or Low;
 *   - `context.network.isp`: the stored lookup types the network `isp` and
 *     no masking flag is known and set (`ispNetwork` in network.ts); a
 *     network not looked up gives none;
 *   - `context.device.mobile`: the device class is `mobile` or `tablet`
 *     (`deviceClassOf`, D310);
 *   - `context.browser.in_app` and `context.browser.ai_browser`: the Browser
 *     origin's kind (`countedOriginKindOf` in browser.ts), given only where
 *     the way it is known counts (D356's Q6). The record shows how it is
 *     known from the browser detail.
 *
 * Codes are stable and append only, as the registry's are. The wording is
 * its catalogue key, as a fact's is.
 */
export interface ContextFactDefinition {
  readonly code: string;
  readonly label: string;
}

export const CONTEXT_FACTS = [
  { code: 'context.tag.reported', label: 'The browser tag reported this event.' },
  {
    code: 'context.network.isp',
    label:
      "The address is on an internet provider's network, and no VPN, proxy or relay was flagged.",
  },
  { code: 'context.device.mobile', label: 'The user agent names a phone or a tablet.' },
  { code: 'context.browser.in_app', label: "The page was open in an app's own browser." },
  {
    code: 'context.browser.ai_browser',
    label: 'The page was open in an AI browser, one a person and an agent share.',
  },
] as const satisfies readonly ContextFactDefinition[];

export type ContextFactCode = (typeof CONTEXT_FACTS)[number]['code'];

/** Every context fact code, in registry order. */
export const CONTEXT_FACT_CODES: readonly ContextFactCode[] = CONTEXT_FACTS.map((f) => f.code);

const CONTEXT_BY_CODE: ReadonlyMap<string, ContextFactDefinition> = new Map(
  CONTEXT_FACTS.map((f) => [f.code, f])
);

/** True when the value is a registered context fact code. */
export function isContextFactCode(value: unknown): value is ContextFactCode {
  return typeof value === 'string' && CONTEXT_BY_CODE.has(value);
}

/** The context fact for a code, or undefined. */
export function contextFactDefinition(code: string): ContextFactDefinition | undefined {
  return CONTEXT_BY_CODE.get(code);
}

/** The context fact code for a Browser origin's counted kind. */
export function contextOriginFactCode(kind: 'in_app' | 'ai_browser'): ContextFactCode {
  return kind === 'in_app' ? 'context.browser.in_app' : 'context.browser.ai_browser';
}

/** The namespace of a reason code: a rule's ID (D36). */
export const REASON_CODE_PREFIX = 'rule.';

/** A reason code is the ID of the rule that decided a result (D13, D36). */
export type ReasonCode = `rule.${FactTier | 'unknown'}.${string}`;

/**
 * True when the value has the shape of a reason code: `rule.<tier>.<name>`,
 * where the tier is one of the fact tiers or `unknown` (rules that end in
 * Unassigned, D33; the stored codes keep the word `unknown`), with lower-case segments, at most `CODE_MAX_LENGTH`
 * characters, and not retired. Whether a rule with that ID exists is the
 * rule bundle's to say.
 */
export function isReasonCode(value: unknown): value is ReasonCode {
  if (typeof value !== 'string' || value.length > CODE_MAX_LENGTH) {
    return false;
  }
  if (!CODE_SHAPE.test(value) || RETIRED_CODES.includes(value)) {
    return false;
  }
  const [namespace, tier = ''] = value.split('.');
  return (
    namespace === 'rule' && ((FACT_TIERS as readonly string[]).includes(tier) || tier === 'unknown')
  );
}

/** True when the value has the shape of a fact code (registered or not). */
export function hasFactCodeShape(value: string): boolean {
  return (
    value.length <= CODE_MAX_LENGTH &&
    CODE_SHAPE.test(value) &&
    !value.startsWith(REASON_CODE_PREFIX)
  );
}
