import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';

test('Firebase Hosting publishes browser utility modules required by auth startup', async () => {
  const config = JSON.parse(await readFile('firebase.json', 'utf8'));
  const ignored = config.hosting.ignore;

  // `js/auth.js` imports profile-photo-cache, which imports these browser
  // modules before Firebase auth can initialize. They must never match a
  // blanket **/utils/** deployment exclusion.
  assert.ok(!ignored.includes('**/utils/**'));
  assert.ok(ignored.includes('utils/**'), 'server-only root utilities stay excluded');

  for (const file of [
    'js/profile-photo-cache.js',
    'js/utils/boundedObjectUrlCache.js',
    'js/utils/readBlobWithLimit.js'
  ]) {
    await stat(resolve(file));
  }
});

test('NB-SEC-06: sensitive infra / config files are excluded from Firebase Hosting', async () => {
  const config = JSON.parse(await readFile('firebase.json', 'utf8'));
  const ignored = new Set(config.hosting.ignore);

  // These files must NEVER be deployed to public hosting
  const mustBeIgnored = [
    // Database / index config
    'database.rules.json',
    'firestore.indexes.json',
    'firebase.rtdb-emulator.json',
    // Backend handler scripts
    'ai-conversation-handler.js',
    'ai-upload-handler.js',
    'neolearn-social-data.js',
    'neolearn-social-handler.js',
    // Patch / diagnostic scripts
    'dump_msgs.js',
    'index.js',
    'patch_messages.js',
    'patch_settings.js',
    'fix_social.js',
    'fix_social.cjs',
    // Internal HTML
    'architecture-map.html',
    // Test / data files
    'pages.txt',
    'sample-prompt.txt',
    'transcript_outputs.txt',
    'security.test.js',
    'leaderboard.test.js',
    'paper-generator.test.js',
    'tests/**',
  ];

  for (const file of mustBeIgnored) {
    assert.ok(ignored.has(file), `"${file}" must be in firebase.json hosting.ignore`);
  }
});

test('NB-SEC-06: global security headers are present in Firebase Hosting config', async () => {
  const config = JSON.parse(await readFile('firebase.json', 'utf8'));
  const headers = config.hosting.headers;

  // Find the catch-all /** header entry
  const globalEntry = headers.find((h) => h.source === '**');
  assert.ok(globalEntry, 'Missing global "**" header entry in firebase.json hosting.headers');

  const headerKeys = new Set(globalEntry.headers.map((h) => h.key));
  for (const required of [
    'X-Content-Type-Options',
    'X-Frame-Options',
    'Referrer-Policy',
    'Strict-Transport-Security',
  ]) {
    assert.ok(headerKeys.has(required), `Missing global security header: ${required}`);
  }

  const hsts = globalEntry.headers.find((h) => h.key === 'Strict-Transport-Security');
  assert.ok(hsts.value.includes('max-age='), 'HSTS must include max-age');
  assert.ok(hsts.value.includes('includeSubDomains'), 'HSTS must include includeSubDomains');

  const csp = globalEntry.headers.find((h) => h.key === 'Content-Security-Policy' || h.key === 'Content-Security-Policy-Report-Only');
  assert.ok(csp, 'Firebase Hosting must include a Content-Security-Policy header');

  const directives = new Map(
    csp.value
      .split(';')
      .map((directive) => directive.trim().split(/\s+/))
      .filter(([name]) => name)
      .map(([name, ...sources]) => [name, sources])
  );
  for (const required of [
    'default-src',
    'script-src',
    'style-src',
    'img-src',
    'font-src',
    'connect-src',
    'frame-src',
    'object-src',
    'base-uri',
    'form-action',
    'frame-ancestors',
    'manifest-src',
    'upgrade-insecure-requests',
  ]) {
    assert.ok(directives.has(required), `CSP is missing restrictive directive: ${required}`);
  }

  assert.ok(directives.get('object-src').includes("'none'"));
  assert.ok(directives.get('base-uri').includes("'self'"));
  assert.ok(directives.get('form-action').includes("'self'"));
  assert.ok(directives.get('frame-ancestors').includes("'self'"));
  assert.ok(directives.get('connect-src').includes('wss://neobranium.onrender.com'));
  assert.ok(directives.get('connect-src').includes('wss://neobranium-default-rtdb.firebaseio.com'));
  assert.ok(directives.get('script-src').includes('https://ep2.adtrafficquality.google'));
  assert.ok(directives.get('frame-src').includes('https://ep2.adtrafficquality.google'));
  assert.ok(directives.get('connect-src').includes('https://analytics.google.com'));
  assert.ok(directives.get('connect-src').includes('https://stats.g.doubleclick.net'));
  assert.ok(directives.get('connect-src').includes('https://ep1.adtrafficquality.google'));
  assert.ok(directives.get('img-src').includes('https://ep1.adtrafficquality.google'));
  assert.ok(directives.get('img-src').includes('https://www.google.co.in'));
  assert.ok(!directives.get('script-src').includes("'unsafe-inline'"), "script-src must not include 'unsafe-inline'");
  assert.ok(!directives.get('script-src').includes("'unsafe-eval'"), "script-src must not include 'unsafe-eval'");
  assert.doesNotMatch(csp.value, /'unsafe-eval'|(?:^|\s)(?:ws|wss):(?:\s|;|$)/);
  assert.doesNotMatch(csp.value, /https:\/\/(?:api\.groq\.com|www\.youtube\.com|via\.placeholder\.com)/);
});

