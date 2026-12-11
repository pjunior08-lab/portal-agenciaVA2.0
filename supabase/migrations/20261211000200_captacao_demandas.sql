-- Captação puxa conteúdos das Demandas: cada conteúdo guarda de qual demanda veio
-- (evita puxar duas vezes e dá o link de volta).
alter table public.shoot_items
  add column source_task_id uuid references public.tasks (id) on delete set null;
create unique index shoot_items_source_task_uq on public.shoot_items (shoot_id, source_task_id)
  where source_task_id is not null;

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
  -- a demanda de origem precisa ser da mesma agência
  if new.source_task_id is not null
     and (tg_op = 'INSERT' or new.source_task_id is distinct from old.source_task_id)
     and not exists (select 1 from public.tasks t where t.id = new.source_task_id and t.agency_id = new.agency_id) then
    raise exception 'Demanda inválida.' using errcode = '23514';
  end if;
  return new;
end;
$$;
