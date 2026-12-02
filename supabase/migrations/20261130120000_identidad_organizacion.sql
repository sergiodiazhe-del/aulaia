-- =============================================================================
-- AulaIA · Migración 1: identidad, organizaciones, centros, roles y auditoría
-- -----------------------------------------------------------------------------
-- Modelo de seguridad:
--   * Toda tabla con datos de una organización tiene RLS activado.
--   * Los permisos se expresan como claves ('org.update', 'audit.read'...) y se
--     asignan a roles en role_permissions; las políticas consultan has_permission().
--   * El registro de auditoría es solo-inserción y se rellena por triggers.
-- Depende del esquema auth de Supabase (auth.users, auth.uid()).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------------
create type public.org_kind as enum ('personal', 'centro', 'red');

create type public.member_role as enum (
  'admin_organizacion',
  'direccion',
  'jefatura_departamento',
  'docente',
  'tutoria',
  'orientacion'
);

-- ---------------------------------------------------------------------------
-- Utilidades
-- ---------------------------------------------------------------------------
create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Perfiles (1:1 con auth.users)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 120),
  locale       text not null default 'es-ES',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Crea el perfil al registrarse un usuario.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    left(coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Docente'
    ), 120)
  );
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Organizaciones, centros y departamentos
-- ---------------------------------------------------------------------------
create table public.organizations (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 200),
  kind       public.org_kind not null,
  created_by uuid not null default auth.uid() references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.schools (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name            text not null check (char_length(name) between 1 and 200),
  -- Código oficial del centro (p. ej., 8 dígitos en Castilla-La Mancha). Opcional.
  school_code     text check (school_code ~ '^[0-9A-Za-z]{4,12}$'),
  -- Comunidad autónoma en ISO 3166-2 (ES-CM = Castilla-La Mancha).
  region_code     text not null check (region_code ~ '^ES-[A-Z]{2}$'),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  deleted_at      timestamptz,
  unique (id, organization_id),
  unique (organization_id, school_code)
);

create table public.departments (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  school_id       uuid not null,
  name            text not null check (char_length(name) between 1 and 120),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  deleted_at      timestamptz,
  unique (id, organization_id),
  unique (school_id, name),
  -- El departamento pertenece a un centro de la MISMA organización.
  foreign key (school_id, organization_id)
    references public.schools (id, organization_id) on delete cascade
);

create index schools_org_idx on public.schools (organization_id);
create index departments_org_idx on public.departments (organization_id);

create trigger organizations_updated_at before update on public.organizations
  for each row execute function public.set_updated_at();
create trigger schools_updated_at before update on public.schools
  for each row execute function public.set_updated_at();
create trigger departments_updated_at before update on public.departments
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Membresías y permisos
-- ---------------------------------------------------------------------------
create table public.memberships (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id         uuid not null references auth.users (id) on delete cascade,
  role            public.member_role not null,
  -- Ámbito opcional: rol limitado a un centro o departamento.
  school_id       uuid,
  department_id   uuid,
  created_at      timestamptz not null default now(),
  foreign key (school_id, organization_id)
    references public.schools (id, organization_id) on delete cascade,
  foreign key (department_id, organization_id)
    references public.departments (id, organization_id) on delete cascade,
  unique nulls not distinct (organization_id, user_id, role, school_id, department_id)
);

create index memberships_user_idx on public.memberships (user_id);
create index memberships_org_idx on public.memberships (organization_id);

create table public.role_permissions (
  role       public.member_role not null,
  permission text not null check (permission ~ '^[a-z_]+(\.[a-z_]+)+$'),
  primary key (role, permission)
);

insert into public.role_permissions (role, permission) values
  ('admin_organizacion', 'org.update'),
  ('admin_organizacion', 'org.members.manage'),
  ('admin_organizacion', 'school.manage'),
  ('admin_organizacion', 'department.manage'),
  ('admin_organizacion', 'audit.read'),
  ('direccion',          'school.manage'),
  ('direccion',          'department.manage'),
  ('direccion',          'audit.read'),
  ('jefatura_departamento', 'department.resources.manage');

-- ¿El usuario actual pertenece a la organización?
create function public.is_member(org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.organization_id = org and m.user_id = auth.uid()
  );
$$;

-- ¿El usuario actual tiene el permiso en la organización (por cualquiera de sus roles)?
create function public.has_permission(org uuid, perm text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.memberships m
    join public.role_permissions rp on rp.role = m.role
    where m.organization_id = org
      and m.user_id = auth.uid()
      and rp.permission = perm
  );
$$;

-- ¿El usuario actual comparte alguna organización con otro usuario?
create function public.shares_organization(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.memberships mine
    join public.memberships theirs on theirs.organization_id = mine.organization_id
    where mine.user_id = auth.uid() and theirs.user_id = other
  );
$$;

-- Quien crea una organización pasa a ser su administrador.
create function public.handle_new_organization() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.memberships (organization_id, user_id, role)
  values (new.id, new.created_by, 'admin_organizacion');
  return new;
end;
$$;

create trigger on_organization_created after insert on public.organizations
  for each row execute function public.handle_new_organization();

