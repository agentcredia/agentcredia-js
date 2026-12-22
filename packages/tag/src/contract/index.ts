// Copied from AgentCredia's contract (packages/contract/src/index.ts) at release.
// Change it there, not here.

/**
 * @agentcredia/contract: the single source of field names, identifiers, key
 * formats, scopes and codes for Proof of Actor (D146, plan 03 S3).
 *
 * It has no runtime dependency, so the tag and the SDKs can embed it. Its
 * validation is hand-written, and its fixtures in `fixtures/` are JSON that a
 * Python SDK can also read.
 */

export * from './vocabulary.js';
export * from './keys.js';
export * from './identifiers.js';
export * from './envelope.js';
export * from './result.js';
export * from './facts.js';
export * from './agent.js';
export * from './session.js';
export * from './session-view.js';
export * from './shown-time.js';
export * from './page-view-view.js';
export * from './evidence-send.js';
export * from './activity.js';
export * from './agent-list.js';
export * from './answer.js';
export * from './sender-counts.js';
export * from './automation.js';
export * from './client-kind.js';
export * from './shared-layer.js';
export * from './signature.js';
export * from './network.js';
export * from './certificate.js';
export * from './token.js';
export * from './tag-signals.js';
export * from './summary.js';
export * from './tag.js';
export * from './tag-release.js';
export * from './result-request.js';
export * from './forward.js';
export * from './forwarder.js';
export * from './tag-path.js';
export * from './visitor.js';
export * from './visitor-deletion.js';
export * from './user-agent.js';
export * from './client.js';
export * from './browser.js';
export * from './level-observed.js';
export * from './browser-split.js';
export * from './interaction.js';
export * from './speculative.js';
export * from './exclusion.js';
export * from './named-headers.js';
export * from './test-link.js';
export * from './text.js';
export * from './policy.js';
export * from './policy-templates.js';
export * from './policy-match.js';
export * from './policy-order.js';
export * from './route-figures.js';
export * from './route-key.js';
export * from './review.js';
export * from './policy-copy.js';
export * from './decision.js';
export * from './no-decision.js';
export * from './held-decision.js';
export * from './decision-report.js';
export * from './browser-headers.js';
export * from './browser-version-age.js';
export * from './legacy-unassigned.js';
