-- Correção: as contas conectadas ficam com connection = 'conectada' (ou 'erro'), não 'meta'.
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
   where s.client_id = c and s.connection <> 'manual' and s.external_id is not null
   order by s.network;
end;
$$;
