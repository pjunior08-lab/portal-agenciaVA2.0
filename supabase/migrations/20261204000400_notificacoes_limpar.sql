-- "Limpar" uma notificação: some da lista de quem limpou (as outras pessoas continuam vendo a delas).
alter table public.notification_reads add column cleared_at timestamptz;
