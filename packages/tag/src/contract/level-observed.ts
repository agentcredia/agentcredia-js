// Copied from AgentCredia's contract (packages/contract/src/level-observed.ts) at release.
// Change it there, not here.

/**
 * What a Human or Human + AI level was given on, as the screens say it
 * (plan 22 F1, F2; D327, D356, D359): one code per rule that gives a level,
 * read from the result's reasons (the rule IDs), its device class and the AI
 * browser it ran inside. The words are the web app's; the codes are here so
 * the API, the web app and its sample data read one list. A rule this list
 * does not know gives none, and the level is shown alone.
 *
 * A Medium given on one kind of input does not record which kind, so it is
 * `one_kind`; the record's evidence shows the counts the tag sent.
 */

import type { BrowserOrigin } from './browser.js';

export const LEVEL_OBSERVED = [
  'pointer_keyboard',
  'touch_keyboard',
  'pointer_wheel',
  'pointer_only',
  'touch_only',
  'keyboard_only',
  'wheel_only',
  'one_kind',
  'mobile_isp',
  'mobile_in_app',
  'no_input_isp',
  'no_input_mobile',
  'person_and_agent',
  'person_in_product',
  'product_no_input',
] as const;
export type LevelObserved = (typeof LEVEL_OBSERVED)[number];

/** The AI browsers by the names the screens use (D312, D313). */
export const AI_BROWSER_NAMES: Readonly<Partial<Record<BrowserOrigin, string>>> = {
  claude_desktop: "Claude's desktop app",
  chatgpt_desktop: "ChatGPT's browser",
  comet: 'Comet',
};

const MOBILE = new Set(['mobile', 'tablet']);

/**
 * What a level was given on, and the AI browser's name where it says one;
 * nulls where no reason names a rule that gives a level.
 */
export function levelObservedOf(r: {
  reasons: readonly string[];
  device?: string | null;
  origin?: string | null;
}): { levelObserved: LevelObserved | null; levelProduct: string | null } {
  const mobile = MOBILE.has(r.device ?? '');
  const product = r.origin ? (AI_BROWSER_NAMES[r.origin as BrowserOrigin] ?? null) : null;
  const has = (id: string) => r.reasons.includes(`rule.inferred.${id}`);
  const observed = ((): LevelObserved | null => {
    if (has('human_ai_browser_context')) {
      return 'product_no_input';
    }
    if (has('human_ai_browser_person')) {
      return 'person_in_product';
    }
    if (
      has('human_ai_browser_input') ||
      has('human_ai_input') ||
      has('human_ai_declared') ||
      has('human_ai_app_declared')
    ) {
      return 'person_and_agent';
    }
    if (has('human_two_families')) {
      return mobile ? 'touch_keyboard' : 'pointer_keyboard';
    }
    if (has('human_pointer_wheel')) {
      return 'pointer_wheel';
    }
    if (has('human_one_family')) {
      return 'one_kind';
    }
    if (has('human_mobile_isp')) {
      return 'mobile_isp';
    }
    if (has('human_mobile_in_app')) {
      return 'mobile_in_app';
    }
    if (has('human_context')) {
      return mobile ? 'no_input_mobile' : 'no_input_isp';
    }
    return null;
  })();
  const withProduct = observed === 'person_in_product' || observed === 'product_no_input';
  return { levelObserved: observed, levelProduct: withProduct ? product : null };
}
