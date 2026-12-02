-- Réplica mínima del entorno de Supabase para pruebas locales (PGlite).
-- En Supabase real todo esto ya existe; NO forma parte de las migraciones.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create schema auth;
grant usage on schema auth to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;

create table auth.users (
  id                 uuid primary key,
  email              text,
  raw_user_meta_data jsonb not null default '{}'::jsonb
);

-- Igual que en Supabase: el usuario sale del JWT de la petición.
create function auth.uid() returns uuid
language sql stable as $$
  select nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '')::uuid
$$;
grant execute on function auth.uid() to anon, authenticated, service_role;

-- Supabase concede por defecto privilegios amplios a anon/authenticated sobre public;
-- lo replicamos para comprobar que nuestras migraciones los restringen.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
