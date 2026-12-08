-- Correção: criar atividade na Agenda dava "sem permissão" para todo mundo.
-- O insert pede a linha de volta (returning), e a política de leitura usava private.can_see_event(id),
-- que procura o evento na tabela — e a linha recém-criada ainda não aparece para essa consulta.
-- A leitura passa a olhar os campos da própria linha (mesma regra de antes).
drop policy events_select on public.events;
create policy events_select on public.events for select to authenticated
  using (
    private.is_member(agency_id) and (
      owner_id = (select auth.uid())
      or (visibility = 'agencia' and private.can_access(agency_id, 'agenda', 'ver'))
      or exists (select 1 from public.event_attendees a where a.event_id = events.id and a.user_id = (select auth.uid()))
    )
  );
