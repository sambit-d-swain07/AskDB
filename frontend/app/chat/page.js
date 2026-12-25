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
    certified: "border-emerald-200 bg-emerald-50 text-emerald-700",
    needs_clarification: "border-amber-200 bg-amber-50 text-amber-800",
    rejected: "border-red-200 bg-red-50 text-red-700",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
        styles[verdict] || "border-[#e6e8f2] bg-[#f5f6fa] text-[#4b5563]"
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
          <p className="text-xs text-amber-700">
            AI is taking a bit longer than usual. Still waiting (up to 60s timeout)...
          </p>
        )}
      </div>
    );
  }

  if (turn.error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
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
            <span className="text-xs text-[#6b7280]">Retried once after schema fix</span>
          )}
        </div>
        {res.type === "result" && res.rows?.length > 0 && (
          <button
            type="button"
            onClick={() => downloadCsv(res.columns, res.rows)}
            className="rounded-full border border-[#e6e8f2] bg-white px-3 py-1 text-xs font-medium text-[#4b5563] transition-colors hover:border-[#cfd5f5] hover:bg-[#eef0ff] hover:text-[#3c4fd6]"
          >
            Export CSV
          </button>
        )}
      </div>

      {res.explanation && (
        <p className="text-[15px] leading-relaxed text-[#181b25]">{res.explanation}</p>
      )}

      {res.verdict === "needs_clarification" && res.options?.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1">
          {res.options.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => onClarify(res.history_id, turn.question, opt)}
              className="rounded-full border border-[#cfd5f5] bg-[#eef0ff] px-3.5 py-1.5 text-xs font-medium text-[#3c4fd6] transition-colors hover:bg-[#e1e5ff]"
            >
              {opt}
            </button>
          ))}
        </div>
      )}

      {res.type === "result" && (
        <>
          <ResultChart columns={res.columns} rows={res.rows} />

          <div className="rounded-2xl border border-[#e6e8f2] bg-white p-4 shadow-2xs">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#6b7280]">
              <span className="font-semibold text-[#181b25]">
                Results ({res.row_count} {res.row_count === 1 ? "row" : "rows"})
              </span>
              {res.truncated && (
                <span className="text-amber-700">Showing first 200 rows (truncated).</span>
              )}
            </div>

            {res.rows?.length === 0 ? (
              <p className="text-sm text-[#6b7280]">Query returned 0 rows.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#e8eaf2] text-xs text-[#6b7280]">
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
                        className="border-b border-[#f3f4f8] last:border-0 hover:bg-[#fafafd]"
                      >
                        {res.columns.map((col) => (
                          <td key={col} className="whitespace-nowrap px-3 py-2 text-[#1f2937]">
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
            className="text-xs font-medium text-[#5b6ef5] hover:underline"
          >
            {showSql ? "Hide SQL & checks" : "Show SQL & checks"}
          </button>

          {showSql && (
            <div className="mt-2 space-y-3">
              {res.sql && (
                <pre className="overflow-x-auto rounded-xl border border-[#e6e8f2] bg-[#fafafd] p-3 font-mono text-xs text-[#1f2937]">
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
                          ? "border-emerald-200/80 bg-emerald-50/40"
                          : "border-red-200 bg-red-50/60"
                      }`}
                    >
                      <div className="flex items-center justify-between font-medium text-[#181b25]">
                        <span className="capitalize">{chk.name.replaceAll("_", " ")}</span>
                        <span className={chk.passed ? "text-emerald-700" : "text-red-700"}>
                          {chk.passed ? "PASS" : "FAIL"}
                        </span>
                      </div>
                      <p className="mt-1 text-[#6b7280]">{chk.reason}</p>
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
            icon: <Package className="h-3.5 w-3.5 text-[#5b6ef5]" />,
          },
          {
            label: "Low stock",
            prompt: "Which products have stock quantity less than 30?",
            icon: <Boxes className="h-3.5 w-3.5 text-[#5b6ef5]" />,
          },
          {
            label: "By category",
            prompt: "How many products are in each category?",
            icon: <BarChart3 className="h-3.5 w-3.5 text-[#5b6ef5]" />,
          },
        ]
      : [
          {
            label: "Monthly revenue",
            prompt: "Show monthly revenue",
            icon: <TrendingUp className="h-3.5 w-3.5 text-[#5b6ef5]" />,
          },
          {
            label: "Top products",
            prompt: "Show the top 5 products by total revenue",
            icon: <BarChart3 className="h-3.5 w-3.5 text-[#5b6ef5]" />,
          },
          {
            label: "Best customers",
            prompt: "Show the top 5 customers by total revenue",
            icon: <Users className="h-3.5 w-3.5 text-[#5b6ef5]" />,
          },
          {
            label: "All products",
            prompt: "Show all products",
            icon: <Package className="h-3.5 w-3.5 text-[#5b6ef5]" />,
          },
          {
            label: "Clarify demo",
            prompt: "Show the best products",
            icon: <Sparkles className="h-3.5 w-3.5 text-[#5b6ef5]" />,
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
      <div className="flex min-h-[calc(100vh-8rem)] flex-col items-center justify-center px-2 py-8">
        <div className="askdb-orb mb-6" />
        <h1 className="text-center text-2xl font-semibold tracking-tight text-[#181b25] sm:text-3xl">
          {greeting}, {firstName}
          <span className="mt-1 block">
            How Can I <span className="text-[#5b6ef5]">Assist You Today?</span>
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
    <div className="flex min-h-[calc(100vh-4.5rem)] flex-col">
      {/* Scrollable conversation thread */}
      <div className="mx-auto w-full max-w-3xl flex-1 space-y-8 pb-8 pt-2">
        {turns.map((turn) => (
          <div key={turn.id} className="space-y-4">
            <div className="flex justify-end">
              <p className="max-w-[85%] rounded-2xl bg-[#eef0ff] px-4 py-2.5 text-[15px] leading-6 text-[#273287]">
                {turn.question}
              </p>
            </div>
            <TurnAnswer turn={turn} onClarify={handleClarify} />
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Bottom-pinned prompt input with subtle fade */}
      <div className="sticky bottom-0 z-10 -mx-4 mt-auto bg-gradient-to-t from-white via-white to-white/0 px-4 pb-5 pt-6 sm:-mx-8 sm:px-8">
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
