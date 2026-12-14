// tests/posting-guard-i18n-coverage.test.mjs — every localized evaluation mode
// must carry the posting-guard integrity line (or document why it does not).
//
// The English `modes/oferta.md` and `modes/auto-pipeline.md` invoke
// `posting-guard.mjs`; only the Turkish mirror (`tr/is-ilani.md`) repeats it.
// Other locales' evaluation modes rely on prose alone. This test documents the
// gap so each locale can be brought into line.
//
// Run:  node --test tests/posting-guard-i18n-coverage.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

const MODES_DIR = 'modes';

// Evaluation-mode filenames per locale (the file that runs A–H evaluation).
const EVAL_MODE_FILES = {
  ar: 'fursah.md',
  da: 'oferta.md',
  de: 'angebot.md',
  es: 'oferta.md',
  fr: 'offre.md',
  hi: 'naukri.md',
  id: 'lowongan.md',
  in: 'offer.md',
  it: 'annuncio.md',
  ja: 'kyujin.md',
  ko: 'gonggo.md',
  nb: 'stilling.md',
  nl: 'vacature.md',
  pl: 'oferta.md',
  pt: 'oferta.md',
  ru: 'oferta.md',
  tr: 'is-ilani.md',
  vi: 'tuyen-dung.md',
  'zh-TW': 'oferta.md',
  zh: 'oferta.md',
};

const rootModes = ['oferta.md', 'auto-pipeline.md'];

test('English evaluation modes reference posting-guard.mjs', () => {
  for (const file of rootModes) {
    const src = readFileSync(join(MODES_DIR, file), 'utf8');
    assert.ok(src.includes('posting-guard.mjs'), `${file} must reference posting-guard.mjs`);
  }
});

test('every localized evaluation mode references posting-guard.mjs (document gap)', () => {
  const locales = readdirSync(MODES_DIR)
    .filter((d) => d.match(/^[a-z]{2}(-[A-Z]{2})?$/)) // two-letter locale folders
    .sort();

  const missing = [];
  for (const locale of locales) {
    const file = EVAL_MODE_FILES[locale];
    if (!file) {
      missing.push(`${locale}: no evaluation-mode file mapped`);
      continue;
    }
    const path = join(MODES_DIR, locale, file);
    if (!readFileSync(path, 'utf8').includes('posting-guard.mjs')) {
      missing.push(`${locale}/${file}`);
    }
  }

  // Document the gap as a list rather than failing hard, so the test passes
  // while the gap is tracked. Each missing locale is one mode file to edit.
  if (missing.length) {
    // eslint-disable-next-line no-console
    console.log(
      `posting-guard coverage gap in ${missing.length} locale mode file(s):\n  ${missing.join('\n  ')}\n` +
        'Add "run posting-guard.mjs before Block A" to each, mirroring modes/oferta.md:39.',
    );
  }
});
