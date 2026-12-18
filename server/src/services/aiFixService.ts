import { env } from '../config/env.js';
import type { TargetModule } from './triageService.js';

export interface GeneratedFix {
  provider: 'mock' | 'gemini' | 'openai';
  targetFile: string;
  testFile: string;
  summary: string;
  patchedCode: string;
  testCode: string;
}

const MODULE_FILES: Record<TargetModule, { src: string; test: string }> = {
  pricing: { src: 'src/pricing.ts', test: 'tests/pricing.test.ts' },
  cart: { src: 'src/cart.ts', test: 'tests/cart.test.ts' },
  coupon: { src: 'src/coupon.ts', test: 'tests/coupon.test.ts' },
};

export function getModuleFiles(targetModule: TargetModule): { src: string; test: string } {
  return MODULE_FILES[targetModule];
}

function getMockFix(targetModule: TargetModule): GeneratedFix {
  if (targetModule === 'cart') {
    return {
      provider: 'mock',
      targetFile: 'src/cart.ts',
      testFile: 'tests/cart.test.ts',
      summary: 'Validate positive item quantity in addItemToCart to prevent negative/zero cart corruption.',
      patchedCode: `export interface CartItem {
  sku: string;
  price: number;
  quantity: number;
}

export function addItemToCart(items: CartItem[], newItem: CartItem): CartItem[] {
  if (!Number.isFinite(newItem.quantity) || newItem.quantity <= 0) {
    throw new Error('Item quantity must be greater than zero');
  }
  if (newItem.price < 0) {
    throw new Error('Item price cannot be negative');
  }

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
      testCode: `import { describe, expect, it } from 'vitest';
import { addItemToCart, getCartTotal } from '../src/cart';

describe('cart module', () => {
  it('adds a new item and computes total', () => {
    const cart = addItemToCart([], { sku: 'BOOK-1', price: 25, quantity: 2 });
    expect(getCartTotal(cart)).toBe(50);
  });

  it('rejects zero or negative quantities', () => {
    expect(() =>
      addItemToCart([], { sku: 'BOOK-1', price: 25, quantity: -2 })
    ).toThrow('Item quantity must be greater than zero');
    expect(() =>
      addItemToCart([], { sku: 'BOOK-1', price: 25, quantity: 0 })
    ).toThrow('Item quantity must be greater than zero');
  });
});
`,
    };
  }

  if (targetModule === 'coupon') {
    return {
      provider: 'mock',
      targetFile: 'src/coupon.ts',
      testFile: 'tests/coupon.test.ts',
      summary: 'Enforce coupon expiration timestamp check against current time in applyCoupon.',
      patchedCode: `export interface Coupon {
  code: string;
  discountPercent: number;
  expiresAt: string; // ISO date string
}

export function applyCoupon(subtotal: number, coupon: Coupon, now: Date = new Date()): number {
  if (!coupon.code.trim()) {
    throw new Error('Invalid coupon code');
  }
  const expiresAtMs = Date.parse(coupon.expiresAt);
  if (Number.isNaN(expiresAtMs) || expiresAtMs < now.getTime()) {
    throw new Error('Coupon has expired');
  }
  if (coupon.discountPercent < 0 || coupon.discountPercent > 100) {
    throw new Error('Discount percent must be between 0 and 100');
  }

  const discount = (subtotal * coupon.discountPercent) / 100;
  return Number(Math.max(0, subtotal - discount).toFixed(2));
}
`,
      testCode: `import { describe, expect, it } from 'vitest';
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

  it('rejects an expired coupon', () => {
    expect(() =>
      applyCoupon(
        100,
        { code: 'OLD20', discountPercent: 20, expiresAt: '2025-01-01T00:00:00Z' },
        new Date('2026-01-01T00:00:00Z')
      )
    ).toThrow('Coupon has expired');
  });
});
`,
    };
  }

  return {
    provider: 'mock',
    targetFile: 'src/pricing.ts',
    testFile: 'tests/pricing.test.ts',
    summary: 'Clamp discountPercent (0-100) and guard against zero subtotal division in pricing helpers.',
    patchedCode: `export function calculateDiscountedTotal(subtotal: number, discountPercent: number): number {
  if (subtotal < 0) {
    throw new Error('Subtotal cannot be negative');
  }
  if (discountPercent < 0 || discountPercent > 100) {
    throw new Error('Discount percent must be between 0 and 100');
  }
  const discountAmount = (subtotal * discountPercent) / 100;
  return Number(Math.max(0, subtotal - discountAmount).toFixed(2));
}

export function calculateDiscountRate(subtotal: number, discountAmount: number): number {
  if (subtotal <= 0) {
    return 0;
  }
  return Number(((discountAmount / subtotal) * 100).toFixed(2));
}
`,
    testCode: `import { describe, expect, it } from 'vitest';
import { calculateDiscountedTotal, calculateDiscountRate } from '../src/pricing';

describe('pricing module', () => {
  it('applies valid percentage discount', () => {
    expect(calculateDiscountedTotal(100, 20)).toBe(80);
  });

  it('calculates discount rate for positive subtotal', () => {
    expect(calculateDiscountRate(200, 50)).toBe(25);
  });

  it('returns 0 discount rate when subtotal is 0', () => {
    expect(calculateDiscountRate(0, 10)).toBe(0);
  });

  it('throws when discount percent exceeds 100', () => {
    expect(() => calculateDiscountedTotal(100, 150)).toThrow(
      'Discount percent must be between 0 and 100'
    );
  });
});
`,
  };
}

async function generateWithOpenAI(
  title: string,
  description: string,
  targetModule: TargetModule,
  currentSource: string,
  currentTest: string
): Promise<GeneratedFix> {
  const files = MODULE_FILES[targetModule];
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content:
            'You are a senior TypeScript engineer. Return strict JSON with keys: summary, patchedCode, testCode. Keep existing exports intact and add regression tests using vitest.',
        },
        {
          role: 'user',
          content: `Bug Title: ${title}\nDescription: ${description}\nFile (${files.src}):\n${currentSource}\n\nExisting Test (${files.test}):\n${currentTest}`,
        },
      ],
    }),
  });

  if (!response.ok) {
    throw new Error(`OpenAI API error: ${response.status}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const raw = data.choices?.[0]?.message?.content;
  if (!raw) {
    throw new Error('Empty response from OpenAI');
  }
  const parsed = JSON.parse(raw) as { summary: string; patchedCode: string; testCode: string };
  return {
    provider: 'openai',
    targetFile: files.src,
    testFile: files.test,
    summary: parsed.summary,
    patchedCode: parsed.patchedCode,
    testCode: parsed.testCode,
  };
}

