"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { roleHome } from "@/components/RoleShell";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.detail || "Login failed.");
        return;
      }
      router.replace(roleHome(data.role));
    } catch {
      setError("Could not reach the server.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#f5f6fa] p-6 text-[#181b25]">
      <div className="askdb-orb mb-6" />
      <h1 className="text-center text-2xl font-semibold tracking-tight sm:text-3xl">
        Welcome to <span className="text-[#5b6ef5]">AskDB</span>
      </h1>
      <p className="mt-1.5 text-center text-sm text-[#6b7280]">
        Sign in to ask certified questions against PostgreSQL
      </p>

      <div className="askdb-composer-glow mt-8 w-full max-w-sm">
        <div className="askdb-composer-card p-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="email" className="block text-xs font-medium text-[#4b5563]">
                Email
              </label>
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="mt-1.5 w-full rounded-xl border border-[#e6e8f2] bg-[#fafafd] px-3.5 py-2.5 text-sm outline-none transition-colors focus:border-[#5b6ef5] focus:bg-white"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-medium text-[#4b5563]">
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1.5 w-full rounded-xl border border-[#e6e8f2] bg-[#fafafd] px-3.5 py-2.5 text-sm outline-none transition-colors focus:border-[#5b6ef5] focus:bg-white"
              />
            </div>

            {error && (
              <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-[#5b6ef5] px-4 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#4a5be0] disabled:opacity-50"
            >
              {submitting ? "Signing in..." : "Sign in"}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
