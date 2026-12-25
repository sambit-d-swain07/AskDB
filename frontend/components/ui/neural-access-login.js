"use client";

import { useState } from "react";
import { Eye, EyeOff, Loader2, ShieldCheck } from "lucide-react";
import { GradientMesh } from "@/components/ui/gradient-mesh";

export function NeuralAccessLogin({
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
    <div className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-[#050505] px-6 py-12 text-white">
      <GradientMesh background="#050505" loopSeconds={18} />

      <main className="relative z-10 w-full max-w-[360px]">
        <h1 className="mb-7 text-center text-[22px] font-semibold tracking-tight text-white">
          Sign in to AskDB
        </h1>

        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="login-email"
              className="mb-2 block text-sm font-medium text-white"
            >
              Email
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => onEmailChange(e.target.value)}
              placeholder="name@company.com"
              className="h-11 w-full rounded-lg border border-white/15 bg-black/55 px-3.5 text-sm text-white backdrop-blur-md outline-none transition-colors placeholder:text-white/40 focus:border-white/45"
            />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="mb-2 block text-sm font-medium text-white"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => onPasswordChange(e.target.value)}
                placeholder="••••••••••••"
                className="h-11 w-full rounded-lg border border-white/15 bg-black/55 py-2 pr-10 pl-3.5 text-sm text-white backdrop-blur-md outline-none transition-colors placeholder:text-white/40 focus:border-white/45"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-white/45 transition-colors hover:text-white"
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
            <p className="rounded-lg border border-red-400/35 bg-red-950/60 px-3.5 py-2.5 text-xs text-red-200 backdrop-blur-md">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="mt-2 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#ebebeb] text-sm font-medium text-[#09090b] transition-colors hover:bg-white disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Signing in...</span>
              </>
            ) : (
              <span>Sign in</span>
            )}
          </button>
        </form>

        <div className="my-6 flex items-center gap-3">
          <div className="h-px flex-1 bg-white/12" />
          <span className="text-[11px] font-medium uppercase tracking-wider text-white/45">
            Protected
          </span>
          <div className="h-px flex-1 bg-white/12" />
        </div>

        <p className="flex items-center justify-center gap-2 text-center text-xs text-white/55">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#a599ff]" />
          <span>Certified read-only PostgreSQL · Role-based access</span>
        </p>
      </main>
    </div>
  );
}

export default NeuralAccessLogin;
