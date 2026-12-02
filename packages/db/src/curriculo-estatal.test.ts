import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { as, createTestDb, createUser } from "./testdb.js";

// Comprueba que la migración generada carga exactamente lo que extrajo el importador.
const dataDir = join(fileURLToPath(new URL(".", import.meta.url)), "../../curriculum/data/estatal");

interface Knowledge {
  children: Knowledge[];
}
interface Dataset {
  norm: { officialId: string; consolidatedAsOf: string | null };
  keyCompetences: { descriptors: unknown[] }[];
  subjects: {
    competences: { descriptors: string[] }[];
    criteria: unknown[];
    knowledge: Knowledge[];
  }[];
}

const load = (f: string) => JSON.parse(readFileSync(join(dataDir, f), "utf8")) as Dataset;
const countKnowledge = (xs: Knowledge[]): number =>
  xs.reduce((n, k) => n + 1 + countKnowledge(k.children), 0);

const USER = "0193f4a0-0000-7000-8000-0000000000bb";
let db: PGlite;

beforeAll(async () => {
  db = await createTestDb();
  await createUser(db, USER, "docente@example.test");
});

async function counts(stage: "ESO" | "BACH") {
  const r = await db.query<Record<string, number>>(
    `select
       (select count(*) from public.key_competences k where k.version_id = v.id)::int as kcs,
       (select count(*) from public.operational_descriptors d where d.version_id = v.id)::int as descriptors,
       (select count(*) from public.curriculum_subjects s where s.version_id = v.id)::int as subjects,
       (select count(*) from public.specific_competences c join public.curriculum_subjects s on s.id = c.subject_id where s.version_id = v.id)::int as competences,
       (select count(*) from public.specific_competence_descriptors l join public.specific_competences c on c.id = l.specific_competence_id join public.curriculum_subjects s on s.id = c.subject_id where s.version_id = v.id)::int as links,
       (select count(*) from public.evaluation_criteria e join public.curriculum_subjects s on s.id = e.subject_id where s.version_id = v.id)::int as criteria,
       (select count(*) from public.basic_knowledge b join public.curriculum_subjects s on s.id = b.subject_id where s.version_id = v.id)::int as knowledge
     from public.curriculum_versions v where v.scope = 'estatal' and v.stage = $1`,
    [stage],
  );
  return r.rows[0]!;
}

describe.each([
  ["ESO", "eso.json"],
  ["BACH", "bach.json"],
] as const)("currículo estatal %s", (stage, file) => {
  const ds = load(file);

  it("se carga completo y coincide con lo importado", async () => {
    expect(await counts(stage)).toEqual({
      kcs: ds.keyCompetences.length,
      descriptors: ds.keyCompetences.reduce((n, k) => n + k.descriptors.length, 0),
      subjects: ds.subjects.length,
      competences: ds.subjects.reduce((n, s) => n + s.competences.length, 0),
      links: ds.subjects.reduce(
        (n, s) => n + s.competences.reduce((m, c) => m + c.descriptors.length, 0),
        0,
      ),
      criteria: ds.subjects.reduce((n, s) => n + s.criteria.length, 0),
      knowledge: ds.subjects.reduce((n, s) => n + countKnowledge(s.knowledge), 0),
    });
  });

  it("queda en borrador y vinculada a su norma con procedencia", async () => {
    const r = await db.query(
      `select v.status, n.official_id, n.consolidated_as_of, vn.role
       from public.curriculum_versions v
       join public.curriculum_version_norms vn on vn.version_id = v.id
       join public.curriculum_norms n on n.id = vn.norm_id
       where v.scope = 'estatal' and v.stage = $1`,
      [stage],
    );
    expect(r.rows).toEqual([
      {
        status: "borrador",
        official_id: ds.norm.officialId,
        consolidated_as_of: ds.norm.consolidatedAsOf,
        role: "base",
      },
    ]);
  });
});

describe("currículo estatal: contenido", () => {
  it("Matemáticas de ESO: criterio 1.1 de primero a tercero", async () => {
    const r = await db.query<{ text: string; courses: number[] }>(
      `select e.text, e.courses from public.evaluation_criteria e
       join public.curriculum_subjects s on s.id = e.subject_id
       join public.curriculum_versions v on v.id = s.version_id
       where v.stage = 'ESO' and s.code = 'matematicas' and e.code = '1.1' and e.variant = ''`,
    );
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0]!.text).toMatch(/^Interpretar problemas matemáticos/);
    expect(r.rows[0]!.courses).toEqual([1, 2, 3]);
  });

  it("Matemáticas A y B se asignan a cuarto (RD 217/2022, art. 9.1.e)", async () => {
    const r = await db.query<{ variant: string; courses: number[] }>(
      `select distinct e.variant, e.courses from public.evaluation_criteria e
       join public.curriculum_subjects s on s.id = e.subject_id
       join public.curriculum_versions v on v.id = s.version_id
       where v.stage = 'ESO' and s.code = 'matematicas' and e.variant <> '' order by 1`,
    );
    expect(r.rows).toEqual([
      { variant: "Matemáticas A", courses: [4] },
      { variant: "Matemáticas B", courses: [4] },
    ]);
  });

  it("Bachillerato conserva los descriptores subdivididos (CPSAA1.1)", async () => {
    const r = await db.query<{ code: string }>(
      `select d.code from public.operational_descriptors d
       join public.curriculum_versions v on v.id = d.version_id
       where v.stage = 'BACH' and d.code like 'CPSAA1%' order by 1`,
    );
    expect(r.rows.map((x) => x.code)).toEqual(["CPSAA1.1", "CPSAA1.2"]);
  });

  it("los saberes básicos forman un árbol coherente", async () => {
    const r = await db.query<{ n: number }>(
      `select count(*)::int as n from public.basic_knowledge c
       left join public.basic_knowledge p on p.id = c.parent_id
       where (c.level = 1) <> (c.parent_id is null) or (p.id is not null and p.level >= c.level)`,
    );
    expect(r.rows[0]!.n).toBe(0);
  });

  it("un docente autenticado lo puede consultar", async () => {
    const r = await as(db, USER, (tx) =>
      tx.query<{ n: number }>("select count(*)::int as n from public.curriculum_subjects"),
    );
    expect(r.rows[0]!.n).toBe(load("eso.json").subjects.length + load("bach.json").subjects.length);
  });
});
