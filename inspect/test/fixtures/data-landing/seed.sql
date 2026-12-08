create table if not exists waitlist (
  id serial primary key,
  email text not null,
  name text,
  source text,
  seats integer not null default 1,
  created_at timestamptz not null default now()
);

create table if not exists testimonials (
  id serial primary key,
  author text not null,
  role text,
  quote text not null,
  published boolean not null default false
);

truncate waitlist, testimonials restart identity;

insert into waitlist (email, name, source, seats, created_at)
select 'person' || n || '@example.com',
       (array['Ada','Bo','Cy','Di','Eli','Fay','Gus','Hana'])[1 + n % 8],
       (array['twitter','producthunt','newsletter','friend'])[1 + n % 4],
       1 + n % 5,
       now() - ((n * 7) % 14 || ' days')::interval - (n || ' minutes')::interval
from generate_series(1, 48) as n;

insert into testimonials (author, role, quote, published) values
  ('Ada Lovelace', 'Founder, Analytic', 'We shipped the new pricing page in an afternoon. The change landed in our repo, not in a tool we do not own.', true),
  ('Grace Hopper', 'CTO, Cobol Labs', 'Finally a visual editor that respects our code. Reviews went from days to minutes.', true),
  ('Alan Turing', 'Engineer, Enigma', 'Pointing at the page and changing it felt like cheating.', false),
  ('Katherine Johnson', 'Lead, Orbit', 'Our designers edit the real components now. Nothing to hand off.', false);
