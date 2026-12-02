-- Acessos dos clientes: logins das plataformas (Instagram, Meta Business, Google, site, e-mail...).
-- Regras de senha:
--  * a senha é criptografada no servidor do portal (AES-256-GCM, chave CREDENTIALS_KEY) antes de chegar ao banco;
--  * o texto cifrado fica em private.client_credential_secrets, que ninguém lê direto;
--  * quem vê a ficha do cliente vê a lista (plataforma, usuário, link), mas só quem EDITA clientes pode revelar/copiar a senha;
--  * cada vez que uma senha é revelada fica registrado na auditoria (quem e quando).

create table public.client_credentials (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  platform text not null check (platform in (
    'instagram', 'facebook', 'meta_business', 'google', 'youtube', 'tiktok', 'linkedin', 'site', 'email', 'outro'
  )),
  label text not null default '' check (char_length(label) <= 80),
  url text not null default '' check (char_length(url) <= 500),
  username text not null default '' check (char_length(username) <= 200),
  notes text not null default '' check (char_length(notes) <= 2000),
  has_secret boolean not null default false,
  secret_updated_at timestamptz,
  last_revealed_at timestamptz,
  last_revealed_by uuid references public.profiles (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index client_credentials_client_idx on public.client_credentials (client_id, platform);
create trigger client_credentials_updated_at before update on public.client_credentials
  for each row execute function private.set_updated_at();

create or replace function private.client_credentials_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.clients c where c.id = new.client_id and c.agency_id = new.agency_id) then
    raise exception 'Cliente inválido.' using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' and (new.client_id <> old.client_id or new.agency_id <> old.agency_id) then
    raise exception 'Não dá para mudar o acesso de cliente.' using errcode = '23514';
  end if;
  -- estes campos só mudam pelas funções de senha abaixo
  if coalesce(current_setting('app.credential_secret', true), 'off') <> 'on' then
    if tg_op = 'INSERT' then
      new.has_secret := false;
      new.secret_updated_at := null;
      new.last_revealed_at := null;
      new.last_revealed_by := null;
    else
      new.has_secret := old.has_secret;
      new.secret_updated_at := old.secret_updated_at;
      new.last_revealed_at := old.last_revealed_at;
      new.last_revealed_by := old.last_revealed_by;
    end if;
  end if;
  return new;
end;
$$;
create trigger client_credentials_guard before insert or update on public.client_credentials
  for each row execute function private.client_credentials_guard();

alter table public.client_credentials enable row level security;
revoke all on public.client_credentials from anon;
create policy client_credentials_select on public.client_credentials for select to authenticated
  using (private.can_access(agency_id, 'clientes', 'ver'));
create policy client_credentials_write on public.client_credentials for all to authenticated
  using (private.can_access(agency_id, 'clientes', 'editar'))
  with check (private.can_access(agency_id, 'clientes', 'editar'));
create trigger client_credentials_audit after insert or update or delete on public.client_credentials
  for each row execute function private.audit_generic();

-- ---------- Senhas cifradas (fora do alcance de qualquer consulta direta) ----------
create table private.client_credential_secrets (
  credential_id uuid primary key references public.client_credentials (id) on delete cascade,
  cipher text not null check (char_length(cipher) <= 4000 and cipher like 'v1.%'),
  updated_at timestamptz not null default now()
);
alter table private.client_credential_secrets enable row level security;
revoke all on private.client_credential_secrets from public, anon, authenticated;

-- grava (ou apaga, com cipher nulo) a senha cifrada de um acesso
create or replace function public.credential_set_secret(cred uuid, cipher text)
returns void language plpgsql security definer set search_path = '' as $$
declare a uuid;
begin
  select agency_id into a from public.client_credentials where id = cred;
  if a is null or not private.can_access(a, 'clientes', 'editar') then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if cipher is null then
    delete from private.client_credential_secrets where credential_id = cred;
  else
    if char_length(cipher) > 4000 or cipher not like 'v1.%' then
      raise exception 'Senha em formato inválido.' using errcode = '22023';
    end if;
    insert into private.client_credential_secrets (credential_id, cipher) values (cred, cipher)
      on conflict (credential_id) do update set cipher = excluded.cipher, updated_at = now();
  end if;
  perform set_config('app.credential_secret', 'on', true);
  update public.client_credentials
     set has_secret = cipher is not null, secret_updated_at = case when cipher is null then null else now() end
   where id = cred;
  perform set_config('app.credential_secret', 'off', true);
end;
$$;
revoke all on function public.credential_set_secret(uuid, text) from public, anon;
grant execute on function public.credential_set_secret(uuid, text) to authenticated;

-- devolve a senha cifrada para o servidor do portal decifrar, e registra quem revelou
create or replace function public.credential_reveal(cred uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare a uuid; c text;
begin
  select agency_id into a from public.client_credentials where id = cred;
  if a is null or not private.can_access(a, 'clientes', 'editar') then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  select s.cipher into c from private.client_credential_secrets s where s.credential_id = cred;
  if c is null then return null; end if;
  insert into public.audit_log (agency_id, actor_id, action, entity, entity_id, data)
  values (a, (select auth.uid()), 'revelar_senha', 'client_credentials', cred::text, '{}'::jsonb);
  perform set_config('app.credential_secret', 'on', true);
  update public.client_credentials set last_revealed_at = now(), last_revealed_by = (select auth.uid()) where id = cred;
  perform set_config('app.credential_secret', 'off', true);
  return c;
end;
$$;
revoke all on function public.credential_reveal(uuid) from public, anon;
grant execute on function public.credential_reveal(uuid) to authenticated;
