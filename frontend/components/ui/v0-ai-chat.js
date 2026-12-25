"use client";

import { useCallback, useEffect, useRef } from "react";
import { ArrowUpIcon, PlusIcon, ShieldCheck } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";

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
        Math.min(textarea.scrollHeight, maxHeight ?? Number.POSITIVE_INFINITY)
      );
      textarea.style.height = `${newHeight}px`;
    },
    [minHeight, maxHeight]
  );

  useEffect(() => {
    const textarea = textareaRef.current;
    if (textarea) {
      textarea.style.height = `${minHeight}px`;
    }
  }, [minHeight]);

  useEffect(() => {
    const handleResize = () => adjustHeight();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [adjustHeight]);

  return { textareaRef, adjustHeight };
}

export function AskDBChatComposer({
  value,
  onChange,
  onSubmit,
  onNewChat,
  loading = false,
  actions = [],
  placeholder = "Ask a business question in plain English...",
}) {
  const { textareaRef, adjustHeight } = useAutoResizeTextarea({
    minHeight: 60,
    maxHeight: 200,
  });

  const hasText = value.trim().length > 0;

  function triggerSubmit() {
    if (!hasText || loading) return;
    onSubmit();
    adjustHeight(true);
  }

  function handleKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      triggerSubmit();
    }
  }

  function handleActionClick(prompt) {
    onChange(prompt);
    requestAnimationFrame(() => {
      adjustHeight();
      textareaRef.current?.focus();
    });
  }

  return (
    <div className="mx-auto w-full max-w-3xl">
      <div className="relative rounded-xl border border-neutral-800 bg-neutral-900 shadow-[0_14px_38px_-14px_rgba(0,0,0,0.28)]">
        <div className="overflow-y-auto">
          <Textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => {
              onChange(e.target.value);
              adjustHeight();
            }}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            maxLength={1000}
            className="min-h-[60px] w-full resize-none border-none bg-transparent px-4 py-3 text-sm text-white placeholder:text-sm placeholder:text-neutral-500 focus:outline-none focus-visible:ring-0 focus-visible:ring-offset-0"
            style={{ overflow: "hidden" }}
          />
        </div>

        <div className="flex items-center justify-between gap-2 p-3">
          <div className="flex items-center gap-1.5 px-1 text-[11px] text-neutral-400">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            <span>Certified read-only SQL</span>
          </div>

          <div className="flex items-center gap-2">
            {onNewChat && (
              <button
                type="button"
                onClick={onNewChat}
                className="flex items-center gap-1 rounded-lg border border-dashed border-zinc-700 px-2 py-1 text-xs text-zinc-400 transition-colors hover:border-zinc-600 hover:bg-zinc-800 hover:text-zinc-200"
              >
                <PlusIcon className="h-3.5 w-3.5" />
                <span>New Chat</span>
              </button>
            )}
            <button
              type="button"
              onClick={triggerSubmit}
              disabled={!hasText || loading}
              className={`flex items-center justify-center rounded-lg border px-2 py-1.5 text-sm transition-colors disabled:opacity-40 ${
                hasText && !loading
                  ? "border-white bg-white text-black hover:bg-neutral-200"
                  : "border-zinc-700 text-zinc-400 hover:border-zinc-600 hover:bg-zinc-800"
              }`}
            >
              <ArrowUpIcon
                className={`h-4 w-4 ${hasText && !loading ? "text-black" : "text-zinc-400"}`}
              />
              <span className="sr-only">Send</span>
            </button>
          </div>
        </div>
      </div>

      {actions.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
          {actions.map((action) => (
            <ActionButton
              key={action.label}
              icon={action.icon}
              label={action.label}
              onClick={() => handleActionClick(action.prompt)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function ActionButton({ icon, label, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-2 rounded-full border border-neutral-800 bg-neutral-900 px-4 py-2 text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-white"
    >
      {icon}
      <span className="text-xs">{label}</span>
    </button>
  );
}
