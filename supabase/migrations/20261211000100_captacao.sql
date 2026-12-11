-- Captação de conteúdo: o dia de gravação de um cliente, com os conteúdos (Feed e Stories),
-- o roteiro de cada um e o checklist do que precisa ser gravado.
-- Cada captação vira uma atividade na Agenda (visível para a agência, com a equipe convidada).

insert into public.modules (slug, label, always_allowed, position)
values ('captacao', 'Captação', false, 24)
on conflict (slug) do nothing;

-- ---------- Captações ----------
create table public.shoots (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  shoot_date date not null,
  start_time time,
  end_time time,
  location text not null default '' check (char_length(location) <= 300),
  notes text not null default '' check (char_length(notes) <= 5000),
  team uuid[] not null default '{}' check (cardinality(team) <= 30),
  status text not null default 'agendada' check (status in ('agendada', 'realizada', 'cancelada')),
  event_id uuid references public.events (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_time is null or start_time is null or end_time > start_time)
);
create index shoots_agency_date_idx on public.shoots (agency_id, shoot_date desc);
create index shoots_client_idx on public.shoots (client_id);
create trigger shoots_updated_at before update on public.shoots
  for each row execute function private.set_updated_at();

-- ---------- Conteúdos da captação ----------
-- scenes: [{ "text": "...", "done": bool }] — o checklist do que gravar
create table public.shoot_items (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete cascade,
  shoot_id uuid not null references public.shoots (id) on delete cascade,
  destination text not null check (destination in ('feed', 'stories')),
  format text not null check (format in ('reels', 'carrossel', 'estatico', 'video', 'stories')),
  title text not null check (char_length(trim(title)) between 1 and 160),
  script text not null default '' check (char_length(script) <= 10000),
  scenes jsonb not null default '[]' check (jsonb_typeof(scenes) = 'array' and jsonb_array_length(scenes) <= 60),
  notes text not null default '' check (char_length(notes) <= 2000),
  position double precision not null default 0,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index shoot_items_shoot_idx on public.shoot_items (shoot_id, destination, position);
create trigger shoot_items_updated_at before update on public.shoot_items
  for each row execute function private.set_updated_at();

-- ---------- Regras de consistência ----------
create or replace function private.shoots_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.clients c where c.id = new.client_id and c.agency_id = new.agency_id) then
    raise exception 'Cliente inválido.' using errcode = '23514';
  end if;
  -- equipe: só gente ativa da agência, sem repetir
  if exists (
    select 1 from unnest(new.team) u
     where not exists (select 1 from public.agency_members m where m.agency_id = new.agency_id and m.user_id = u and m.status = 'ativo')
  ) then
    raise exception 'Equipe inválida.' using errcode = '23514';
  end if;
  new.team := array(select distinct u from unnest(new.team) u);
  if tg_op = 'UPDATE' and new.agency_id <> old.agency_id then
    raise exception 'Não dá para mudar a captação de agência.' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger shoots_guard before insert or update on public.shoots
  for each row execute function private.shoots_guard();

create or replace function private.shoot_items_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.shoots s where s.id = new.shoot_id and s.agency_id = new.agency_id) then
    raise exception 'Captação inválida.' using errcode = '23514';
  end if;
  if (new.destination = 'stories') <> (new.format = 'stories') then
    raise exception 'Stories usa o formato Stories; o Feed usa Reels, Carrossel, Estático ou Vídeo.' using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' and new.shoot_id <> old.shoot_id then
    raise exception 'Não dá para mudar o conteúdo de captação.' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger shoot_items_guard before insert or update on public.shoot_items
  for each row execute function private.shoot_items_guard();

-- ---------- Agenda: cada captação vira uma atividade ----------
create or replace function private.shoots_sync_event()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  ev uuid;
  owner uuid;
  client_name text;
  starts timestamptz;
  ends timestamptz;
  whole_day boolean;
