-- =============================================================================
-- AulaIA · Migración 2: currículo oficial versionado
-- -----------------------------------------------------------------------------
-- El currículo es DATO con procedencia, no código:
--   * curriculum_norms: cada norma (BOE, DOCM...) con fechas y URL oficial.
--   * curriculum_versions: el currículo aplicable a un ámbito (estatal o una
--     comunidad) y una etapa, compuesto por una o varias normas. Cada versión es
--     completa en sí misma: un grupo queda anclado a una versión y un cambio
--     normativo crea una versión nueva sin alterar evaluaciones pasadas.
--   * Debajo: competencias clave, descriptores operativos, materias,
--     competencias específicas, criterios de evaluación y saberes básicos.
-- Datos de referencia: lectura para cualquier usuario autenticado; escritura
-- solo mediante migraciones o el rol de servicio (importador).
-- =============================================================================

create type public.curriculum_scope as enum ('estatal', 'autonomico');
create type public.curriculum_stage as enum ('ESO', 'BACH');
create type public.curriculum_status as enum ('borrador', 'revisado', 'publicado', 'derogado');

-- ---------------------------------------------------------------------------
-- Normas
-- ---------------------------------------------------------------------------
create table public.curriculum_norms (
  id              uuid primary key default gen_random_uuid(),
  scope           public.curriculum_scope not null,
  region_code     text check (region_code ~ '^ES-[A-Z]{2}$'),
  rank            text not null check (rank in ('ley_organica', 'real_decreto', 'decreto', 'orden', 'resolucion')),
  number          text not null,                      -- '217/2022'
  title           text not null,
  journal         text not null check (journal in ('BOE', 'DOCM', 'BOCM', 'DOGV', 'BOJA', 'otro')),
  official_id     text not null unique,               -- 'BOE-A-2022-4975'
  published_on    date not null,
  effective_from  date not null,
  effective_to    date,
  url             text not null check (url ~ '^https://'),
  -- Versión consolidada usada al importar (id de la última norma que la modifica).
  consolidated_as_of text,
  imported_at     timestamptz,
  modifies_norm_id uuid references public.curriculum_norms (id),
  check ((scope = 'estatal') = (region_code is null)),
  check (effective_to is null or effective_to >= effective_from)
);

-- ---------------------------------------------------------------------------
-- Versiones de currículo
-- ---------------------------------------------------------------------------
create table public.curriculum_versions (
  id             uuid primary key default gen_random_uuid(),
  scope          public.curriculum_scope not null,
  region_code    text check (region_code ~ '^ES-[A-Z]{2}$'),
  stage          public.curriculum_stage not null,
  name           text not null,
  effective_from date not null,
  effective_to   date,
  status         public.curriculum_status not null default 'borrador',
  notes          text,
  created_at     timestamptz not null default now(),
  check ((scope = 'estatal') = (region_code is null)),
  check (effective_to is null or effective_to >= effective_from)
);

create unique index curriculum_versions_unique
  on public.curriculum_versions (scope, coalesce(region_code, ''), stage, effective_from);

create table public.curriculum_version_norms (
  version_id uuid not null references public.curriculum_versions (id) on delete cascade,
  norm_id    uuid not null references public.curriculum_norms (id),
  role       text not null check (role in ('base', 'desarrollo', 'modificacion')),
  primary key (version_id, norm_id)
);

-- ---------------------------------------------------------------------------
-- Competencias clave y descriptores operativos (perfil de salida)
-- ---------------------------------------------------------------------------
create table public.key_competences (
  id          uuid primary key default gen_random_uuid(),
  version_id  uuid not null references public.curriculum_versions (id) on delete cascade,
  code        text not null check (code ~ '^[A-Z]{2,6}$'),     -- 'CCL', 'STEM'
  name        text not null,
  description text,
  position    smallint not null,
  unique (version_id, code)
);

create table public.operational_descriptors (
  id                uuid primary key default gen_random_uuid(),
  version_id        uuid not null references public.curriculum_versions (id) on delete cascade,
  key_competence_id uuid not null references public.key_competences (id) on delete cascade,
  code              text not null check (code ~ '^[A-Z]{2,6}[0-9]{1,2}(\.[0-9])?$'), -- 'STEM1', 'CPSAA1.1'
  text              text not null,
  position          smallint not null,
  unique (version_id, code)
);

-- ---------------------------------------------------------------------------
-- Materias, competencias específicas, criterios y saberes básicos
-- ---------------------------------------------------------------------------
create table public.curriculum_subjects (
  id             uuid primary key default gen_random_uuid(),
  version_id     uuid not null references public.curriculum_versions (id) on delete cascade,
  source_norm_id uuid not null references public.curriculum_norms (id),
  code           text not null check (code ~ '^[a-z0-9]+(-[a-z0-9]+)*$'), -- 'matematicas-i'
  name           text not null,
  -- Cursos en los que se imparte (1-4 ESO, 1-2 Bachillerato); vacío = sin determinar.
  courses        smallint[] not null default '{}',
  introduction   text,
  position       smallint not null,
  unique (version_id, code)
);

create table public.specific_competences (
  id          uuid primary key default gen_random_uuid(),
  subject_id  uuid not null references public.curriculum_subjects (id) on delete cascade,
  number      smallint not null check (number > 0),
  statement   text not null,
  description text,
  unique (subject_id, number)
);

create table public.specific_competence_descriptors (
  specific_competence_id uuid not null references public.specific_competences (id) on delete cascade,
  descriptor_id          uuid not null references public.operational_descriptors (id) on delete cascade,
  primary key (specific_competence_id, descriptor_id)
);