test('NB-SEC-07: pinned third-party assets have matching cross-origin SRI attributes', async () => {
  const assets = [
    {
      file: 'NeoBook/index.html',
      url: 'https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.js',
      integrity: 'sha384-XjKyOOlGwcjNTAIQHIpgOno0Hl1YQqzUOEleOLALmuqehneUG+vnGctmUb0ZY0l8',
    },
    {
      file: 'NeoBook/index.html',
      url: 'https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/contrib/auto-render.min.js',
      integrity: 'sha384-+VBxd3r6XgURycqtZ117nYw44OOcIax56Z4dCRWbxyPt0Koah1uHoK0o4+/RRE05',
    },
    {
      file: 'htmls/question-paper_generator-ai/ai-generate.html',
      url: 'https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.js',
      integrity: 'sha384-XjKyOOlGwcjNTAIQHIpgOno0Hl1YQqzUOEleOLALmuqehneUG+vnGctmUb0ZY0l8',
    },
    {
      file: 'htmls/question-paper_generator-ai/ai-generate.html',
      url: 'https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/contrib/auto-render.min.js',
      integrity: 'sha384-+VBxd3r6XgURycqtZ117nYw44OOcIax56Z4dCRWbxyPt0Koah1uHoK0o4+/RRE05',
    },
    {
      file: 'NeoCalender/index.html',
      url: 'https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/js/bootstrap.bundle.min.js',
      integrity: 'sha384-geWF76RCwLtnZ8qwWowPQNguL3RmwHVBC9FhGdlKrxdiJJigb/j/68SIy3Te4Bkz',
    },
    {
      file: 'index.html',
      url: 'https://cdn.jsdelivr.net/npm/typed.js@2.0.12',
      integrity: 'sha384-NMn9+T8zIKnDUstqb5le7vdLNSyAgSU9DtEPT/b7ks9NJQpPk4Dc9b1tI8oyzimc',
    },
    {
      file: 'htmls/question-paper_generator-ai/ai-generate.html',
      url: 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js',
      integrity: 'sha384-Yv5O+t3uE3hunW8uyrbpPW3iw6/5/Y7HitWJBLgqfMoA36NogMmy+8wWZMpn3HWc',
    },
  ];
  const stylesheets = [
    {
      file: 'NeoBook/index.html',
      url: 'https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.css',
      integrity: 'sha384-n8MVd4RsNIU0tAv4ct0nTaAbDJwPJzDEaqSD1odI+WdtXRGWt2kTvGFasHpSy3SV',
    },
    {
      file: 'NeoCalender/index.html',
      url: 'https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css',
      integrity: 'sha384-9ndCyUaIbzAi2FUVXJi0CjmCapSmO7SnpJef0486qhLnuZ2cdeRhO02iuK6FUUVM',
    },
  ];

  for (const asset of assets) {
    const html = await readFile(asset.file, 'utf8');
    const escapedUrl = asset.url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const tag = html.match(new RegExp(`<script\\b(?=[^>]*\\bsrc="${escapedUrl}")[^>]*>`))?.[0];
    assert.ok(tag, `Missing pinned script ${asset.url} in ${asset.file}`);
    assert.ok(tag.includes(`integrity="${asset.integrity}"`), `Incorrect SRI for ${asset.url}`);
    assert.ok(tag.includes('crossorigin="anonymous"'), `Missing CORS mode for ${asset.url}`);
  }

  for (const asset of stylesheets) {
    const html = await readFile(asset.file, 'utf8');
    const escapedUrl = asset.url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const tag = html.match(new RegExp(`<link\\b(?=[^>]*\\bhref="${escapedUrl}")[^>]*>`))?.[0];
    assert.ok(tag, `Missing pinned stylesheet ${asset.url} in ${asset.file}`);
    assert.ok(tag.includes(`integrity="${asset.integrity}"`), `Incorrect SRI for ${asset.url}`);
    assert.ok(tag.includes('crossorigin="anonymous"'), `Missing CORS mode for ${asset.url}`);
  }

  const doubtPage = await readFile('htmls/doubt/index.html', 'utf8');
  assert.match(
    doubtPage,
    /<script\b(?=[^>]*\bsrc="https:\/\/cdn\.jsdelivr\.net\/npm\/typed\.js@2\.0\.12")(?=[^>]*\bintegrity="sha384-NMn9\+T8zIKnDUstqb5le7vdLNSyAgSU9DtEPT\/b7ks9NJQpPk4Dc9b1tI8oyzimc")(?=[^>]*\bcrossorigin="anonymous")[^>]*>/
  );

  const mindmap = await readFile('NeoBook/neobook-mindmap.js', 'utf8');
  assert.ok(
    mindmap.includes(
      "const D3_INTEGRITY = 'sha384-CjloA8y00+1SDAUkjs099PVfnY2KmDC2BZnws9kh8D/lX1s46w6EPhpXdqMfjK6i';"
    )
  );
  assert.ok(mindmap.includes('script.integrity = D3_INTEGRITY'));
  assert.ok(mindmap.includes("script.crossOrigin = 'anonymous'"));
});

