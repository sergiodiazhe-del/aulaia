import { beforeEach, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { as, createTestDb, createUser } from "./testdb.js";

const USER = "0193f4a0-0000-7000-8000-0000000000aa";
let db: PGlite;

/**
 * Inserta como propietario (lo que harían las migraciones de datos). Norma y
 * versión ficticias, distintas de las del currículo estatal ya cargado.
 */
async function one<T = { id: string }>(sql: string, params: unknown[] = []): Promise<T> {
  const r = await db.query<T>(sql, params);
  return r.rows[0]!;
}

async function seedMinimal() {
  const norm = await one(
    `insert into public.curriculum_norms (scope, rank, number, title, journal, official_id, published_on, effective_from, url)
     values ('estatal','real_decreto','999/2099','Norma ficticia de prueba','BOE','BOE-A-2099-0001','2099-01-01','2099-01-02','https://www.boe.es/')
     returning id`,
  );
  const version = await one(
    `insert into public.curriculum_versions (scope, stage, name, effective_from)
     values ('estatal','ESO','ESO · prueba','2099-09-01') returning id`,
  );
  const kc = await one(
    `insert into public.key_competences (version_id, code, name, position) values ($1,'STEM','Competencia STEM',3) returning id`,
    [version.id],
  );
  const desc = await one(
    `insert into public.operational_descriptors (version_id, key_competence_id, code, text, position)
     values ($1,$2,'STEM1','Utiliza métodos inductivos y deductivos…',1) returning id`,
    [version.id, kc.id],
  );
  const subject = await one(
    `insert into public.curriculum_subjects (version_id, source_norm_id, code, name, courses, position)
     values ($1,$2,'matematicas','Matemáticas','{1,2,3,4}',1) returning id`,
    [version.id, norm.id],
  );
  const comp = await one(
    `insert into public.specific_competences (subject_id, number, statement) values ($1,1,'Interpretar, modelizar y resolver problemas…') returning id`,
    [subject.id],
  );
  return { norm, version, kc, desc, subject, comp };
}

beforeEach(async () => {
  db = await createTestDb();
  await createUser(db, USER, "docente@example.test");
});

describe("currículo: integridad", () => {
  it("acepta un criterio coherente con su competencia", async () => {
    const s = await seedMinimal();
    await db.query(
      `insert into public.evaluation_criteria (subject_id, specific_competence_id, code, text, courses, position)
       values ($1,$2,'1.1','Interpretar problemas matemáticos…','{1,2,3}',1)`,
      [s.subject.id, s.comp.id],
    );
    const r = await db.query("select code from public.evaluation_criteria where subject_id = $1", [
      s.subject.id,
    ]);
    expect(r.rows).toEqual([{ code: "1.1" }]);
  });

  it("rechaza un criterio cuyo código no corresponde a la competencia", async () => {
    const s = await seedMinimal();
    await expect(
      db.query(
        `insert into public.evaluation_criteria (subject_id, specific_competence_id, code, text, position)
         values ($1,$2,'2.1','x',1)`,
        [s.subject.id, s.comp.id],
      ),
    ).rejects.toThrow(/no corresponde a la competencia/);
  });

  it("rechaza vincular un descriptor de otra versión de currículo", async () => {
    const s = await seedMinimal();
    const other = await one(
      `insert into public.curriculum_versions (scope, stage, name, effective_from)
       values ('estatal','BACH','Bachillerato · prueba','2099-09-01') returning id`,
    );
    const kc = await one(
      `insert into public.key_competences (version_id, code, name, position) values ($1,'STEM','STEM',3) returning id`,
      [other.id],
    );
    const foreign = await one(
      `insert into public.operational_descriptors (version_id, key_competence_id, code, text, position)
       values ($1,$2,'STEM1','otro',1) returning id`,
      [other.id, kc.id],
    );
    await expect(
      db.query("insert into public.specific_competence_descriptors values ($1,$2)", [
        s.comp.id,
        foreign.id,
      ]),
    ).rejects.toThrow(/misma versión/);
    await db.query("insert into public.specific_competence_descriptors values ($1,$2)", [
      s.comp.id,
      s.desc.id,
    ]);
  });

  it("exige comunidad autónoma en normas autonómicas y la prohíbe en las estatales", async () => {
    await expect(
      db.query(
        `insert into public.curriculum_norms (scope, rank, number, title, journal, official_id, published_on, effective_from, url)
         values ('autonomico','decreto','82/2022','x','DOCM','DOCM-x','2022-07-14','2022-07-15','https://docm.jccm.es')`,
      ),
    ).rejects.toThrow(/check constraint/);
    await expect(
      db.query(
        `insert into public.curriculum_norms (scope, region_code, rank, number, title, journal, official_id, published_on, effective_from, url)
         values ('estatal','ES-CM','real_decreto','1/2022','x','BOE','BOE-x','2022-01-01','2022-01-02','https://www.boe.es')`,
      ),
    ).rejects.toThrow(/check constraint/);
  });

  it("un saber básico no puede colgar de otra materia", async () => {
    const s = await seedMinimal();
    const other = await one(
      `insert into public.curriculum_subjects (version_id, source_norm_id, code, name, position)
       values ($1,$2,'musica','Música',2) returning id`,
      [s.version.id, s.norm.id],
    );
    const block = await one(
      `insert into public.basic_knowledge (subject_id, level, code, text, position) values ($1,1,'A','Sentido numérico',1) returning id`,
      [s.subject.id],
    );
    await expect(
      db.query(
        `insert into public.basic_knowledge (subject_id, parent_id, level, text, position) values ($1,$2,2,'x',1)`,
        [other.id, block.id],
      ),
    ).rejects.toThrow(/padre inválido/);
  });
});

describe("currículo: acceso", () => {
  it("cualquier usuario autenticado lo puede leer", async () => {
    const s = await seedMinimal();
    const r = await as(db, USER, (tx) =>
      tx.query("select name from public.curriculum_subjects where version_id = $1", [s.version.id]),
    );
    expect(r.rows).toEqual([{ name: "Matemáticas" }]);
  });

  it("los usuarios no pueden modificarlo", async () => {
    const s = await seedMinimal();
    await expect(
      as(db, USER, (tx) =>
        tx.query("update public.curriculum_subjects set name = 'X' where id = $1", [s.subject.id]),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      as(db, USER, (tx) => tx.query("delete from public.evaluation_criteria")),
    ).rejects.toThrow(/permission denied/);
  });

  it("los anónimos no lo pueden leer", async () => {
    await seedMinimal();
    await expect(
      as(db, null, (tx) => tx.query("select * from public.curriculum_subjects")),
    ).rejects.toThrow(/permission denied/);
  });
});
