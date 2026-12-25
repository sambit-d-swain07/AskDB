"use client";

import Link from "next/link";
import RoleShell from "@/components/RoleShell";

const ADMIN_ROLES = ["admin"];

export default function AdminDashboardPage() {
  return (
    <RoleShell allowedRoles={ADMIN_ROLES} title="Admin Dashboard">
      {(user) => (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="text-base font-medium">Ask Your Database</h2>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
              Ask business questions in English and review certified SQL results.
            </p>
            <Link
              href="/chat"
              className="mt-4 inline-block rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
            >
              Open Chat
            </Link>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="text-base font-medium">User Management</h2>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
              Signed in as {user.email}. Manage admin, manager, and employee accounts.
            </p>
            <Link
              href="/admin/users"
              className="mt-4 inline-block rounded-md border border-zinc-300 px-3 py-1.5 text-sm font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
            >
              Manage Users
            </Link>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="text-base font-medium">Business Terms & History</h2>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
              Edit SQL metric definitions and audit all users&apos; query history.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link
                href="/admin/terms"
                className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
              >
                Terms
              </Link>
              <Link
                href="/history"
                className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
              >
                History
              </Link>
            </div>
          </div>
        </div>
      )}
    </RoleShell>
  );
}
