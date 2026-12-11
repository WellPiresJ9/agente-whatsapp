"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import type { Contact, Stage } from "./types";

type Ctx = {
  session: Session | null;
  ready: boolean;
  allowed: boolean | null;
  stages: Stage[];
  contacts: Contact[];
  stageOf: (key: string) => Stage | undefined;
  patchContact: (id: string, patch: Partial<Contact>) => Promise<string | null>;
  reloadStages: () => Promise<void>;
};

const CrmContext = createContext<Ctx | null>(null);

export function CrmProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [stages, setStages] = useState<Stage[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);

  useEffect(() => {
    const sb = supabase();
    sb.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  const reloadStages = useCallback(async () => {
    const { data } = await supabase().from("pipeline_stages").select("*").order("position");
    setStages((data as Stage[]) ?? []);
  }, []);

  useEffect(() => {
    if (!session) return;
    const sb = supabase();
    let alive = true;
    (async () => {
      const { data: me } = await sb.from("crm_members").select("email").maybeSingle();
      if (!alive) return;
      setAllowed(!!me);
      if (!me) return;
      await reloadStages();
      const { data } = await sb.from("contacts").select("*").order("last_message_at", { ascending: false, nullsFirst: false }).limit(2000);
      if (alive) setContacts((data as Contact[]) ?? []);
    })();

    const channel = sb
      .channel("crm-contacts")
      .on("postgres_changes", { event: "*", schema: "public", table: "contacts" }, (payload) => {
        setContacts((prev) => {
          if (payload.eventType === "DELETE") {
            const old = payload.old as Contact;
            return prev.filter((c) => c.contact_id !== old.contact_id);
          }
          const row = payload.new as Contact;
          const rest = prev.filter((c) => c.contact_id !== row.contact_id);
          return [row, ...rest].sort(
            (a, b) => new Date(b.last_message_at ?? 0).getTime() - new Date(a.last_message_at ?? 0).getTime(),
          );
        });
      })
      .subscribe();
    return () => {
      alive = false;
      sb.removeChannel(channel);
    };
  }, [session, reloadStages]);

  const stageOf = useCallback((key: string) => stages.find((s) => s.key === key), [stages]);

  const patchContact = useCallback(async (id: string, patch: Partial<Contact>) => {
    setContacts((prev) => prev.map((c) => (c.contact_id === id ? { ...c, ...patch } : c)));
    const { error } = await supabase().from("contacts").update(patch).eq("contact_id", id);
    return error?.message ?? null;
  }, []);

  const value = useMemo(
    () => ({ session, ready, allowed, stages, contacts, stageOf, patchContact, reloadStages }),
    [session, ready, allowed, stages, contacts, stageOf, patchContact, reloadStages],
  );
  return <CrmContext.Provider value={value}>{children}</CrmContext.Provider>;
}

export function useCrm() {
  const ctx = useContext(CrmContext);
  if (!ctx) throw new Error("useCrm fora do CrmProvider");
  return ctx;
}
