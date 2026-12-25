"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { roleHome } from "@/components/RoleShell";

export default function Home() {
  const router = useRouter();

  useEffect(() => {
    fetch("/api/auth/me", { credentials: "include" })
      .then(async (res) => {
        if (!res.ok) {
          router.replace("/login");
          return;
        }
        const user = await res.json();
        router.replace(roleHome(user.role));
      })
      .catch(() => {
        router.replace("/login");
      });
  }, [router]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-50 text-sm text-zinc-500 dark:bg-zinc-950 dark:text-zinc-400">
      Redirecting...
    </main>
  );
}
