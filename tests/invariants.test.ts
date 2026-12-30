import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

function walkFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

describe('Security, AI & UX regression invariants (Fasa 2–4)', () => {
  it('contains zero window.confirm or window.alert calls in src/', () => {
    const files = walkFiles(path.join(ROOT, 'src'));
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      assert.equal(
        /window\.(confirm|alert)\s*\(/.test(content),
        false,
        `Unexpected blocking browser dialog found in ${path.relative(ROOT, file)}`,
      );
    }
  });

  it('protects all /api/ai/* routes with requireFirebaseUserForAi in server.ts', () => {
    const serverSrc = fs.readFileSync(path.join(ROOT, 'server.ts'), 'utf8');
    const aiRoutes = [...serverSrc.matchAll(/app\.post\(\s*'(\/api\/ai\/[^']+)'\s*,([^\n]+)/g)];
    assert.ok(aiRoutes.length >= 3, 'Expected at least 3 /api/ai/* POST routes');
    for (const match of aiRoutes) {
      assert.match(
        match[2],
        /requireFirebaseUserForAi/,
        `Route ${match[1]} must enforce requireFirebaseUserForAi`,
      );
    }
  });

  it('does not substitute yieldServings as historical sales avgSold in ProductionPlannerView', () => {
    const plannerSrc = fs.readFileSync(
      path.join(ROOT, 'src/components/ProductionPlannerView.tsx'),
      'utf8',
    );
    assert.equal(
      /avgSold\s*:\s*[^,\n]*yieldServings/.test(plannerSrc),
      false,
      'ProductionPlannerView must not pass yieldServings as avgSold',
    );
  });

  it('uses fetchWithFirebaseAuth for AI requests in client views', () => {
    const aiViews = [
      'src/components/ProductionPlannerView.tsx',
      'src/components/MenuCostingView.tsx',
      'src/components/AiChatView.tsx',
    ];
    for (const rel of aiViews) {
      const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      assert.match(src, /fetchWithFirebaseAuth/, `${rel} must use fetchWithFirebaseAuth`);
    }
  });

  it('keeps vite.config.ts free of __dirname for Vite 8 native configLoader compatibility', () => {
    const viteCfg = fs.readFileSync(path.join(ROOT, 'vite.config.ts'), 'utf8');
    assert.equal(/__dirname/.test(viteCfg), false);
    assert.match(viteCfg, /import\.meta\.dirname/);
  });

  it('aligns esbuild version in package.json with Vite 8 and tsx peer requirements', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as {
      devDependencies?: Record<string, string>;
    };
    const esbuildRange = pkg.devDependencies?.esbuild || '';
    assert.match(esbuildRange, /^\^?0\.(27|28)\./);
  });
});
