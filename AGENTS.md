# AGENTS.md — AI SDLC Engineering Guardrails

This file defines the mandatory engineering standards for AI coding agents and human developers working on **ai-bugfix-sdlc**.

## 1. Tech Stack
- **Runtime:** Node.js 22 (`.nvmrc`)
- **Backend:** TypeScript (`strict: true`), Express, Zod, Prisma ORM, MySQL 8
- **Frontend:** React 18+, TypeScript (`strict: true`), Vite, Tailwind CSS
- **Testing:** Vitest + Supertest (backend), Vitest (sandbox-app)

## 2. Backend Rules
- Never put business logic inside Express route handlers. Put logic in `server/src/services/`.
- Validate every incoming request body and route param with **Zod** schemas before calling services.
- Never use `any` in TypeScript. Define explicit interfaces/types or infer from Zod/Prisma.
- Never hardcode secrets or API keys. Read configuration from `process.env` via `server/src/config/env.ts`.
- Never execute arbitrary shell commands from user input. Sandbox test runs must only execute fixed `npm test` inside an isolated temporary copy of `sandbox-app/`.

## 3. AI & Human-in-the-Loop Rules
- AI-generated patches must **never** be auto-merged or deployed without explicit human approval (`POST /api/tickets/:id/approve`).
- Every AI-generated fix must be verified by running the test suite in `sandbox-app/` before presenting it for approval.
- Support `AI_PROVIDER=mock` as a deterministic, zero-cost fallback when no external LLM API key is configured.

## 4. Database Rules
- All schema changes must go through Prisma migrations (`npx prisma migrate dev`).
- Use proper foreign keys and indexes on `tickets(status, priority)` and `pipeline_runs(ticketId)`.

## 5. Verification Before Completing Any Task
- Run `npm test` in `server/` and `sandbox-app/`.
- Run `npm run typecheck` in `server/` and `client/`.
