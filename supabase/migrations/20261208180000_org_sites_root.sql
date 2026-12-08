begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table public.org_sites add column if not exists root text not null default '' check (root !~ '(^|/)\.\.?(/|$)' and root !~ '^/');

commit;
