"use client";

import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { ArrowUpIcon, Loader2Icon, PlusIcon, ShieldCheck } from "lucide-react";

/**
 * Shimmer status label ("Thinking...") matching chatcn's subtle animation.
 */
export function ShimmerText({ active = true, className = "", children }) {
  return (
    <span
      className={`text-sm font-medium ${
        active ? "askdb-shimmer" : "text-[#6b7280]"
      } ${className}`}
    >
      {children}
    </span>
  );
}

/**
 * Clean JavaScript adaptation of chatcn's PromptInput composer styled to match
 * AskDB's light workspace and #5b6ef5 accent.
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
    const minH = compact ? 48 : 68;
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
        className="askdb-prompt-surface flex w-full flex-col rounded-2xl border border-[#e6e8f2] bg-white transition-shadow"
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
          className={`w-full resize-none bg-transparent text-[15px] leading-6 text-[#181b25] outline-none placeholder:text-[#9ca3af] disabled:opacity-60 ${
            compact ? "min-h-[48px] px-4 pt-3 pb-1" : "min-h-[68px] px-4 pt-3.5 pb-1.5"
          }`}
          style={{ overflowY: "auto" }}
        />

        <div className="flex items-center justify-between gap-2 px-3 pb-2.5 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f5f6fa] px-2.5 py-1 text-[11px] font-medium text-[#5b6ef5]">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Certified SQL</span>
            </span>

            {!compact &&
              actions.slice(0, 3).map((a) => (
                <button
                  key={a.label}
                  type="button"
                  onClick={() => handleAction(a.prompt)}
                  className="hidden items-center gap-1 rounded-full border border-[#e6e8f2] bg-[#fafafd] px-2.5 py-1 text-[11px] font-medium text-[#4b5563] transition-colors hover:border-[#cfd5f5] hover:bg-[#eef0ff] hover:text-[#3c4fd6] sm:inline-flex"
                >
                  {a.label}
                </button>
              ))}
          </div>

          <div className="flex items-center gap-1.5">
            {onNewChat && (
              <button
                type="button"
                onClick={onNewChat}
                className="inline-flex h-8 items-center gap-1 rounded-full border border-[#e6e8f2] px-2.5 text-xs font-medium text-[#4b5563] transition-colors hover:bg-[#f5f6fa] hover:text-[#181b25]"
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
                  ? "bg-[#5b6ef5] text-white"
                  : empty
                    ? "bg-[#e9ebf3] text-[#9ca3af]"
                    : "bg-[#5b6ef5] text-white shadow-xs hover:bg-[#4a5be0]"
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
        <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
          {actions.map((a) => (
            <button
              key={a.label}
              type="button"
              onClick={() => handleAction(a.prompt)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#e6e8f2] bg-white px-3.5 py-1.5 text-xs font-medium text-[#4b5563] shadow-2xs transition-colors hover:border-[#cfd5f5] hover:bg-[#eef0ff] hover:text-[#3c4fd6]"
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
