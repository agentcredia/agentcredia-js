#!/usr/bin/env node
/**
 * The tag's build (plan 05 D1, D2; D17, D56, D161, S10): `src/actor.ts`
 * into `dist/actor.js`, one classic script, by esbuild 0.25.12 (D161): it
 * bundles what the tag uses of the contract and minifies it. Two builds of
 * the same source give the same bytes (the tag is served at fixed addresses
 * with integrity hashes, D57), and a test proves it.
 *
 * "As delivered" is the gzip size (level 9), as R10 measured its sketch.
 * Over the ceiling of 15 KB the build fails (D167: the ceiling stays, and the
 * earlier 5 KB target is dropped). The delivered sizes are recorded in
 * `size.json`, which the build's test holds exactly: a change in size is made
 * on purpose, and a rise says why in its commit.
 */

import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

import { buildSync } from 'esbuild';
import ts from 'typescript';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** The ceiling as delivered (D17, S10): over it the build fails. */
export const TAG_CEILING_BYTES = 15 * 1024;
/** The sizes as delivered (gzip), recorded (D167): `size.json`. */
export const TAG_SIZE_RECORD = resolve(ROOT, 'size.json');

/** The version the files are named by: the package's own. */
export const TAG_VERSION = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8')).version;

/**
 * How every build reads the source (plan 10 F4; D57, D60). The tag is built
 * twice, here and in the public repository it is published from, and both
 * must give the same bytes: a served file's integrity value is one value.
 *
 * The bundler's output follows the layout it reads (the names it gives when
 * it minifies depend on where each module sits beside the others), so both
 * builds read one layout: the tag's modules in `src/`, and the contract's
 * source beside them in `src/contract/`, imported as `./contract/index.js`.
 * The public repository has exactly that, written by the copy-out
 * (`tooling/publish/agentcredia-js/copy-out.mjs`). Here the contract is its
 * own package, so each build first stages that layout in a temporary folder
 * and bundles from it. No tsconfig file is read: what the bundler takes from
 * one is stated here.
 */
const CONTRACT_SOURCE = resolve(ROOT, '../contract/src');
const CONTRACT_SPECIFIER = '@agentcredia/contract';
/** The contract's folder inside the tag's source, in the layout that is built. */
export const STAGED_CONTRACT_DIR = 'contract';
const SOURCE_OPTIONS = {
  tsconfigRaw: { compilerOptions: { strict: true, target: 'ES2022', isolatedModules: true } },
};

const isSource = (f) => f.endsWith('.ts') && !f.endsWith('.test.ts') && !f.endsWith('.d.ts');

/** A module of the tag as the built layout has it: the contract imported from beside it. */
export function stagedModule(text) {
  return text.replaceAll(
    `from '${CONTRACT_SPECIFIER}'`,
    `from './${STAGED_CONTRACT_DIR}/index.js'`
  );
}

/** What stands in the contract's folder besides its modules: they have no effect when loaded. */
export const STAGED_CONTRACT_PACKAGE = `${JSON.stringify({ sideEffects: false }, null, 2)}\n`;

/**
 * Runs `build` with the folder that holds the built layout's `src/`: this
 * package's own folder where the contract is already beside the tag's
 * modules (the public repository), else a staged copy, removed afterwards.
 */
