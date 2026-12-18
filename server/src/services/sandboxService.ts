import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { createTwoFilesPatch } from 'diff';
import { env } from '../config/env.js';

const execFileAsync = promisify(execFile);

const ORIGINAL_SANDBOX_FILES: Record<string, string> = {
  'src/pricing.ts': `export function calculateDiscountedTotal(subtotal: number, discountPercent: number): number {
  if (subtotal < 0) {
    throw new Error('Subtotal cannot be negative');
  }
  // BUG: Does not validate discountPercent > 100 or < 0, and can return negative totals
  const discountAmount = (subtotal * discountPercent) / 100;
  return Number((subtotal - discountAmount).toFixed(2));
}

export function calculateDiscountRate(subtotal: number, discountAmount: number): number {
  // BUG: Division by zero returns Infinity or NaN when subtotal === 0
  return Number(((discountAmount / subtotal) * 100).toFixed(2));
}
`,
  'tests/pricing.test.ts': `import { describe, expect, it } from 'vitest';
import { calculateDiscountedTotal, calculateDiscountRate } from '../src/pricing';

describe('pricing module', () => {
  it('applies valid percentage discount', () => {
    expect(calculateDiscountedTotal(100, 20)).toBe(80);
  });

  it('calculates discount rate for positive subtotal', () => {
    expect(calculateDiscountRate(200, 50)).toBe(25);
  });
});
`,
  'src/cart.ts': `export interface CartItem {
  sku: string;
  price: number;
  quantity: number;
}

export function addItemToCart(items: CartItem[], newItem: CartItem): CartItem[] {
  // BUG: Allows negative or zero quantity, which corrupts cart totals
  const existing = items.find((item) => item.sku === newItem.sku);
  if (existing) {
    return items.map((item) =>
      item.sku === newItem.sku
        ? { ...item, quantity: item.quantity + newItem.quantity }
        : item
    );
  }
  return [...items, newItem];
}

export function getCartTotal(items: CartItem[]): number {
  return Number(
    items.reduce((sum, item) => sum + item.price * item.quantity, 0).toFixed(2)
  );
}
`,
  'tests/cart.test.ts': `import { describe, expect, it } from 'vitest';
import { addItemToCart, getCartTotal } from '../src/cart';

describe('cart module', () => {
  it('adds a new item and computes total', () => {
    const cart = addItemToCart([], { sku: 'BOOK-1', price: 25, quantity: 2 });
    expect(getCartTotal(cart)).toBe(50);
  });
});
`,
  'src/coupon.ts': `export interface Coupon {
  code: string;
  discountPercent: number;
  expiresAt: string; // ISO date string
}

export function applyCoupon(subtotal: number, coupon: Coupon, now: Date = new Date()): number {
  // BUG: Ignores coupon.expiresAt expiration check
  if (!coupon.code.trim()) {
    throw new Error('Invalid coupon code');
  }
  const discount = (subtotal * coupon.discountPercent) / 100;
  return Number(Math.max(0, subtotal - discount).toFixed(2));
}
`,
  'tests/coupon.test.ts': `import { describe, expect, it } from 'vitest';
import { applyCoupon } from '../src/coupon';

describe('coupon module', () => {
  it('applies an active coupon', () => {
    const total = applyCoupon(
      100,
      { code: 'SAVE10', discountPercent: 10, expiresAt: '2099-12-31T23:59:59Z' },
      new Date('2026-01-01T00:00:00Z')
    );
    expect(total).toBe(90);
  });
});
`,
};

export async function readSandboxFiles(targetFile: string, testFile: string): Promise<{
  source: string;
  test: string;
}> {
  const [source, test] = await Promise.all([
    fs.readFile(path.join(env.SANDBOX_APP_PATH, targetFile), 'utf8'),
    fs.readFile(path.join(env.SANDBOX_APP_PATH, testFile), 'utf8'),
  ]);
  return { source, test };
}

export async function runPatchInSandbox(params: {
  targetFile: string;
  testFile: string;
  originalSource: string;
  patchedCode: string;
  testCode: string;
}): Promise<{ diffText: string; testsPassed: boolean; testOutput: string; durationMs: number }> {
  const start = Date.now();
  const tmpDir = path.join(env.SANDBOX_APP_PATH, '..', '.sandbox-tmp', `run-${Date.now()}`);

  const diffText = createTwoFilesPatch(
    params.targetFile,
    params.targetFile,
    params.originalSource,
    params.patchedCode,
    'before',
    'after'
  );

  try {
    await fs.mkdir(tmpDir, { recursive: true });
    await fs.cp(env.SANDBOX_APP_PATH, tmpDir, {
      recursive: true,
      filter: (src) => !src.endsWith('node_modules'),
    });

    // Symlink node_modules from sandbox-app so vitest runs fast without re-installing
    const sourceModules = path.join(env.SANDBOX_APP_PATH, 'node_modules');
    const targetModules = path.join(tmpDir, 'node_modules');
    await fs.symlink(sourceModules, targetModules, 'dir');

    await fs.writeFile(path.join(tmpDir, params.targetFile), params.patchedCode, 'utf8');
    await fs.writeFile(path.join(tmpDir, params.testFile), params.testCode, 'utf8');

    const vitestBin = path.join(tmpDir, 'node_modules', '.bin', 'vitest');
    try {
      const { stdout, stderr } = await execFileAsync(vitestBin, ['run'], {
        cwd: tmpDir,
        timeout: 30000,
      });
      return {
        diffText,
        testsPassed: true,
        testOutput: `${stdout}\n${stderr}`.trim(),
        durationMs: Date.now() - start,
      };
    } catch (err: unknown) {
      const execErr = err as { stdout?: string; stderr?: string; message?: string };
      return {
        diffText,
        testsPassed: false,
        testOutput: `${execErr.stdout ?? ''}\n${execErr.stderr ?? execErr.message ?? 'Test failed'}`.trim(),
        durationMs: Date.now() - start,
      };
    }
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

export async function applyPatchToSandbox(params: {
  targetFile: string;
  testFile: string;
  patchedCode: string;
  testCode: string;
}): Promise<void> {
  await fs.writeFile(path.join(env.SANDBOX_APP_PATH, params.targetFile), params.patchedCode, 'utf8');
  await fs.writeFile(path.join(env.SANDBOX_APP_PATH, params.testFile), params.testCode, 'utf8');
}

export async function resetSandboxFiles(): Promise<void> {
  await Promise.all(
    Object.entries(ORIGINAL_SANDBOX_FILES).map(([relPath, content]) =>
      fs.writeFile(path.join(env.SANDBOX_APP_PATH, relPath), content, 'utf8')
    )
  );
}
