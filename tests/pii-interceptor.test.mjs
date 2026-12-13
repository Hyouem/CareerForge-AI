// tests/pii-interceptor.test.mjs — coverage for the ambient outbound PII guard.
//
// pii-interceptor.mjs installs an ambient fetch wrapper over globalThis.fetch
// that runs the privacy guard on any request to an LLM provider before it
// leaves the machine. It is the safety net for third-party SDKs (Google
// Generative AI SDK) that issue their own fetch and bypass the explicit
// llm-outbound.mjs call-site guard. Until now it had no dedicated test file.
//
// Run:  node --test tests/pii-interceptor.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  wrapFetch,
  installPiiInterceptor,
  uninstallPiiInterceptor,
} from '../lib/pii-interceptor.mjs';
import { PrivacyGuard, PrivacyGuardError, getDefaultGuard, resetDefaultGuard } from '../lib/privacy-guard.mjs';
import { redactModeEnabled } from '../lib/llm-outbound.mjs';

const LLM_URL = 'https://api.openai.com/v1/chat/completions';
const NON_LLM_URL = 'https://boards.greenhouse.io/x/acme/jobs/1';
const CONFIGURED_VALUE = 'Jordan A. Placeholder';

function makeGuard() {
  return new PrivacyGuard({
    values: [CONFIGURED_VALUE],
    autoDetect: { email: false, phone: false, profile_url: false },
    enabled: true,
    source: 'test-inline',
  });
}

function withEnvCleared(fn) {
  const priorRedact = process.env.PRIVACY_REDACT;
  delete process.env.PRIVACY_REDACT;
  try {
    return fn();
  } finally {
    if (priorRedact === undefined) delete process.env.PRIVACY_REDACT;
    else process.env.PRIVACY_REDACT = priorRedact;
  }
}

let lastSentBody = null;
async function capturingFetch(url, init = {}) {
  lastSentBody = init?.body ?? null;
  return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'content-type': 'application/json' } });
}

test('wrapFetch passes a non-LLM URL through untouched', async () => {
  await withEnvCleared(async () => {
    const guard = makeGuard();
    const wrapped = wrapFetch(capturingFetch, { guard });
    let seenUrl = null;
    const spy = (input, init) => {
      seenUrl = input;
      return capturingFetch(input, init);
    };
    const wrapped2 = wrapFetch(spy, { guard });
    await wrapped2(NON_LLM_URL, { method: 'GET' });
    assert.equal(seenUrl, NON_LLM_URL);
  });
});

test('wrapFetch blocks an LLM fetch whose body contains a configured value', async () => {
  await withEnvCleared(async () => {
    const guard = makeGuard();
    const wrapped = wrapFetch(capturingFetch, { guard });
    await assert.rejects(
      () => wrapped(LLM_URL, { method: 'POST', body: JSON.stringify({ message: CONFIGURED_VALUE }) }),
      PrivacyGuardError,
    );
  });
});

test('wrapFetch allows an LLM fetch whose body contains no configured value', async () => {
  await withEnvCleared(async () => {
    const guard = makeGuard();
    const wrapped = wrapFetch(capturingFetch, { guard });
    const res = await wrapped(LLM_URL, { method: 'POST', body: JSON.stringify({ message: 'Hello world' }) });
    assert.equal(res.status, 200);
  });
});

test('wrapFetch blocks a Request-object body containing a configured value', async () => {
  await withEnvCleared(async () => {
    const guard = makeGuard();
    const wrapped = wrapFetch(capturingFetch, { guard });
    const req = new Request(LLM_URL, {
      method: 'POST',
      body: JSON.stringify({ message: CONFIGURED_VALUE }),
      headers: { 'content-type': 'application/json' },
    });
    await assert.rejects(() => wrapped(req), PrivacyGuardError);
  });
});

test('wrapFetch redacts a configured value when redact mode is on', async () => {
  await withEnvCleared(async () => {
    const guard = makeGuard();
    const wrapped = wrapFetch(capturingFetch, { guard, redact: true });
    const res = await wrapped(LLM_URL, { method: 'POST', body: JSON.stringify({ message: CONFIGURED_VALUE }) });
    assert.equal(res.status, 200);
    const text = await res.text();
    assert.ok(!text.includes(CONFIGURED_VALUE), 'configured value must not appear in forwarded body');
    const forwardedBody = JSON.parse(lastSentBody ?? '{}');
    assert.ok(JSON.stringify(forwardedBody).includes('{{PRIVACY_REDACTED'), 'redaction token must appear in forwarded body');
  });
});

test('installPiiInterceptor is idempotent and uninstall restores fetch', () => {
  const guard = makeGuard();
  const before = globalThis.fetch; // already wrapped by module auto-install
  const wrapped = installPiiInterceptor({ guard });
  assert.equal(globalThis.fetch, wrapped, 'install sets global fetch to wrapper');
  const again = installPiiInterceptor({ guard });
  assert.equal(again, wrapped, 'second install returns the same wrapper');
  const restored = uninstallPiiInterceptor();
  assert.equal(restored, true, 'uninstall returns true');
  assert.notEqual(globalThis.fetch, wrapped, 'global fetch no longer the wrapper after uninstall');
  assert.equal(typeof globalThis.fetch, 'function', 'global fetch is still a function');
});

test('resetDefaultGuard drops the memoized process-wide guard', () => {
  const priorPrivacy = process.env.CAREER_OPS_PRIVACY;
  const tempFile = 'D:\\Portfolio Data (New)\\Learning PR\\career-ops\\target\\tmp\\privacy-fixture.yml';
  try {
    process.env.CAREER_OPS_PRIVACY = tempFile;
    const g1 = getDefaultGuard();
    resetDefaultGuard();
    const g2 = getDefaultGuard();
    assert.notEqual(g1, g2);
  } finally {
    if (priorPrivacy === undefined) delete process.env.CAREER_OPS_PRIVACY;
    else process.env.CAREER_OPS_PRIVACY = priorPrivacy;
    resetDefaultGuard();
  }
});
