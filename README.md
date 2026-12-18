# AI Bug-to-Fix SDLC Dashboard

A **Human-in-the-Loop AI SDLC Pipeline** built with **Node.js (TypeScript) + React (TypeScript) + MySQL (Prisma)**.

When a bug ticket is submitted, the system:
1. **Triages Priority** automatically (`URGENT`, `HIGH`, `MEDIUM`, `LOW`).
2. **Generates a Code Fix + Unit Test** using AI (supports **Mock Mode** for offline/free demos, or **Gemini / OpenAI** via API key).
3. **Runs Real Automated Tests** (`vitest`) in an isolated sandbox copy of `sandbox-app/`.
4. **Enforces Human Approval** — a senior engineer reviews the **Code Diff + Real Test Output** and clicks **Approve & Deploy** (or **Reject**).

---

## AI SDLC Artifacts Included
- [`docs/01-prd.md`](./docs/01-prd.md) — Product Requirements Document
- [`docs/02-architecture.md`](./docs/02-architecture.md) — System Architecture & API Contract
- [`docs/03-interview-and-brushup-guide.md`](./docs/03-interview-and-brushup-guide.md) — Interview Pitch, File Map, PHP→Node Mapping & Demo Script
- [`AGENTS.md`](./AGENTS.md) — Engineering Guardrails for AI Coding Agents
- [`.github/workflows/ci.yml`](./.github/workflows/ci.yml) — Automated CI (Typecheck + Tests)

---

## Portable Setup (Works on Any Laptop)

### Prerequisites
- **Node.js 22** (use `nvm use` with `.nvmrc`)
- **Docker** (recommended for 1-command MySQL) *or* local **MySQL 8+**

### 1. Start MySQL
Using Docker (easiest on any new laptop):
```bash
docker compose up -d
```
*(This starts MySQL 8 on port `3307` with database `ai_bugfix_sdlc`.)*

### 2. Setup `sandbox-app` (Target Codebase)
```bash
cd sandbox-app
npm install
npm test
cd ..
```

### 3. Setup `server` (Node.js + Prisma + MySQL)
```bash
cd server
cp .env.example .env
npm install
npx prisma generate
npx prisma migrate dev --name init
npm run dev
```
*Server runs on `http://localhost:4000`.*

### 4. Setup `client` (React + Vite)
```bash
cd client
cp .env.example .env
npm install
npm run dev
```
*Frontend runs on `http://localhost:5173`.*

---

## Demo Scenarios (Built-In)
1. **Zero Cart Total Discount Crash** (`pricing` module) — `100%` or `0` total causes division/negative total bug.
2. **Negative Quantity Cart Bug** (`cart` module) — adding `-5` items reduces total instead of throwing validation error.
3. **Expired Coupon Accepted** (`coupon` module) — expired promo codes still apply discount.

Click **"Run AI Fix & Tests"** → inspect the **Diff** and **Vitest Output** → click **"Approve & Deploy"**!
Use **"Reset Sandbox"** anytime in the UI to restore the original bugs for your next interview demo.
