"use client";

import { useEffect, useRef, useState } from "react";
import {
  BarChart3,
  Boxes,
  Package,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";
import { downloadCsv } from "@/components/csv";
import ResultChart from "@/components/ResultChart";
import RoleShell from "@/components/RoleShell";
import { PromptInput, ShimmerText } from "@/components/ui/prompt-input";

const ALL_ROLES = ["admin", "manager", "employee"];

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good Morning";
  if (hour < 18) return "Good Afternoon";
  return "Good Evening";
}

function VerdictBadge({ verdict }) {
  const styles = {
    certified: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
    needs_clarification: "border-amber-500/30 bg-amber-500/10 text-amber-300",
    rejected: "border-red-500/30 bg-red-500/10 text-red-300",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${
        styles[verdict] || "border-white/15 bg-white/5 text-white/70"
      }`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {verdict?.replaceAll("_", " ")}
    </span>
  );
}

function formatCell(val) {
  if (val === null || val === undefined) return "—";
  if (typeof val === "boolean") return val ? "true" : "false";
  return String(val);
}

function TurnAnswer({ turn, onClarify }) {
  const [showSql, setShowSql] = useState(false);

  if (turn.loading) {
    return (
      <div className="space-y-1.5 py-1">
        <ShimmerText>Thinking</ShimmerText>
        {turn.slowAi && (
          <p className="font-mono text-[11px] text-amber-300/90">
            AI is taking longer than usual. Still waiting (up to 60s timeout)...
          </p>
        )}
      </div>
    );
  }

  if (turn.error) {
    return (
      <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
        {turn.error}
      </div>
    );
  }

  const res = turn.result;
  if (!res) return null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <VerdictBadge verdict={res.verdict} />
          {res.retried && (
            <span className="font-mono text-[10px] uppercase text-white/45">
              Retried once after schema fix
            </span>
          )}
        </div>
        {res.type === "result" && res.rows?.length > 0 && (
          <button
            type="button"
            onClick={() => downloadCsv(res.columns, res.rows)}
            className="rounded-full border border-white/15 bg-white/5 px-3 py-1 font-mono text-[10px] uppercase tracking-wider text-[#e0e0e0] transition-colors hover:border-white/30 hover:bg-white/10 hover:text-white"
          >
            Export CSV
          </button>
        )}
      </div>

      {res.explanation && (
        <p className="text-[15px] leading-relaxed text-[#e0e0e0]">{res.explanation}</p>
      )}

      {res.verdict === "needs_clarification" && res.options?.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1">
          {res.options.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => onClarify(res.history_id, turn.question, opt)}
              className="rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white hover:text-[#050505]"
            >
              {opt}
            </button>
          ))}
        </div>
      )}

      {res.type === "result" && (
        <>
          <ResultChart columns={res.columns} rows={res.rows} />

          <div className="rounded-2xl border border-white/10 bg-[#0e0e10] p-4">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-white/50">
              <span className="font-semibold text-white">
                Results ({res.row_count} {res.row_count === 1 ? "row" : "rows"})
              </span>
              {res.truncated && (
                <span className="font-mono text-[10px] text-amber-300">
                  Showing first 200 rows (truncated).
                </span>
              )}
            </div>

            {res.rows?.length === 0 ? (
              <p className="text-sm text-white/50">Query returned 0 rows.</p>
            ) : (
              <div className="askdb-scroll overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-white/10 font-mono text-[11px] uppercase tracking-wider text-white/45">
                      {res.columns.map((col) => (
                        <th key={col} className="whitespace-nowrap px-3 py-2 font-medium">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {res.rows.map((row, idx) => (
                      <tr
                        key={idx}
                        className="border-b border-white/5 last:border-0 hover:bg-white/5"
                      >
                        {res.columns.map((col) => (
                          <td key={col} className="whitespace-nowrap px-3 py-2 text-[#e0e0e0]">
                            {formatCell(row[col])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {(res.sql || res.checks?.length > 0) && (
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setShowSql((v) => !v)}
            className="font-mono text-[11px] uppercase tracking-wider text-white/55 transition-colors hover:text-white"
          >
            {showSql ? "Hide SQL & checks" : "Show SQL & checks"}
          </button>

          {showSql && (
            <div className="mt-2 space-y-3">
              {res.sql && (
                <pre className="askdb-scroll overflow-x-auto rounded-xl border border-white/10 bg-[#0e0e10] p-3 font-mono text-xs text-[#e0e0e0]">
                  {res.sql}
                </pre>
              )}

              {res.checks?.length > 0 && (
                <ul className="grid gap-2 sm:grid-cols-2">
                  {res.checks.map((chk) => (
                    <li
                      key={chk.name}
                      className={`rounded-xl border px-3 py-2 text-xs ${
                        chk.passed
                          ? "border-emerald-500/25 bg-emerald-500/5"
                          : "border-red-500/30 bg-red-500/10"
                      }`}
                    >
                      <div className="flex items-center justify-between font-medium text-white">
                        <span className="capitalize">{chk.name.replaceAll("_", " ")}</span>
                        <span
                          className={`font-mono text-[10px] ${
                            chk.passed ? "text-emerald-300" : "text-red-300"
                          }`}
                        >
                          {chk.passed ? "PASS" : "FAIL"}
                        </span>
                      </div>
                      <p className="mt-1 text-white/55">{chk.reason}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ChatWorkspace({ user, resetKey, onReset }) {
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState([]);
  const [greeting, setGreeting] = useState("Welcome");
  const bottomRef = useRef(null);
  const nextIdRef = useRef(1);

  useEffect(() => {
    setGreeting(getGreeting());
  }, []);

  useEffect(() => {
    if (resetKey > 0) {
      setQuestion("");
      setTurns([]);
    }
  }, [resetKey]);

  useEffect(() => {
    if (turns.length > 0) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [turns]);

  const starters =
    user.role === "employee"
      ? [
          {
            label: "All products",
            prompt: "Show all products",
            icon: <Package className="h-3.5 w-3.5 text-[#e0e0e0]" />,
          },
          {
            label: "Low stock",
            prompt: "Which products have stock quantity less than 30?",
            icon: <Boxes className="h-3.5 w-3.5 text-[#e0e0e0]" />,
          },
          {
            label: "By category",
            prompt: "How many products are in each category?",
            icon: <BarChart3 className="h-3.5 w-3.5 text-[#e0e0e0]" />,
          },
        ]
      : [
          {
            label: "Monthly revenue",
            prompt: "Show monthly revenue",
            icon: <TrendingUp className="h-3.5 w-3.5 text-[#e0e0e0]" />,
          },
          {
            label: "Top products",
            prompt: "Show the top 5 products by total revenue",
            icon: <BarChart3 className="h-3.5 w-3.5 text-[#e0e0e0]" />,
          },
          {
            label: "Best customers",
            prompt: "Show the top 5 customers by total revenue",
            icon: <Users className="h-3.5 w-3.5 text-[#e0e0e0]" />,
          },
          {
            label: "All products",
            prompt: "Show all products",
            icon: <Package className="h-3.5 w-3.5 text-[#e0e0e0]" />,
          },
          {
            label: "Clarify demo",
            prompt: "Show the best products",
            icon: <Sparkles className="h-3.5 w-3.5 text-[#e0e0e0]" />,
          },
        ];

  const isBusy = turns.some((t) => t.loading);

  async function runTurn(url, body, displayQuestion) {
    const id = nextIdRef.current++;
    setTurns((prev) => [
      ...prev,
      { id, question: displayQuestion, loading: true, slowAi: false, result: null, error: null },
    ]);

    const slowTimer = setTimeout(() => {
      setTurns((prev) =>
        prev.map((t) => (t.id === id && t.loading ? { ...t, slowAi: true } : t))
      );
    }, 6000);

    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setTurns((prev) =>
          prev.map((t) =>
            t.id === id
              ? { ...t, loading: false, slowAi: false, error: data.detail || `HTTP ${res.status}` }
              : t
          )
        );
        return;
      }
      setTurns((prev) =>
        prev.map((t) =>
          t.id === id ? { ...t, loading: false, slowAi: false, result: data } : t
        )
      );
    } catch {
      setTurns((prev) =>
        prev.map((t) =>
          t.id === id
            ? { ...t, loading: false, slowAi: false, error: "Could not reach the backend server." }
            : t
        )
      );
    } finally {
      clearTimeout(slowTimer);
    }
  }

  function handleSubmit() {
    const trimmed = question.trim();
    if (!trimmed || isBusy) return;
    setQuestion("");
    runTurn("/api/chat/ask", { question: trimmed }, trimmed);
  }

  function handleClarify(historyId, origQuestion, choice) {
    if (!historyId || isBusy) return;
    runTurn(
      "/api/chat/clarify",
      { history_id: historyId, choice },
      `${origQuestion} — ${choice}`
    );
  }

  const firstName = (user.name || "there").split(" ")[0];

  if (turns.length === 0) {
    return (
      <div className="askdb-scroll flex h-full flex-col items-center justify-center overflow-y-auto px-4 py-8 sm:px-8">
        <div className="askdb-orb mb-6" />
        <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.28em] text-white/45">
          AskDB · Neural SQL
        </p>
        <h1 className="text-center text-2xl font-extrabold tracking-tight text-white sm:text-4xl">
          {greeting}, {firstName}
          <span className="mt-1 block text-[#e0e0e0]">
            How Can I Assist You Today?
          </span>
        </h1>
        <div className="mt-8 w-full">
          <PromptInput
            value={question}
            onChange={setQuestion}
            onSubmit={handleSubmit}
            status={isBusy ? "submitting" : "idle"}
            actions={starters}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      {/* Independently scrolling conversation thread */}
      <div className="askdb-scroll min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8">
        <div className="mx-auto w-full max-w-3xl space-y-8">
          {turns.map((turn) => (
            <div key={turn.id} className="space-y-4">
              <div className="flex justify-end">
                <p className="max-w-[85%] rounded-2xl border border-white/10 bg-[#141417] px-4 py-2.5 text-[15px] leading-6 text-white">
                  {turn.question}
                </p>
              </div>
              <TurnAnswer turn={turn} onClarify={handleClarify} />
            </div>
          ))}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Fixed bottom prompt input footer */}
      <div className="shrink-0 border-t border-white/10 bg-[#050505]/95 px-4 pb-5 pt-4 backdrop-blur-sm sm:px-8">
        <PromptInput
          value={question}
          onChange={setQuestion}
          onSubmit={handleSubmit}
          onNewChat={onReset}
          status={isBusy ? "submitting" : "idle"}
          placeholder="Ask a follow-up question..."
          compact
        />
      </div>
    </div>
  );
}

export default function ChatPage() {
  const [resetKey, setResetKey] = useState(0);
  const handleReset = () => setResetKey((k) => k + 1);
  return (
    <RoleShell allowedRoles={ALL_ROLES} fullBleed onNewChat={handleReset}>
      {(user) => <ChatWorkspace user={user} resetKey={resetKey} onReset={handleReset} />}
    </RoleShell>
  );
}
