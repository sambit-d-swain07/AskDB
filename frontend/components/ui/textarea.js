import { forwardRef } from "react";

const Textarea = forwardRef(function Textarea({ className = "", ...props }, ref) {
  return (
    <textarea
      ref={ref}
      className={`flex min-h-[60px] w-full rounded-md border border-neutral-800 bg-transparent px-3 py-2 text-sm placeholder:text-neutral-500 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
      {...props}
    />
  );
});

export { Textarea };
