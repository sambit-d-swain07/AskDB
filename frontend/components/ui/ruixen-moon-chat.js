"use client";

import { useCallback, useEffect, useRef } from "react";
import { ArrowUpIcon, Loader2Icon, PlusIcon, ShieldCheck } from "lucide-react";

export const MOON_BG_URL =
  "https://cdn.21st.dev/assets/mirror/c3/c333918af688a4a8a3d004652e6c0ee219457a9d84d380eeb31f513d4b59a09f.png";

function useAutoResizeTextarea({ minHeight, maxHeight }) {
  const textareaRef = useRef(null);

  const adjustHeight = useCallback(
    (reset = false) => {
      const textarea = textareaRef.current;
      if (!textarea) return;

      if (reset) {
        textarea.style.height = `${minHeight}px`;
        return;
      }

      textarea.style.height = `${minHeight}px`;
      const newHeight = Math.max(
        minHeight,
        Math.min(textarea.scrollHeight, maxHeight ?? Infinity)
      );
      textarea.style.height = `${newHeight}px`;
    },
    [minHeight, maxHeight]
  );

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = `${minHeight}px`;
    }
  }, [minHeight]);

  return { textareaRef, adjustHeight };
}

/**
 * Normal multi-line frosted-glass Ruixen Moon text box aligned to the
 * ChatGPT 760px reading column.
 */
export function RuixenMoonComposer({
  value,
  onChange,
  onSubmit,
  onNewChat,
  loading = false,
  actions = [],
  compact = false,
  placeholder = "Type your business question...",
}) {
  const { textareaRef, adjustHeight } = useAutoResizeTextarea({
    minHeight: compact ? 44 : 48,
    maxHeight: 150,
  });

  const hasText = value.trim().length > 0;

  function triggerSubmit() {
    if (!hasText || loading) return;
    onSubmit();
    adjustHeight(true);
  }

  function handleKeyDown(e) {
    if (e.nativeEvent?.isComposing) return;
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      triggerSubmit();
    }
  }

  function handleQuickAction(prompt) {
    onChange(prompt);
    requestAnimationFrame(() => {
      adjustHeight();
      textareaRef.current?.focus();
    });
  }

  return (
    <div className="mx-auto w-full max-w-[760px]">
      <div className="relative rounded-xl border border-neutral-700/80 bg-black/60 shadow-[0_12px_40px_-14px_rgba(0,0,0,0.75)] backdrop-blur-md transition-colors focus-within:border-neutral-500">
        <textarea
          ref={textareaRef}
          value={value}
          disabled={loading}
          maxLength={1000}
          onChange={(e) => {
            onChange(e.target.value);
            adjustHeight();
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="askdb-scroll min-h-[48px] w-full resize-none border-none bg-transparent px-3.5 py-3 text-base text-white placeholder:text-neutral-400 focus:outline-none disabled:opacity-60 sm:px-4 sm:text-sm"
          style={{ overflowY: "auto" }}
        />

        <div className="flex items-center justify-between gap-2 px-3 pb-3 pt-1">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700/70 bg-black/40 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-neutral-300">
            <ShieldCheck className="h-3.5 w-3.5 text-neutral-200" />
            <span>Certified SQL</span>
          </span>

          <div className="flex items-center gap-2">
            {onNewChat && (
              <button
                type="button"
                onClick={onNewChat}
                className="inline-flex items-center gap-1 rounded-lg border border-neutral-700/80 bg-black/40 px-2.5 py-1.5 text-xs text-neutral-300 transition-colors hover:bg-neutral-800/80 hover:text-white"
              >
                <PlusIcon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">New</span>
              </button>
            )}

            <button
              type="button"
              onClick={triggerSubmit}
              disabled={!hasText || loading}
              className={`flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg px-3 py-2 transition-colors sm:min-h-0 sm:min-w-0 ${
                hasText && !loading
                  ? "bg-white text-black hover:bg-neutral-200"
                  : "cursor-not-allowed bg-neutral-700/80 text-neutral-400"
              }`}
            >
              {loading ? (
                <Loader2Icon className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowUpIcon className="h-4 w-4" />
              )}
              <span className="sr-only">Send</span>
            </button>
          </div>
        </div>
      </div>

      {!compact && actions.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              onClick={() => handleQuickAction(action.prompt)}
              className="flex items-center gap-1.5 rounded-full border border-neutral-700/80 bg-black/50 px-3.5 py-1.5 text-xs text-neutral-300 backdrop-blur-sm transition-all duration-150 hover:-translate-y-0.5 hover:border-neutral-500 hover:bg-neutral-800/80 hover:text-white active:translate-y-0 active:scale-[0.97]"
            >
              {action.icon}
              <span>{action.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
