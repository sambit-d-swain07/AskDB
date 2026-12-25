"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import {
  AtSignIcon,
  DatabaseIcon,
  EyeIcon,
  EyeOffIcon,
  Loader2Icon,
  LockIcon,
  ShieldCheckIcon,
} from "lucide-react";

function FloatingPaths({ position }) {
  const paths = Array.from({ length: 36 }, (_, i) => ({
    id: i,
    d: `M-${380 - i * 5 * position} -${189 + i * 6}C-${
      380 - i * 5 * position
    } -${189 + i * 6} -${312 - i * 5 * position} ${216 - i * 6} ${
      152 - i * 5 * position
    } ${343 - i * 6}C${616 - i * 5 * position} ${470 - i * 6} ${
      684 - i * 5 * position
    } ${875 - i * 6} ${684 - i * 5 * position} ${875 - i * 6}`,
    width: 0.5 + i * 0.03,
    duration: 20 + ((i * 7) % 11),
  }));

  return (
    <div className="pointer-events-none absolute inset-0">
      <svg
        className="h-full w-full text-[#5b6ef5]"
        viewBox="0 0 696 316"
        fill="none"
        preserveAspectRatio="xMidYMid slice"
      >
        <title>Background Paths</title>
        {paths.map((path) => (
          <motion.path
            key={path.id}
            d={path.d}
            stroke="currentColor"
            strokeWidth={path.width}
            strokeOpacity={0.08 + path.id * 0.015}
            initial={{ pathLength: 0.3, opacity: 0.6 }}
            animate={{
              pathLength: 1,
              opacity: [0.25, 0.55, 0.25],
              pathOffset: [0, 1, 0],
            }}
            transition={{
              duration: path.duration,
              repeat: Number.POSITIVE_INFINITY,
              ease: "linear",
            }}
          />
        ))}
      </svg>
    </div>
  );
}

export function AuthPage({
  email,
  password,
  onEmailChange,
  onPasswordChange,
  onSubmit,
  error,
  submitting = false,
}) {
  const [showPassword, setShowPassword] = useState(false);

  return (
    <main className="relative min-h-screen w-full bg-white md:h-screen md:overflow-hidden lg:grid lg:grid-cols-2">
      {/* Left decorative FloatingPaths panel */}
      <div className="relative hidden h-full flex-col overflow-hidden border-r border-[#e8eaf2] bg-[#f7f8fd] p-10 lg:flex">
        <div className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-white/95 via-white/25 to-transparent" />

        <div className="relative z-20 flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#5b6ef5] text-white shadow-xs">
            <DatabaseIcon className="h-4 w-4" />
          </span>
          <p className="text-xl font-semibold tracking-tight text-[#181b25]">
            AskDB
          </p>
        </div>

        <div className="relative z-20 mt-auto max-w-md">
          <blockquote className="space-y-3">
            <p className="text-xl leading-relaxed font-medium text-[#181b25]">
              &ldquo;Ask business questions in plain English and get certified,
              read-only answers from PostgreSQL in seconds.&rdquo;
            </p>
            <footer className="font-mono text-xs font-semibold text-[#5b6ef5]">
              ~ 6 Safety Checks · Zero Data Rows Sent to AI
            </footer>
          </blockquote>
        </div>

        <div className="absolute inset-0">
          <FloatingPaths position={1} />
          <FloatingPaths position={-1} />
        </div>
      </div>

      {/* Right form panel */}
      <div className="relative flex min-h-screen flex-col justify-center overflow-hidden p-6 sm:p-10">
        {/* Soft radial glows */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 opacity-70"
        >
          <div className="absolute top-0 right-0 h-[520px] w-[520px] -translate-y-1/3 translate-x-1/4 rounded-full bg-[radial-gradient(circle,rgba(91,110,245,0.12)_0%,rgba(91,110,245,0.03)_50%,transparent_80%)]" />
          <div className="absolute bottom-0 left-0 h-[360px] w-[360px] translate-y-1/3 -translate-x-1/4 rounded-full bg-[radial-gradient(circle,rgba(167,139,250,0.1)_0%,transparent_75%)]" />
        </div>

        <div className="mx-auto w-full max-w-sm space-y-6">
          {/* Mobile brand */}
          <div className="flex items-center gap-2.5 lg:hidden">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#5b6ef5] text-white shadow-xs">
              <DatabaseIcon className="h-4 w-4" />
            </span>
            <p className="text-xl font-semibold tracking-tight text-[#181b25]">
              AskDB
            </p>
          </div>

          <div className="flex flex-col space-y-1.5">
            <h1 className="text-2xl font-bold tracking-tight text-[#181b25]">
              Sign In to <span className="text-[#5b6ef5]">AskDB</span>
            </h1>
            <p className="text-sm text-[#6b7280]">
              Enter your workspace email and password to continue.
            </p>
          </div>

          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="email"
                className="block text-xs font-medium text-[#374151]"
              >
                Email
              </label>
              <div className="relative">
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => onEmailChange(e.target.value)}
                  placeholder="your.email@example.com"
                  className="peer w-full rounded-xl border border-[#e6e8f2] bg-[#fafafd] py-2.5 pr-3.5 pl-9 text-sm text-[#181b25] outline-none transition-all placeholder:text-[#9ca3af] focus:border-[#5b6ef5] focus:bg-white focus:ring-3 focus:ring-[#5b6ef5]/15"
                />
                <span className="pointer-events-none absolute inset-y-0 start-0 flex items-center justify-center ps-3 text-[#9ca3af] peer-focus:text-[#5b6ef5]">
                  <AtSignIcon className="size-4" aria-hidden="true" />
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="password"
                className="block text-xs font-medium text-[#374151]"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => onPasswordChange(e.target.value)}
                  placeholder="Enter your password"
                  className="peer w-full rounded-xl border border-[#e6e8f2] bg-[#fafafd] py-2.5 pr-10 pl-9 text-sm text-[#181b25] outline-none transition-all placeholder:text-[#9ca3af] focus:border-[#5b6ef5] focus:bg-white focus:ring-3 focus:ring-[#5b6ef5]/15"
                />
                <span className="pointer-events-none absolute inset-y-0 start-0 flex items-center justify-center ps-3 text-[#9ca3af] peer-focus:text-[#5b6ef5]">
                  <LockIcon className="size-4" aria-hidden="true" />
                </span>
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute inset-y-0 end-0 flex items-center justify-center pe-3 text-[#9ca3af] hover:text-[#181b25]"
                >
                  {showPassword ? (
                    <EyeOffIcon className="size-4" />
                  ) : (
                    <EyeIcon className="size-4" />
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
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#5b6ef5] px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#4a5be0] disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2Icon className="size-4 animate-spin" />
                  <span>Signing in...</span>
                </>
              ) : (
                <span>Continue With Email</span>
              )}
            </button>
          </form>

          <div className="flex w-full items-center justify-center">
            <div className="h-px w-full bg-[#e8eaf2]" />
            <span className="px-2 text-[11px] font-medium text-[#9ca3af]">
              SECURITY
            </span>
            <div className="h-px w-full bg-[#e8eaf2]" />
          </div>

          <p className="flex items-start gap-2 text-xs leading-relaxed text-[#6b7280]">
            <ShieldCheckIcon className="mt-0.5 size-4 shrink-0 text-[#5b6ef5]" />
            <span>
              Protected by HTTP-only JWT cookies and backend role enforcement
              for admin, manager, and employee accounts.
            </span>
          </p>
        </div>
      </div>
    </main>
  );
}
