# System Architecture — AI Bug-to-Fix SDLC Dashboard

## 1. High-Level Flow

```mermaid
flowchart LR
    UI["React Dashboard (Vite + TS)"] -->|REST JSON| API["Node.js + Express + Zod"]
    API --> DB["MySQL 8 (Prisma ORM)"]
    API --> AI["AI Fix Service (Gemini / OpenAI / Mock)"]
    API --> SB["Sandbox Runner (Temp Copy of sandbox-app)"]
    SB -->|vitest run| TEST["Real Test Output + Diff"]
    TEST --> API
```

## 2. Repository Structure
- `docs/` — AI SDLC artifacts (`01-prd.md`, `02-architecture.md`)
- `AGENTS.md` — Project-level guardrails for AI coding agents
- `sandbox-app/` — Sample TypeScript e-commerce pricing/cart module with intentional bugs and Vitest tests
- `server/` — Node.js + Express + TypeScript + Prisma (MySQL) API
- `client/` — React + TypeScript + Vite + Tailwind CSS dashboard
- `.github/workflows/` — CI pipeline (typecheck + tests)

## 3. MySQL Data Model (Prisma)
- **Ticket**: `id`, `title`, `description`, `targetModule`, `priority` (`URGENT | HIGH | MEDIUM | LOW`), `status` (`OPEN | TRIAGED | FIX_READY | TESTS_FAILED | DEPLOYED | REJECTED`), `triageReason`, `createdAt`, `updatedAt`
- **PipelineRun**: `id`, `ticketId` (FK), `provider` (`mock | gemini | openai`), `targetFile`, `summary`, `diffText`, `patchedCode`, `testCode`, `testsPassed`, `testOutput`, `durationMs`, `createdAt`
- **DeploymentLog**: `id`, `ticketId` (FK), `approvedBy`, `notes`, `deployedAt`

## 4. API Contract
- `GET /api/health` — Health check
- `GET /api/tickets` — List tickets with latest pipeline run & deployment log
- `POST /api/tickets` — Create ticket + automatic AI priority triage
- `POST /api/tickets/:id/run-fix` — Generate AI patch + run real `vitest` in sandbox
- `POST /api/tickets/:id/approve` — Human-in-the-loop approval & apply patch
- `POST /api/tickets/:id/reject` — Reject proposed fix
- `POST /api/sandbox/reset` — Reset `sandbox-app/` back to original buggy state for fresh demos
