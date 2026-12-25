"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  FileText,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  SquarePen,
  Users,
  X,
} from "lucide-react";

export function roleHome(role) {
  if (role === "admin") return "/dashboard/admin";
  if (role === "manager") return "/dashboard/manager";
  return "/dashboard/employee";
}

function groupHistory(items, nowMs) {
  if (!nowMs) return { Recents: items };
  const oneDay = 24 * 60 * 60 * 1000;
  const sevenDays = 7 * oneDay;
  const groups = { Today: [], "Previous 7 Days": [], Earlier: [] };

  for (const item of items) {
    const ts = new Date(item.updated_at || item.created_at).getTime();
    const age = nowMs - ts;
    if (age < oneDay) groups.Today.push(item);
    else if (age < sevenDays) groups["Previous 7 Days"].push(item);
    else groups.Earlier.push(item);
  }
  return groups;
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
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [nowMs, setNowMs] = useState(0);
  const searchInputRef = useRef(null);

  useEffect(() => {
    setNowMs(Date.now());
  }, []);

  // Cmd/Ctrl+K opens and focuses sidebar chat search
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSidebarOpen(true);
        setSearchOpen(true);
        requestAnimationFrame(() => searchInputRef.current?.focus());
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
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

        fetch("/api/history/sessions?limit=30", { credentials: "include" })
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

  useEffect(() => {
    const refresh = () => {
      fetch("/api/history/sessions?limit=30", { credentials: "include" })
        .then((r) => (r.ok ? r.json() : []))
        .then((rows) => {
          if (Array.isArray(rows)) setRecent(rows);
        })
        .catch(() => {});
    };
    window.addEventListener("askdb:refresh-history", refresh);
    return () => window.removeEventListener("askdb:refresh-history", refresh);
  }, []);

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
      ? recent.filter((item) => (item.title || item.question || "").toLowerCase().includes(q))
      : recent;
    return groupHistory(list.slice(0, 25), nowMs);
  }, [recent, search, nowMs]);

  if (loading || !user) {
    return (
      <main className="flex h-dvh items-center justify-center bg-[#050505] font-mono text-xs uppercase tracking-widest text-white/50">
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

  const adminItems =
    user.role === "admin"
      ? [
          { href: "/admin/users", label: "Users", Icon: Users },
          { href: "/admin/terms", label: "Terms", Icon: FileText },
        ]
      : [];

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#08080a] text-white">
      {/* Top bar: brand + search toggle + collapse */}
      <div className="flex h-12 shrink-0 items-center justify-between px-3">
        <Link
          href="/chat"
          className="px-1.5 text-[16px] font-semibold tracking-tight text-white"
        >
          AskDB
        </Link>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => {
              setSearchOpen((v) => !v);
              if (searchOpen) setSearch("");
            }}
            aria-label="Search chats"
            className="grid h-8 w-8 place-items-center rounded-lg text-white/60 transition-colors hover:bg-white/10 hover:text-white"
          >
            {searchOpen ? <X className="h-4 w-4" /> : <Search className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
            className="hidden h-8 w-8 place-items-center rounded-lg text-white/60 transition-colors hover:bg-white/10 hover:text-white lg:grid"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Close menu"
            className="grid h-8 w-8 place-items-center rounded-lg text-white/60 transition-colors hover:bg-white/10 hover:text-white lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Expandable search bar */}
      <AnimatePresence initial={false}>
        {searchOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="shrink-0 overflow-hidden px-2.5"
          >
            <input
              ref={searchInputRef}
              type="text"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search chats... (⌘K)"
              className="mb-2 w-full rounded-lg border border-white/10 bg-[#141417] px-3 py-1.5 text-[13px] text-white outline-none transition-colors placeholder:text-white/40 focus:border-white/30"
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Compact primary nav matching ChatGPT spacing */}
      <nav className="shrink-0 space-y-0.5 px-2 pt-1">
        <button
          type="button"
          onClick={handleNewChat}
          className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13.5px] font-medium transition-colors ${
            pathname === "/chat"
              ? "bg-white/10 text-white"
              : "text-white/80 hover:bg-white/[0.06] hover:text-white"
          }`}
        >
          <SquarePen className="h-4 w-4 shrink-0" />
          <span>New chat</span>
        </button>

        {adminItems.map(({ href, label, Icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              onClick={() => setDrawerOpen(false)}
              className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium transition-colors ${
                active
                  ? "bg-white/10 text-white"
                  : "text-white/75 hover:bg-white/[0.06] hover:text-white"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Independently scrollable history */}
      <div className="askdb-scroll mt-4 min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        {Object.entries(filteredRecent).map(([group, rows]) =>
          rows.length === 0 ? null : (
            <div key={group} className="mb-4">
              <p className="px-2.5 pb-1.5 text-xs font-medium text-white/45">
                {group}
              </p>
              <ul className="space-y-0.5">
                {rows.map((row) => (
                  <li key={row.session_id}>
                    <Link
                      href={`/chat?session=${encodeURIComponent(row.session_id)}`}
                      onClick={() => setDrawerOpen(false)}
                      className="block truncate rounded-lg px-2.5 py-1.5 text-[13.5px] leading-5 text-white/80 transition-colors hover:bg-white/[0.06] hover:text-white"
                      title={row.title}
                    >
                      {row.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )
        )}
      </div>

      {/* Slim borderless user footer matching ChatGPT */}
      <div className="shrink-0 border-t border-white/[0.06] px-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] pt-2.5">
        <div className="flex items-center gap-2.5 rounded-lg px-1.5 py-1.5 transition-colors hover:bg-white/[0.05]">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-xs font-semibold text-white">
            {initials}
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-[13px] font-medium text-white">{user.name}</p>
            <p className="truncate text-[11px] capitalize text-white/45">{user.role}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="Logout"
            className="rounded-md px-2 py-1 text-[11px] font-medium text-white/50 transition-colors hover:bg-white/10 hover:text-white"
          >
            Out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[#050505] text-white">
      {/* Desktop Sidebar */}
      <AnimatePresence initial={false}>
        {sidebarOpen && (
          <motion.aside
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 260, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="hidden h-dvh shrink-0 overflow-hidden border-r border-white/[0.07] lg:block"
          >
            <div className="h-full w-[260px]">{sidebarContent}</div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-[2px]"
              onClick={() => setDrawerOpen(false)}
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 h-dvh w-[272px] max-w-[85vw] border-r border-white/[0.07] bg-[#08080a] pt-[env(safe-area-inset-top)] shadow-2xl"
            >
              {sidebarContent}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Column */}
      <div className="flex h-dvh min-w-0 flex-1 flex-col overflow-hidden bg-[#050505]">
        <header className="flex h-12 shrink-0 items-center justify-between px-3 pt-[env(safe-area-inset-top)] sm:px-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              className="grid h-9 w-9 place-items-center rounded-lg text-white/75 transition-all hover:bg-white/10 active:scale-95 lg:hidden"
            >
              <PanelLeftOpen className="h-4.5 w-4.5" />
            </button>
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open sidebar"
                className="hidden h-8 w-8 place-items-center rounded-lg text-white/70 transition-all hover:bg-white/10 active:scale-95 lg:grid"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
            )}
            <span className="rounded-lg px-2 py-1 text-[13px] font-medium text-white/75">
              AskDB <span className="text-white/40">·</span>{" "}
              <span className="text-xs capitalize text-white/50">{user.role}</span>
            </span>
          </div>
        </header>

        {fullBleed ? (
          <main className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {typeof children === "function" ? children(user) : children}
          </main>
        ) : (
          <main className="askdb-scroll min-h-0 flex-1 overflow-y-auto px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-6 sm:px-8 sm:py-8">
            <div className="mx-auto w-full max-w-5xl">
              {title && (
                <h1 className="text-2xl font-semibold tracking-tight text-white">
                  {title}
                </h1>
              )}
              <div className={title ? "mt-6" : ""}>
                {typeof children === "function" ? children(user) : children}
              </div>
            </div>
          </main>
        )}
      </div>
    </div>
  );
}
