"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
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
      className={`inline-block rounded-full border px-2 py-0.5 text-xs font-medium uppercase ${
        styles[verdict] || "border-zinc-300 text-zinc-700"
      }`}
    >
      {verdict?.replaceAll("_", " ")}
    </span>
  );
}

function HistoryList({ user }) {
  const [scope, setScope] = useState("mine");
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const endpoint =
      user.role === "admin" && scope === "all"
        ? "/api/history/admin/all"
        : "/api/history";
    try {
      const res = await fetch(endpoint, { credentials: "include" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.detail || `HTTP ${res.status}`);
      }
      setItems(await res.json());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [scope, user.role]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-4">
      {user.role === "admin" && (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setScope("mine")}
            className={`rounded-md border px-3 py-1.5 text-sm font-medium ${
              scope === "mine"
                ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                : "border-zinc-300 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            }`}
          >
            My History
          </button>
          <button
            type="button"
            onClick={() => setScope("all")}
            className={`rounded-md border px-3 py-1.5 text-sm font-medium ${
              scope === "all"
                ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                : "border-zinc-300 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            }`}
          >
            All Users
          </button>
        </div>
      )}

      {loading && (
        <div className="rounded-xl border border-zinc-200 bg-white p-6 text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900">
          Loading history...
        </div>
      )}

      {!loading && error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
          {error}
        </div>
      )}

      {!loading && !error && items.length === 0 && (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white/50 p-10 text-center text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/40">
          No query history yet.
        </div>
      )}

      {!loading && !error && items.length > 0 && (
        <div className="space-y-3">
          {items.map((item) => (
            <article
              key={item.id}
              className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <VerdictBadge verdict={item.verdict} />
                  {scope === "all" && item.user_email && (
                    <span className="text-xs text-zinc-500">
                      {item.user_email} ({item.user_role})
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <Link
                    href={`/chat?history=${item.id}`}
                    className="text-xs font-medium text-white/70 underline-offset-4 hover:text-white hover:underline"
                  >
                    Open in chat →
                  </Link>
                  <span className="text-xs text-zinc-500">
                    {new Date(item.created_at).toLocaleString()}
                  </span>
                </div>
              </div>

              <p className="mt-2 text-sm font-medium">{item.question}</p>

              {item.sql && (
                <pre className="mt-2 overflow-x-auto rounded-md border border-zinc-200 bg-zinc-50 p-2 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-950">
                  {item.sql}
                </pre>
              )}

              {item.checks?.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {item.checks.map((c) => (
                    <span
                      key={c.id}
                      title={c.reason || ""}
                      className={`rounded border px-2 py-0.5 text-[11px] ${
                        c.passed
                          ? "border-emerald-200 text-emerald-700 dark:border-emerald-900 dark:text-emerald-400"
                          : "border-red-200 text-red-700 dark:border-red-900 dark:text-red-400"
                      }`}
                    >
                      {c.check_name}: {c.passed ? "pass" : "fail"}
                    </span>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export default function HistoryPage() {
  return (
    <RoleShell allowedRoles={ALL_ROLES} title="Query History">
      {(user) => <HistoryList user={user} />}
    </RoleShell>
  );
}
