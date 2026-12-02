-- Teste de permissões: Acessos dos clientes (senhas). Agência fictícia; termina com erro proposital
-- que DESFAZ tudo. Resultado esperado: 10/10 (rodado em 02/12: 11/11 numa versão com uma checagem a mais).
begin;
create temp table r (v text, ok boolean) on commit drop;
grant all on r to authenticated, anon;
insert into auth.users (id, email, aud, role, instance_id) values
  ('00000000-0000-0000-0000-00000000aa01','adm@t.local','authenticated','authenticated','00000000-0000-0000-0000-000000000000'),
  ('00000000-0000-0000-0000-00000000aa02','ver@t.local','authenticated','authenticated','00000000-0000-0000-0000-000000000000'),
  ('00000000-0000-0000-0000-00000000aa04','fora@t.local','authenticated','authenticated','00000000-0000-0000-0000-000000000000');
insert into agencies (id, name) values ('00000000-0000-0000-0000-00000000ab01','Teste A'),('00000000-0000-0000-0000-00000000ab02','Teste B');
insert into agency_members (agency_id, user_id, role) values
 ('00000000-0000-0000-0000-00000000ab01','00000000-0000-0000-0000-00000000aa01','admin'),
 ('00000000-0000-0000-0000-00000000ab01','00000000-0000-0000-0000-00000000aa02','colaborador'),
 ('00000000-0000-0000-0000-00000000ab02','00000000-0000-0000-0000-00000000aa04','admin');
insert into member_module_access values
 ('00000000-0000-0000-0000-00000000ab01','00000000-0000-0000-0000-00000000aa02','clientes','ver');
insert into clients (id, agency_id, name) values ('00000000-0000-0000-0000-00000000ac01','00000000-0000-0000-0000-00000000ab01','Cliente T');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000aa01","role":"authenticated"}';
insert into client_credentials (id, agency_id, client_id, platform, username, has_secret)
  values ('00000000-0000-0000-0000-00000000ad01','00000000-0000-0000-0000-00000000ab01','00000000-0000-0000-0000-00000000ac01','instagram','@cliente', true);
insert into r select 'has_secret não é forjado no insert', not has_secret from client_credentials;
select credential_set_secret('00000000-0000-0000-0000-00000000ad01', 'v1.aaa.bbb.ccc');
insert into r select 'admin grava senha cifrada', has_secret and secret_updated_at is not null from client_credentials;
insert into r select 'admin revela e fica registrado',
  credential_reveal('00000000-0000-0000-0000-00000000ad01') = 'v1.aaa.bbb.ccc'
  and (select count(*) from audit_log where action='revelar_senha' and entity_id='00000000-0000-0000-0000-00000000ad01') = 1;
do $$ begin perform 1 from private.client_credential_secrets; insert into r values ('tabela de senhas fechada a leitura direta', false);
exception when others then insert into r values ('tabela de senhas fechada a leitura direta', true); end $$;

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000aa02","role":"authenticated"}';
insert into r select 'só ver: vê a lista', (select count(*) from client_credentials)=1;
do $$ begin perform credential_reveal('00000000-0000-0000-0000-00000000ad01'); insert into r values ('só ver não revela senha', false);
exception when others then insert into r values ('só ver não revela senha', true); end $$;
do $$ begin perform credential_set_secret('00000000-0000-0000-0000-00000000ad01', 'v1.x.y.z'); insert into r values ('só ver não troca senha', false);
exception when others then insert into r values ('só ver não troca senha', true); end $$;

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000aa04","role":"authenticated"}';
insert into r select 'outra agência não vê', (select count(*) from client_credentials)=0;
do $$ begin perform credential_reveal('00000000-0000-0000-0000-00000000ad01'); insert into r values ('outra agência não revela', false);
exception when others then insert into r values ('outra agência não revela', true); end $$;

set local role anon;
do $$ begin perform credential_reveal('00000000-0000-0000-0000-00000000ad01'); insert into r values ('anon bloqueado', false);
exception when others then insert into r values ('anon bloqueado', true); end $$;
reset role;
do $$ declare t text; begin
  select string_agg(case when ok then '✓ ' else '✗ ' end || v, E'\n') || E'\n' || (select count(*) filter (where ok) || '/' || count(*) from r) into t from r;
  raise exception E'RESULTADO (desfeito)\n%', t;
end $$;