test('NB-SEC-06: public frontend files are NOT excluded from Firebase Hosting', async () => {
  const config = JSON.parse(await readFile('firebase.json', 'utf8'));
  const ignored = new Set(config.hosting.ignore);

  // These files must remain publicly accessible
  const mustNotBeIgnored = [
    'manifest.json',
    'ads.txt',
    'robots.txt',
    'sw.js',
  ];

  for (const file of mustNotBeIgnored) {
    assert.ok(!ignored.has(file), `"${file}" must NOT be in firebase.json hosting.ignore`);
  }
});

test('NB-SEC-06: deployment artifact inspection confirms complete absence of dotfiles, git, server scripts and private rules', async () => {
  const { listFiles } = await import('/usr/lib/node_modules/firebase-tools/lib/listFiles.js');
  const config = JSON.parse(await readFile('firebase.json', 'utf8'));
  const deployedFiles = listFiles('.', config.hosting.ignore);

  // 1. Absolutely zero git files
  const gitFiles = deployedFiles.filter((f) => f.includes('.git'));
  assert.equal(gitFiles.length, 0, `Git files leaked in deploy: ${gitFiles.join(', ')}`);

  // 2. Absolutely zero hidden dotfiles or dotdirectories
  const dotFiles = deployedFiles.filter((f) => f.startsWith('.') || f.includes('/.'));
  assert.equal(dotFiles.length, 0, `Dotfiles leaked in deploy: ${dotFiles.join(', ')}`);

  // 3. Sensitive backend scripts & rules are excluded
  const forbiddenFiles = [
    'server.js',
    'firebaseAdmin.js',
    'database.rules.json',
    'firestore.indexes.json',
    'ai-conversation-handler.js',
    'dump_msgs.js',
    'package.json',
    'package-lock.json',
  ];
  for (const forbidden of forbiddenFiles) {
    assert.equal(deployedFiles.includes(forbidden), false, `"${forbidden}" must be excluded from deploy artifact`);
  }

  // 4. Critical frontend files are actually included
  const requiredFiles = [
    'index.html',
    'manifest.json',
    'sw.js',
    'robots.txt',
    'ads.txt',
    'js/profile-photo-cache.js',
  ];
  for (const req of requiredFiles) {
    assert.equal(deployedFiles.includes(req), true, `"${req}" must be present in deploy artifact`);
  }
});
