import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { generateBugFix, getModuleFiles } from '../services/aiFixService.js';
import {
  applyPatchToSandbox,
  readSandboxFiles,
  resetSandboxFiles,
  runPatchInSandbox,
} from '../services/sandboxService.js';
import { triageTicket, type TargetModule } from '../services/triageService.js';

export const ticketsRouter = Router();

const createTicketSchema = z.object({
  title: z.string().trim().min(5, 'Title must be at least 5 characters').max(200),
  description: z.string().trim().min(10, 'Description must be at least 10 characters').max(3000),
  targetModule: z.enum(['pricing', 'cart', 'coupon']).optional(),
});

const approveSchema = z.object({
  approvedBy: z.string().trim().min(2).max(100).default('Senior Engineer'),
  notes: z.string().trim().max(500).optional(),
});

const rejectSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

function parseIdParam(req: Request): number | null {
  const id = Number(req.params.id);
  return Number.isInteger(id) && id > 0 ? id : null;
}

ticketsRouter.get('/', async (_req: Request, res: Response) => {
  const tickets = await prisma.ticket.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      runs: { orderBy: { createdAt: 'desc' }, take: 1 },
      deployments: { orderBy: { deployedAt: 'desc' }, take: 1 },
    },
  });
  res.json({ tickets });
});

ticketsRouter.post('/', async (req: Request, res: Response) => {
  const parsed = createTicketSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten().fieldErrors });
    return;
  }

  const triage = triageTicket(
    parsed.data.title,
    parsed.data.description,
    parsed.data.targetModule
  );

  const ticket = await prisma.ticket.create({
    data: {
      title: parsed.data.title,
      description: parsed.data.description,
      targetModule: triage.targetModule,
      priority: triage.priority,
      status: 'TRIAGED',
      triageReason: triage.triageReason,
    },
    include: { runs: true, deployments: true },
  });

  res.status(201).json({ ticket });
});

ticketsRouter.post('/:id/run-fix', async (req: Request, res: Response) => {
  const id = parseIdParam(req);
  if (!id) {
    res.status(400).json({ error: 'Invalid ticket ID' });
    return;
  }

  const ticket = await prisma.ticket.findUnique({ where: { id } });
  if (!ticket) {
    res.status(404).json({ error: 'Ticket not found' });
    return;
  }

  const targetModule = (['pricing', 'cart', 'coupon'].includes(ticket.targetModule)
    ? ticket.targetModule
    : 'pricing') as TargetModule;

  const files = getModuleFiles(targetModule);
  const current = await readSandboxFiles(files.src, files.test);

  const generated = await generateBugFix(
    ticket.title,
    ticket.description,
    targetModule,
    current.source,
    current.test
  );

  const sandboxResult = await runPatchInSandbox({
    targetFile: generated.targetFile,
    testFile: generated.testFile,
    originalSource: current.source,
    patchedCode: generated.patchedCode,
    testCode: generated.testCode,
  });

  const run = await prisma.pipelineRun.create({
    data: {
      ticketId: ticket.id,
      provider: generated.provider,
      targetFile: generated.targetFile,
      summary: generated.summary,
      diffText: sandboxResult.diffText,
      patchedCode: generated.patchedCode,
      testCode: generated.testCode,
      testsPassed: sandboxResult.testsPassed,
      testOutput: sandboxResult.testOutput,
      durationMs: sandboxResult.durationMs,
    },
  });

  const updated = await prisma.ticket.update({
    where: { id: ticket.id },
    data: { status: sandboxResult.testsPassed ? 'FIX_READY' : 'TESTS_FAILED' },
    include: {
      runs: { orderBy: { createdAt: 'desc' }, take: 1 },
      deployments: { orderBy: { deployedAt: 'desc' }, take: 1 },
    },
  });

  res.json({ ticket: updated, run });
});

ticketsRouter.post('/:id/approve', async (req: Request, res: Response) => {
  const id = parseIdParam(req);
  if (!id) {
    res.status(400).json({ error: 'Invalid ticket ID' });
    return;
  }

  const parsed = approveSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten().fieldErrors });
    return;
  }

  const ticket = await prisma.ticket.findUnique({
    where: { id },
    include: { runs: { orderBy: { createdAt: 'desc' }, take: 1 } },
  });

  if (!ticket) {
    res.status(404).json({ error: 'Ticket not found' });
    return;
  }

  const latestRun = ticket.runs[0];
  if (!latestRun || !latestRun.testsPassed) {
    res.status(409).json({ error: 'Cannot approve: a passing AI pipeline run is required first.' });
    return;
  }

  const targetModule = (['pricing', 'cart', 'coupon'].includes(ticket.targetModule)
    ? ticket.targetModule
    : 'pricing') as TargetModule;
  const files = getModuleFiles(targetModule);

  await applyPatchToSandbox({
    targetFile: files.src,
    testFile: files.test,
    patchedCode: latestRun.patchedCode,
    testCode: latestRun.testCode,
  });

  await prisma.deploymentLog.create({
    data: {
      ticketId: ticket.id,
      approvedBy: parsed.data.approvedBy,
      notes: parsed.data.notes ?? 'Approved via Human-in-the-Loop AI SDLC gate.',
    },
  });

  const updated = await prisma.ticket.update({
    where: { id: ticket.id },
    data: { status: 'DEPLOYED' },
    include: {
      runs: { orderBy: { createdAt: 'desc' }, take: 1 },
      deployments: { orderBy: { deployedAt: 'desc' }, take: 1 },
    },
  });

  res.json({ ticket: updated });
});

ticketsRouter.post('/:id/reject', async (req: Request, res: Response) => {
  const id = parseIdParam(req);
  if (!id) {
    res.status(400).json({ error: 'Invalid ticket ID' });
    return;
  }

  const parsed = rejectSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten().fieldErrors });
    return;
  }

  const ticket = await prisma.ticket.findUnique({ where: { id } });
  if (!ticket) {
    res.status(404).json({ error: 'Ticket not found' });
    return;
  }

  const updated = await prisma.ticket.update({
    where: { id: ticket.id },
    data: {
      status: 'REJECTED',
      triageReason: parsed.data.reason
        ? `${ticket.triageReason} | Rejected: ${parsed.data.reason}`
        : ticket.triageReason,
    },
    include: {
      runs: { orderBy: { createdAt: 'desc' }, take: 1 },
      deployments: { orderBy: { deployedAt: 'desc' }, take: 1 },
    },
  });

  res.json({ ticket: updated });
});

export const sandboxRouter = Router();

sandboxRouter.post('/reset', async (_req: Request, res: Response) => {
  await resetSandboxFiles();
  res.json({ ok: true, message: 'sandbox-app reset to original buggy state.' });
});