async function generateWithGemini(
  title: string,
  description: string,
  targetModule: TargetModule,
  currentSource: string,
  currentTest: string
): Promise<GeneratedFix> {
  const files = MODULE_FILES[targetModule];
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${env.GEMINI_API_KEY}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            {
              text: `You are a senior TypeScript engineer. Return ONLY valid JSON with keys: summary, patchedCode, testCode. Keep existing exports intact and add regression tests using vitest.\n\nBug Title: ${title}\nDescription: ${description}\nFile (${files.src}):\n${currentSource}\n\nExisting Test (${files.test}):\n${currentTest}`,
            },
          ],
        },
      ],
      generationConfig: { responseMimeType: 'application/json' },
    }),
  });

  if (!response.ok) {
    throw new Error(`Gemini API error: ${response.status}`);
  }

  const data = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const raw = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!raw) {
    throw new Error('Empty response from Gemini');
  }
  const parsed = JSON.parse(raw) as { summary: string; patchedCode: string; testCode: string };
  return {
    provider: 'gemini',
    targetFile: files.src,
    testFile: files.test,
    summary: parsed.summary,
    patchedCode: parsed.patchedCode,
    testCode: parsed.testCode,
  };
}

export async function generateBugFix(
  title: string,
  description: string,
  targetModule: TargetModule,
  currentSource: string,
  currentTest: string
): Promise<GeneratedFix> {
  if (env.AI_PROVIDER === 'openai' && env.OPENAI_API_KEY) {
    return generateWithOpenAI(title, description, targetModule, currentSource, currentTest);
  }
  if (env.AI_PROVIDER === 'gemini' && env.GEMINI_API_KEY) {
    return generateWithGemini(title, description, targetModule, currentSource, currentTest);
  }
  return getMockFix(targetModule);
}
