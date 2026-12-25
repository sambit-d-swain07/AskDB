"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export function roleHome(role) {
  if (role === "admin") return "/dashboard/admin";
  if (role === "manager") return "/dashboard/manager";
  return "/dashboard/employee";
}

export default function RoleShell({ allowedRoles, title, children }) {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { credentials: "include" })
      .then(async (res) => {
        if (res.status === 401) {
          router.replace("/login");
          return null;
        }
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        return res.json();
      })
      .then((data) => {
        if (!active || !data) return;
        if (allowedRoles && !allowedRoles.includes(data.role)) {
          router.replace(roleHome(data.role));
          return;
        }
        setUser(data);
        setLoading(false);
      })
      .catch(() => {
        if (active) router.replace("/login");
      });

    return () => {
      active = false;
    };
  }, [allowedRoles, router]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    router.replace("/login");
  }

  if (loading || !user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-50 text-sm text-zinc-500 dark:bg-zinc-950 dark:text-zinc-400">
        Checking session...
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <header className="border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-4 sm:gap-6">
            <Link href={roleHome(user.role)} className="text-lg font-semibold tracking-tight">
              AskDB
            </Link>
            <nav className="flex flex-wrap items-center gap-3 text-sm text-zinc-600 dark:text-zinc-400 sm:gap-4">
              <Link href={roleHome(user.role)} className="hover:text-zinc-900 dark:hover:text-zinc-100">
                Dashboard
              </Link>
              <Link href="/chat" className="hover:text-zinc-900 dark:hover:text-zinc-100">
                Ask
              </Link>
              <Link href="/history" className="hover:text-zinc-900 dark:hover:text-zinc-100">
                History
              </Link>
              {user.role === "admin" && (
                <>
                  <Link href="/admin/users" className="hover:text-zinc-900 dark:hover:text-zinc-100">
                    Users
                  </Link>
                  <Link href="/admin/terms" className="hover:text-zinc-900 dark:hover:text-zinc-100">
                    Terms
                  </Link>
                </>
              )}
            </nav>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-zinc-600 dark:text-zinc-400 md:inline">
              {user.name}
            </span>
            <span className="rounded-full border border-zinc-300 px-2.5 py-0.5 text-xs font-medium uppercase tracking-wide dark:border-zinc-700">
              {user.role}
            </span>
            <button
              onClick={handleLogout}
              className="rounded-md border border-zinc-300 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {title && <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>}
        <div className="mt-6">{typeof children === "function" ? children(user) : children}</div>
      </main>
    </div>
  );
}
