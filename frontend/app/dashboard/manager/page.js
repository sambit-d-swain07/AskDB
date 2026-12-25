"use client";

import Link from "next/link";
import RoleShell from "@/components/RoleShell";

const MANAGER_ROLES = ["manager"];

export default function ManagerDashboardPage() {
  return (
    <RoleShell allowedRoles={MANAGER_ROLES} title="Manager Dashboard">
      {(user) => (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="text-base font-medium">Welcome, {user.name}</h2>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
              You have manager access to all business views (catalog, stock, sales,
              monthly revenue, customer sales, and business terms).
            </p>
            <Link
              href="/chat"
              className="mt-4 inline-block rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
            >
              Ask a Question
            </Link>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="text-base font-medium">Query History</h2>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
              Review your previous questions, verdicts, generated SQL, and checks.
            </p>
            <Link
              href="/history"
              className="mt-4 inline-block rounded-md border border-zinc-300 px-3 py-1.5 text-sm font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
            >
              View History
            </Link>
          </div>
        </div>
      )}
    </RoleShell>
  );
}
