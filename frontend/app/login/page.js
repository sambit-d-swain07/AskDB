"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ArrowRight,
  Database,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { roleHome } from "@/components/RoleShell";

const FLOATING_PATHS = [
  "M-60 90 C 120 30, 260 190, 460 120 S 700 40, 820 150",
  "M-80 170 C 140 100, 290 270, 500 180 S 720 100, 840 220",
  "M-50 260 C 110 190, 310 340, 520 250 S 710 170, 830 290",
  "M-70 350 C 130 280, 280 420, 490 330 S 690 260, 850 370",
  "M-60 440 C 150 370, 320 510, 540 420 S 730 340, 860 450",
  "M-40 530 C 120 460, 290 590, 510 510 S 720 430, 840 540",
  "M-80 620 C 140 550, 310 680, 530 590 S 710 520, 850 630",
  "M-50 710 C 130 640, 300 770, 520 680 S 700 610, 830 720",
];

function BrandMark() {
  return (
    <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#5b6ef5] text-white shadow-sm">
      <Database className="h-4.5 w-4.5" />
    </span>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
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
        setError(data.detail || "Invalid email or password.");
        return;
      }
      router.replace(roleHome(data.role));
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid min-h-screen w-full bg-white lg:grid-cols-2">
      {/* Decorative left aside (collapses on mobile) */}
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-[#e8eaf2] bg-[#f4f6ff] p-10 lg:flex">
        {/* Animated floating SVG paths */}
        <svg
          aria-hidden="true"
          viewBox="0 0 760 800"
          preserveAspectRatio="xMidYMid slice"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          {FLOATING_PATHS.map((d, i) => (
            <path
              key={i}
              d={d}
              fill="none"
              stroke="#5b6ef5"
              strokeWidth={1.2 + (i % 3) * 0.45}
              strokeOpacity={0.14 + (i % 4) * 0.05}
              className="askdb-path-flow"
              style={{
                animationDuration: `${16 + i * 2.5}s`,
                animationDelay: `${-i * 1.8}s`,
              }}
            />
          ))}
        </svg>

        {/* Soft ambient radial highlights */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full bg-[#5b6ef5]/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 bottom-10 h-80 w-80 rounded-full bg-[#a78bfa]/18 blur-3xl"
        />

        {/* Brand */}
        <div className="relative z-10 flex items-center gap-3">
          <BrandMark />
          <div>
            <p className="text-base font-semibold tracking-tight text-[#181b25]">
              AskDB
            </p>
            <p className="text-xs text-[#6b7280]">Certified AI SQL Assistant</p>
          </div>
        </div>

        {/* Center headline */}
        <div className="relative z-10 max-w-md space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#d9ddfb] bg-white/80 px-3 py-1 text-xs font-medium text-[#4a5be0] backdrop-blur-sm">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Every query verified before execution</span>
          </div>
          <h2 className="text-3xl font-semibold leading-tight tracking-tight text-[#181b25]">
            Ask business questions in plain English. Trust every number that comes back.
          </h2>
          <p className="text-sm leading-relaxed text-[#4b5563]">
            AI-generated SQL is treated as untrusted — checked for safety, schema,
            role permissions, business logic, query cost, and intent before touching
            a read-only PostgreSQL role.
          </p>
        </div>

        {/* Bottom quote & trust badges */}
        <div className="relative z-10 space-y-4">
          <blockquote className="border-l-2 border-[#5b6ef5] pl-4 text-sm italic text-[#374151]">
            &ldquo;No data rows are ever sent to the model. Only your allowed views
            and business definitions leave the database.&rdquo;
          </blockquote>
          <div className="flex flex-wrap gap-2 text-[11px] font-medium text-[#4b5563]">
            <span className="rounded-full border border-[#dde1f7] bg-white/80 px-2.5 py-1">
              6 certification checks
            </span>
            <span className="rounded-full border border-[#dde1f7] bg-white/80 px-2.5 py-1">
              Read-only DB roles
            </span>
            <span className="rounded-full border border-[#dde1f7] bg-white/80 px-2.5 py-1">
              Full query audit log
            </span>
          </div>
        </div>
      </aside>

      {/* Right form pane */}
      <main className="relative flex flex-col items-center justify-center overflow-hidden px-6 py-12 sm:px-10">
        {/* Subtle radial glow behind form block */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-1/2 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#5b6ef5]/10 blur-3xl"
        />

        <div className="relative z-10 w-full max-w-sm">
          {/* Mobile brand header */}
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <BrandMark />
            <span className="text-base font-semibold tracking-tight text-[#181b25]">
              AskDB
            </span>
          </div>

          <div className="mb-7">
            <h1 className="text-2xl font-semibold tracking-tight text-[#181b25]">
              Sign in to <span className="text-[#5b6ef5]">AskDB</span>
            </h1>
            <p className="mt-1.5 text-sm text-[#6b7280]">
              Enter your workspace credentials to continue.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="email"
                className="block text-xs font-medium text-[#374151]"
              >
                Email
              </label>
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="mt-1.5 w-full rounded-xl border border-[#e6e8f2] bg-[#fafafd] px-3.5 py-2.5 text-sm text-[#181b25] outline-none transition-all placeholder:text-[#9ca3af] focus:border-[#5b6ef5] focus:bg-white focus:ring-3 focus:ring-[#5b6ef5]/15"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-xs font-medium text-[#374151]"
              >
                Password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-xl border border-[#e6e8f2] bg-[#fafafd] py-2.5 pr-10 pl-3.5 text-sm text-[#181b25] outline-none transition-all placeholder:text-[#9ca3af] focus:border-[#5b6ef5] focus:bg-white focus:ring-3 focus:ring-[#5b6ef5]/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-[#6b7280] hover:bg-[#eef0f8] hover:text-[#181b25]"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {error && (
              <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#5b6ef5] px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#4a5be0] disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Signing in...</span>
                </>
              ) : (
                <>
                  <span>Sign in</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-7 flex items-center gap-2 rounded-xl border border-[#eceef6] bg-[#fafafd] px-3.5 py-2.5 text-xs text-[#6b7280]">
            <Lock className="h-3.5 w-3.5 shrink-0 text-[#5b6ef5]" />
            <span>
              Protected by HTTP-only JWT sessions and backend role permissions
              (`admin`, `manager`, `employee`).
            </span>
          </div>
        </div>
      </main>
    </div>
  );
}
