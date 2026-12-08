-- Métricas e Relatório do cliente.
-- 1) Contas conectadas do cliente, com o token cifrado, para o servidor do portal ler as estatísticas na Meta.
--    Só o servidor tem a chave para abrir o token. Quem pode: equipe que vê clientes, ou o próprio cliente
--    no Portal com a seção Métricas/Relatório liberada.
-- 2) Resumo do mês (aprovações e publicações) para a aba Métricas e para o Relatório do Portal do Cliente.

create or replace function public.client_metric_accounts(c uuid)
returns table (id uuid, network public.social_network, username text, external_id text, page_id text, picture_url text, token_encrypted text)
language plpgsql stable security definer set search_path = '' as $$
declare a uuid;
begin
  select agency_id into a from public.clients where clients.id = c;
  if a is null or not (
    private.can_access(a, 'clientes', 'ver')
    or private.portal_section(c, 'metricas')
    or private.portal_section(c, 'relatorio')
  ) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  return query
  select s.id, s.network, s.username, s.external_id, s.page_id, s.picture_url, t.token_encrypted
    from public.social_accounts s
    join private.social_tokens t on t.account_id = s.id
   where s.client_id = c and s.connection = 'meta' and s.external_id is not null
   order by s.network;
end;
$$;
revoke all on function public.client_metric_accounts(uuid) from public, anon;
grant execute on function public.client_metric_accounts(uuid) to authenticated;

create or replace function public.client_month_report(c uuid, month date)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  a uuid;
  m_start timestamptz := (date_trunc('month', month)::timestamp at time zone 'America/Sao_Paulo');
  m_end timestamptz := ((date_trunc('month', month) + interval '1 month')::timestamp at time zone 'America/Sao_Paulo');
begin
  select agency_id into a from public.clients where clients.id = c;
  if a is null or not (
    private.can_access(a, 'clientes', 'ver')
    or private.portal_section(c, 'relatorio')
    or private.portal_section(c, 'metricas')
  ) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'sent', (select count(*) from public.posts p where p.client_id = c and p.status <> 'rascunho' and p.sent_at >= m_start and p.sent_at < m_end),
    'approved', (select count(*) from public.posts p where p.client_id = c and p.status = 'aprovado' and p.decided_at >= m_start and p.decided_at < m_end),
    'changes', (select count(*) from public.approval_events e join public.posts p on p.id = e.post_id
                 where p.client_id = c and e.decision = 'alteracoes' and e.created_at >= m_start and e.created_at < m_end),
    'published', coalesce((
      select jsonb_agg(jsonb_build_object('title', x.title, 'network', x.network, 'published_at', x.published_at, 'permalink', x.permalink)
                       order by x.published_at)
        from public.social_publications x
       where x.client_id = c and x.status = 'publicado' and x.published_at >= m_start and x.published_at < m_end
    ), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.client_month_report(uuid, date) from public, anon;
grant execute on function public.client_month_report(uuid, date) to authenticated;
