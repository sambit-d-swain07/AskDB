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
 * Single-row pill composer matching ChatGPT's exact spacing & alignment
 * with Ruixen Moon frosted-glass styling.
 */
export function RuixenMoonComposer({
  value,
  onChange,
  onSubmit,
  onNewChat,
  loading = false,
  actions = [],
  compact = false,
  placeholder = "Ask AskDB",
}) {
  const { textareaRef, adjustHeight } = useAutoResizeTextarea({
    minHeight: 24,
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
      <div className="flex items-end gap-2 rounded-[28px] border border-white/15 bg-black/55 px-3 py-2.5 shadow-[0_12px_40px_-14px_rgba(0,0,0,0.75)] backdrop-blur-md transition-colors focus-within:border-white/30">
        {onNewChat ? (
          <button
            type="button"
            onClick={onNewChat}
            title="New chat"
            aria-label="New chat"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-white/70 transition-colors hover:bg-white/10 hover:text-white"
          >
            <PlusIcon className="h-5 w-5" />
          </button>
        ) : (
          <span
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-white/60"
            title="Certified read-only SQL"
          >
            <PlusIcon className="h-5 w-5" />
          </span>
        )}

        <textarea
          ref={textareaRef}
          rows={1}
          value={value}
          disabled={loading}
          maxLength={1000}
          onChange={(e) => {
            onChange(e.target.value);
            adjustHeight();
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="askdb-scroll my-1.5 min-h-[24px] flex-1 resize-none border-none bg-transparent text-[15px] leading-6 text-white placeholder:text-white/50 focus:outline-none disabled:opacity-60"
          style={{ overflowY: "auto" }}
        />

        <div className="flex shrink-0 items-center gap-1.5">
          <span className="hidden items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[12px] font-medium text-white/70 sm:inline-flex">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <span>Certified</span>
          </span>

          <button
            type="button"
            onClick={triggerSubmit}
            disabled={!hasText || loading}
            aria-label="Send"
            className={`grid h-9 w-9 shrink-0 place-items-center rounded-full transition-colors ${
              hasText && !loading
                ? "bg-white text-black hover:bg-neutral-200"
                : "cursor-not-allowed bg-white/15 text-white/45"
            }`}
          >
            {loading ? (
              <Loader2Icon className="h-4 w-4 animate-spin" />
            ) : (
              <ArrowUpIcon className="h-4 w-4" strokeWidth={2.2} />
            )}
          </button>
        </div>
      </div>

      {!compact && actions.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              onClick={() => handleQuickAction(action.prompt)}
              className="flex items-center gap-1.5 rounded-full border border-white/15 bg-black/45 px-3.5 py-1.5 text-xs text-white/75 backdrop-blur-sm transition-colors hover:border-white/30 hover:bg-black/70 hover:text-white"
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
