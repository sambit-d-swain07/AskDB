"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

export function roleHome(role) {
  if (role === "admin") return "/dashboard/admin";
  if (role === "manager") return "/dashboard/manager";
  return "/dashboard/employee";
}

function BrandMark() {
  return (
    <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#5b6ef5] text-white shadow-sm">
      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 7c0-1.66 3.58-3 8-3s8 1.34 8 3-3.58 3-8 3-8-1.34-8-3Z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3M4 7v10c0 1.66 3.58 3 8 3s8-1.34 8-3V7" />
      </svg>
    </span>
  );
}

function groupHistory(items, nowMs) {
  if (!nowMs) return { Today: items, "7 Days Ago": [], Earlier: [] };
  const oneDay = 24 * 60 * 60 * 1000;
  const sevenDays = 7 * oneDay;
  const groups = { Today: [], "7 Days Ago": [], Earlier: [] };

  for (const item of items) {
    const ts = new Date(item.created_at).getTime();
    const age = nowMs - ts;
    if (age < oneDay) groups.Today.push(item);
    else if (age < sevenDays) groups["7 Days Ago"].push(item);
    else groups.Earlier.push(item);
  }
  return groups;
}

function NavIcon({ name }) {
  const props = {
    className: "h-4 w-4 shrink-0",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "1.8",
  };
  if (name === "home") {
    return (
      <svg {...props}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1v-9.5Z" />
      </svg>
    );
  }
  if (name === "ask") {
    return (
      <svg {...props}>
        <circle cx="12" cy="12" r="9" />
        <path strokeLinecap="round" strokeLinejoin="round" d="m14.5 9.5-2 5-3-1 2-5 3 1Z" />
      </svg>
    );
  }
  if (name === "history") {
    return (
      <svg {...props}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5m4-1v5l3 2" />
      </svg>
    );
  }
  if (name === "users") {
    return (
      <svg {...props}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1m11-11a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm8 11v-1a4 4 0 0 0-3-3.87m-2-10.13a3 3 0 0 1 0 5.8" />
      </svg>
    );
  }
  return (
    <svg {...props}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h10M4 18h14" />
    </svg>
  );
}

