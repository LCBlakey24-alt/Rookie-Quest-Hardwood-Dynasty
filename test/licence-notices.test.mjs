import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { notices, noticesPath, shippedFonts, shippedPackages } from '../scripts/licence-notices.mjs';

test('the notices cover every package the game imports', () => {
  assert.deepEqual(shippedPackages(), ['@supabase/auth-js', '@supabase/functions-js', '@supabase/phoenix', '@supabase/postgrest-js',
    '@supabase/realtime-js', '@supabase/storage-js', '@supabase/supabase-js', 'fflate', 'iceberg-js',
    'lucide-react', 'react', 'react-dom', 'scheduler', 'three', 'tslib', 'vite'],
    'a runtime dependency changed: run `node scripts/licence-notices.mjs` and check its licence allows commercial use');
});

test('every shipped font has its licence beside it', () => {
  const fonts = shippedFonts();
  assert.equal(fonts.length > 60, true);
  assert.deepEqual(fonts.filter(font => !font.licence), []);
});

test('the shipped notices file is current', () => {
  assert.equal(existsSync(noticesPath), true);
  assert.equal(readFileSync(noticesPath, 'utf8').replace(/\r\n/g, '\n') === notices(), true, 'run `node scripts/licence-notices.mjs`');
});
