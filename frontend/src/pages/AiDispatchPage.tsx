import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Play,
  Send,
  ShieldCheck,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { api } from '../services/api';
import { useAppContext } from '../hooks/useAppContext';
import type { Assignment, DecisionResult, DemoScenarioResult, ToolExecutionLog } from '../types';
import {
  ConfidenceBadge,
  ConfirmDialog,
  DecisionBadge,
  DemoBadge,
  StatusBadge,
  ToolStatusBadge,
} from '../components/common/Badges';

interface ChatEntry {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  decision?: DecisionResult | null;
  confidence?: string;
  toolTraces?: ToolExecutionLog[];
  pendingAssignment?: Assignment | null;
  demoResult?: DemoScenarioResult | null;
  isDemo?: boolean;
}

const SAMPLE_PROMPTS = [
  'Schedule three technicians for an outdoor event at the exhibition ground tomorrow at 10 AM. Our depot is in Indore.',
  'Check weather and route from Indore Central Depot to Brilliant Convention Centre for an outdoor AV setup tomorrow 14:00 to 17:00.',
  'Are 2 Electrical technicians available tomorrow morning at 09:00?',
];

export const AiDispatchPage: React.FC = () => {
  const navigate = useNavigate();
  const { settings, refreshUnreadCount } = useAppContext();
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [demoLoading, setDemoLoading] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatEntry[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Welcome to RouteWave AI Dispatch. Describe your field operation in natural language — I will verify location coordinates, Open-Meteo weather forecasts, OSRM travel routes, and technician availability before recommending a dispatch plan for your approval.',
    },
  ]);
  const [expandedTraceId, setExpandedTraceId] = useState<string | null>(null);
  const [approvalTarget, setApprovalTarget] = useState<Assignment | null>(null);
  const [approving, setApproving] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const handleSend = async (promptText?: string) => {
    const text = (promptText ?? input).trim();
    if (!text || sending) return;

    const userEntry: ChatEntry = { id: `u-${Date.now()}`, role: 'user', content: text };
    setMessages((prev) => [...prev, userEntry]);
    if (!promptText) setInput('');
    setSending(true);
    setStatusNotice(null);

    try {
      const res = await api.sendAgentMessage(text, conversationId);
      setConversationId(res.conversation_id);
      const botEntry: ChatEntry = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: res.reply,
        decision: res.decision,
        confidence: res.confidence,
        toolTraces: res.tool_traces,
        pendingAssignment: res.pending_assignment,
      };
      setMessages((prev) => [...prev, botEntry]);
      refreshUnreadCount();
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: `Request failed: ${(err as Error).message}`,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleRunDemo = async (
    scenarioId: 'successful_dispatch' | 'weather_warning' | 'workforce_conflict'
  ) => {
    setDemoLoading(scenarioId);
    setStatusNotice(null);
    try {
      const res = await api.runDemoScenario(scenarioId);
      setMessages((prev) => [
        ...prev,
        {
          id: `demo-u-${Date.now()}`,
          role: 'user',
          content: `Run ${res.label}`,
          isDemo: true,
        },
        {
          id: `demo-a-${Date.now()}`,
          role: 'assistant',
          content: res.summary,
          decision: res.decision,
          confidence: res.decision.confidence,
          toolTraces: res.tool_traces,
          pendingAssignment: res.pending_assignment,
          demoResult: res,
          isDemo: true,
        },
      ]);
      refreshUnreadCount();
    } catch (err) {
      setStatusNotice(`Demo run failed: ${(err as Error).message}`);
    } finally {
      setDemoLoading(null);
    }
  };

  const confirmApproval = async () => {
    if (!approvalTarget) return;
    setApproving(true);
    try {
      const updated = await api.approveAssignment(
        approvalTarget.id,
        'Approved from AI Dispatch console'
      );
      setMessages((prev) =>
        prev.map((m) =>
          m.pendingAssignment?.id === updated.id ? { ...m, pendingAssignment: updated } : m
        )
      );
      setStatusNotice(`Assignment #${updated.id} (${updated.title}) confirmed and saved to database.`);
      setApprovalTarget(null);
      refreshUnreadCount();
    } catch (err) {
      setStatusNotice(`Approval failed: ${(err as Error).message}`);
      setApprovalTarget(null);
    } finally {
      setApproving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Left / Main Conversational Agent Panel */}
      <div className="flex flex-col space-y-4 xl:col-span-8">
        {!settings?.openrouter_configured && (
          <div className="flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div>
              <p className="font-semibold text-amber-200">OpenRouter API Key Not Configured</p>
              <p className="mt-1 leading-relaxed text-amber-200/90">
                Add <code className="rounded bg-black/30 px-1 py-0.5 font-mono">OPENROUTER_API_KEY</code> in{' '}
                <code className="rounded bg-black/30 px-1 py-0.5 font-mono">.env</code> and restart the backend to enable
                live LLM tool calling. Meanwhile, you can run the three live-tool <strong>Demonstration Scenarios</strong> on
                the right!
              </p>
            </div>
          </div>
        )}

        {statusNotice && (
          <div className="flex items-center justify-between rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300">
            <span>{statusNotice}</span>
            <button type="button" onClick={() => setStatusNotice(null)} className="underline">
              Dismiss
            </button>
          </div>
        )}

        {/* Messages Thread */}
        <div className="flex min-h-[460px] max-h-[640px] flex-col rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#14233D]/50">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Bot className="h-4 w-4 text-[#22D3EE]" />
              <span className="text-sm font-semibold">RouteWave Dispatch Agent</span>
              {settings?.openrouter_configured && (
                <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-400">
                  {settings.openrouter_model}
                </span>
              )}
            </div>
            {conversationId && (
              <span className="font-mono text-[11px] text-slate-400">Session: {conversationId}</span>
            )}
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[92%] rounded-xl px-4 py-3 text-sm ${
                    msg.role === 'user'
                      ? 'bg-[#3B82F6] text-white'
                      : 'border border-slate-200 bg-slate-50 text-slate-900 dark:border-slate-700/70 dark:bg-[#0B1220] dark:text-slate-100'
                  }`}
                >
                  <div className="mb-1 flex items-center gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wide opacity-75">
                      {msg.role === 'user' ? 'Dispatcher' : 'RouteWave AI'}
                    </span>
                    {msg.isDemo && <DemoBadge />}
                  </div>
                  <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>

                  {/* Decision Engine Card */}
                  {msg.decision && (
                    <div className="mt-3 rounded-lg border border-slate-200 bg-white p-3.5 text-xs dark:border-slate-700/70 dark:bg-[#14233D]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <DecisionBadge status={msg.decision.status} />
                          <ConfidenceBadge confidence={msg.decision.confidence} />
                        </div>
                        {msg.decision.recommended_departure_time && (
                          <span className="font-mono text-[11px] text-[#22D3EE]">
                            Depart by {msg.decision.recommended_departure_time} (+
                            {msg.decision.travel_buffer_minutes}m buffer)
                          </span>
                        )}
                      </div>
                      <p className="mt-2 font-medium text-slate-800 dark:text-slate-200">
                        {msg.decision.summary}
                      </p>
                      {msg.decision.reasons.length > 0 && (
                        <ul className="mt-2 list-disc space-y-1 pl-4 text-slate-600 dark:text-slate-300">
                          {msg.decision.reasons.map((r, i) => (
                            <li key={i}>{r}</li>
                          ))}
                        </ul>
                      )}
                      {msg.decision.warnings.length > 0 && (
                        <div className="mt-2 rounded border border-amber-500/30 bg-amber-500/10 p-2 text-amber-300">
                          {msg.decision.warnings.join(' ')}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Alternative Slots if returned */}
                  {msg.demoResult?.alternatives?.alternatives &&
                    msg.demoResult.alternatives.alternatives.length > 0 && (
                      <div className="mt-3 rounded-lg border border-cyan-500/30 bg-cyan-500/5 p-3 text-xs">
                        <p className="font-semibold text-cyan-400">Recommended Alternative Windows</p>
                        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {msg.demoResult.alternatives.alternatives.slice(0, 4).map((alt, i) => (
                            <div
                              key={i}
                              className="rounded border border-slate-700/60 bg-[#0B1220]/70 p-2"
                            >
                              <p className="font-mono font-semibold text-slate-200">
                                {alt.date} • {alt.start_time}–{alt.end_time}
                              </p>
                              <p className="text-[11px] text-slate-400">
                                {alt.available_count} free ({alt.suggested_worker_names.join(', ')})
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                  {/* Pending Assignment Approval Card */}
                  {msg.pendingAssignment && (
                    <div className="mt-3 rounded-lg border border-blue-500/35 bg-blue-500/10 p-3.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-semibold text-blue-300">
                            Proposed Assignment #{msg.pendingAssignment.id}: {msg.pendingAssignment.title}
                          </p>
                          <p className="mt-0.5 text-slate-300">
                            {msg.pendingAssignment.site.name} • {msg.pendingAssignment.date} (
                            {msg.pendingAssignment.start_time}–{msg.pendingAssignment.end_time}) •{' '}
                            {msg.pendingAssignment.workers.length} technician(s)
                          </p>
                        </div>
                        <StatusBadge status={msg.pendingAssignment.status} />
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {msg.pendingAssignment.status === 'Pending Approval' ? (
                          <button
                            type="button"
                            onClick={() => setApprovalTarget(msg.pendingAssignment!)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#22C55E] px-3 py-1.5 font-semibold text-slate-950 hover:bg-emerald-400"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" />
                            Approve & Confirm Assignment
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Confirmed
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => navigate('/assignments')}
                          className="rounded-lg border border-slate-600 px-3 py-1.5 font-medium text-slate-200 hover:bg-slate-800"
                        >
                          Open in Assignments
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Recorded Tool Execution Traces */}
                  {msg.toolTraces && msg.toolTraces.length > 0 && (
                    <div className="mt-3 space-y-1.5">
                      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                        <Terminal className="h-3 w-3 text-[#22D3EE]" />
                        Verified Tool Executions ({msg.toolTraces.length})
                      </p>
                      {msg.toolTraces.map((tr) => {
                        const expanded = expandedTraceId === tr.id;
                        return (
                          <div
                            key={tr.id}
                            className="rounded-lg border border-slate-700/60 bg-slate-900/60 px-3 py-2 text-xs"
                          >
                            <button
                              type="button"
                              onClick={() => setExpandedTraceId(expanded ? null : tr.id)}
                              className="flex w-full items-center justify-between gap-2 text-left"
                            >
                              <span className="flex items-center gap-2 font-mono text-slate-200">
                                <span>{tr.tool_name}</span>
                                <span className="text-[10px] text-slate-400">({tr.duration_ms} ms)</span>
                              </span>
                              <span className="flex items-center gap-2">
                                <ToolStatusBadge status={tr.status} />
                                {expanded ? (
                                  <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
                                ) : (
                                  <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                                )}
                              </span>
                            </button>
                            {expanded && (
                              <div className="mt-2 grid grid-cols-1 gap-2 border-t border-slate-700/60 pt-2 font-mono text-[11px] lg:grid-cols-2">
                                <div>
                                  <p className="text-slate-400">Input:</p>
                                  <pre className="mt-1 max-h-40 overflow-auto rounded bg-black/40 p-2 text-slate-200">
                                    {JSON.stringify(tr.input_params, null, 2)}
                                  </pre>
                                </div>
                                <div>
                                  <p className="text-slate-400">Output:</p>
                                  <pre className="mt-1 max-h-40 overflow-auto rounded bg-black/40 p-2 text-slate-200">
                                    {JSON.stringify(tr.output_data, null, 2)}
                                  </pre>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {sending && (
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <Bot className="h-4 w-4 animate-pulse text-[#22D3EE]" />
                Executing dynamic tool calls & validating operational feasibility...
              </div>
            )}
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="border-t border-slate-200 p-3 dark:border-slate-800"
          >
            <div className="flex gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="e.g. Schedule three technicians for an outdoor event at the exhibition ground tomorrow at 10 AM..."
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-[#3B82F6] focus:outline-none dark:border-slate-700 dark:bg-[#0B1220] dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="inline-flex items-center gap-2 rounded-lg bg-[#3B82F6] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                Send
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Right Sidebar: Sample Prompts + Demonstration Mode */}
      <div className="space-y-6 xl:col-span-4">
        {/* Sample Prompts */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#14233D]/60">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#22D3EE]" />
            <h3 className="text-sm font-semibold">Quick Dispatch Prompts</h3>
          </div>
          <div className="mt-3 space-y-2">
            {SAMPLE_PROMPTS.map((p, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setInput(p)}
                className="w-full rounded-lg border border-slate-200 p-2.5 text-left text-xs text-slate-600 transition hover:border-[#3B82F6] hover:bg-[#3B82F6]/10 dark:border-slate-700/70 dark:text-slate-300"
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        {/* Demonstration Mode */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#14233D]/60">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Demonstration Mode</h3>
            <DemoBadge />
          </div>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Execute real Open-Meteo, OSRM, SQLite, Decision Engine, and Tool Inspector traces across 3 operational
            scenarios.
          </p>

          <div className="mt-4 space-y-2.5">
            <button
              type="button"
              disabled={demoLoading !== null}
              onClick={() => handleRunDemo('successful_dispatch')}
              className="flex w-full items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-left text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50"
            >
              <div>
                <p className="font-semibold">Scenario 1: Successful Dispatch</p>
                <p className="text-[11px] opacity-80">Good weather, OSRM route, 3 techs -&gt; Approval request</p>
              </div>
              <Play className="h-4 w-4 shrink-0" />
            </button>

            <button
              type="button"
              disabled={demoLoading !== null}
              onClick={() => handleRunDemo('weather_warning')}
              className="flex w-full items-center justify-between rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-left text-xs font-medium text-amber-300 hover:bg-amber-500/20 disabled:opacity-50"
            >
              <div>
                <p className="font-semibold">Scenario 2: Weather Warning</p>
                <p className="text-[11px] opacity-80">Simulated storm advisory -&gt; Alternative slot search</p>
              </div>
              <Play className="h-4 w-4 shrink-0" />
            </button>

            <button
              type="button"
              disabled={demoLoading !== null}
              onClick={() => handleRunDemo('workforce_conflict')}
              className="flex w-full items-center justify-between rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-left text-xs font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
            >
              <div>
                <p className="font-semibold">Scenario 3: Workforce Conflict</p>
                <p className="text-[11px] opacity-80">Insufficient skilled crew -&gt; Reschedule suggestions</p>
              </div>
              <Play className="h-4 w-4 shrink-0" />
            </button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(approvalTarget)}
        title="Approve & Confirm Dispatch Assignment"
        description={
          approvalTarget
            ? `Confirm "${approvalTarget.title}" at ${approvalTarget.site.name} on ${approvalTarget.date} (${approvalTarget.start_time}–${approvalTarget.end_time})? This commits worker allocations in SQLite.`
            : ''
        }
        confirmLabel="Approve & Confirm"
        onConfirm={confirmApproval}
        onCancel={() => setApprovalTarget(null)}
        loading={approving}
      />
    </div>
  );
};
