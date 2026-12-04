-- Notificações push no celular (app instalado na tela de início) e no computador.
-- Cada aparelho que ativa guarda uma "inscrição" (endereço do serviço de push do navegador + chaves públicas).
-- Quando nasce uma notificação, o banco chama o servidor do portal (/api/push/enviar), que manda o push.

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique check (endpoint like 'https://%' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) between 20 and 200),
  auth text not null check (char_length(auth) between 8 and 100),
  user_agent text not null default '' check (char_length(user_agent) <= 300),
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon;
-- cada pessoa vê e apaga só os próprios aparelhos; gravar é pela função abaixo
create policy push_subscriptions_select on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
create policy push_subscriptions_delete on public.push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()));

-- ativa o push neste aparelho (se o aparelho era de outra pessoa, passa a ser de quem ativou agora)
create or replace function public.push_subscribe(a uuid, ep text, key_p256dh text, key_auth text, ua text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_member(a) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  delete from public.push_subscriptions s where s.endpoint = $2;
  insert into public.push_subscriptions (agency_id, user_id, endpoint, p256dh, auth, user_agent)
  values (a, (select auth.uid()), $2, $3, $4, left(coalesce($5, ''), 300));
end;
$$;
revoke all on function public.push_subscribe(uuid, text, text, text, text) from public, anon;
grant execute on function public.push_subscribe(uuid, text, text, text, text) to authenticated;

-- ---------- usadas pelo servidor do portal, com o mesmo segredo do robô de publicação ----------
create or replace function public.push_targets(secret text, notif uuid)
returns table (endpoint text, p256dh text, auth text, title text, body text, link text)
language plpgsql security definer set search_path = '' as $$
begin
  if not private.social_robot_ok(secret) then
    raise exception 'Não autorizado.' using errcode = '42501';
  end if;
  return query
  select s.endpoint, s.p256dh, s.auth, n.title, n.body, n.link
    from public.notifications n
    join public.agency_members am on am.agency_id = n.agency_id and am.status = 'ativo'
     and (n.recipient_id is null or am.user_id = n.recipient_id)
    join public.push_subscriptions s on s.user_id = am.user_id and s.agency_id = n.agency_id
   where n.id = notif;
  update public.push_subscriptions s set last_used_at = now()
   where s.user_id in (select am.user_id from public.notifications n
                         join public.agency_members am on am.agency_id = n.agency_id
                          and (n.recipient_id is null or am.user_id = n.recipient_id)
                        where n.id = notif);
end;
$$;
revoke all on function public.push_targets(text, uuid) from public;
grant execute on function public.push_targets(text, uuid) to anon;

-- aparelho que desinstalou o app ou tirou a permissão: o serviço de push responde 404/410 e a inscrição sai
create or replace function public.push_drop(secret text, ep text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.social_robot_ok(secret) then
    raise exception 'Não autorizado.' using errcode = '42501';
  end if;
  delete from public.push_subscriptions s where s.endpoint = $2;
end;
$$;
revoke all on function public.push_drop(text, text) from public;
grant execute on function public.push_drop(text, text) to anon;

-- quando nasce uma notificação e alguém do público dela tem push ativo, chama o servidor
create or replace function private.notify_push()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.push_subscriptions s
      join public.agency_members am on am.user_id = s.user_id and am.agency_id = s.agency_id and am.status = 'ativo'
     where s.agency_id = new.agency_id and (new.recipient_id is null or s.user_id = new.recipient_id)
  ) then
    return null;
  end if;
  if not exists (select 1 from vault.decrypted_secrets where name = 'social_cron_secret')
     or not exists (select 1 from vault.decrypted_secrets where name = 'social_site_url') then
    return null;
  end if;
  perform net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'social_site_url') || '/api/push/enviar',
    headers := jsonb_build_object('Content-Type', 'application/json',
                                  'X-Cron-Secret', (select decrypted_secret from vault.decrypted_secrets where name = 'social_cron_secret')),
    body := jsonb_build_object('id', new.id),
    timeout_milliseconds := 10000);
  return null;
end;
$$;
revoke all on function private.notify_push() from public, anon, authenticated;
create trigger notifications_push after insert on public.notifications
  for each row execute function private.notify_push();
