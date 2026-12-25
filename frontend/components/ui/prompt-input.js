"use client";

import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { ArrowUpIcon, Loader2Icon, PlusIcon, ShieldCheck } from "lucide-react";

/**
 * Shimmer status label ("Thinking") styled with Mercury white/silver theme.
 */
export function ShimmerText({ active = true, className = "", children }) {
  return (
    <span
      className={`font-mono text-xs uppercase tracking-widest ${
        active ? "askdb-shimmer" : "text-white/50"
      } ${className}`}
    >
      {children}
    </span>
  );
}

/**
 * Clean JavaScript adaptation of chatcn's PromptInput styled with the
 * Neural Access Login / Mercury color theme (#050505, #0e0e10, #e0e0e0, #fff).
 */
export function PromptInput({
  value,
  onChange,
  onSubmit,
  onNewChat,
  status = "idle",
  placeholder = "Ask a business question in plain English...",
  actions = [],
  compact = false,
}) {
  const textareaRef = useRef(null);
  const isBusy = status === "submitting";
  const empty = value.trim().length === 0;

  const resize = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const minH = compact ? 46 : 68;
    const maxH = 180;
    el.style.height = `${Math.max(minH, Math.min(el.scrollHeight, maxH))}px`;
  }, [compact]);

  useLayoutEffect(() => {
    resize();
  }, [value, resize]);

  useEffect(() => {
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [resize]);

  function handleKeyDown(e) {
    if (e.nativeEvent?.isComposing) return;
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!empty && !isBusy) onSubmit();
    }
  }

  function handleAction(prompt) {
    onChange(prompt);
    requestAnimationFrame(() => {
      resize();
      textareaRef.current?.focus();
    });
  }

  return (
    <div className="mx-auto w-full max-w-3xl">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!empty && !isBusy) onSubmit();
        }}
        className="askdb-prompt-surface flex w-full flex-col rounded-2xl transition-shadow"
      >
        <textarea
          ref={textareaRef}
          rows={1}
          value={value}
          disabled={isBusy}
          maxLength={1000}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          className={`askdb-scroll w-full resize-none bg-transparent text-[15px] leading-6 text-white outline-none placeholder:text-white/35 disabled:opacity-60 ${
            compact ? "min-h-[46px] px-4 pt-3 pb-1" : "min-h-[68px] px-4 pt-3.5 pb-1.5"
          }`}
          style={{ overflowY: "auto" }}
        />

        <div className="flex items-center justify-between gap-2 px-3 pb-2.5 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-[#e0e0e0]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#e0e0e0]" />
              <span>Read-only SQL</span>
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {onNewChat && (
              <button
                type="button"
                onClick={onNewChat}
                className="inline-flex h-8 items-center gap-1 rounded-full border border-dashed border-white/20 px-2.5 text-xs font-medium text-white/60 transition-colors hover:border-white/40 hover:bg-white/10 hover:text-white"
              >
                <PlusIcon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">New</span>
              </button>
            )}

            <button
              type="submit"
              disabled={empty || isBusy}
              aria-label={isBusy ? "Sending" : "Send message"}
              className={`grid h-8 w-8 shrink-0 place-items-center rounded-full transition-all ${
                isBusy
                  ? "bg-white text-[#050505]"
                  : empty
                    ? "bg-white/10 text-white/35"
                    : "bg-white text-[#050505] hover:bg-[#e0e0e0]"
              }`}
            >
              {isBusy ? (
                <Loader2Icon className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowUpIcon className="h-4 w-4" strokeWidth={2.2} />
              )}
            </button>
          </div>
        </div>
      </form>

      {!compact && actions.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {actions.map((a) => (
            <button
              key={a.label}
              type="button"
              onClick={() => handleAction(a.prompt)}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#0e0e10] px-3.5 py-1.5 text-xs font-medium text-white/65 transition-colors hover:border-white/25 hover:bg-[#16161a] hover:text-white"
            >
              {a.icon}
              <span>{a.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
