#!/usr/bin/env bun
import { cp, mkdir, rm, writeFile, copyFile, access, readFile, symlink, appendFile } from 'node:fs/promises';
import { dirname, resolve, relative, isAbsolute } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { generate } from './scripts/content';
import { syncFallbacks, syncSources, type Pins } from './scripts/git-source';
import { compare, createPlan, goodCommits, parsePlan, withOutcomes } from './scripts/plan';
import { gitEntries } from './scripts/registry';

const engine = dirname(fileURLToPath(import.meta.url));
const [command, ...args] = process.argv.slice(2);
const commands = ['dev', 'build', 'check', 'content', 'preview', 'sources', 'plan'];
if (!commands.includes(command)) {
  console.error('Usage: bookmd dev|build|check|content|preview|sources|plan [--config FILE] [--sources PLAN_FILE] [-- VITE_ARGS]\n  plan --instance-commit SHA [--engine-commit SHA] [--baseline FILE] [--out FILE] [--force]');
  process.exit(1);
}
let forwarded: string[] = [];
const valueOptions = ['--config', '--sources', '--baseline', '--out', '--instance-commit', '--engine-commit'];
const given: Record<string, string> = {};
let force = false;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--') { forwarded = args.slice(i + 1); break; }
  if (args[i] === '--force') { force = true; continue; }
  if (!valueOptions.includes(args[i]) || !args[i + 1]) throw new Error(`Unknown or incomplete argument: ${args[i]}`);
  given[args[i]] = args[++i];
}
const configFile = resolve(given['--config'] ?? 'portal.config.ts');
const instance = dirname(configFile);
const work = resolve(instance, '.bookmd');
const output = resolve(instance, 'build');
const config = (await import(pathToFileURL(configFile).href)).default;
if (!config || typeof config.contentRoot !== 'string' || typeof config.entrypoint !== 'string') {
  throw new Error('BookMD config requires contentRoot and entrypoint strings.');
}
const contentRoot = resolve(instance, config.contentRoot);
const base = process.env.BASE_PATH ?? config.basePath ?? '';
// The public address of the site (with its base path), for the absolute links of the share images; optional.
const rawSiteUrl: unknown = process.env.SITE_URL ?? config.siteUrl ?? '';
const siteUrl = typeof rawSiteUrl === 'string' ? rawSiteUrl.replace(/\/+$/, '') : null;
if (siteUrl === null || (siteUrl && !/^https?:\/\/[^\s?#]+$/.test(siteUrl))) throw new Error('siteUrl/SITE_URL must be an http(s) address without a query or fragment.');
if (typeof base !== 'string' || (base !== '' && (!base.startsWith('/') || base.endsWith('/') || /[?#\\]/.test(base)))) {
  throw new Error('basePath/BASE_PATH must be empty or a leading-slash path without a trailing slash.');
}
for (const writable of [work, output]) {
  const rel = relative(writable, contentRoot);
  const reverse = relative(contentRoot, writable);
    const contains = (path: string) => path === '' || (!path.startsWith('..') && !isAbsolute(path));
    if (contains(rel) || contains(reverse)) throw new Error('Content root must not overlap the work or output directory.');
}
await access(resolve(contentRoot, config.entrypoint));
await mkdir(work, { recursive: true });
const engineManifest = JSON.parse(await readFile(resolve(engine, 'package.json'), 'utf8'));
if (command === 'plan') {
  // Resolves the Git refs (no download) and decides whether a new publication is needed.
  const sha = /^[0-9a-f]{40}$/;
  const instanceCommit = given['--instance-commit'], engineCommit = given['--engine-commit'];
  if (!sha.test(instanceCommit ?? '') || (engineCommit !== undefined && !sha.test(engineCommit))) { console.error('Error: plan requires --instance-commit (a full commit SHA); --engine-commit is optional and must be one too.'); process.exit(1); }
  let plan;
  try { plan = await createPlan({ contentRoot, entrypoint: config.entrypoint }, { instanceCommit, engineCommit: engineCommit ?? '', engineVersion: engineManifest.version, lockfile: resolve(instance, 'bun.lock') }); }
  catch (error) { console.error(`Error: ${error instanceof Error ? error.message : error}`); process.exit(1); }
  const baseline = given['--baseline'] ? parsePlan(await readFile(resolve(given['--baseline']), 'utf8').catch(() => '')) : null;
  const decision = compare(baseline, plan, force);
  await writeFile(resolve(given['--out'] ?? resolve(work, 'plan.json')), JSON.stringify(plan, null, 2) + '\n');
  for (const source of plan.sources) console.log(`${source.commit}  ${source.source}`);
  console.log(decision.changed ? `Changed: ${decision.reasons.join('; ')}` : 'Unchanged: nothing to publish.');
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `changed=${decision.changed}\nreasons=${decision.reasons.join('; ').replace(/[\r\n]/g, ' ')}\n`);
  process.exit(0);
}
let pins: Pins | undefined;
if (given['--sources']) {
  const plan = parsePlan(await readFile(resolve(given['--sources']), 'utf8').catch(() => ''));
  if (!plan) { console.error('Error: --sources is not a valid plan file.'); process.exit(1); }
  pins = new Map(plan.sources.map(source => [source.source.toLowerCase(), source.commit]));
}
// The last good version of every book comes from the baseline: the plan of the last successful publication.
const fallbacks: Pins | undefined = given['--baseline'] && command !== 'plan' ? goodCommits(parsePlan(await readFile(resolve(given['--baseline']), 'utf8').catch(() => ''))) : undefined;
if (command === 'sources') {
  // Resolves and downloads the Git course sources of the registry; any failure aborts without a partial result.
  const entries = await gitEntries(contentRoot, config.entrypoint);
  if (!entries.length) { console.log('No Git course sources in the registry.'); process.exit(0); }
  let sources;
  try { sources = await syncSources(entries, work, undefined, pins); }
  catch (error) { console.error(`Error: ${error instanceof Error ? error.message : error}`); process.exit(1); }
  for (const source of sources) console.log(`${source.commit}  ${source.normalized}  (${source.refKind})`);
  // Also fetch the last good versions: the later steps have no credentials and may need them.
  if (fallbacks) for (const warning of await syncFallbacks(entries, work, fallbacks, pins ?? new Map(sources.map(source => [source.normalized.toLowerCase(), source.commit])))) console.warn(`Warning: ${warning}`);
  await writeFile(resolve(work, 'course-sources.json'), JSON.stringify({ schemaVersion: 1, sources: sources.map(source => ({ source: source.normalized, commit: source.commit })) }, null, 2) + '\n');
  process.exit(0);
}
const manifest = JSON.parse(await readFile(resolve(engine, 'package.json'), 'utf8'));
for (const name of Object.keys(manifest.dependencies)) {
  let root = dirname(fileURLToPath(import.meta.resolve(`${name}/package.json`)));
  const link = resolve(work, 'node_modules', name);
  await mkdir(dirname(link), { recursive: true });
  await rm(link, { recursive: true, force: true });
  await symlink(root, link, 'dir');
}
// SvelteKit discovers a normal app in disposable instance-owned storage, never in the installed package.
for (const directory of ['src', 'scripts']) {
  await rm(resolve(work, directory), { recursive: true, force: true });
  await cp(resolve(engine, directory), resolve(work, directory), {
    recursive: true, filter: path => !path.includes('/generated/') && !path.endsWith('.test.ts')
  });
}
await cp(resolve(engine, 'tsconfig.json'), resolve(work, 'tsconfig.json'));
await writeFile(resolve(work, 'package.json'), JSON.stringify({ type: 'module', private: true }));
// `relative: false`: 404.html is served at addresses of any depth, so its scripts need whole paths.
await writeFile(resolve(work, 'svelte.config.js'), `import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
export default { preprocess: vitePreprocess(), kit: { paths: { base: ${JSON.stringify(base)}, relative: false }, adapter: adapter({ pages: ${JSON.stringify(output)}, assets: ${JSON.stringify(output)} }), prerender: { entries: ['*'], handleUnseenRoutes: 'ignore' } } };
`);
const settings = { contentRoot, entrypoint: config.entrypoint, title: config.title };
await writeFile(resolve(work, 'vite.config.ts'), `import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import { generate } from './scripts/content';
import { syncSources } from './scripts/git-source';
import { gitEntries } from './scripts/registry';
export default defineConfig({ define: { __BOOKMD_SITE_URL__: ${JSON.stringify(JSON.stringify(siteUrl))} }, ssr: { noExternal: ['@atom-forge/ui', 'lucide-svelte'] }, plugins: [tailwindcss(), sveltekit(), {
  name: 'bookmd-content', configureServer(server) {
    const root = ${JSON.stringify(contentRoot)};
    server.watcher.add(root);
    let pending: ReturnType<typeof setTimeout>;
    server.watcher.on('all', (_event, file) => {
      if (!file.startsWith(root + '/')) return;
      clearTimeout(pending);
      pending = setTimeout(async () => {
        try { await generate(${JSON.stringify(settings)}, ${JSON.stringify(work)}, ${JSON.stringify(base)}, { refresh: false }); server.ws.send({ type: 'full-reload' }); }
        catch (error) { console.error(error); }
      }, 150);
    });
  }
}] });
`);
const { assembly } = await generate(settings, work, base, { pins, fallbacks });
if (given['--sources'] && (assembly.fallbacks.length || assembly.skipped.length)) {
  // The published plan must say what was really built, so that the next run knows the last good commits.
  const file = resolve(given['--sources']);
  const plan = parsePlan(await readFile(file, 'utf8'))!;
  const outcomes = [...assembly.fallbacks.map(item => ({ source: item.source, used: item.used })), ...assembly.skipped.map(item => ({ source: item.source, used: null }))];
  await writeFile(file, JSON.stringify(withOutcomes(plan, outcomes), null, 2) + '\n');
}
async function run(bin: string, arguments_: string[]) {
  const packageName = bin.startsWith('@') ? bin.split('/').slice(0, 2).join('/') : bin.split('/')[0];
    let root = dirname(fileURLToPath(import.meta.resolve(packageName)));
    while (true) {
      try { if (JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8')).name === packageName) break; } catch {}
      const parent = dirname(root);
      if (parent === root) throw new Error(`Cannot locate executable package ${packageName}`);
      root = parent;
    }
    const executable = resolve(root, bin.slice(packageName.length + 1));
  const child = Bun.spawn(['node', executable, ...arguments_], { cwd: work, stdout: 'inherit', stderr: 'inherit', stdin: 'inherit' });
  const stop = () => child.kill();
  process.on('SIGINT', stop); process.on('SIGTERM', stop);
  const code = await child.exited;
  process.off('SIGINT', stop); process.off('SIGTERM', stop);
  if (code) process.exit(code);
}
if (command === 'check') {
  await run('@sveltejs/kit/svelte-kit.js', ['sync']);
  await run('svelte-check/bin/svelte-check', ['--tsconfig', './tsconfig.json']);
} else if (command !== 'content') {
  await run('vite/bin/vite.js', [command === 'dev' ? 'dev' : command === 'preview' ? 'preview' : 'build', ...forwarded]);
  if (command === 'build') {
    await copyFile(resolve(output, '404/index.html'), resolve(output, '404.html'));
    await searchIndex(output);
    const { writeOgImages } = await import('./scripts/og');
    const graph = JSON.parse(await readFile(resolve(work, 'src/lib/generated/content.json'), 'utf8'));
    console.log(`Share images: ${await writeOgImages(graph, output, resolve(work, 'static'), base)}`);
    const { writeHelp } = await import('./scripts/help');
    const helpBooks = await writeHelp(graph, output, base);
    if (helpBooks) console.log(`Help entries: ${helpBooks} books`);
  }
}

/** Writes the full-text search index of the built site (`pagefind/`): the pages' `data-pagefind-body` parts. */
async function searchIndex(site: string) {
  const pagefind = await import('pagefind');
  const { index, errors } = await pagefind.createIndex({});
  if (!index) throw new Error(`Search index: ${errors.join('; ')}`);
  const added = await index.addDirectory({ path: site });
  if (added.errors.length) throw new Error(`Search index: ${added.errors.join('; ')}`);
  await index.writeFiles({ outputPath: resolve(site, 'pagefind') });
  await pagefind.close();
  console.log(`Search index: ${added.page_count} pages`);
}