create table public.evaluation_criteria (
  id                     uuid primary key default gen_random_uuid(),
  subject_id             uuid not null references public.curriculum_subjects (id) on delete cascade,
  specific_competence_id uuid not null references public.specific_competences (id) on delete cascade,
  code                   text not null check (code ~ '^[0-9]{1,2}\.[0-9]{1,2}$'), -- '1.1'
  text                   text not null,
  -- Agrupación tal como aparece en la norma ('Cursos de primero a tercero', 'Matemáticas A').
  course_group           text not null default '',
  variant                text not null default '',
  courses                smallint[] not null default '{}',
  position               smallint not null,
  unique (subject_id, variant, course_group, code)
);

create table public.basic_knowledge (
  id           uuid primary key default gen_random_uuid(),
  subject_id   uuid not null references public.curriculum_subjects (id) on delete cascade,
  parent_id    uuid references public.basic_knowledge (id) on delete cascade,
  level        smallint not null check (level between 1 and 4),  -- 1 bloque, 2 apartado, 3+ elemento
  code         text,                                              -- 'A', 'A.1'
  text         text not null,
  description  text,                                              -- texto explicativo del bloque o apartado
  course_group text not null default '',
  variant      text not null default '',
  courses      smallint[] not null default '{}',
  position     smallint not null
);

create index specific_competences_subject_idx on public.specific_competences (subject_id);
create index evaluation_criteria_subject_idx on public.evaluation_criteria (subject_id);
create index evaluation_criteria_competence_idx on public.evaluation_criteria (specific_competence_id);
create index basic_knowledge_subject_idx on public.basic_knowledge (subject_id);
create index basic_knowledge_parent_idx on public.basic_knowledge (parent_id);
create index curriculum_subjects_version_idx on public.curriculum_subjects (version_id);
create index operational_descriptors_kc_idx on public.operational_descriptors (key_competence_id);

-- Coherencia: el criterio pertenece a una competencia de su misma materia, y el
-- código del criterio empieza por el número de esa competencia.
create function public.check_criterion() returns trigger
language plpgsql set search_path = '' as $$
declare
  comp record;
begin
  select subject_id, number into comp
  from public.specific_competences where id = new.specific_competence_id;
  if comp.subject_id <> new.subject_id then
    raise exception 'El criterio % no pertenece a la materia de su competencia', new.code
      using errcode = 'check_violation';
  end if;
  if split_part(new.code, '.', 1)::int <> comp.number then
    raise exception 'El criterio % no corresponde a la competencia específica %', new.code, comp.number
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger evaluation_criteria_check before insert or update on public.evaluation_criteria
  for each row execute function public.check_criterion();

-- Coherencia: un descriptor vinculado a una competencia específica debe ser de la
-- misma versión de currículo que la materia.
create function public.check_competence_descriptor() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (
    select 1
    from public.specific_competences sc
    join public.curriculum_subjects s on s.id = sc.subject_id
    join public.operational_descriptors d on d.version_id = s.version_id
    where sc.id = new.specific_competence_id and d.id = new.descriptor_id
  ) then
    raise exception 'El descriptor no pertenece a la misma versión de currículo que la materia'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger specific_competence_descriptors_check
  before insert or update on public.specific_competence_descriptors
  for each row execute function public.check_competence_descriptor();

-- Coherencia: un saber hijo pertenece a la misma materia que su padre.
create function public.check_basic_knowledge() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.parent_id is not null and not exists (
    select 1 from public.basic_knowledge p
    where p.id = new.parent_id and p.subject_id = new.subject_id and p.level < new.level
  ) then
    raise exception 'Saber básico con padre inválido' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger basic_knowledge_check before insert or update on public.basic_knowledge
  for each row execute function public.check_basic_knowledge();

-- ---------------------------------------------------------------------------
-- Privilegios y seguridad por filas: solo lectura para usuarios autenticados.
-- ---------------------------------------------------------------------------
revoke all on public.curriculum_norms, public.curriculum_versions, public.curriculum_version_norms,
  public.key_competences, public.operational_descriptors, public.curriculum_subjects,
  public.specific_competences, public.specific_competence_descriptors,
  public.evaluation_criteria, public.basic_knowledge from anon, authenticated;

grant select on public.curriculum_norms, public.curriculum_versions, public.curriculum_version_norms,
  public.key_competences, public.operational_descriptors, public.curriculum_subjects,
  public.specific_competences, public.specific_competence_descriptors,
  public.evaluation_criteria, public.basic_knowledge to authenticated;

alter table public.curriculum_norms                enable row level security;
alter table public.curriculum_versions             enable row level security;
alter table public.curriculum_version_norms        enable row level security;
alter table public.key_competences                 enable row level security;
alter table public.operational_descriptors         enable row level security;
alter table public.curriculum_subjects             enable row level security;
alter table public.specific_competences            enable row level security;
alter table public.specific_competence_descriptors enable row level security;
alter table public.evaluation_criteria             enable row level security;
alter table public.basic_knowledge                 enable row level security;

create policy read_all on public.curriculum_norms                for select to authenticated using (true);
create policy read_all on public.curriculum_versions             for select to authenticated using (true);
create policy read_all on public.curriculum_version_norms        for select to authenticated using (true);
create policy read_all on public.key_competences                 for select to authenticated using (true);
create policy read_all on public.operational_descriptors         for select to authenticated using (true);
create policy read_all on public.curriculum_subjects             for select to authenticated using (true);
create policy read_all on public.specific_competences            for select to authenticated using (true);
create policy read_all on public.specific_competence_descriptors for select to authenticated using (true);
create policy read_all on public.evaluation_criteria             for select to authenticated using (true);
create policy read_all on public.basic_knowledge                 for select to authenticated using (true);
