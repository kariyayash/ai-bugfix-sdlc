import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { triageTicket } from '../src/services/triageService.js';

vi.mock('../src/db/prisma.js', () => ({
  prisma: {
    ticket: {
      findMany: vi.fn().mockResolvedValue([]),
      create: vi.fn().mockImplementation(async ({ data }) => ({
        id: 1,
        ...data,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        runs: [],
        deployments: [],
      })),
    },
  },
}));

import { createApp } from '../src/app.js';

describe('triageService', () => {
  it('assigns URGENT priority when crash/zero keywords appear', () => {
    const res = triageTicket('Checkout crash on zero total', 'Division by zero in pricing');
    expect(res.priority).toBe('URGENT');
    expect(res.targetModule).toBe('pricing');
  });

  it('routes expired coupon bugs to coupon module', () => {
    const res = triageTicket('Expired coupon works', 'Old promo code still applies');
    expect(res.priority).toBe('URGENT');
    expect(res.targetModule).toBe('coupon');
  });
});

describe('tickets API', () => {
  const app = createApp();

  it('GET /api/health returns ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });

  it('POST /api/tickets validates input with Zod', async () => {
    const res = await request(app).post('/api/tickets').send({ title: 'hi', description: 'short' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Validation failed');
  });

  it('POST /api/tickets creates and triages a valid ticket', async () => {
    const res = await request(app).post('/api/tickets').send({
      title: 'Negative cart quantity corrupts total',
      description: 'Users can pass quantity -2 in cart and reduce total below 0',
    });
    expect(res.status).toBe(201);
    expect(res.body.ticket.priority).toBe('HIGH');
    expect(res.body.ticket.targetModule).toBe('cart');
  });
});