function withSource(build) {
  if (!existsSync(CONTRACT_SOURCE)) {
    return build(ROOT);
  }
  const stage = mkdtempSync(join(tmpdir(), 'agentcredia-tag-'));
  try {
    const src = join(stage, 'src');
    const contract = join(src, STAGED_CONTRACT_DIR);
    mkdirSync(contract, { recursive: true });
    for (const file of readdirSync(resolve(ROOT, 'src')).filter(isSource)) {
      writeFileSync(
        join(src, file),
        stagedModule(readFileSync(resolve(ROOT, 'src', file), 'utf8'))
      );
    }
    for (const file of readdirSync(CONTRACT_SOURCE).filter(isSource)) {
      writeFileSync(join(contract, file), readFileSync(join(CONTRACT_SOURCE, file), 'utf8'));
    }
    writeFileSync(join(contract, 'package.json'), STAGED_CONTRACT_PACKAGE);
    return build(stage);
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}

/** A file's Subresource Integrity value: SHA-384 in base64 (D57, D60). */
export function integrity(code) {
  return `sha384-${createHash('sha384').update(code, 'utf8').digest('base64')}`;
}

/**
 * A built script's text: the tag (`actor`), its deferred part (`deferred`,
 * D82) or its debug panel (`debug-script`, D223). The tag carries the other
 * two's integrity values, so it loads exactly the files built beside it.
 */
export function buildTag(entry = 'actor', deferredIntegrity = '', debugIntegrity = '') {
  const out = withSource((from) =>
    buildSync({
      define: {
        __DEFERRED_INTEGRITY__: JSON.stringify(deferredIntegrity),
        __DEBUG_INTEGRITY__: JSON.stringify(debugIntegrity),
      },
      entryPoints: [resolve(from, `src/${entry}.ts`)],
      // Paths in the output are read from the layout's own folder, wherever it stands.
      absWorkingDir: from,
      bundle: true,
      ...SOURCE_OPTIONS,
      format: 'iife',
      platform: 'browser',
      target: ['es2017'],
      minify: true,
      legalComments: 'none',
      charset: 'utf8',
      write: false,
      logLevel: 'silent',
    })
  );
  return out.outputFiles[0].text;
}

/** The script's size: raw, gzip (as delivered) and brotli, in bytes. */
export function tagSize(code) {
  const bytes = Buffer.from(code, 'utf8');
  return {
    raw: bytes.length,
    gzip: gzipSync(bytes, { level: 9 }).length,
    brotli: brotliCompressSync(bytes, {
      params: { [constants.BROTLI_PARAM_QUALITY]: 11 },
    }).length,
  };
}

/** Why a script may not ship, or null: the build's one gate. */
export function budgetProblem(size) {
  return size.gzip > TAG_CEILING_BYTES
    ? `${size.gzip} bytes as delivered (gzip), over the ${TAG_CEILING_BYTES}-byte ceiling (D17)`
    : null;
}

/**
 * One version's files (row E1; D57, S12): the deferred part and the debug
 * panel, then the tag with their integrity values in it, then the list of every
 * file's integrity value. Served from `cdn.agentcredia.com/tag/<version>/`
 * (D146) at fixed addresses, never changed once published; a change is a
 * new version. Two builds of one version give the same bytes.
 */
export function buildRelease() {
  const deferred = buildTag('deferred');
  // The debug panel (D223): loaded only when asked for, so outside the budget.
  const debug = buildTag('debug-script');
  const actor = buildTag('actor', integrity(deferred), integrity(debug));
  const files = { 'actor.js': actor, 'actor-deferred.js': deferred, 'actor-debug.js': debug };
  const list = {
    version: TAG_VERSION,
    files: Object.fromEntries(Object.entries(files).map(([name, code]) => [name, integrity(code)])),
  };
  return { ...files, 'integrity.json': `${JSON.stringify(list, null, 2)}\n` };
}

/**
 * The npm build (row E3; D57, D60): `@agentcredia/tag` for customers who
 * bundle it, an ES module with `startTag`, its deferred part a chunk their
 * bundler splits off. Not minified, so a customer can review what it ships;
 * what it uses of the contract is built in, so it depends on nothing. Not
 * published in this stage. Returns the files by name; two builds of one
 * source give the same bytes.
 */
export function buildNpm() {
  const files = withSource((from) => {
    const out = buildSync({
      entryPoints: { index: resolve(from, 'src/npm.ts') },
      // Paths in the output are read from the layout's own folder, wherever it stands.
      absWorkingDir: from,
      bundle: true,
      ...SOURCE_OPTIONS,
      splitting: true,
      format: 'esm',
      platform: 'browser',
      target: ['es2017'],
      minify: false,
      legalComments: 'none',
      charset: 'utf8',
      outdir: resolve(from, 'dist/npm'),
      outExtension: { '.js': '.mjs' },
      chunkNames: '[name]-[hash]',
      define: { __DEFERRED_INTEGRITY__: '""', __DEBUG_INTEGRITY__: '""' },
      write: false,
      logLevel: 'silent',
    });
    return Object.fromEntries(
      out.outputFiles.map((f) => [relative(resolve(from, 'dist/npm'), f.path), f.text])
    );
  });
  // The options' types, from the entry alone.
  let types = '';
  ts.createProgram([resolve(ROOT, 'src/npm.ts')], {
    declaration: true,
    emitDeclarationOnly: true,
    strict: true,
    target: ts.ScriptTarget.ES2020,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    skipLibCheck: true,
    lib: ['lib.es2020.d.ts', 'lib.dom.d.ts'],
  }).emit(undefined, (name, text) => {
    if (name.endsWith('/npm.d.ts')) {
      types = text;
    }
  });
  files['index.d.mts'] = types;
  return files;
}

/** Writes a release under `dir/<version>/`; returns the folder. */
export function writeRelease(dir, release = buildRelease()) {
  const folder = resolve(dir, TAG_VERSION);
  mkdirSync(folder, { recursive: true });
  for (const [name, text] of Object.entries(release)) {
    writeFileSync(resolve(folder, name), text);
  }
  return folder;
}

function main() {
  // The first script carries the budget (D17); the deferred part loads later
  // and is reported beside it.
  const release = buildRelease();
  const code = release['actor.js'];
  const size = tagSize(code);
  const problem = budgetProblem(size);
  if (problem) {
    process.stderr.write(`tag: ${problem}\n`);
    return 1;
  }
  const dsize = tagSize(release['actor-deferred.js']);
  const bsize = tagSize(release['actor-debug.js']);
  const folder = writeRelease(resolve(ROOT, 'dist/tag'), release);
  const npm = buildNpm();
  mkdirSync(resolve(ROOT, 'dist/npm'), { recursive: true });
  for (const [name, text] of Object.entries(npm)) {
    writeFileSync(resolve(ROOT, 'dist/npm', name), text);
  }
  process.stdout.write(
    `tag: ${relative(ROOT, folder)}\n` +
      `tag: actor.js, ${size.raw} bytes raw, ${size.gzip} gzip (as delivered; ceiling ${TAG_CEILING_BYTES}), ${size.brotli} brotli\n` +
      `tag: actor-deferred.js, ${dsize.raw} bytes raw, ${dsize.gzip} gzip\n` +
      `tag: actor-debug.js, ${bsize.raw} bytes raw, ${bsize.gzip} gzip (loaded only when asked for)\n` +
      `tag: integrity.json lists all three (sha384)\n` +
      `tag: dist/npm, ${Object.keys(npm).sort().join(', ')}\n`
  );
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main());
}
