import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  GitPullRequest,
  Play,
  RefreshCw,
  Rocket,
  ShieldCheck,
  Terminal,
  XCircle,
} from 'lucide-react';
import { api } from './api';
import type { Priority, Ticket, TicketStatus } from './types';

const DEMO_PRESETS = [
  {
    label: 'Pricing Zero Division',
    title: 'Checkout crash on zero subtotal discount rate',
    description:
      'calculateDiscountRate returns Infinity when subtotal is 0, and calculateDiscountedTotal allows discount > 100% causing negative totals.',
    targetModule: 'pricing',
  },
  {
    label: 'Negative Cart Qty',
    title: 'Negative quantity corrupts shopping cart total',
    description:
      'Users can add items with quantity -2 or 0 in cart module, reducing the order total below zero.',
    targetModule: 'cart',
  },
  {
    label: 'Expired Coupon',
    title: 'Expired promo coupon still applies discount',
    description:
      'applyCoupon ignores expiresAt timestamp so expired coupons from last year still reduce checkout subtotal.',
    targetModule: 'coupon',
  },
];

const PRIORITY_STYLES: Record<Priority, string> = {
  URGENT: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
  HIGH: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  MEDIUM: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  LOW: 'bg-slate-500/20 text-slate-300 border-slate-500/40',
};

const STATUS_STYLES: Record<TicketStatus, string> = {
  OPEN: 'bg-slate-700 text-slate-200',
  TRIAGED: 'bg-indigo-500/20 text-indigo-300',
  FIX_READY: 'bg-emerald-500/20 text-emerald-300',
  TESTS_FAILED: 'bg-rose-500/20 text-rose-300',
  DEPLOYED: 'bg-teal-500/20 text-teal-200',
  REJECTED: 'bg-zinc-700 text-zinc-300',
};

function DiffViewer({ diffText }: { diffText: string }) {
  const lines = diffText.split('\n');
  return (
    <pre className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-950 p-3 text-xs leading-5 font-mono">
      {lines.map((line, idx) => {
        let color = 'text-slate-300';
        if (line.startsWith('+') && !line.startsWith('+++')) {
          color = 'bg-emerald-500/15 text-emerald-300 block';
        } else if (line.startsWith('-') && !line.startsWith('---')) {
          color = 'bg-rose-500/15 text-rose-300 block';
        } else if (line.startsWith('@@')) {
          color = 'text-sky-400';
        }
        return (
          <span key={idx} className={color}>
            {line}
            {'\n'}
          </span>
        );
      })}
    </pre>
  );
}

