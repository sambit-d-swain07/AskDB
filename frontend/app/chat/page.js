"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  BarChart3,
  Boxes,
  Check,
  Copy,
  Package,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";
import { downloadCsv } from "@/components/csv";
import ResultChart from "@/components/ResultChart";
import RoleShell from "@/components/RoleShell";
import { ShimmerText } from "@/components/ui/prompt-input";
import { MOON_BG_URL, RuixenMoonComposer } from "@/components/ui/ruixen-moon-chat";

const ALL_ROLES = ["admin", "manager", "employee"];

function VerdictBadge({ verdict }) {
  const styles = {
    certified: "border-emerald-400/35 bg-emerald-500/15 text-emerald-200",
    needs_clarification: "border-amber-400/35 bg-amber-500/15 text-amber-200",
    rejected: "border-red-400/35 bg-red-500/15 text-red-200",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider backdrop-blur-sm ${
        styles[verdict] || "border-white/20 bg-black/40 text-white/80"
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
  const [copied, setCopied] = useState(false);

  async function handleCopySql(sql) {
    try {
      await navigator.clipboard.writeText(sql);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard API may be unavailable in some contexts
    }
  }

  if (turn.loading) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="space-y-1.5 rounded-xl border border-neutral-700/60 bg-black/50 px-4 py-3 backdrop-blur-md"
      >
        <ShimmerText>Thinking</ShimmerText>
        {turn.slowAi && (
          <p className="font-mono text-[11px] text-amber-200/90">
            AI is taking longer than usual. Still waiting (up to 60s timeout)...
          </p>
        )}
      </motion.div>
    );
  }

  if (turn.error) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22 }}
        className="rounded-xl border border-red-400/35 bg-red-950/60 px-4 py-3 text-sm text-red-100 backdrop-blur-md"
      >
        {turn.error}
      </motion.div>
    );
  }

  const res = turn.result;
  if (!res) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-3 rounded-2xl border border-neutral-700/70 bg-black/55 p-3.5 backdrop-blur-md sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <VerdictBadge verdict={res.verdict} />
          {res.assumption && (
            <span className="rounded-full border border-indigo-400/35 bg-indigo-500/15 px-2.5 py-0.5 font-mono text-[10px] text-indigo-200">
              Assumed default
            </span>
          )}
          {res.retried && (
            <span className="font-mono text-[10px] uppercase text-neutral-300">
              Retried once after schema fix
            </span>
          )}
        </div>
        {res.type === "result" && res.rows?.length > 0 && (
          <button
            type="button"
            onClick={() => downloadCsv(res.columns, res.rows)}
            className="rounded-full border border-neutral-600 bg-black/40 px-3 py-1 font-mono text-[10px] uppercase tracking-wider text-neutral-200 transition-colors hover:bg-neutral-800 hover:text-white"
          >
            Export CSV
          </button>
        )}
      </div>

      {res.explanation && (
        <p className="text-[15px] leading-relaxed text-neutral-100">{res.explanation}</p>
      )}

      {res.verdict === "needs_clarification" && res.options?.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1">
          {res.options.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => onClarify(res.history_id, turn.question, opt)}
              className="rounded-full border border-neutral-500/80 bg-black/50 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white hover:text-black"
            >
              {opt}
            </button>
          ))}
        </div>
      )}

      {res.type === "result" && (
        <>
          <ResultChart columns={res.columns} rows={res.rows} />

          <div className="rounded-xl border border-neutral-700/70 bg-black/50 p-4">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-300">
              <span className="font-semibold text-white">
                Results ({res.row_count} {res.row_count === 1 ? "row" : "rows"})
              </span>
              {res.truncated && (
                <span className="font-mono text-[10px] text-amber-200">
                  Showing first 200 rows (truncated).
                </span>
              )}
            </div>

            {res.rows?.length === 0 ? (
              <p className="text-sm text-neutral-300">Query returned 0 rows.</p>
            ) : (
              <div className="askdb-scroll overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-neutral-700/80 font-mono text-[11px] uppercase tracking-wider text-neutral-400">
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
                        className="border-b border-neutral-800/70 last:border-0 hover:bg-white/5"
                      >
                        {res.columns.map((col) => (
                          <td key={col} className="whitespace-nowrap px-3 py-2 text-neutral-100">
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
            className="font-mono text-[11px] uppercase tracking-wider text-neutral-300 transition-colors hover:text-white active:scale-[0.98]"
          >
            {showSql ? "Hide SQL & checks" : "Show SQL & checks"}
          </button>

          <AnimatePresence initial={false}>
            {showSql && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="overflow-hidden"
              >
                <div className="mt-2 space-y-3">
                  {res.sql && (
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => handleCopySql(res.sql)}
                        className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-md border border-neutral-700/80 bg-black/75 px-2 py-1 font-mono text-[10px] text-neutral-300 transition-colors hover:border-neutral-500 hover:text-white"
                      >
                        {copied ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-400" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                      <pre className="askdb-scroll overflow-x-auto rounded-xl border border-neutral-700/80 bg-black/60 p-3 pr-20 font-mono text-xs text-neutral-100">
                        {res.sql}
                      </pre>
                    </div>
                  )}

                  {res.checks?.length > 0 && (
                    <ul className="grid gap-2 sm:grid-cols-2">
                      {res.checks.map((chk) => (
                        <li
                          key={chk.name}
                          className={`rounded-xl border px-3 py-2 text-xs ${
                            chk.passed
                              ? "border-emerald-400/25 bg-emerald-950/35"
                              : "border-red-400/35 bg-red-950/45"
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
                          <p className="mt-1 text-neutral-300">{chk.reason}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </motion.div>
  );
}

function ChatWorkspace({ user, resetKey, onReset }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const sessionParam = searchParams.get("session");
  const historyParam = searchParams.get("history");
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState([]);
  const [sessionId, setSessionId] = useState(null);
  const bottomRef = useRef(null);
  const nextIdRef = useRef(1);
  const loadedSessionRef = useRef(null);
  const loadedHistoryRef = useRef(null);

  useEffect(() => {
    if (resetKey > 0) {
      loadedSessionRef.current = null;
      loadedHistoryRef.current = null;
      setSessionId(null);
      setQuestion("");
      setTurns([]);
      if (sessionParam || historyParam) router.replace("/chat");
    }
  }, [resetKey, sessionParam, historyParam, router]);

  // Load a full grouped conversation session directly into /chat when ?session=<id> is clicked
  useEffect(() => {
    if (!sessionParam || loadedSessionRef.current === sessionParam) return;
    loadedSessionRef.current = sessionParam;
    loadedHistoryRef.current = null;
    const id = nextIdRef.current++;
    setTurns([
      { id, question: "Loading conversation...", loading: true, slowAi: false, result: null, error: null },
    ]);

    fetch(`/api/history/sessions/${encodeURIComponent(sessionParam)}/open`, {
      method: "POST",
      credentials: "include",
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.detail || `HTTP ${res.status}`);
        }
        return data;
      })
      .then((data) => {
        setSessionId(data.session_id || sessionParam);
        const loadedTurns = (data.turns || []).map((t) => ({
          id: nextIdRef.current++,
          question: t.question || "Saved query",
          loading: false,
          slowAi: false,
          result: t,
          error: null,
        }));
        setTurns(loadedTurns);
      })
      .catch((err) => {
        setTurns([
          {
            id,
            question: "Saved conversation",
            loading: false,
            slowAi: false,
            result: null,
            error: err.message || "Could not load conversation.",
          },
        ]);
      });
  }, [sessionParam]);

  // Backward compat: load a single saved item when ?history=<id> is clicked
  useEffect(() => {
    if (sessionParam || !historyParam || loadedHistoryRef.current === historyParam) return;
    loadedHistoryRef.current = historyParam;
    const id = nextIdRef.current++;
    setTurns([
      { id, question: "Loading saved query...", loading: true, slowAi: false, result: null, error: null },
    ]);

    fetch(`/api/history/${encodeURIComponent(historyParam)}/rerun`, {
      method: "POST",
      credentials: "include",
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.detail || `HTTP ${res.status}`);
        }
        return data;
      })
      .then((data) => {
        if (data.session_id) setSessionId(data.session_id);
        setTurns([
          {
            id,
            question: data.question || "Saved query",
            loading: false,
            slowAi: false,
            result: data,
            error: null,
          },
        ]);
      })
      .catch((err) => {
        setTurns([
          {
            id,
            question: "Saved query",
            loading: false,
            slowAi: false,
            result: null,
            error: err.message || "Could not load saved query.",
          },
        ]);
      });
  }, [sessionParam, historyParam]);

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
            icon: <Package className="h-4 w-4" />,
          },
          {
            label: "Low stock",
            prompt: "Which products have stock quantity less than 30?",
            icon: <Boxes className="h-4 w-4" />,
          },
          {
            label: "By category",
            prompt: "How many products are in each category?",
            icon: <BarChart3 className="h-4 w-4" />,
          },
        ]
      : [
          {
            label: "Monthly revenue",
            prompt: "Show monthly revenue",
            icon: <TrendingUp className="h-4 w-4" />,
          },
          {
            label: "Top products",
            prompt: "Show the top 5 products by total revenue",
            icon: <BarChart3 className="h-4 w-4" />,
          },
          {
            label: "Best customers",
            prompt: "Show the top 5 customers by total revenue",
            icon: <Users className="h-4 w-4" />,
          },
          {
            label: "All products",
            prompt: "Show all products",
            icon: <Package className="h-4 w-4" />,
          },
          {
            label: "Clarify demo",
            prompt: "Show the best products",
            icon: <Sparkles className="h-4 w-4" />,
          },
        ];

  const isBusy = turns.some((t) => t.loading);
  const lastTurn = turns[turns.length - 1];
  const waitingForClarification =
    !isBusy && lastTurn?.result?.verdict === "needs_clarification";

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
      if (data.session_id) {
        setSessionId(data.session_id);
        loadedSessionRef.current = data.session_id;
      }
      setTurns((prev) =>
        prev.map((t) =>
          t.id === id ? { ...t, loading: false, slowAi: false, result: data } : t
        )
      );
      window.dispatchEvent(new Event("askdb:refresh-history"));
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
    const body = sessionId ? { question: trimmed, session_id: sessionId } : { question: trimmed };
    runTurn("/api/chat/ask", body, trimmed);
  }

  function handleClarify(historyId, origQuestion, choice) {
    if (!historyId || isBusy) return;
    runTurn(
      "/api/chat/clarify",
      { history_id: historyId, choice },
      `${origQuestion} — ${choice}`
    );
  }

  const moonBgStyle = {
    backgroundImage: `linear-gradient(to bottom, rgba(0,0,0,0.28), rgba(0,0,0,0.48)), url('${MOON_BG_URL}')`,
  };

  if (turns.length === 0) {
    return (
      <div
        className="askdb-scroll flex h-full w-full flex-col items-center justify-center overflow-y-auto bg-cover bg-center px-4 pb-16 sm:px-6"
        style={moonBgStyle}
      >
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-[760px] text-center"
        >
          <h1 className="mb-6 text-[24px] font-medium tracking-tight text-white drop-shadow-sm sm:mb-7 sm:text-[32px]">
            What&apos;s on the agenda today?
          </h1>
          <RuixenMoonComposer
            value={question}
            onChange={setQuestion}
            onSubmit={handleSubmit}
            loading={isBusy}
            actions={starters}
          />
        </motion.div>
      </div>
    );
  }

  return (
    <div
      className="flex h-full min-h-0 flex-col overflow-hidden bg-cover bg-center"
      style={moonBgStyle}
    >
      {/* Independently scrolling conversation thread */}
      <div className="askdb-scroll min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        <div className="mx-auto w-full max-w-[760px] space-y-6">
          {turns.map((turn) => (
            <div key={turn.id} className="space-y-4">
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="flex justify-end"
              >
                <p className="max-w-[88%] break-words rounded-3xl border border-white/15 bg-black/60 px-4 py-2.5 text-[14.5px] leading-6 text-white backdrop-blur-md sm:max-w-[80%] sm:px-5 sm:text-[15px]">
                  {turn.question}
                </p>
              </motion.div>
              <TurnAnswer turn={turn} onClarify={handleClarify} />
            </div>
          ))}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Fixed bottom prompt composer aligned to reading column */}
      <div className="shrink-0 bg-gradient-to-t from-black/75 via-black/45 to-transparent px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2.5 backdrop-blur-[2px] sm:px-6 sm:pb-5 sm:pt-3">
        <RuixenMoonComposer
          value={question}
          onChange={setQuestion}
          onSubmit={handleSubmit}
          onNewChat={onReset}
          loading={isBusy}
          placeholder={
            waitingForClarification
              ? "Type your reply or pick an option above..."
              : "Ask a follow-up"
          }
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
      {(user) => (
        <Suspense
          fallback={
            <div className="flex h-full items-center justify-center font-mono text-xs uppercase tracking-widest text-white/50">
              Loading chat...
            </div>
          }
        >
          <ChatWorkspace user={user} resetKey={resetKey} onReset={handleReset} />
        </Suspense>
      )}
    </RoleShell>
  );
}
