import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { THEME_COLORS } from './tokens';

const COMPONENTS_DIR = path.resolve(process.cwd(), 'src/components');

const HEX_LITERAL_REGEX =
  /(?<!placeholder=")#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{8}|[0-9a-fA-F]{3})\b/g;
const DISALLOWED_PALETTE_REGEX =
  /\b(?:bg|text|border|fill|stroke|ring|accent|from|to|via)-(?:orange|blue|green|red|emerald|rose|amber|sky|cyan|indigo|purple|violet|fuchsia|pink|yellow|lime|teal|slate|zinc|gray|neutral|stone|white|black)(?:-[0-9]{2,3})?(?:\/[0-9]+)?\b/g;

function collectSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSourceFiles(fullPath));
    } else if (
      (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) &&
      !entry.name.includes('.test.')
    ) {
      results.push(fullPath);
    }
  }
  return results;
}

test('THEME_COLORS exports canonical single-source hex palette', () => {
  assert.equal(THEME_COLORS.bg, '#111111');
  assert.equal(THEME_COLORS.card, '#1A1A1A');
  assert.equal(THEME_COLORS.card2, '#222222');
  assert.equal(THEME_COLORS.border, '#2E2E2E');
  assert.equal(THEME_COLORS.text, '#F5F5F5');
  assert.equal(THEME_COLORS.muted, '#9A9A9A');
  assert.equal(THEME_COLORS.lime, '#C6FF4A');
  assert.equal(THEME_COLORS.danger, '#FF5A4F');
  assert.equal(THEME_COLORS.amber, '#FFB020');
  assert.equal(THEME_COLORS.gpsBlue, '#3B82F6');
});

test('all component files under src/components and src/App.tsx avoid raw hex literals and disallowed Tailwind palette classes', () => {
  const files = [
    ...collectSourceFiles(COMPONENTS_DIR),
    path.resolve(process.cwd(), 'src/App.tsx'),
  ];
  assert.ok(files.length > 0, 'Expected component source files in src/components');

  const violations: string[] = [];

  for (const filePath of files) {
    const rel = path.relative(process.cwd(), filePath);
    const content = fs.readFileSync(filePath, 'utf8');

    const hexMatches = content.match(HEX_LITERAL_REGEX);
    if (hexMatches && hexMatches.length > 0) {
      violations.push(`${rel}: raw hex literals found (${hexMatches.join(', ')})`);
    }

    const paletteMatches = content.match(DISALLOWED_PALETTE_REGEX);
    if (paletteMatches && paletteMatches.length > 0) {
      violations.push(
        `${rel}: disallowed palette classes found (${paletteMatches.join(', ')})`
      );
    }
  }

  assert.deepEqual(violations, []);
});
