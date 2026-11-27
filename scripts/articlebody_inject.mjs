// @ts-nocheck
// articlebody_inject.mjs — emit Article JSON-LD (with articleBody) per route.
//
// Why this exists: this site runs the legacy slug-derived prerender, whose
// prerender.mjs does not emit Article at all. The prose used to be patched into
// dist/ AFTER the build by an external retrofit script, so ANY rebuild silently
// wiped it (proven 2026-07-15: one session's build erased another's deploy).
//
// This runs INSIDE `npm run build`, after prerender.mjs, so every build — local,
// CI, or a git auto-build on CF/Netlify — reproduces the schema. Same shape as
// madeira-drive-guide's prerender_body_inject.mjs.
//
// Content lives in scripts/articlebody.json (git-committed). This file is a dumb
// emitter: no extraction, no heuristics — so there is nothing here to drift from
// the Python extractor that produced the prose.
//
// Idempotent: a route that already carries an Article with articleBody is left
// untouched (lets prerender.mjs or hand-written schema win).
import fs from 'node:fs';
import path from 'node:path';

const DIST = 'dist';
const CFG_PATH = path.join('scripts', 'articlebody.json');

if (!fs.existsSync(CFG_PATH)) {
  console.log('[articlebody] no scripts/articlebody.json, skipping');
  process.exit(0);
}

const cfg = JSON.parse(fs.readFileSync(CFG_PATH, 'utf-8'));
const routes = cfg.routes || {};

let injected = 0;
let skipped = 0;
let missing = 0;

for (const [slug, entry] of Object.entries(routes)) {
  const article = entry && entry.article;
  if (!article || !article.articleBody) continue;

  const dir = slug.replace(/^\//, '').replace(/\/$/, '');
  const file = path.join(DIST, dir, 'index.html');
  if (!fs.existsSync(file)) {
    console.warn(`[articlebody] SKIP ${slug} — ${file} not found (run prerender.mjs first)`);
    missing += 1;
    continue;
  }

  let html = fs.readFileSync(file, 'utf-8');
  // Already covered (prerender.mjs or a hand-written block)? leave it alone.
  if (/"@type":\s*"(?:Article|BlogPosting)"/.test(html) && /"articleBody"\s*:/.test(html)) {
    skipped += 1;
    continue;
  }

  const block = `    <script type="application/ld+json">\n${JSON.stringify(article, null, 2)}\n    </script>\n  </head>`;
  html = html.replace(/<\/head>/, block);
  fs.writeFileSync(file, html);
  injected += 1;
}

if (missing) {
  console.error(`[articlebody] FATAL: ${missing} configured route(s) had no prerendered HTML`);
  process.exit(1);
}
console.log(`[articlebody] injected=${injected} already-covered=${skipped}`);