-- Una membresía no cambia de organización ni de usuario, y no se puede dejar
-- una organización sin administrador.
create function public.guard_membership() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and (new.organization_id <> old.organization_id or new.user_id <> old.user_id) then
    raise exception 'No se puede cambiar la organización ni el usuario de una membresía'
      using errcode = 'check_violation';
  end if;

  if old.role = 'admin_organizacion'
     and (tg_op = 'DELETE' or new.role <> old.role)
     -- Si la organización se está borrando (cascada), se permite.
     and exists (select 1 from public.organizations o where o.id = old.organization_id)
     and not exists (
       select 1 from public.memberships m
       where m.organization_id = old.organization_id
         and m.role = 'admin_organizacion'
         and m.id <> old.id
     ) then
    raise exception 'La organización debe conservar al menos un administrador'
      using errcode = 'check_violation';
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create trigger memberships_guard before update or delete on public.memberships
  for each row execute function public.guard_membership();

-- ---------------------------------------------------------------------------
-- Auditoría (solo inserción)
-- ---------------------------------------------------------------------------
create table public.audit_log (
  id              bigint generated always as identity primary key,
  occurred_at     timestamptz not null default now(),
  actor_id        uuid,
  organization_id uuid,
  action          text not null check (action in ('insert', 'update', 'delete')),
  table_name      text not null,
  record_id       uuid,
  old_data        jsonb,
  new_data        jsonb
);

create index audit_log_org_time_idx on public.audit_log (organization_id, occurred_at desc);

create function public.audit_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  rec jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
  insert into public.audit_log (actor_id, organization_id, action, table_name, record_id, old_data, new_data)
  values (
    auth.uid(),
    coalesce(
      (rec ->> 'organization_id')::uuid,
      case when tg_table_name = 'organizations' then (rec ->> 'id')::uuid end
    ),
    lower(tg_op),
    tg_table_name,
    (rec ->> 'id')::uuid,
    case when tg_op <> 'INSERT' then to_jsonb(old) end,
    case when tg_op <> 'DELETE' then to_jsonb(new) end
  );
  return null;
end;
$$;

create function public.audit_log_immutable() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'El registro de auditoría no se puede modificar ni borrar'
    using errcode = 'insufficient_privilege';
end;
$$;

create trigger audit_log_no_update before update or delete on public.audit_log
  for each row execute function public.audit_log_immutable();
create trigger audit_log_no_truncate before truncate on public.audit_log
  for each statement execute function public.audit_log_immutable();

create trigger audit_organizations after insert or update or delete on public.organizations
  for each row execute function public.audit_row();
create trigger audit_schools after insert or update or delete on public.schools
  for each row execute function public.audit_row();
create trigger audit_departments after insert or update or delete on public.departments
  for each row execute function public.audit_row();
create trigger audit_memberships after insert or update or delete on public.memberships
  for each row execute function public.audit_row();

-- ---------------------------------------------------------------------------
-- Privilegios: nada para anónimos; lo justo para usuarios autenticados.
-- ---------------------------------------------------------------------------
revoke all on public.profiles, public.organizations, public.schools, public.departments,
  public.memberships, public.role_permissions, public.audit_log from anon, authenticated;

grant select, update (display_name, locale) on public.profiles to authenticated;
grant select, insert (id, name, kind), update (name, deleted_at) on public.organizations to authenticated;
grant select, insert, update, delete on public.schools, public.departments to authenticated;
grant select, insert, update (role, school_id, department_id), delete on public.memberships to authenticated;
grant select on public.role_permissions, public.audit_log to authenticated;

revoke execute on function public.is_member(uuid), public.has_permission(uuid, text),
  public.shares_organization(uuid) from public, anon;
grant execute on function public.is_member(uuid), public.has_permission(uuid, text),
  public.shares_organization(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Seguridad por filas
-- ---------------------------------------------------------------------------
alter table public.profiles         enable row level security;
alter table public.organizations    enable row level security;
alter table public.schools          enable row level security;
alter table public.departments      enable row level security;
alter table public.memberships      enable row level security;
alter table public.role_permissions enable row level security;
alter table public.audit_log        enable row level security;

-- Perfiles: el propio y los de compañeros de organización; solo se edita el propio.
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_organization(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Organizaciones
create policy organizations_select on public.organizations for select to authenticated
  using (public.is_member(id) or created_by = auth.uid());
create policy organizations_insert on public.organizations for insert to authenticated
  with check (created_by = auth.uid());
create policy organizations_update on public.organizations for update to authenticated
  using (public.has_permission(id, 'org.update'))
  with check (public.has_permission(id, 'org.update'));

-- Centros
create policy schools_select on public.schools for select to authenticated
  using (public.is_member(organization_id));
create policy schools_write on public.schools for all to authenticated
  using (public.has_permission(organization_id, 'school.manage'))
  with check (public.has_permission(organization_id, 'school.manage'));

-- Departamentos
create policy departments_select on public.departments for select to authenticated
  using (public.is_member(organization_id));
create policy departments_write on public.departments for all to authenticated
  using (public.has_permission(organization_id, 'department.manage'))
  with check (public.has_permission(organization_id, 'department.manage'));

-- Membresías: cada uno ve las suyas; quien gestiona miembros ve y edita todas.
create policy memberships_select on public.memberships for select to authenticated
  using (user_id = auth.uid() or public.has_permission(organization_id, 'org.members.manage'));
create policy memberships_write on public.memberships for all to authenticated
  using (public.has_permission(organization_id, 'org.members.manage'))
  with check (public.has_permission(organization_id, 'org.members.manage'));

-- Catálogo de permisos: lectura para usuarios autenticados.
create policy role_permissions_select on public.role_permissions for select to authenticated
  using (true);

-- Auditoría: lectura con permiso; sin políticas de escritura (solo triggers).
create policy audit_log_select on public.audit_log for select to authenticated
  using (organization_id is not null and public.has_permission(organization_id, 'audit.read'));
