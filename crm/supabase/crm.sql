-- agente-whatsapp · crm.sql · v1.0.0
-- CRM do agente de WhatsApp: estágios, mídia, linha do tempo, acesso da equipe e realtime.
-- Só adiciona: não apaga nem renomeia nada do que a whatsapp-setup criou.

-- 1. Estágios do pipeline (o kanban)
create table if not exists public.pipeline_stages (
  key text primary key,
  name text not null,
  description text not null default '',
  position int not null,
  color text not null default '#B7BBAC'
);
insert into public.pipeline_stages (key, name, description, position, color) values
  ('novo',       'Novo contato',        'Mandou a primeira mensagem e ainda não disse o que quer.', 1, '#B7BBAC'),
  ('duvidas',    'Tirando dúvidas',     'Está perguntando sobre a comunidade, conteúdo ou assinatura.', 2, '#D9E322'),
  ('interessado','Interessado',         'Mostrou intenção clara de assinar ou pediu preço e forma de pagamento.', 3, '#9BC53D'),
  ('checkout',   'Link enviado',        'Recebeu o link de assinatura e ainda não confirmou.', 4, '#599925'),
  ('assinante',  'Assinante',           'Confirmou que assinou ou já é membro.', 5, '#37930D'),
  ('perdido',    'Perdido',             'Disse que não quer, sumiu depois do link ou não é o público.', 6, '#AD3641')
on conflict (key) do nothing;

-- 2. Contatos: estágio, controle da IA e dados do CRM
alter table public.contacts
  add column if not exists stage text not null default 'novo' references public.pipeline_stages (key) on update cascade,
  add column if not exists stage_reason text,
  add column if not exists stage_changed_at timestamptz,
  add column if not exists ai_paused boolean not null default false,
  add column if not exists needs_human boolean not null default false,
  add column if not exists summary text,
  add column if not exists email text,
  add column if not exists tags text[] not null default '{}',
  add column if not exists notes text,
  add column if not exists unread_count int not null default 0,
  add column if not exists last_message_preview text,
  add column if not exists last_message_direction text,
  add column if not exists is_test boolean not null default false;
create index if not exists contacts_stage_idx on public.contacts (stage);
create index if not exists contacts_last_message_at_idx on public.contacts (last_message_at desc nulls last);

-- 3. Mensagens: tipo, mídia, quem enviou e status de entrega
alter table public.messages
  add column if not exists type text not null default 'text',
  add column if not exists sender text check (sender in ('customer', 'ai', 'human', 'system')),
  add column if not exists sent_by uuid,
  add column if not exists media_path text,
  add column if not exists media_mime text,
  add column if not exists media_name text,
  add column if not exists media_size bigint,
  add column if not exists transcript text,
  add column if not exists status text,
  add column if not exists error text,
  add column if not exists meta jsonb;
update public.messages set sender = case when direction = 'in' then 'customer' else 'ai' end where sender is null;

