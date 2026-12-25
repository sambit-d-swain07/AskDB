"use client";

import { useEffect, useRef, useState } from "react";
import { downloadCsv } from "@/components/csv";
import ResultChart from "@/components/ResultChart";
import RoleShell from "@/components/RoleShell";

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

function ChatWorkspace({ user, resetKey }) {
  const [question, setQuestion] = useState("");
  const [lastQuestion, setLastQuestion] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [slowAi, setSlowAi] = useState(false);
  const [showSql, setShowSql] = useState(true);
  const [greeting, setGreeting] = useState("Welcome");
  const slowTimerRef = useRef(null);

  useEffect(() => {
    setGreeting(getGreeting());
  }, []);

  useEffect(() => {
    if (resetKey > 0) {
      setQuestion("");
      setLastQuestion("");
      setResult(null);
      setError(null);
    }
  }, [resetKey]);

  const starters =
    user.role === "employee"
      ? [
          { label: "All products", prompt: "Show all products" },
          { label: "Low stock", prompt: "Which products have stock quantity less than 30?" },
          { label: "By category", prompt: "How many products are in each category?" },
        ]
      : [
          { label: "Monthly revenue", prompt: "Show monthly revenue" },
          { label: "Top products", prompt: "Show the top 5 products by total revenue" },
          { label: "Best customers", prompt: "Show the top 5 customers by total revenue" },
        ];

  useEffect(() => {
    return () => {
      if (slowTimerRef.current) clearTimeout(slowTimerRef.current);
    };
  }, []);

  async function runRequest(url, body, displayQuestion) {
    setError(null);
    setLoading(true);
    setSlowAi(false);
    if (displayQuestion) setLastQuestion(displayQuestion);
    if (slowTimerRef.current) clearTimeout(slowTimerRef.current);
    slowTimerRef.current = setTimeout(() => setSlowAi(true), 6000);

    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.detail || `Request failed (HTTP ${res.status}).`);
        return;
      }
      setResult(data);
    } catch {
      setError("Could not reach the backend server.");
    } finally {
      if (slowTimerRef.current) clearTimeout(slowTimerRef.current);
      setLoading(false);
      setSlowAi(false);
    }
  }

  function handleSubmit(e) {
    e?.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || loading) return;
    runRequest("/api/chat/ask", { question: trimmed }, trimmed);
  }

  function handleKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  }

  function handleClarify(choice) {
    if (!result?.history_id) return;
    runRequest(
      "/api/chat/clarify",
      { history_id: result.history_id, choice },
      `${lastQuestion} — ${choice}`
    );
  }

  const firstName = (user.name || "there").split(" ")[0];
  const isEmpty = !loading && !error && !result;

  const composer = (
    <div className="askdb-composer-glow mx-auto w-full max-w-2xl">
      <form onSubmit={handleSubmit} className="askdb-composer-card p-4">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 text-[#5b6ef5]" aria-hidden="true">
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z" />
            </svg>
          </span>
          <textarea
            rows={isEmpty ? 3 : 2}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask a business question in plain English..."
            maxLength={1000}
            className="w-full resize-none bg-transparent text-sm text-[#181b25] outline-none placeholder:text-[#9ca3af]"
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {starters.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => setQuestion(s.prompt)}
                className="rounded-lg border border-[#e6e8f2] bg-[#fafafd] px-2.5 py-1 text-[11px] font-medium text-[#4b5563] transition-colors hover:border-[#cfd5f5] hover:bg-[#eef0ff] hover:text-[#3c4fd6]"
              >
                {s.label}
              </button>
            ))}
          </div>

          <button
            type="submit"
            disabled={loading || !question.trim()}
            aria-label="Ask question"
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#5b6ef5] text-white shadow-sm transition-colors hover:bg-[#4a5be0] disabled:opacity-40"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14m-6-6 6 6-6 6" />
            </svg>
          </button>
        </div>
      </form>
    </div>
  );

  if (isEmpty) {
    return (
      <div className="flex min-h-[calc(100vh-11rem)] flex-col items-center justify-center px-2 py-8">
        <div className="askdb-orb mb-6" />
        <h1 className="text-center text-2xl font-semibold tracking-tight text-[#181b25] sm:text-3xl">
          {greeting}, {firstName}
          <span className="mt-1 block">
            How Can I <span className="text-[#5b6ef5]">Assist You Today?</span>
          </span>
        </h1>
        <div className="mt-8 w-full">{composer}</div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-8">
      {composer}

      {lastQuestion && (
        <div className="flex justify-end">
          <div className="max-w-xl rounded-2xl rounded-br-md bg-[#eef0ff] px-4 py-2.5 text-sm text-[#273287]">
            {lastQuestion}
          </div>
        </div>
      )}

      {loading && (
        <div className="rounded-2xl border border-[#e6e8f2] bg-white p-6 text-sm text-[#4b5563] shadow-xs">
          <div className="flex items-center gap-3">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#5b6ef5]" />
            <p className="font-medium">Generating SQL and running certification checks...</p>
          </div>
          {slowAi && (
            <p className="mt-2 text-xs text-amber-700">
              AI is taking a bit longer than usual. Still waiting (up to 60s timeout)...
            </p>
          )}
        </div>
      )}

      {!loading && error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {!loading && result && (
        <section className="space-y-4">
          <div className="rounded-2xl border border-[#e6e8f2] bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <VerdictBadge verdict={result.verdict} />
                {result.retried && (
                  <span className="text-xs text-[#6b7280]">Retried once after schema fix</span>
                )}
              </div>
              {result.type === "result" && result.rows?.length > 0 && (
                <button
                  type="button"
                  onClick={() => downloadCsv(result.columns, result.rows)}
                  className="rounded-lg border border-[#e6e8f2] bg-[#fafafd] px-3 py-1.5 text-xs font-medium text-[#181b25] hover:bg-[#eef0ff] hover:text-[#3c4fd6]"
                >
                  Export CSV
                </button>
              )}
            </div>

            {result.explanation && (
              <p className="mt-3 text-sm leading-relaxed text-[#374151]">
                {result.explanation}
              </p>
            )}

            {result.verdict === "needs_clarification" && result.options?.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {result.options.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => handleClarify(opt)}
                    className="rounded-full border border-amber-300 bg-amber-50 px-3.5 py-1.5 text-xs font-medium text-amber-900 transition-colors hover:bg-amber-100"
                  >
                    {opt}
                  </button>
                ))}
              </div>
            )}

            {result.sql && (
              <div className="mt-4">
                <button
                  type="button"
                  onClick={() => setShowSql((v) => !v)}
                  className="text-xs font-medium text-[#5b6ef5] hover:underline"
                >
                  {showSql ? "Hide SQL" : "Show SQL"}
                </button>
                {showSql && (
                  <pre className="mt-2 overflow-x-auto rounded-xl border border-[#e6e8f2] bg-[#fafafd] p-3 font-mono text-xs text-[#1f2937]">
                    {result.sql}
                  </pre>
                )}
              </div>
            )}

            {result.checks?.length > 0 && (
              <div className="mt-5">
                <h2 className="text-[11px] font-semibold uppercase tracking-wide text-[#9ca3af]">
                  Certification Checks
                </h2>
                <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                  {result.checks.map((chk) => (
                    <li
                      key={chk.name}
                      className={`rounded-xl border px-3 py-2.5 text-xs ${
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
              </div>
            )}
          </div>

          {result.type === "result" && (
            <>
              <ResultChart columns={result.columns} rows={result.rows} />

              <div className="rounded-2xl border border-[#e6e8f2] bg-white p-5 shadow-xs">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="font-semibold text-[#181b25]">
                    Results ({result.row_count} {result.row_count === 1 ? "row" : "rows"})
                  </span>
                  {result.truncated && (
                    <span className="text-xs text-amber-700">
                      Showing first 200 rows (truncated).
                    </span>
                  )}
                </div>

                {result.rows?.length === 0 ? (
                  <p className="text-sm text-[#6b7280]">Query returned 0 rows.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-[#e8eaf2] text-xs text-[#6b7280]">
                          {result.columns.map((col) => (
                            <th key={col} className="whitespace-nowrap px-3 py-2 font-medium">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {result.rows.map((row, idx) => (
                          <tr
                            key={idx}
                            className="border-b border-[#f3f4f8] last:border-0 hover:bg-[#fafafd]"
                          >
                            {result.columns.map((col) => (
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
        </section>
      )}
    </div>
  );
}

export default function ChatPage() {
  const [resetKey, setResetKey] = useState(0);
  return (
    <RoleShell
      allowedRoles={ALL_ROLES}
      fullBleed
      onNewChat={() => setResetKey((k) => k + 1)}
    >
      {(user) => <ChatWorkspace user={user} resetKey={resetKey} />}
    </RoleShell>
  );
}
