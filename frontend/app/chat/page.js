"use client";

import { useEffect, useRef, useState } from "react";
import { downloadCsv } from "@/components/csv";
import ResultChart from "@/components/ResultChart";
import RoleShell from "@/components/RoleShell";

const ALL_ROLES = ["admin", "manager", "employee"];

function VerdictBadge({ verdict }) {
  const styles = {
    certified:
      "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
    needs_clarification:
      "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
    rejected:
      "border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300",
  };
  return (
    <span
      className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium uppercase tracking-wide ${
        styles[verdict] || "border-zinc-300 bg-zinc-100 text-zinc-700"
      }`}
    >
      {verdict?.replaceAll("_", " ")}
    </span>
  );
}

function formatCell(val) {
  if (val === null || val === undefined) return "—";
  if (typeof val === "boolean") return val ? "true" : "false";
  return String(val);
}

function ChatWorkspace({ user }) {
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [slowAi, setSlowAi] = useState(false);
  const [showSql, setShowSql] = useState(true);
  const slowTimerRef = useRef(null);

  const starters =
    user.role === "employee"
      ? [
          "Show all products",
          "Which products are low in stock?",
          "Count products by category",
        ]
      : [
          "Show all products",
          "Monthly revenue trend",
          "Top 10 customers by total revenue",
          "Show the best products",
        ];

  useEffect(() => {
    return () => {
      if (slowTimerRef.current) clearTimeout(slowTimerRef.current);
    };
  }, []);

  async function runRequest(url, body) {
    setError(null);
    setLoading(true);
    setSlowAi(false);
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
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed) return;
    runRequest("/api/chat/ask", { question: trimmed });
  }

  function handleClarify(choice) {
    if (!result?.history_id) return;
    runRequest("/api/chat/clarify", {
      history_id: result.history_id,
      choice,
    });
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
        <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask a business question in plain English..."
            maxLength={1000}
            className="flex-1 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:focus:border-zinc-300"
          />
          <button
            type="submit"
            disabled={loading || !question.trim()}
            className="rounded-md bg-zinc-900 px-5 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            {loading ? "Running..." : "Ask"}
          </button>
        </form>

        <div className="mt-3 flex flex-wrap gap-2">
          {starters.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setQuestion(s)}
              className="rounded-full border border-zinc-200 px-3 py-1 text-xs text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              {s}
            </button>
          ))}
        </div>
      </section>

      {loading && (
        <div className="rounded-xl border border-zinc-200 bg-white p-6 text-sm text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
          <p className="font-medium">Generating SQL and running certification checks...</p>
          {slowAi && (
            <p className="mt-2 text-amber-700 dark:text-amber-400">
              AI is taking a bit longer than usual. Still waiting (up to 60s timeout)...
            </p>
          )}
        </div>
      )}

      {!loading && error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
          {error}
        </div>
      )}

      {!loading && !error && !result && (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white/50 p-10 text-center text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/40 dark:text-zinc-400">
          Ask a question above to generate, certify, and execute a read-only PostgreSQL query.
        </div>
      )}

      {!loading && result && (
        <section className="space-y-4">
          <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <VerdictBadge verdict={result.verdict} />
                {result.retried && (
                  <span className="text-xs text-zinc-500">Retried once after schema fix</span>
                )}
              </div>
              {result.type === "result" && result.rows?.length > 0 && (
                <button
                  type="button"
                  onClick={() => downloadCsv(result.columns, result.rows)}
                  className="rounded-md border border-zinc-300 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                >
                  Export CSV
                </button>
              )}
            </div>

            {result.explanation && (
              <p className="mt-3 text-sm text-zinc-700 dark:text-zinc-300">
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
                    className="rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-sm font-medium text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200 dark:hover:bg-amber-900/60"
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
                  className="text-xs font-medium text-zinc-500 underline hover:text-zinc-800 dark:hover:text-zinc-200"
                >
                  {showSql ? "Hide SQL" : "Show SQL"}
                </button>
                {showSql && (
                  <pre className="mt-2 overflow-x-auto rounded-lg border border-zinc-200 bg-zinc-50 p-3 font-mono text-xs text-zinc-800 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200">
                    {result.sql}
                  </pre>
                )}
              </div>
            )}

            {result.checks?.length > 0 && (
              <div className="mt-5">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  Certification Checks
                </h2>
                <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                  {result.checks.map((chk) => (
                    <li
                      key={chk.name}
                      className={`rounded-lg border px-3 py-2 text-xs ${
                        chk.passed
                          ? "border-emerald-200 bg-emerald-50/50 dark:border-emerald-900/60 dark:bg-emerald-950/30"
                          : "border-red-200 bg-red-50/60 dark:border-red-900/60 dark:bg-red-950/30"
                      }`}
                    >
                      <div className="flex items-center justify-between font-medium">
                        <span className="capitalize">{chk.name.replaceAll("_", " ")}</span>
                        <span className={chk.passed ? "text-emerald-700 dark:text-emerald-400" : "text-red-700 dark:text-red-400"}>
                          {chk.passed ? "PASS" : "FAIL"}
                        </span>
                      </div>
                      <p className="mt-1 text-zinc-600 dark:text-zinc-400">{chk.reason}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {result.type === "result" && (
            <>
              <ResultChart columns={result.columns} rows={result.rows} />

              <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="font-medium">
                    Results ({result.row_count} {result.row_count === 1 ? "row" : "rows"})
                  </span>
                  {result.truncated && (
                    <span className="text-xs text-amber-700 dark:text-amber-400">
                      Showing first 200 rows (truncated).
                    </span>
                  )}
                </div>

                {result.rows?.length === 0 ? (
                  <p className="text-sm text-zinc-500">Query returned 0 rows.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800">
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
                            className="border-b border-zinc-100 last:border-0 dark:border-zinc-800/60"
                          >
                            {result.columns.map((col) => (
                              <td key={col} className="whitespace-nowrap px-3 py-2">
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
  return (
    <RoleShell allowedRoles={ALL_ROLES} title="Ask Your Database">
      {(user) => <ChatWorkspace user={user} />}
    </RoleShell>
  );
}