export default function RoleShell({
  allowedRoles,
  title,
  onNewChat,
  fullBleed = false,
  children,
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [recent, setRecent] = useState([]);
  const [search, setSearch] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [nowMs, setNowMs] = useState(0);

  useEffect(() => {
    setNowMs(Date.now());
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { credentials: "include" })
      .then(async (res) => {
        if (res.status === 401) {
          router.replace("/login");
          return null;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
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

        fetch("/api/history?limit=15", { credentials: "include" })
          .then((r) => (r.ok ? r.json() : []))
          .then((rows) => {
            if (active && Array.isArray(rows)) setRecent(rows);
          })
          .catch(() => {});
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

  function handleNewChat() {
    setDrawerOpen(false);
    if (onNewChat) onNewChat();
    else router.push("/chat");
  }

  const filteredRecent = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? recent.filter((item) => item.question.toLowerCase().includes(q))
      : recent;
    return groupHistory(list.slice(0, 12), nowMs);
  }, [recent, search, nowMs]);

  if (loading || !user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f5f6fa] text-sm text-[#6b7280]">
        Checking session...
      </main>
    );
  }

  const initials = (user.name || user.email || "U")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const navItems = [
    { href: roleHome(user.role), label: "Home", icon: "home" },
    { href: "/chat", label: "Explore", icon: "ask" },
    { href: "/history", label: "History", icon: "history" },
    ...(user.role === "admin"
      ? [
          { href: "/admin/users", label: "Users", icon: "users" },
          { href: "/admin/terms", label: "Terms", icon: "terms" },
        ]
      : []),
  ];

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#fafafd] px-3.5 py-4">
      <div className="flex items-center justify-between px-1.5">
        <Link
          href={roleHome(user.role)}
          className="flex items-center gap-2.5 text-[15px] font-semibold tracking-tight text-[#181b25]"
        >
          <BrandMark />
          <span>AskDB</span>
        </Link>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="rounded-md p-1 text-[#6b7280] hover:bg-[#eef0f8] lg:hidden"
          aria-label="Close menu"
        >
          ✕
        </button>
      </div>

      <div className="mt-4 px-0.5">
        <div className="flex items-center gap-2 rounded-xl border border-[#e6e8f2] bg-white px-3 py-2 text-xs text-[#6b7280] shadow-xs">
          <svg className="h-3.5 w-3.5 shrink-0 text-[#9ca3af]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="7" />
            <path strokeLinecap="round" d="m20 20-3.5-3.5" />
          </svg>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search"
            className="w-full bg-transparent text-xs text-[#181b25] outline-none placeholder:text-[#9ca3af]"
          />
          <span className="rounded bg-[#f0f2ff] px-1.5 py-0.5 text-[10px] font-medium text-[#5b6ef5]">
            ⌘K
          </span>
        </div>
      </div>

      <nav className="mt-4 space-y-0.5">
        {navItems.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setDrawerOpen(false)}
              className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium transition-colors ${
                active
                  ? "bg-[#eef0ff] text-[#3c4fd6]"
                  : "text-[#4b5563] hover:bg-[#f1f2f8] hover:text-[#181b25]"
              }`}
            >
              <NavIcon name={item.icon} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="mt-5 flex-1 overflow-y-auto px-1">
        {Object.entries(filteredRecent).map(([group, rows]) =>
          rows.length === 0 ? null : (
            <div key={group} className="mb-4">
              <p className="px-2 text-[11px] font-medium text-[#9ca3af]">{group}</p>
              <ul className="mt-1.5 space-y-0.5">
                {rows.map((row) => (
                  <li key={row.id}>
                    <Link
                      href="/history"
                      onClick={() => setDrawerOpen(false)}
                      className="block truncate rounded-lg px-2 py-1.5 text-xs text-[#4b5563] transition-colors hover:bg-[#f1f2f8] hover:text-[#181b25]"
                      title={row.question}
                    >
                      {row.question}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )
        )}
      </div>

      <div className="mt-3 rounded-2xl border border-[#e6e8f2] bg-white p-2.5 shadow-xs">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#eef0ff] text-xs font-semibold text-[#5b6ef5]">
            {initials}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-[#181b25]">{user.name}</p>
            <p className="truncate text-[11px] text-[#6b7280]">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="Logout"
            className="rounded-lg border border-[#e6e8f2] px-2 py-1 text-[11px] font-medium text-[#4b5563] hover:bg-[#f5f6fa] hover:text-[#181b25]"
          >
            Out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f5f6fa] p-0 sm:p-2.5 lg:p-3">
      <div className="mx-auto flex min-h-screen max-w-[1440px] overflow-hidden bg-white sm:min-h-[calc(100vh-1.5rem)] sm:rounded-[22px] sm:border sm:border-[#e6e8f2] sm:shadow-[0_12px_40px_-20px_rgba(24,27,37,0.12)]">
        {/* Desktop Sidebar */}
        <aside className="hidden w-64 shrink-0 border-r border-[#e8eaf2] lg:block">
          {sidebarContent}
        </aside>

        {/* Mobile Drawer */}
        {drawerOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-black/20 backdrop-blur-[1px]"
              onClick={() => setDrawerOpen(false)}
            />
            <aside className="relative z-10 h-full w-64 border-r border-[#e8eaf2] bg-[#fafafd] shadow-xl">
              {sidebarContent}
            </aside>
          </div>
        )}

        {/* Main Workspace */}
        <div className="flex min-w-0 flex-1 flex-col bg-white">
          <header className="flex items-center justify-between gap-3 border-b border-[#f0f1f6] px-4 py-3 sm:px-6">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="rounded-lg border border-[#e6e8f2] px-2 py-1 text-sm text-[#4b5563] hover:bg-[#f5f6fa] lg:hidden"
                aria-label="Open menu"
              >
                ☰
              </button>
              <div className="inline-flex items-center gap-2 rounded-full border border-[#e6e8f2] bg-[#fafafd] px-3 py-1.5 text-xs font-medium text-[#181b25]">
                <span className="h-2 w-2 rounded-full bg-[#5b6ef5]" />
                <span>AskDB Certified SQL</span>
                <span className="rounded-full bg-[#eef0ff] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#4a5be0]">
                  {user.role}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleNewChat}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#111319] px-3.5 py-1.5 text-xs font-medium text-white shadow-xs transition-colors hover:bg-[#232734]"
              >
                <span>+</span>
                <span>New Chat</span>
              </button>
              <span
                className="hidden h-8 w-8 items-center justify-center rounded-full bg-[#eef0ff] text-xs font-semibold text-[#5b6ef5] sm:inline-flex"
                title={`${user.name} (${user.role})`}
              >
                {initials}
              </span>
            </div>
          </header>

          <main
            className={
              fullBleed
                ? "flex-1 px-4 py-6 sm:px-8 sm:py-8"
                : "mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-8"
            }
          >
            {title && !fullBleed && (
              <h1 className="text-2xl font-semibold tracking-tight text-[#181b25]">
                {title}
              </h1>
            )}
            <div className={title && !fullBleed ? "mt-6" : ""}>
              {typeof children === "function" ? children(user) : children}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
