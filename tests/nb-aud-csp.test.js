import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, it } from 'node:test';

function walkHtml(dir) {
  const res = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.git', '.firebase'].includes(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) res.push(...walkHtml(p));
    else if (e.name.endsWith('.html')) res.push(p);
  }
  return res;
}

describe('CSP Hardening: Removal of unsafe-inline from script-src', () => {
  const firebaseJson = JSON.parse(fs.readFileSync(path.resolve('firebase.json'), 'utf-8'));
  const globalHeaders = firebaseJson.hosting.headers.find((h) => h.source === '**').headers;
  const cspHeader = globalHeaders.find((h) => h.key === 'Content-Security-Policy');
  const directives = new Map(
    cspHeader.value
      .split(';')
      .map((d) => d.trim().split(/\s+/))
      .filter(([name]) => name)
      .map(([name, ...vals]) => [name, vals])
  );

  it('firebase.json script-src does not contain unsafe-inline and preserves security directives', () => {
    const scriptSrc = directives.get('script-src') || [];
    assert.ok(scriptSrc.includes("'self'"), "script-src must include 'self'");
    assert.ok(!scriptSrc.includes("'unsafe-inline'"), "script-src must NOT contain 'unsafe-inline'");
    assert.ok(!scriptSrc.includes("'unsafe-eval'"), "script-src must NOT contain 'unsafe-eval'");
    assert.deepEqual(directives.get('object-src'), ["'none'"]);
    assert.deepEqual(directives.get('base-uri'), ["'self'"]);
    assert.deepEqual(directives.get('frame-ancestors'), ["'self'"]);
    assert.ok(directives.has('upgrade-insecure-requests'));
  });

  it('all deployed HTML files have zero executable inline scripts and zero inline on* event handlers', () => {
    const scriptSrc = new Set(directives.get('script-src') || []);
    const htmlFiles = walkHtml('.').filter((f) => f !== 'architecture-map.html');
    assert.ok(htmlFiles.length > 400, 'Expected full HTML inventory');

    for (const f of htmlFiles) {
      const html = fs.readFileSync(f, 'utf-8');
      for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
        if (/\bsrc\s*=/i.test(m[1])) continue;
        if (/type\s*=\s*["']application\/ld\+json["']/i.test(m[1])) continue;
        if (!m[2].trim()) continue;
        if (/type\s*=\s*["']importmap["']/i.test(m[1])) {
          const hash = `'sha256-${crypto.createHash('sha256').update(m[2], 'utf8').digest('base64')}'`;
          assert.ok(scriptSrc.has(hash), `Importmap in ${f} must be hashed in script-src (${hash})`);
          continue;
        }
        assert.fail(`Found unextracted inline <script> in ${f}`);
      }
      const eventMatch = html.match(/\s(on[a-z]+)\s*=\s*(?:"[^"]*"|'[^']*')/i);
      assert.equal(eventMatch, null, `Found inline event handler in ${f}: ${eventMatch?.[0]}`);
    }
  });

  it('all extracted /js/pages/*.js and /js/*.js scripts exist on disk', () => {
    const htmlFiles = walkHtml('.').filter((f) => f !== 'architecture-map.html');
    for (const f of htmlFiles) {
      const html = fs.readFileSync(f, 'utf-8');
      for (const m of html.matchAll(/src="(\/js\/[^"]+\.js)"/g)) {
        const rel = m[1].slice(1);
        assert.ok(fs.existsSync(path.resolve(rel)), `Missing script ${rel} referenced by ${f}`);
      }
    }
  });

  it('js/csp-events.js delegates allowlisted actions and blocks arbitrary function names', () => {
    const code = fs.readFileSync(path.resolve('js/csp-events.js'), 'utf-8');
    const listeners = {};
    let calledWith = null;
    let evilCalled = false;

    const fakeWindow = {
      location: { href: '', reload() {} },
      print() {},
      toggleAnswer(id, el) { calledWith = { id, el }; },
      evilArbitraryFn() { evilCalled = true; }
    };
    const fakeDocument = {
      addEventListener(type, fn) { listeners[type] = fn; }
    };

    vm.runInNewContext(code, { window: fakeWindow, document: fakeDocument, Set, JSON, Object });
    assert.equal(typeof listeners.click, 'function');

    const allowedBtn = {
      dataset: { fn: 'toggleAnswer', args: '["q1","$this"]' },
      closest: () => allowedBtn
    };
    listeners.click({ target: allowedBtn });
    assert.deepEqual(calledWith, { id: 'q1', el: allowedBtn });

    const blockedBtn = {
      dataset: { fn: 'evilArbitraryFn', args: '[]' },
      closest: () => blockedBtn
    };
    listeners.click({ target: blockedBtn });
    assert.equal(evilCalled, false);

    let prevented = false;
    listeners.submit({ target: { dataset: { preventSubmit: 'true' } }, preventDefault() { prevented = true; } });
    assert.equal(prevented, true);
  });
});
