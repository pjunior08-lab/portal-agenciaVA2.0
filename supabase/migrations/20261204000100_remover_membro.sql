-- Remover alguém da equipe (só administrador). Tira a pessoa da agência e de tudo que é dela nesta agência
-- (acessos, demandas como responsável, conversas, eventos, disponibilidade, Meu Dia). O que ela criou continua
-- (fica sem autor). A conta de login não é apagada: sem agência, a pessoa não vê mais nada do portal.
create or replace function public.remove_member(a uuid, u uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin(a) then
    raise exception 'Só administradores podem remover alguém da equipe.' using errcode = '42501';
  end if;
  if u = (select auth.uid()) then
    raise exception 'Você não pode remover a si mesmo.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.agency_members where agency_id = a and user_id = u) then
    raise exception 'Essa pessoa não faz parte da equipe.' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.agency_members where agency_id = a and user_id = u and role = 'admin')
     and (select count(*) from public.agency_members where agency_id = a and role = 'admin' and status = 'ativo') <= 1 then
    raise exception 'A agência precisa ter ao menos um administrador.' using errcode = '22023';
  end if;
  delete from public.task_assignees where agency_id = a and user_id = u;
  delete from public.chat_participants where agency_id = a and user_id = u;
  delete from public.event_attendees where agency_id = a and user_id = u;
  delete from public.availability_rules where agency_id = a and user_id = u;
  delete from public.checklist_items where agency_id = a and user_id = u;
  delete from public.member_module_access where agency_id = a and user_id = u;
  delete from public.agency_members where agency_id = a and user_id = u;
end;
$$;
revoke all on function public.remove_member(uuid, uuid) from public, anon;
grant execute on function public.remove_member(uuid, uuid) to authenticated;
