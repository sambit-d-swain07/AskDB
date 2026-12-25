"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function Home() {
  const router = useRouter();

  useEffect(() => {
    fetch("/api/auth/me", { credentials: "include" })
      .then((res) => {
        if (!res.ok) {
          router.replace("/login");
          return;
        }
        router.replace("/chat");
      })
      .catch(() => {
        router.replace("/login");
      });
  }, [router]);

  return (
    <main className="flex h-screen items-center justify-center bg-[#050505] font-mono text-xs uppercase tracking-widest text-white/50">
      Redirecting...
    </main>
  );
}