-- 4. Linha do tempo do contato (mudança de estágio, notas, pedido de humano)
create table if not exists public.contact_events (
  id bigint generated always as identity primary key,
  contact_id text not null references public.contacts (contact_id) on delete cascade,
  kind text not null check (kind in ('stage', 'note', 'handoff', 'ai_paused', 'ai_resumed', 'update')),
  from_stage text,
  to_stage text,
  detail text,
  actor text not null check (actor in ('ai', 'human', 'system')),
  actor_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists contact_events_contact_id_idx on public.contact_events (contact_id, id desc);

-- 5. Modelo que lê áudio, imagem e documento (separado do modelo que conversa)
alter table public.agent_settings
  add column if not exists media_model text not null default 'google/gemini-2.5-flash-lite';

-- 6. Quem da equipe pode entrar no CRM (pelo e-mail do login)
create table if not exists public.crm_members (
  email text primary key,
  name text,
  created_at timestamptz not null default now()
);
-- Depois de rodar, inclua o e-mail de quem entra no CRM (o mesmo da conta do Supabase, porque o e-mail
-- padrão do Supabase só entrega o link de login para membros da organização):
-- insert into public.crm_members (email, name) values ('voce@empresa.com', 'Seu nome') on conflict (email) do nothing;

create schema if not exists crm_private;
revoke all on schema crm_private from public, anon;
grant usage on schema crm_private to authenticated, service_role;

create or replace function crm_private.is_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.crm_members m
    where lower(m.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
revoke all on function crm_private.is_member() from public, anon;
grant execute on function crm_private.is_member() to authenticated, service_role;

-- 7. Gatilhos: prévia da conversa, não lidas e linha do tempo
create or replace function crm_private.on_message_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.contacts c set
    last_message_at = new.created_at,
    last_message_preview = left(coalesce(nullif(new.body, ''), '[' || new.type || ']'), 140),
    last_message_direction = new.direction,
    unread_count = case when new.direction = 'in' then c.unread_count + 1 else c.unread_count end
  where c.contact_id = new.contact_id;
  return new;
end;
$$;
drop trigger if exists messages_after_insert on public.messages;
create trigger messages_after_insert after insert on public.messages
  for each row execute function crm_private.on_message_insert();

create or replace function crm_private.on_contact_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  who text := case when auth.uid() is not null then 'human' else 'ai' end;
begin
  if new.stage is distinct from old.stage then
    new.stage_changed_at := now();
    insert into public.contact_events (contact_id, kind, from_stage, to_stage, detail, actor, actor_id)
    values (new.contact_id, 'stage', old.stage, new.stage, new.stage_reason, who, auth.uid());
  end if;
  if new.ai_paused is distinct from old.ai_paused then
    insert into public.contact_events (contact_id, kind, detail, actor, actor_id)
    values (new.contact_id, case when new.ai_paused then 'ai_paused' else 'ai_resumed' end, null, who, auth.uid());
  end if;
  return new;
end;
$$;
drop trigger if exists contacts_before_update on public.contacts;
create trigger contacts_before_update before update on public.contacts
  for each row execute function crm_private.on_contact_update();

revoke all on function crm_private.on_message_insert() from public, anon, authenticated;
revoke all on function crm_private.on_contact_update() from public, anon, authenticated;

-- 8. Permissões: RLS ligado em tudo; a equipe (crm_members) lê e edita pelo CRM; anônimo não vê nada
alter table public.pipeline_stages enable row level security;
alter table public.contact_events enable row level security;
alter table public.crm_members enable row level security;

grant select, insert, update, delete on public.pipeline_stages, public.contact_events, public.crm_members to service_role;
grant select on public.contacts, public.messages, public.pipeline_stages, public.contact_events, public.agent_settings, public.agent_errors to authenticated;
grant update (stage, stage_reason, ai_paused, needs_human, summary, email, tags, notes, unread_count, name) on public.contacts to authenticated;
grant update (system_prompt, model, media_model, updated_at) on public.agent_settings to authenticated;
grant update (name, description, color) on public.pipeline_stages to authenticated;
grant insert (contact_id, kind, detail, actor, actor_id) on public.contact_events to authenticated;
grant select on public.crm_members to authenticated;

do $$
declare t text;
begin
  foreach t in array array['pipeline_stages', 'contact_events', 'crm_members'] loop
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = t || '_block_anon') then
      execute format('create policy %I on public.%I for all to anon using (false) with check (false)', t || '_block_anon', t);
    end if;
  end loop;
end $$;

drop policy if exists contacts_team_select on public.contacts;
create policy contacts_team_select on public.contacts for select to authenticated using ((select crm_private.is_member()));
drop policy if exists contacts_team_update on public.contacts;
create policy contacts_team_update on public.contacts for update to authenticated
  using ((select crm_private.is_member())) with check ((select crm_private.is_member()));

drop policy if exists messages_team_select on public.messages;
create policy messages_team_select on public.messages for select to authenticated using ((select crm_private.is_member()));

drop policy if exists stages_team_select on public.pipeline_stages;
create policy stages_team_select on public.pipeline_stages for select to authenticated using ((select crm_private.is_member()));
drop policy if exists stages_team_update on public.pipeline_stages;
create policy stages_team_update on public.pipeline_stages for update to authenticated
  using ((select crm_private.is_member())) with check ((select crm_private.is_member()));

drop policy if exists events_team_select on public.contact_events;
create policy events_team_select on public.contact_events for select to authenticated using ((select crm_private.is_member()));
drop policy if exists events_team_insert on public.contact_events;
create policy events_team_insert on public.contact_events for insert to authenticated
  with check ((select crm_private.is_member()) and actor = 'human' and actor_id = (select auth.uid()));

drop policy if exists settings_team_select on public.agent_settings;
create policy settings_team_select on public.agent_settings for select to authenticated using ((select crm_private.is_member()));
drop policy if exists settings_team_update on public.agent_settings;
create policy settings_team_update on public.agent_settings for update to authenticated
  using ((select crm_private.is_member())) with check ((select crm_private.is_member()));

drop policy if exists errors_team_select on public.agent_errors;
create policy errors_team_select on public.agent_errors for select to authenticated using ((select crm_private.is_member()));

drop policy if exists members_self_select on public.crm_members;
create policy members_self_select on public.crm_members for select to authenticated
  using (lower(email) = lower(coalesce((select auth.jwt()) ->> 'email', '')));

-- 9. Arquivos (áudio, imagem, documento) num bucket privado
insert into storage.buckets (id, name, public, file_size_limit)
values ('whatsapp-media', 'whatsapp-media', false, 104857600)
on conflict (id) do nothing;

drop policy if exists whatsapp_media_team_select on storage.objects;
create policy whatsapp_media_team_select on storage.objects for select to authenticated
  using (bucket_id = 'whatsapp-media' and (select crm_private.is_member()));
drop policy if exists whatsapp_media_team_insert on storage.objects;
create policy whatsapp_media_team_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'whatsapp-media' and (storage.foldername(name))[1] = 'outbound' and (select crm_private.is_member()));

-- 10. Tempo real no CRM
do $$
declare t text;
begin
  foreach t in array array['contacts', 'messages', 'contact_events'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
alter table public.contacts replica identity full;

-- 11. Ajusta os dados que já existem
update public.contacts c set
  last_message_preview = left(coalesce(m.body, ''), 140),
  last_message_direction = m.direction
from (select distinct on (contact_id) contact_id, body, direction from public.messages order by contact_id, id desc) m
where m.contact_id = c.contact_id and c.last_message_preview is null;

-- 12. ID do número na Meta, para a resposta humana saber de onde enviar
alter table public.agent_settings add column if not exists phone_number_id text;
