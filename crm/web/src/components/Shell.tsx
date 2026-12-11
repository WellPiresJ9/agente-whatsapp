"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  LayoutGrid, MessagesSquare, KanbanSquare, Users, Settings2, Bot, LifeBuoy, Search,
  PanelLeftClose, PanelLeftOpen, ChevronsUpDown, LogOut, Loader2,
} from "lucide-react";
import { useCrm } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import { displayName, initials } from "@/lib/format";
import Logo from "./Logo";

const MAIN = [
  { href: "/", label: "Visão geral", icon: LayoutGrid },
  { href: "/conversas", label: "Conversas", icon: MessagesSquare, badge: "unread" as const },
  { href: "/pipeline", label: "Pipeline", icon: KanbanSquare },
  { href: "/contatos", label: "Contatos", icon: Users },
];
const EXTRA = [
  { href: "/configuracoes", label: "Agente de IA", icon: Bot },
  { href: "/configuracoes#estagios", label: "Estágios", icon: Settings2 },
  { href: "/configuracoes#erros", label: "Suporte", icon: LifeBuoy },
];

export default function Shell({ children }: { children: React.ReactNode }) {
  const { session, ready, allowed, contacts } = useCrm();
  const path = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [q, setQ] = useState("");
  const [menu, setMenu] = useState(false);

  const unread = useMemo(() => contacts.reduce((n, c) => n + (c.unread_count > 0 ? 1 : 0), 0), [contacts]);
  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    return contacts.filter((c) =>
      [c.name, c.phone, c.email, c.contact_id, ...(c.tags ?? [])].some((v) => v?.toLowerCase().includes(t)),
    ).slice(0, 6);
  }, [q, contacts]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        document.getElementById("crm-search")?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!ready) return <FullCenter><Loader2 className="size-5 animate-spin text-mute" /></FullCenter>;
  if (!session) return <Login />;
  if (allowed === null) return <FullCenter><Loader2 className="size-5 animate-spin text-mute" /></FullCenter>;
  if (!allowed) return <NoAccess email={session.user.email ?? ""} />;

  const email = session.user.email ?? "";
  const userName = (session.user.user_metadata?.name as string | undefined) ?? email.split("@")[0];

  return (
    <div className="h-screen p-3 md:p-4">
      <div className="flex h-full overflow-hidden rounded-[26px] bg-shell shadow-[0_1px_0_rgba(0,0,0,0.04),0_30px_80px_-40px_rgba(0,0,0,0.25)]">
        <motion.aside
          animate={{ width: collapsed ? 84 : 256 }}
          transition={{ type: "spring", stiffness: 260, damping: 30 }}
          className="relative flex shrink-0 flex-col px-4 pb-4 pt-5"
        >
          <div className="flex items-center justify-between rounded-2xl bg-white px-3 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
            <div className="flex items-center gap-2.5 overflow-hidden">
              <Logo />
              {!collapsed && <span className="whitespace-nowrap text-[17px] font-semibold tracking-tight">AI Makers</span>}
            </div>
            <button onClick={() => setCollapsed((v) => !v)} className="text-ink-2 hover:text-ink" aria-label="Recolher menu">
              {collapsed ? <PanelLeftOpen className="size-[18px]" /> : <PanelLeftClose className="size-[18px]" />}
            </button>
          </div>

          {!collapsed && (
            <div className="relative mt-5">
              <div className="flex items-center gap-2 rounded-xl bg-[#ececea] px-3 py-2.5 text-sm">
                <Search className="size-4 text-mute" />
                <input
                  id="crm-search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Buscar"
                  className="w-full bg-transparent outline-none placeholder:text-mute"
                />
                <span className="flex gap-1 text-[10px] text-ink-2">
                  <kbd className="rounded-md bg-white px-1.5 py-0.5">⌘</kbd>
                  <kbd className="rounded-md bg-white px-1.5 py-0.5">K</kbd>
                </span>
              </div>
              <AnimatePresence>
                {results.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    className="absolute inset-x-0 top-12 z-30 rounded-xl border border-line bg-white p-1.5 shadow-xl"
                  >
                    {results.map((c) => (
                      <button
                        key={c.contact_id}
                        onClick={() => {
                          setQ("");
                          router.push(`/conversas?c=${encodeURIComponent(c.contact_id)}`);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-shell"
                      >
                        <span className="grid size-6 place-items-center rounded-full bg-lime-soft text-[10px] font-semibold">
                          {initials(displayName(c))}
                        </span>
                        <span className="truncate">{displayName(c)}</span>
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          <NavGroup title="MENU PRINCIPAL" collapsed={collapsed}>
            {MAIN.map((item) => (
              <NavItem key={item.href} {...item} active={item.href === "/" ? path === "/" : path.startsWith(item.href)}
                collapsed={collapsed} count={item.badge === "unread" ? unread : 0} />
            ))}
          </NavGroup>
          <NavGroup title="ADICIONAL" collapsed={collapsed}>
            {EXTRA.map((item) => (
              <NavItem key={item.label} {...item} active={item.href === "/configuracoes" && path === "/configuracoes"} collapsed={collapsed} count={0} />
            ))}
          </NavGroup>

          <div className="relative mt-auto">
            <AnimatePresence>
              {menu && (
                <motion.button
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  onClick={() => supabase().auth.signOut()}
                  className="absolute inset-x-0 -top-12 flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-rose shadow-lg"
                >
                  <LogOut className="size-4" /> Sair
                </motion.button>
              )}
            </AnimatePresence>
            <button onClick={() => setMenu((v) => !v)} className="flex w-full items-center gap-3 rounded-2xl bg-white p-3 text-left shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-ink text-xs font-semibold text-lime">
                {initials(userName)}
              </span>
              {!collapsed && (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{userName}</span>
                    <span className="block truncate text-xs text-mute">Conta da equipe</span>
                  </span>
                  <ChevronsUpDown className="size-4 text-mute" />
                </>
              )}
            </button>
          </div>
        </motion.aside>

        <main className="min-w-0 flex-1 py-3 pr-3">
          <div className="h-full overflow-hidden rounded-[22px] border border-line bg-[#fbfbfa]">{children}</div>
        </main>
      </div>
    </div>
  );
}

function NavGroup({ title, collapsed, children }: { title: string; collapsed: boolean; children: React.ReactNode }) {
  return (
    <div className="mt-6">
      {!collapsed && <p className="mb-2 px-2 text-[11px] font-medium tracking-[0.08em] text-mute">{title}</p>}
      <nav className="flex flex-col gap-1">{children}</nav>
    </div>
  );
}

function NavItem({ href, label, icon: Icon, active, collapsed, count }: {
  href: string; label: string; icon: React.ComponentType<{ className?: string }>; active: boolean; collapsed: boolean; count: number;
}) {
  return (
    <Link href={href} className="relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14px]" title={label}>
      {active && (
        <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-xl bg-ink"
          transition={{ type: "spring", stiffness: 380, damping: 32 }} />
      )}
      <Icon className={`relative size-[18px] ${active ? "text-white" : "text-ink-2"}`} />
      {!collapsed && <span className={`relative flex-1 ${active ? "text-white" : "text-ink-2"}`}>{label}</span>}
      {count > 0 && (
        <span className={`relative rounded-full px-1.5 text-[11px] font-semibold ${active ? "bg-lime text-ink" : "bg-ink text-white"} ${collapsed ? "absolute right-1 top-1" : ""}`}>
          {count}
        </span>
      )}
    </Link>
  );
}

function FullCenter({ children }: { children: React.ReactNode }) {
  return <div className="grid h-screen place-items-center">{children}</div>;
}

function Login() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { error } = await supabase().auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin },
    });
    setBusy(false);
    if (error) setError(error.message.includes("rate") ? "Muitas tentativas. Espere um minuto e tente de novo." : error.message);
    else setSent(true);
  }

  return (
    <div className="grid h-screen place-items-center p-4">
      <motion.div
        initial={{ opacity: 0, y: 30, rotateX: -18 }}
        animate={{ opacity: 1, y: 0, rotateX: 0 }}
        transition={{ type: "spring", stiffness: 140, damping: 18 }}
        className="card w-full max-w-[400px] p-8"
      >
        <div className="flex items-center gap-2.5">
          <Logo />
          <span className="text-lg font-semibold tracking-tight">AI Makers</span>
        </div>
        <h1 className="mt-8 text-2xl font-semibold tracking-tight">Entrar no CRM</h1>
        <p className="mt-1 text-sm text-mute">Enviamos um link de acesso para o seu e-mail.</p>
        {sent ? (
          <div className="mt-6 rounded-xl bg-lime-soft p-4 text-sm">
            Link enviado para <b>{email}</b>. Abra o e-mail neste mesmo navegador e clique em entrar.
          </div>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-3">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="voce@empresa.com"
              className="w-full rounded-xl border border-line bg-shell px-4 py-3 text-sm outline-none focus:border-ink"
            />
            <button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-ink px-4 py-3 text-sm font-medium text-white disabled:opacity-60">
              {busy && <Loader2 className="size-4 animate-spin" />} Receber link de acesso
            </button>
            {error && <p className="text-sm text-rose">{error}</p>}
          </form>
        )}
      </motion.div>
    </div>
  );
}

function NoAccess({ email }: { email: string }) {
  return (
    <div className="grid h-screen place-items-center p-4">
      <div className="card max-w-[420px] p-8 text-center">
        <Logo />
        <h1 className="mt-6 text-xl font-semibold">Sem acesso</h1>
        <p className="mt-2 text-sm text-mute">O e-mail {email} ainda não faz parte da equipe deste CRM. Peça para um administrador incluir você.</p>
        <button onClick={() => supabase().auth.signOut()} className="mt-6 rounded-xl bg-ink px-4 py-2.5 text-sm text-white">Sair</button>
      </div>
    </div>
  );
}
