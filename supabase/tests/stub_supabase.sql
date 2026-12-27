-- Imitation minimale de Supabase pour tester la migration sur un PostgreSQL local.
create role anon nologin; create role authenticated nologin;
create schema auth; create schema realtime;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, is_anonymous boolean default false, created_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table realtime.messages (id bigserial, topic text, extension text, payload jsonb, event text, private boolean);
alter table realtime.messages enable row level security;
create function realtime.topic() returns text language sql stable as $$ select nullif(current_setting('realtime.topic', true), '') $$;
create function realtime.send(payload jsonb, event text, topic text, private boolean) returns void language sql as
$$ insert into realtime.messages (topic, extension, payload, event, private) values (topic, 'broadcast', payload, event, private) $$;
grant usage on schema public, auth, realtime to anon, authenticated;
grant select on realtime.messages to authenticated; -- comme sur Supabase
alter default privileges in schema public grant all on tables to anon, authenticated; -- comme sur Supabase
alter default privileges in schema public grant execute on functions to anon, authenticated;
