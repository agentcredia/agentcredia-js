/**
 * The rendering surfaces (plan 05 D7; D82), read after the page in
 * measurement mode only and each reduced, here in the browser, to a class
 * (`STATE_TOKENS`):
 *
 *   webgl_renderer       software (a software renderer: SwiftShader,
 *                        llvmpipe and the like), hardware, or unavailable
 *   media_pointer_hover  fine, coarse or none: the best pointer any input has
 *
 * The renderer's name, a pixel, a hash or any other value of a surface never
 * leaves these functions: no identifier is formed (D82). The other surfaces
 * of the catalogue are rated skip and are not read. Used by the deferred
 * script (`deferred.ts`) and by the bundled build's lazy import (`npm.ts`).
 */

import type { MeasurementSignal, StateValue } from './contract/index.js';

const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|mesa offscreen|basic render/i;

export function webglClass(): string {
  try {
    const canvas = document.createElement('canvas');
    const gl = (canvas.getContext('webgl') ??
      canvas.getContext('experimental-webgl')) as WebGLRenderingContext | null;
    if (!gl) {
      return 'unavailable';
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return SOFTWARE.test(name) ? 'software' : 'hardware';
  } catch {
    return 'unavailable';
  }
}

export function pointerClass(): string {
  const m = (q: string) => {
    try {
      return window.matchMedia(q).matches;
    } catch {
      return false;
    }
  };
  return m('(any-pointer: fine)') ? 'fine' : m('(any-pointer: coarse)') ? 'coarse' : 'none';
}

/** ChatGPT's browser's WebMCP interfaces, all four present (R20 section 4.2). */
const CHATGPT_WEBMCP = ['ModelContext', 'Tool', 'ToolActivatedEvent', 'ToolCancelEvent'];

/**
 * The browser origin marker (plan 19 C6; D313), by name only, never a value:
 * `chatgpt_webmcp` when all four of ChatGPT's browser's WebMCP interfaces are
 * present, `brave` when Brave's own `navigator.brave` is, else `none`. Not
 * read as ChatGPT on a page that carries an origin trial token: Chrome itself
 * may then expose WebMCP. Review the WebMCP marker when WebMCP ships in Chrome.
 */
export function originMarkerClass(): string {
  try {
    const has = (o: object, name: string) => {
      try {
        return name in o;
      } catch {
        return false;
      }
    };
    const trial = document.querySelector('meta[http-equiv="origin-trial" i]') !== null;
    if (!trial && CHATGPT_WEBMCP.every((n) => has(window, n))) {
      return 'chatgpt_webmcp';
    }
    if (has(navigator, 'brave')) {
      return 'brave';
    }
    return 'none';
  } catch {
    return 'none';
  }
}

/** The classes, by their signal names. */
export function readSurfaces(): Partial<Record<MeasurementSignal, StateValue>> {
  return {
    webgl_renderer: webglClass(),
    media_pointer_hover: pointerClass(),
    browser_origin_markers: originMarkerClass(),
  };
}
