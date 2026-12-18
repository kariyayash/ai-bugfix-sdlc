# Interview & Brush-Up Guide — AI Bug-to-Fix SDLC Dashboard

Use this guide whenever you want to quickly refresh your memory before an interview or when setting up on a new laptop.

---

## 1. 30-Second Elevator Pitch
> "I built an **AI Bug-to-Fix SDLC Dashboard** using **Node.js, Express, TypeScript, Prisma, MySQL, and React**. When a bug ticket is submitted, the backend auto-triages priority, generates a code patch and regression test via AI (or offline Mock Mode), runs **Vitest** inside an isolated temporary sandbox, and presents the **unified diff + real test output** in React for **Human-in-the-Loop** approval before applying the fix."

---

## 2. PHP/Laravel → Node.js Mental Mapping (Quick Refresh)

| Concept | PHP / Laravel (Your 9-yr Base) | This Project (Node.js + TypeScript) |
| --- | --- | --- |
| Package Manager | `composer.json` | `package.json` |
| HTTP Framework | Laravel Routes / Controllers | Express (`server/src/routes/tickets.ts`) |
| Request Validation | `FormRequest` | **Zod** (`createTicketSchema`, `approveSchema`) |
| ORM & Migrations | Eloquent + `php artisan migrate` | **Prisma** (`server/prisma/schema.prisma`) + `npx prisma migrate dev` |
| Testing | PHPUnit / Pest | **Vitest** + **Supertest** |
| Env Config | `.env` + `config/*.php` | `.env` + Zod-validated `server/src/config/env.ts` |

---

## 3. File-by-File Map (Where Everything Lives)

### Root & AI SDLC Docs
- `AGENTS.md` — Coding rules for AI agents (strict TypeScript, Zod validation, no business logic in routes, mandatory human approval).
- `docs/01-prd.md` — Product Requirements Document.
- `docs/02-architecture.md` — System diagram, MySQL tables, and REST API endpoints.
- `docker-compose.yml` — Starts **MySQL 8.0** on port `3307` (`db: ai_bugfix_sdlc`, `user: appuser`, `pass: apppassword`).
- `.nvmrc` — Pins **Node.js 22** (`nvm use`).
- `.github/workflows/ci.yml` — GitHub Actions CI (runs `typecheck`, `test`, and `build` on every push/PR).

### Target App (`sandbox-app/`)
Contains 3 TypeScript modules with intentional bugs + baseline Vitest tests:
- `src/pricing.ts` — Bug: division by zero when `subtotal === 0` and allows `discountPercent > 100`.
- `src/cart.ts` — Bug: allows `quantity <= 0` in `addItemToCart`.
- `src/coupon.ts` — Bug: ignores `expiresAt` expiration date in `applyCoupon`.

### Backend (`server/`)
- `prisma/schema.prisma` — 3 MySQL tables: `Ticket`, `PipelineRun`, `DeploymentLog`.
- `src/services/triageService.ts` — Assigns `URGENT` / `HIGH` / `MEDIUM` priority and routes to `pricing`, `cart`, or `coupon`.
- `src/services/aiFixService.ts` — Generates `{ summary, patchedCode, testCode }` using `AI_PROVIDER=mock`, `gemini`, or `openai`.
- `src/services/sandboxService.ts` — Copies `sandbox-app/` to `.sandbox-tmp/run-<timestamp>`, writes the AI patch + test, runs `vitest run`, computes a unified diff (`diff` package), and cleans up.
- `src/routes/tickets.ts` — Thin REST endpoints: `GET /api/tickets`, `POST /api/tickets`, `POST /api/tickets/:id/run-fix`, `POST /api/tickets/:id/approve`, `POST /api/tickets/:id/reject`, `POST /api/sandbox/reset`.

### Frontend (`client/`)
- `src/api.ts` — Typed `fetch` wrapper for all backend endpoints.
- `src/types.ts` — TypeScript interfaces matching the API response.
- `src/App.tsx` — Dashboard UI with KPI cards, 1-click Demo Presets, Ticket Queue, colored Diff Viewer, Vitest Output terminal box, and Human-in-the-Loop Approve/Reject gate.

---

## 4. End-to-End Request Flow
1. User clicks a **Demo Preset** in React and submits → `POST /api/tickets` validates with **Zod**, runs `triageTicket()`, and saves `Ticket` (`TRIAGED`) in **MySQL**.
2. User clicks **Run AI Fix & Tests** → `POST /api/tickets/:id/run-fix`:
   - Reads current `sandbox-app/` source & test files.
   - Calls `generateBugFix()` (`mock` / `gemini` / `openai`).
   - Copies `sandbox-app/` to temp dir, writes patched code + new regression test, executes `vitest run`, and generates unified diff.
   - Saves `PipelineRun` in **MySQL** and updates ticket status to `FIX_READY` (or `TESTS_FAILED`).
3. Senior Engineer reviews **Diff + Vitest Output** and clicks **Approve & Deploy Fix** → `POST /api/tickets/:id/approve`:
   - Verifies `latestRun.testsPassed === true`.
   - Applies the patch to `sandbox-app/`, creates a `DeploymentLog` row in **MySQL**, and marks ticket `DEPLOYED`.

---

## 5. How to Run Locally (3-Minute Demo Script)
```bash
# Terminal 1: Start MySQL + Backend
cd ai-bugfix-sdlc
docker compose up -d
cd server && nvm use && npx prisma migrate dev --name init && npm run dev

# Terminal 2: Start Frontend
cd ai-bugfix-sdlc/client && nvm use && npm run dev
```
Open `http://localhost:5173` → click **+ Pricing Zero Division** → **Submit & Auto-Triage Ticket** → **Run AI Fix & Tests** → show the green **Vitest** output & **Diff** → click **Approve & Deploy Fix**.
*(Click **Reset Sandbox Bugs** in the header anytime to reset `sandbox-app/` for the next demo.)*

---

## 6. Top Interview Q&As

1. **Why didn't you let AI auto-deploy straight to production?**
   > In enterprise AI SDLC, AI is non-deterministic. We enforce a **Human-in-the-Loop** gate (`POST /api/tickets/:id/approve`) that blocks deployment unless `testsPassed === true` and a senior engineer reviews the diff.
2. **How do you prevent AI from breaking your coding standards?**
   > Through **Context Engineering**: `AGENTS.md` defines strict TypeScript, Zod validation, thin controllers, and testing rules, and GitHub Actions CI enforces `tsc --noEmit` and `vitest run` on every commit.
3. **How would you attach this to a real company's existing production system?**
   > Replace manual ticket input with **Sentry/Jira webhooks**, clone the customer's repo via a **GitHub App** into an isolated Docker container (`E2B` / `ECS`), run their test suite, and have the **Approve** button open a **GitHub Pull Request** instead of writing directly to disk.
