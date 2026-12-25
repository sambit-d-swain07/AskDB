"use client";

import { useCallback, useEffect, useState } from "react";
import RoleShell from "@/components/RoleShell";

const ADMIN_ROLES = ["admin"];

function TermsManager() {
  const [terms, setTerms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [term, setTerm] = useState("");
  const [meaning, setMeaning] = useState("");
  const [sqlExpression, setSqlExpression] = useState("");
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [saving, setSaving] = useState(false);

  const loadTerms = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/terms", { credentials: "include" });
      if (res.ok) {
        setTerms(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTerms();
  }, [loadTerms]);

  function startEdit(item) {
    setEditing(item.term);
    setTerm(item.term);
    setMeaning(item.meaning);
    setSqlExpression(item.sql_expression);
    setError(null);
    setSuccess(null);
  }

  function resetForm() {
    setEditing(null);
    setTerm("");
    setMeaning("");
    setSqlExpression("");
    setError(null);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      const url = editing
        ? `/api/terms/${encodeURIComponent(editing)}`
        : "/api/terms";
      const method = editing ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          term,
          meaning,
          sql_expression: sqlExpression,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.detail || "Could not save business term.");
        return;
      }
      setSuccess(editing ? `Updated '${data.term}'.` : `Created '${data.term}'.`);
      resetForm();
      await loadTerms();
    } catch {
      setError("Could not reach the server.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <section className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-medium">
            {editing ? `Edit '${editing}'` : "Add Business Term"}
          </h2>
          {editing && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs text-zinc-500 underline"
            >
              Cancel
            </button>
          )}
        </div>
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label htmlFor="term" className="block text-sm font-medium">
              Term
            </label>
            <input
              id="term"
              type="text"
              required
              disabled={Boolean(editing)}
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder="e.g. average_order_value"
              className="mt-1 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950"
            />
          </div>

          <div>
            <label htmlFor="meaning" className="block text-sm font-medium">
              Meaning
            </label>
            <textarea
              id="meaning"
              required
              rows={2}
              value={meaning}
              onChange={(e) => setMeaning(e.target.value)}
              placeholder="Plain-English definition used by AskDB."
              className="mt-1 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
            />
          </div>

          <div>
            <label htmlFor="sql_expression" className="block text-sm font-medium">
              SQL Expression
            </label>
            <input
              id="sql_expression"
              type="text"
              required
              value={sqlExpression}
              onChange={(e) => setSqlExpression(e.target.value)}
              placeholder="e.g. SUM(quantity * unit_price)"
              className="mt-1 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950"
            />
          </div>

          {error && (
            <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
              {error}
            </p>
          )}
          {success && (
            <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
              {success}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            {saving ? "Saving..." : editing ? "Save Changes" : "Add Term"}
          </button>
        </form>
      </section>

      <section className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="text-base font-medium">Defined Terms ({terms.length})</h2>
        {loading ? (
          <p className="mt-4 text-sm text-zinc-500">Loading terms...</p>
        ) : terms.length === 0 ? (
          <p className="mt-4 text-sm text-zinc-500">No business terms defined.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {terms.map((item) => (
              <li
                key={item.term}
                className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-medium">{item.term}</span>
                  <button
                    type="button"
                    onClick={() => startEdit(item)}
                    className="text-xs font-medium text-zinc-600 underline hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                  >
                    Edit
                  </button>
                </div>
                <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                  {item.meaning}
                </p>
                <code className="mt-2 block overflow-x-auto rounded bg-zinc-50 px-2 py-1 font-mono text-xs dark:bg-zinc-950">
                  {item.sql_expression}
                </code>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function AdminTermsPage() {
  return (
    <RoleShell allowedRoles={ADMIN_ROLES} title="Business Terms">
      {() => <TermsManager />}
    </RoleShell>
  );
}
