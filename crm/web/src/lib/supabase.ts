"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Só a chave pública (publishable) vai para o navegador. Quem protege os dados é o RLS + crm_members.
let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient {
  if (!client) {
    client = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "implicit" } },
    );
  }
  return client;
}

export const MEDIA_BUCKET = "whatsapp-media";
