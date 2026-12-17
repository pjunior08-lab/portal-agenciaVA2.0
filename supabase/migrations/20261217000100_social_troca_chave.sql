-- Troca da chave que criptografa as conexões da Meta (SOCIAL_TOKEN_KEY), sem reconectar as contas.
-- Só o robô (com o segredo do agendador) lê e regrava os tokens; o servidor decifra com a chave atual
-- e cifra com a nova. A regravação só acontece se o valor ainda for o lido (sem sobrescrever mudança no meio).

create or replace function public.social_tokens_export(secret text)
returns table (account_id uuid, token_encrypted text)
language plpgsql security definer set search_path = '' as $$
begin
  if not private.social_robot_ok(secret) then raise exception 'Não autorizado.' using errcode = '42501'; end if;
  return query select t.account_id, t.token_encrypted from private.social_tokens t;
end;
$$;

create or replace function public.social_tokens_rewrap(secret text, items jsonb)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  n integer := 0;
  it jsonb;
begin
  if not private.social_robot_ok(secret) then raise exception 'Não autorizado.' using errcode = '42501'; end if;
  if jsonb_typeof(items) <> 'array' or jsonb_array_length(items) > 500 then
    raise exception 'Lista inválida.' using errcode = '22023';
  end if;
  for it in select * from jsonb_array_elements(items) loop
    update private.social_tokens t
       set token_encrypted = it->>'new', updated_at = now()
     where t.account_id = (it->>'account_id')::uuid
       and t.token_encrypted = it->>'old'
       and coalesce(it->>'new', '') like 'v1.%';
    n := n + (case when found then 1 else 0 end);
  end loop;
  return n;
end;
$$;

revoke all on function public.social_tokens_export(text) from public;
revoke all on function public.social_tokens_rewrap(text, jsonb) from public;
-- chamadas sem login (o servidor usa a chave pública + o segredo do agendador)
grant execute on function public.social_tokens_export(text) to anon, authenticated;
grant execute on function public.social_tokens_rewrap(text, jsonb) to anon, authenticated;
