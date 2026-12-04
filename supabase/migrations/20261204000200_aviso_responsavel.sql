-- Quem é colocado como responsável numa demanda recebe uma notificação no portal (sininho, aviso na tela e som).
-- Não avisa quando a pessoa coloca a si mesma.
create or replace function private.notify_task_assignee()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  t record;
  actor uuid := (select auth.uid());
  who text;
begin
  if new.user_id = actor then
    return null;
  end if;
  select id, title, board_id, type, archived_at into t from public.tasks where id = new.task_id;
  if t.id is null or t.archived_at is not null then
    return null;
  end if;
  select nullif(trim(full_name), '') into who from public.profiles where id = actor;
  insert into public.notifications (agency_id, recipient_id, title, body, link)
  values (
    new.agency_id,
    new.user_id,
    case when t.type = 'post' then 'Novo post para você' else 'Nova demanda para você' end,
    left(t.title, 200) || coalesce(' · por ' || who, ''),
    '/demandas?quadro=' || t.board_id || '&demanda=' || t.id
  );
  return null;
end;
$$;
revoke all on function private.notify_task_assignee() from public, anon, authenticated;
create trigger task_assignees_notify after insert on public.task_assignees
  for each row execute function private.notify_task_assignee();
