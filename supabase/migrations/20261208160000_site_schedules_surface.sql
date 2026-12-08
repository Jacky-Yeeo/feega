begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table public.site_schedules
  add column if not exists surface text not null default 'studio' check (surface in ('studio', 'chrome-extension', 'editor'));

commit;
