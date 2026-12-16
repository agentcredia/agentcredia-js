/**
 * The tag's debug panel (D223): a small fixed box on the page that shows
 * the session ID to copy, with the mode, what the tag is doing, its sends
 * and the names of its cookies, so a person, or an agent whose run we
 * control, can say which session a visit was and find it on Interactions.
 *
 * A developer's setting, never part of a setup we generate: it shows only
 * when the page asks (`data-debug`, `debug: true`) or the person at the
 * keyboard calls `agentcredia('debug', true)`. It is a file of its own,
 * loaded only then, so the tag's first script carries none of it.
 *
 * It reads what the tag already holds (`TagDebugInfo`) and the names of the
 * page's cookies under the tag's prefix. It sends nothing, stores nothing,
 * and adds nothing to the evidence. A click on it is a real input on the
 * page, and measurement mode counts it as any other.
 *
 * Its looks come from the browser's own system colours, light or dark, and
 * are set through the style object, never a style element or attribute, so
 * a page's content security policy does not refuse them.
 */

import {
  TAG_COOKIE_PREFIX,
  TAG_DEBUG_ELEMENT_ID,
  type TagDebugInfo,
  type TagState,
} from './contract/index.js';

const STATE_WORDS: Record<TagState, string> = {
  waiting_for_consent: 'Waiting for consent',
  running: 'Running',
  paused: 'Stopped: the collector answered paused',
  consent_withdrawn: 'Stopped: consent refused or withdrawn',
};

/** How often the panel reads the tag again, in milliseconds. */
const REFRESH_MS = 1_000;

/** The page view's actions, in words: how many, and the latest few, newest last (D250). */
export function actionWords(info: Pick<TagDebugInfo, 'actions'>): string {
  const all = info.actions ?? [];
  if (all.length === 0) {
    return 'None';
  }
  const shown = all
    .slice(-5)
    .map((a) => `${a.type}${a.label ? ` ${a.label}` : ''} at ${(a.atMs / 1000).toFixed(1)} s`);
  return `${all.length}: ${shown.join('; ')}`;
}

/** The sends, in words: how many, and what the collector last answered. */
export function sendWords(info: Pick<TagDebugInfo, 'sends' | 'last'>): string {
  if (info.sends === 0) {
    return 'None yet';
  }
  const last = !info.last
    ? 'no answer read yet'
    : info.last.status >= 200 && info.last.status < 300
      ? `last accepted (${info.last.status})`
      : `last refused (${info.last.status}${info.last.code ? ` ${info.last.code}` : ''})`;
  return `${info.sends} sent, ${last}`;
}

/** The names of the cookies under the tag's prefix that script can see, sorted. */
export function tagCookieNames(cookie: string): string[] {
  return cookie
    .split(';')
    .map((c) => c.split('=')[0]!.trim())
    .filter((n) => n.startsWith(TAG_COOKIE_PREFIX))
    .sort();
}

/** Shows the panel, replacing one already there; `remove` takes it away and stops its reads. */
export function showDebug(info: () => TagDebugInfo, doc: Document = document): { remove(): void } {
  doc.getElementById(TAG_DEBUG_ELEMENT_ID)?.remove();
  const el = <K extends keyof HTMLElementTagNameMap>(
    tag: K,
    css: string,
    text = ''
  ): HTMLElementTagNameMap[K] => {
    const e = doc.createElement(tag);
    e.style.cssText = css;
    e.textContent = text;
    return e;
  };

  const host = el(
    'div',
    'position:fixed;right:12px;bottom:12px;z-index:2147483647;max-width:calc(100vw - 24px);width:340px;'
  );
  host.id = TAG_DEBUG_ELEMENT_ID;
  const root = host.attachShadow({ mode: 'open' });
  const box = el(
    'div',
    'all:initial;display:block;box-sizing:border-box;color-scheme:light dark;background:Canvas;color:CanvasText;' +
      'border:2px solid CanvasText;border-radius:8px;padding:10px 12px;' +
      'font:13px/1.45 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;'
  );
  box.setAttribute('role', 'region');
  box.setAttribute('aria-label', 'AgentCredia tag, debug');
  root.appendChild(box);

  const title = el('div', 'font-weight:700;margin-bottom:6px;');
  box.appendChild(title);
  box.appendChild(el('div', 'opacity:.75;', 'Session ID'));
  const session = el(
    'div',
    'font-size:16px;font-weight:700;word-break:break-all;user-select:all;-webkit-user-select:all;margin-bottom:8px;'
  );
  session.setAttribute('data-part', 'session');
  box.appendChild(session);

  const BUTTON =
    'font:inherit;color:ButtonText;background:ButtonFace;border:1px solid CanvasText;border-radius:6px;' +
    'min-height:32px;padding:0 12px;margin:0 8px 8px 0;cursor:pointer;';
  const copy = el('button', BUTTON, 'Copy session ID');
  copy.type = 'button';
  copy.setAttribute('data-part', 'copy');
  const hide = el('button', BUTTON, 'Hide');
  hide.type = 'button';
  hide.setAttribute('data-part', 'hide');
  box.appendChild(copy);
  box.appendChild(hide);

  const rows: Array<[string, HTMLElement, (i: TagDebugInfo) => string]> = [];
  const row = (label: string, part: string, words: (i: TagDebugInfo) => string): void => {
    const line = el('div', 'display:flex;gap:8px;');
    line.appendChild(el('span', 'opacity:.75;flex:none;width:88px;', label));
    const value = el('span', 'word-break:break-all;');
    value.setAttribute('data-part', part);
    line.appendChild(value);
    box.appendChild(line);
    rows.push([part, value, words]);
  };
  row('State', 'state', (i) => STATE_WORDS[i.state]);
  row('Mode', 'mode', (i) => i.mode);
  row('Page view', 'page-view', (i) => i.pageView ?? 'None');
  row('Sends', 'sends', sendWords);
  row('Actions', 'actions', actionWords);
  row('Cookies', 'cookies', () => tagCookieNames(doc.cookie).join(', ') || 'None');

  const put = (e: HTMLElement, text: string): void => {
    if (e.textContent !== text) {
      e.textContent = text;
    }
  };
  const render = (): void => {
    const i = info();
    put(title, `AgentCredia tag ${i.version}, debug`);
    put(session, i.session ?? 'No session yet');
    copy.disabled = i.session === null;
    // For a script that reads the page rather than a screenshot.
    host.setAttribute('data-session', i.session ?? '');
    host.setAttribute('data-state', i.state);
    for (const [, value, words] of rows) {
      put(value, words(i));
    }
  };

  let flash: ReturnType<typeof setTimeout> | undefined;
  copy.addEventListener('click', () => {
    const id = info().session;
    if (!id) {
      return;
    }
    const said = (text: string): void => {
      copy.textContent = text;
      clearTimeout(flash);
      flash = setTimeout(() => (copy.textContent = 'Copy session ID'), 1_500);
    };
    // Where the clipboard is refused, the ID is selected for the person to copy.
    const select = (): void => {
      try {
        doc.getSelection()?.selectAllChildren(session);
      } catch {
        // Nothing more to try.
      }
      said('Selected: copy it');
    };
    try {
      navigator.clipboard.writeText(id).then(() => said('Copied'), select);
    } catch {
      select();
    }
  });

  const timer = setInterval(render, REFRESH_MS);
  const remove = (): void => {
    clearInterval(timer);
    clearTimeout(flash);
    host.remove();
  };
  hide.addEventListener('click', remove);
  render();
  (doc.body ?? doc.documentElement).appendChild(host);
  return { remove };
}
