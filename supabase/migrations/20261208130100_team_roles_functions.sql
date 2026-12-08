begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.prokind = 'f'
      and p.prosrc like '%''member''%'
  loop
    execute replace(pg_get_functiondef(f), '''member''', '''developer''');
  end loop;
end $$;

commit;
