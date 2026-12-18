# Product Requirements Document (PRD) — AI Bug-to-Fix SDLC Dashboard

## 1. Problem Statement
Software teams spend significant time triaging incoming bug reports, reproducing issues, writing patches, and verifying tests before a senior engineer can review and ship a fix.

## 2. Goal
Build a **Human-in-the-Loop AI SDLC Pipeline** that:
1. Accepts incoming bug tickets.
2. Automatically triages **Priority** (`URGENT`, `HIGH`, `MEDIUM`, `LOW`) and **Target Module**.
3. Generates a **code patch + unit test** using AI (or deterministic Mock AI for offline demos).
4. Runs **real automated tests** (`vitest`) in an isolated sandbox copy of the target codebase (`sandbox-app/`).
5. Presents the **Ticket + Code Diff + Real Test Output** to a human engineer in a React dashboard.
6. Requires **1-Click Human Approval** (`Approve & Deploy`) before applying the fix and recording the deployment event.

## 3. User Personas
- **Reporter / QA:** Submits a bug ticket describing broken behavior.
- **Senior Engineer / Release Manager:** Reviews AI triage, inspects the generated diff and test results, and clicks **Approve & Deploy** (or **Reject**).

## 4. Core Functional Requirements
- **FR-1:** Create a bug ticket (`title`, `description`, `targetModule`).
- **FR-2:** Auto-triage ticket priority and severity reasoning.
- **FR-3:** Trigger AI Fix & Sandbox Test Run (`POST /api/tickets/:id/run-fix`), storing the diff, test output, pass/fail status, and duration in MySQL.
- **FR-4:** Human Approval Gate (`POST /api/tickets/:id/approve`) applies the verified patch to `sandbox-app/` (if tests passed) and marks the ticket `DEPLOYED`.
- **FR-5:** Rejection (`POST /api/tickets/:id/reject`) marks the ticket `REJECTED` with an optional reason.
- **FR-6:** Dashboard metrics (Total Tickets, Urgent Count, Tests Passing, Deployed Count).

## 5. Non-Functional Requirements
- **Portability:** Must start cleanly on any developer laptop using Docker MySQL (`docker-compose.yml`) or local MySQL.
- **Safety:** Never execute unvalidated user input in shell commands; run tests only in a temp sandbox directory.