begin
  if tg_op = 'DELETE' then
    delete from public.events where id = old.event_id;
    return old;
  end if;
  select name into client_name from public.clients where id = new.client_id;
  whole_day := new.start_time is null;
  starts := ((new.shoot_date + coalesce(new.start_time, time '00:00'))::timestamp at time zone 'America/Sao_Paulo');
  ends := case
    when new.end_time is not null then (new.shoot_date + new.end_time)::timestamp at time zone 'America/Sao_Paulo'
    when new.start_time is not null then starts + interval '2 hours'
    else ((new.shoot_date + time '23:59')::timestamp at time zone 'America/Sao_Paulo')
  end;
  owner := coalesce(new.created_by, (select auth.uid()));
  ev := new.event_id;
  if new.status = 'cancelada' then
    -- captação cancelada sai da Agenda
    if ev is not null then
      delete from public.events where id = ev;
      update public.shoots set event_id = null where id = new.id;
    end if;
    return null;
  end if;
  if ev is null or not exists (select 1 from public.events where id = ev) then
    if owner is null then
      return null;
    end if;
    insert into public.events (agency_id, owner_id, client_id, title, description, location, starts_at, ends_at, all_day, visibility, done_at)
    values (new.agency_id, owner, new.client_id, 'Captação · ' || coalesce(client_name, 'cliente'),
            'Roteiros e checklist em /captacao/' || new.id, nullif(new.location, ''), starts, ends, whole_day, 'agencia',
            case when new.status = 'realizada' then now() end)
    returning id into ev;
    update public.shoots set event_id = ev where id = new.id;
  else
    update public.events
       set client_id = new.client_id,
           title = 'Captação · ' || coalesce(client_name, 'cliente'),
           location = nullif(new.location, ''),
           starts_at = starts, ends_at = ends, all_day = whole_day,
           done_at = case when new.status = 'realizada' then coalesce(done_at, now()) end
     where id = ev;
  end if;
  -- equipe = convidados da atividade (o dono não precisa estar na lista)
  delete from public.event_attendees where event_id = ev;
  insert into public.event_attendees (event_id, user_id, agency_id)
  select ev, u, new.agency_id from unnest(new.team) u where u <> owner;
  return null;
end;
$$;
-- só reage a mudanças nos campos da captação (não ao próprio update do event_id)
create trigger shoots_sync_event_ins after insert on public.shoots
  for each row execute function private.shoots_sync_event();
create trigger shoots_sync_event_upd after update of client_id, shoot_date, start_time, end_time, location, team, status on public.shoots
  for each row execute function private.shoots_sync_event();
create trigger shoots_sync_event_del after delete on public.shoots
  for each row execute function private.shoots_sync_event();

-- ---------- Permissões ----------
alter table public.shoots enable row level security;
alter table public.shoot_items enable row level security;
revoke all on public.shoots, public.shoot_items from anon;

create policy shoots_select on public.shoots for select to authenticated
  using (private.can_access(agency_id, 'captacao', 'ver'));
create policy shoots_write on public.shoots for all to authenticated
  using (private.can_access(agency_id, 'captacao', 'editar'))
  with check (private.can_access(agency_id, 'captacao', 'editar'));

create policy shoot_items_select on public.shoot_items for select to authenticated
  using (private.can_access(agency_id, 'captacao', 'ver'));
create policy shoot_items_write on public.shoot_items for all to authenticated
  using (private.can_access(agency_id, 'captacao', 'editar'))
  with check (private.can_access(agency_id, 'captacao', 'editar'));

create trigger shoots_audit after insert or update or delete on public.shoots
  for each row execute function private.audit_generic();
create trigger shoot_items_audit after insert or update or delete on public.shoot_items
  for each row execute function private.audit_generic();

-- marcar/desmarcar uma cena do checklist: quem edita a Captação ou quem está na equipe do dia
create or replace function public.toggle_shoot_scene(item uuid, idx integer, done boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  it public.shoot_items;
  sh public.shoots;
begin
  select * into it from public.shoot_items where id = item;
  if it.id is null then
    raise exception 'Conteúdo não encontrado.' using errcode = 'P0002';
  end if;
  select * into sh from public.shoots where id = it.shoot_id;
  if not (
    private.can_access(sh.agency_id, 'captacao', 'editar')
    or (private.can_access(sh.agency_id, 'captacao', 'ver') and (select auth.uid()) = any (sh.team))
  ) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if idx < 0 or idx >= jsonb_array_length(it.scenes) then
    raise exception 'Item inválido.' using errcode = '22023';
  end if;
  update public.shoot_items
     set scenes = jsonb_set(scenes, array[idx::text, 'done'], to_jsonb(done))
   where id = item;
end;
$$;
revoke all on function public.toggle_shoot_scene(uuid, integer, boolean) from public, anon;
grant execute on function public.toggle_shoot_scene(uuid, integer, boolean) to authenticated;
