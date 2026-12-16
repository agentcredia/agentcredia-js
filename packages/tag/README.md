# @agentcredia/tag

The browser tag for AgentCredia's Proof of Actor, which is in private beta. It runs on your pages and sends what the page and the browser show, as counts, flags and classes, to AgentCredia, and asks for a result token your server reads. It makes no decision about a visitor and changes nothing on the page. Your page never waits for it: it loads async, and no send holds up a form or a navigation.

One script with no dependencies, under 15 KB as delivered.

## Install

Paste the tag once inside the `<head>` of every page, with your source's key from the app's Integrations page in AgentCredia. The key is public:

```html
<script
  async
  src="https://cdn.agentcredia.com/tag/0.1.0/actor.js"
  integrity="sha384-LMeCmjWjD0ffR4ETYpWpXg4Wuq1eZAvMqYR7q2X6IZMWRYud41jI/3XUd9tW9PFi"
  crossorigin="anonymous"
  data-key="ac_pk_..."
  data-mode="measurement"
></script>
```

Or, in an app that bundles its scripts, start it once on the client where the app starts:

```sh
npm install @agentcredia/tag
```

```js
import { startTag } from '@agentcredia/tag';

startTag({ publicKey: 'ac_pk_...', mode: 'measurement' });
```

On Next.js 16, `tagScript` from `@agentcredia/server/next` gives the same element for your root layout (see that package's README).

## Choose a mode

Every setup names its mode. There is no default to fall into: a script tag with no valid `data-mode` runs in protection mode.

| Mode          | What it reads                                                                                                                                                                                              | When it starts                                                                                        |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `measurement` | The state of the browser and the timing of input, such as keystrokes and pointer movement, never the keys or what is typed. It records what was done on each page and how long the page was shown (below). | When your page calls `agentcredia('consent', true)`, or a consent tool on IAB TCF v2 reports consent. |
| `protection`  | The state of the browser only. No input, no actions, no page time.                                                                                                                                         | As the page loads.                                                                                    |

Both set two first-party cookies, `ac_session` and `ac_token`. In either mode, `agentcredia('consent', false)` stops the tag, removes its listeners and deletes its cookies.

## What was done on a page

In measurement mode the tag records what was done on each page view, in the order it happened, each with its time from the page view's start. Choose how much with `data-actions` on the script tag, or `actions` in `startTag` and `tagScript`:

| Setting          | What it records                                                                                                                                                                                                                                                                                           |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `auto` (default) | Clicks on links, buttons, submit, reset and button inputs, and elements with `role="button"`, with the element's kind, its `id`, its visible text (up to 200 characters) and a link's address without its query or fragment; form submits, by the form's `id` or `name`; and the actions your page names. |
| `named`          | Only the actions your page names.                                                                                                                                                                                                                                                                         |
| `off`            | No actions.                                                                                                                                                                                                                                                                                               |

```html
<script async src="..." data-key="ac_pk_..." data-mode="measurement" data-actions="named"></script>
```

A link's address is recorded as its origin and path, such as `https://shop.example/pricing`: never its query string or fragment, which can carry a person's details. To record the whole address, set `data-link-address="full"` on the script tag, or `linkAddress: 'full'` in `startTag` and `tagScript`; set it only where your links' queries carry nothing about the person. Our collector cuts the address of any link sent without that setting.

```html
<script
  async
  src="..."
  data-key="ac_pk_..."
  data-mode="measurement"
  data-link-address="full"
></script>
```

It never records what is typed in a field, a file's name or the clipboard. At most 50 actions are kept a page view; past that, the page view says the limit was reached.

**Name an action** on an element or a form, or from your code. A name is lower case letters, digits, `_`, `.`, `:` and `-`, up to 64 characters; one of another shape is dropped.

```html
<button data-ac-action="checkout.start">Check out</button>
```

```js
window.agentcredia('action', 'plan.upgraded');
```

**Send no text for part of a page** that shows a person's own details: `data-ac-text="off"` on an element or any ancestor. Its clicks are still recorded, without their text.

```html
<section data-ac-text="off">...</section>
```

**Page time.** In every setting, each send of a page view carries how long the page has been open and how long it was shown, by the page's own clock; the page view's last send says it ended. A page closed without a last send keeps the totals of its latest one, shown as "at least".

AgentCredia shows these on the interaction's record, on the session's timeline and, by class, on each page in Routes. They are never used to classify an interaction.

## The page's calls

The tag defines `window.agentcredia` as soon as it loads; calls made before then are queued if your page defines the queue first:

```html
<script>
  window.agentcredia =
    window.agentcredia ||
    function () {
      (window.agentcredia.q = window.agentcredia.q || []).push(arguments);
    };
</script>
```

| Call                                         | What it does                                                              |
| -------------------------------------------- | ------------------------------------------------------------------------- |
| `agentcredia('consent', true \| false)`      | Starts measurement mode, or stops the tag and deletes its cookies.        |
| `agentcredia('action', '<name>')`            | Records a named action on this page view.                                 |
| `agentcredia('declare', { feature: '...' })` | Says your own AI feature acted on this page view. It changes no class.    |
| `agentcredia('flush')`                       | Sends the page view's evidence now.                                       |
| `agentcredia('session')`                     | Returns the tag's session ID, to find this session on Interactions.       |
| `agentcredia('debug', true \| false)`        | Shows or hides the debug panel on this page. It sends and stores nothing. |

## Sending through your own site

The tag can send to a path on your own site instead of AgentCredia's hosts, passed on by the server SDK or by a plain proxy: [recipes/same-origin](recipes/same-origin/README.md).

## Security

To report a weakness in this package or in AgentCredia, write to security@agentcredia.com with what you found and how to see it again. Please do not open a public issue for it. We answer within 3 working days, and we tell affected customers within 72 hours of confirming a compromise of one of our keys or releases.

What a result can and cannot tell you: a verified result is checked, and names its check; an inferred result describes what was observed and can be produced on purpose by automation that takes the trouble; a result of Human does not prove a person.

## Licence

MIT.