export default function App() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [aiProvider, setAiProvider] = useState<string>('mock');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [targetModule, setTargetModule] = useState('pricing');
  const [approver, setApprover] = useState('Yash (Senior Engineer)');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  async function loadDashboard() {
    try {
      const [h, t] = await Promise.all([api.health(), api.listTickets()]);
      setAiProvider(h.aiProvider);
      setTickets(t.tickets);
      if (t.tickets.length > 0 && selectedId === null) {
        setSelectedId(t.tickets[0].id);
      }
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to connect to backend API',
      });
    }
  }

  useEffect(() => {
    void loadDashboard();
  }, []);

  const selectedTicket = tickets.find((t) => t.id === selectedId) ?? tickets[0] ?? null;
  const latestRun = selectedTicket?.runs?.[0] ?? null;

  async function handleCreateTicket(e: React.FormEvent) {
    e.preventDefault();
    setBusyAction('create');
    setBanner(null);
    try {
      const { ticket } = await api.createTicket({ title, description, targetModule });
      setTickets((prev) => [ticket, ...prev]);
      setSelectedId(ticket.id);
      setTitle('');
      setDescription('');
      setBanner({ type: 'ok', text: `Ticket #${ticket.id} triaged as ${ticket.priority}.` });
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Create failed' });
    } finally {
      setBusyAction(null);
    }
  }

  function updateTicketInState(updated: Ticket) {
    setTickets((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    setSelectedId(updated.id);
  }

  async function handleRunFix(id: number) {
    setBusyAction('run');
    setBanner(null);
    try {
      const { ticket } = await api.runFix(id);
      updateTicketInState(ticket);
      const passed = ticket.runs[0]?.testsPassed;
      setBanner({
        type: passed ? 'ok' : 'err',
        text: passed
          ? `AI patch generated and Vitest suite passed for Ticket #${id}!`
          : `Tests failed for Ticket #${id}. Review output below.`,
      });
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Pipeline run failed' });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleApprove(id: number) {
    setBusyAction('approve');
    setBanner(null);
    try {
      const { ticket } = await api.approveTicket(id, approver);
      updateTicketInState(ticket);
      setBanner({
        type: 'ok',
        text: `Ticket #${id} approved by ${approver} and deployed to sandbox-app!`,
      });
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Approval failed' });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleReject(id: number) {
    setBusyAction('reject');
    setBanner(null);
    try {
      const { ticket } = await api.rejectTicket(id, 'Needs manual refactor');
      updateTicketInState(ticket);
      setBanner({ type: 'ok', text: `Ticket #${id} marked as REJECTED.` });
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Reject failed' });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleResetSandbox() {
    setBusyAction('reset');
    try {
      const res = await api.resetSandbox();
      setBanner({ type: 'ok', text: res.message });
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Reset failed' });
    } finally {
      setBusyAction(null);
    }
  }

  const urgentCount = tickets.filter((t) => t.priority === 'URGENT').length;
  const readyCount = tickets.filter((t) => t.status === 'FIX_READY').length;
  const deployedCount = tickets.filter((t) => t.status === 'DEPLOYED').length;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/70 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600/20 text-indigo-400 border border-indigo-500/30">
              <GitPullRequest className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-semibold tracking-tight">AI Bug-to-Fix SDLC Dashboard</h1>
              <p className="text-xs text-slate-400">
                Triage → AI Patch → Real Vitest Sandbox → Human-in-the-Loop Deploy
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="rounded-full border border-slate-700 bg-slate-800 px-3 py-1 text-xs font-medium text-slate-300">
              AI Provider: <strong className="text-indigo-300 uppercase">{aiProvider}</strong>
            </span>
            <button
              onClick={handleResetSandbox}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Reset Sandbox Bugs
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-6 space-y-6">
        {banner && (
          <div
            className={`rounded-lg border px-4 py-3 text-sm ${
              banner.type === 'ok'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
            }`}
          >
            {banner.text}
          </div>
        )}

        <section className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <p className="text-xs text-slate-400">Total Bug Tickets</p>
            <p className="mt-1 text-2xl font-bold">{tickets.length}</p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <p className="text-xs text-slate-400">Urgent Priority</p>
            <p className="mt-1 text-2xl font-bold text-rose-400">{urgentCount}</p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <p className="text-xs text-slate-400">Awaiting Human Approval</p>
            <p className="mt-1 text-2xl font-bold text-emerald-400">{readyCount}</p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <p className="text-xs text-slate-400">Deployed Fixes</p>
            <p className="mt-1 text-2xl font-bold text-teal-300">{deployedCount}</p>
          </div>
        </section>

        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-5">
            <form
              onSubmit={handleCreateTicket}
              className="rounded-xl border border-slate-800 bg-slate-900 p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">Report a Bug Ticket</h2>
                <span className="text-xs text-slate-400">Auto-triaged by Node.js</span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {DEMO_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setTitle(preset.title);
                      setDescription(preset.description);
                      setTargetModule(preset.targetModule);
                    }}
                    className="rounded-md border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs text-slate-300 hover:border-indigo-500/50 hover:text-indigo-200"
                  >
                    + {preset.label}
                  </button>
                ))}
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-400">Title</label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  minLength={5}
                  placeholder="e.g. Checkout crash on zero subtotal"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-400">Target Module</label>
                <select
                  value={targetModule}
                  onChange={(e) => setTargetModule(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                >
                  <option value="pricing">pricing (src/pricing.ts)</option>
                  <option value="cart">cart (src/cart.ts)</option>
                  <option value="coupon">coupon (src/coupon.ts)</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-400">Bug Description</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  required
                  minLength={10}
                  rows={3}
                  placeholder="Describe expected vs actual behavior..."
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={busyAction !== null}
                className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {busyAction === 'create' ? 'Triaging...' : 'Submit & Auto-Triage Ticket'}
              </button>
            </form>

            <div className="rounded-xl border border-slate-800 bg-slate-900 p-5 space-y-3">
              <h2 className="text-sm font-semibold">Ticket Queue ({tickets.length})</h2>
              {tickets.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No tickets yet. Click one of the demo presets above to test the pipeline.
                </p>
              ) : (
                <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                  {tickets.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => setSelectedId(t.id)}
                      className={`w-full rounded-lg border p-3 text-left transition ${
                        selectedTicket?.id === t.id
                          ? 'border-indigo-500 bg-indigo-500/10'
                          : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-mono text-slate-400">
                          #{t.id} · {t.targetModule}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${PRIORITY_STYLES[t.priority]}`}
                          >
                            {t.priority}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${STATUS_STYLES[t.status]}`}
                          >
                            {t.status}
                          </span>
                        </div>
                      </div>
                      <p className="mt-1 text-sm font-medium text-slate-100 line-clamp-1">
                        {t.title}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-7">
            {!selectedTicket ? (
              <div className="flex h-full min-h-[400px] items-center justify-center rounded-xl border border-dashed border-slate-800 bg-slate-900/40 p-8 text-center text-sm text-slate-400">
                Submit a bug ticket on the left to run the AI Fix &amp; Vitest Pipeline.
              </div>
            ) : (
              <div className="rounded-xl border border-slate-800 bg-slate-900 p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono text-slate-400">
                        TICKET #{selectedTicket.id}
                      </span>
                      <span
                        className={`rounded border px-2 py-0.5 text-xs font-semibold ${PRIORITY_STYLES[selectedTicket.priority]}`}
                      >
                        {selectedTicket.priority}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[selectedTicket.status]}`}
                      >
                        {selectedTicket.status}
                      </span>
                    </div>
                    <h2 className="mt-2 text-lg font-semibold">{selectedTicket.title}</h2>
                    <p className="mt-1 text-sm text-slate-300">{selectedTicket.description}</p>
                    <p className="mt-2 text-xs text-indigo-300">
                      <AlertTriangle className="mr-1 inline h-3.5 w-3.5" />
                      Triage: {selectedTicket.triageReason}
                    </p>
                  </div>

                  <button
                    onClick={() => handleRunFix(selectedTicket.id)}
                    disabled={busyAction !== null}
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    <Play className="h-4 w-4" />
                    {busyAction === 'run' ? 'Running Sandbox...' : 'Run AI Fix & Tests'}
                  </button>
                </div>

                {latestRun ? (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950 px-4 py-3">
                      <div className="flex items-center gap-2 text-sm">
                        {latestRun.testsPassed ? (
                          <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                        ) : (
                          <XCircle className="h-5 w-5 text-rose-400" />
                        )}
                        <span className="font-medium">
                          {latestRun.testsPassed
                            ? 'Sandbox Vitest Suite Passed'
                            : 'Sandbox Vitest Suite Failed'}
                        </span>
                      </div>
                      <span className="text-xs text-slate-400">
                        {latestRun.targetFile} · {latestRun.durationMs}ms · provider:{' '}
                        {latestRun.provider}
                      </span>
                    </div>

                    <div>
                      <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-400">
                        AI Fix Summary
                      </h3>
                      <p className="text-sm text-slate-200">{latestRun.summary}</p>
                    </div>

                    <div>
                      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                        Proposed Code Diff
                      </h3>
                      <DiffViewer diffText={latestRun.diffText} />
                    </div>

                    <div>
                      <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                        <Terminal className="h-3.5 w-3.5" />
                        Real Vitest Sandbox Output
                      </h3>
                      <pre className="max-h-48 overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-3 text-xs text-emerald-300 font-mono">
                        {latestRun.testOutput}
                      </pre>
                    </div>

                    {selectedTicket.status !== 'DEPLOYED' && (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-4">
                        <div className="flex items-center gap-2">
                          <ShieldCheck className="h-5 w-5 text-indigo-300" />
                          <div>
                            <p className="text-sm font-medium text-indigo-100">
                              Human-in-the-Loop Release Gate
                            </p>
                            <input
                              value={approver}
                              onChange={(e) => setApprover(e.target.value)}
                              className="mt-1 rounded border border-indigo-500/30 bg-slate-950 px-2 py-1 text-xs text-slate-200"
                              placeholder="Reviewer name"
                            />
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleReject(selectedTicket.id)}
                            disabled={busyAction !== null}
                            className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
                          >
                            Reject
                          </button>
                          <button
                            onClick={() => handleApprove(selectedTicket.id)}
                            disabled={busyAction !== null || !latestRun.testsPassed}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                          >
                            <Rocket className="h-4 w-4" />
                            Approve &amp; Deploy Fix
                          </button>
                        </div>
                      </div>
                    )}

                    {selectedTicket.deployments.length > 0 && (
                      <div className="rounded-lg border border-teal-500/30 bg-teal-500/10 p-3 text-xs text-teal-200">
                        Deployed by <strong>{selectedTicket.deployments[0].approvedBy}</strong> at{' '}
                        {new Date(selectedTicket.deployments[0].deployedAt).toLocaleString()}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-lg border border-dashed border-slate-800 bg-slate-950/60 p-6 text-center text-sm text-slate-400">
                    Click <strong>Run AI Fix &amp; Tests</strong> above to generate a patch and run
                    Vitest in the isolated sandbox.
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

