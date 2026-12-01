#!/usr/bin/env node
/**
 * Static SEO guardrail for the Firebase-hosted frontend.
 *
 * Usage:
 *   node scripts/seo-audit.mjs          # validate repository SEO invariants
 *   node scripts/seo-audit.mjs --fix    # add missing Class 11 canonicals and sitemap URLs
 *
 * The fixer is deliberately narrow: only the Class 11 educational note corpus is
 * inferred to be public from its location. Private application routes remain an
 * explicit, page-level policy and are never added automatically.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const ORIGIN = 'https://neobranium.web.app';
const SITEMAP_FILE = path.join(ROOT, 'sitemap.xml');
const ROBOTS_FILE = path.join(ROOT, 'robots.txt');
const CLASS_11 = /^Notes\/class11-[^/]+(?:\/|.*-dir\.html$|notes\.html$)/;
const NOINDEX = /<meta\b[^>]*\bname\s*=\s*["']robots["'][^>]*\bcontent\s*=\s*["'][^"']*\bnoindex\b/i;
const CANONICAL = /<link\b[^>]*\brel\s*=\s*["']canonical["'][^>]*\bhref\s*=\s*["']([^"']+)["']/i;

function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (['node_modules', '.git', '.firebase'].includes(entry.name)) return [];
    const fullPath = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(fullPath) : [fullPath];
  });
}

function routeToFile(route) {
  if (route === '/') return 'index.html';
  return route.replace(/^\//, '').replace(/\/$/, '/index.html');
}

function canonicalFor(file) {
  return `${ORIGIN}/${file.replace(/\\/g, '/')}`;
}

function sitemapRoutes(xml) {
  return [...xml.matchAll(/<loc>https:\/\/neobranium\.web\.app(.*?)<\/loc>/g)]
    .map((match) => decodeURI(match[1] || '/'));
}

function class11Files() {
  return walk(ROOT)
    .filter((file) => file.endsWith('.html'))
    .map((file) => path.relative(ROOT, file).replace(/\\/g, '/'))
    .filter((file) => CLASS_11.test(file));
}

function addCanonical(file) {
  const absolute = path.join(ROOT, file);
  const html = fs.readFileSync(absolute, 'utf8');
  if (CANONICAL.test(html)) return false;
  if (!/<head(?:\s[^>]*)?>/i.test(html)) throw new Error(`${file}: no <head> element`);
  const tag = `\n  <link rel="canonical" href="${canonicalFor(file)}">`;
  fs.writeFileSync(absolute, html.replace(/<head(?:\s[^>]*)?>/i, (head) => `${head}${tag}`));
  return true;
}

function addSitemapUrls(files) {
  let xml = fs.readFileSync(SITEMAP_FILE, 'utf8');
  const existing = new Set(sitemapRoutes(xml));
  const additions = files.filter((file) => !existing.has(`/${file}`)).sort();
  if (!additions.length) return 0;
  const entries = additions.map((file) => [
    '  <url>',
    `    <loc>${canonicalFor(file)}</loc>`,
    '  </url>'
  ].join('\n')).join('\n');
  xml = xml.replace(/<\/urlset>\s*$/, `${entries}\n</urlset>\n`);
  fs.writeFileSync(SITEMAP_FILE, xml);
  return additions.length;
}

function validate() {
  const failures = [];
  const robots = fs.readFileSync(ROBOTS_FILE, 'utf8');
  if (!/Sitemap:\s+https:\/\/neobranium\.web\.app\/sitemap\.xml/i.test(robots)) {
    failures.push('robots.txt does not declare the canonical Firebase sitemap.');
  }
  const xml = fs.readFileSync(SITEMAP_FILE, 'utf8');
  const routes = sitemapRoutes(xml);
  if (new Set(routes).size !== routes.length) failures.push('sitemap.xml contains duplicate URLs.');
  for (const route of routes) {
    const file = routeToFile(route);
    const absolute = path.join(ROOT, file);
    if (!fs.existsSync(absolute)) { failures.push(`sitemap URL has no deployed file: ${route}`); continue; }
    const html = fs.readFileSync(absolute, 'utf8');
    const canonical = html.match(CANONICAL)?.[1];
    if (NOINDEX.test(html)) failures.push(`noindex page is in sitemap: ${route}`);
    if (canonical !== `${ORIGIN}${route}`) failures.push(`non-self canonical for sitemap URL: ${route}`);
  }
  const routesSet = new Set(routes);
  for (const file of class11Files()) {
    const html = fs.readFileSync(path.join(ROOT, file), 'utf8');
    if (NOINDEX.test(html)) failures.push(`Class 11 learning page must not be noindex: ${file}`);
    if (html.match(CANONICAL)?.[1] !== canonicalFor(file)) failures.push(`missing/wrong Class 11 canonical: ${file}`);
    if (!routesSet.has(`/${file}`)) failures.push(`Class 11 learning page missing from sitemap: ${file}`);
  }
  return failures;
}

if (process.argv.includes('--fix')) {
  const files = class11Files();
  const canonicalsAdded = files.filter(addCanonical).length;
  const sitemapAdded = addSitemapUrls(files);
  console.log(`Added ${canonicalsAdded} canonical tags and ${sitemapAdded} sitemap URLs.`);
}

const failures = validate();
if (failures.length) {
  console.error(`SEO audit failed (${failures.length} issue${failures.length === 1 ? '' : 's'}):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log('SEO audit passed.');
}
