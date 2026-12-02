import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildStateDataset } from "./dataset.js";
import { STATE_NORMS } from "./sources.js";
import { STATE_MIGRATION_FILE, stateMigrationSql } from "./sql.js";
import type { CurriculumDataset, KnowledgeItem, Stage } from "./types.js";

// Pruebas sobre el texto real del BOE guardado en data/raw (sin red).
const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const raw = (stage: Stage) =>
  readFileSync(join(root, "data/raw", `${STATE_NORMS[stage].officialId}.xml`), "utf8");
const saved = (stage: Stage) =>
  JSON.parse(
    readFileSync(join(root, "data/estatal", `${stage.toLowerCase()}.json`), "utf8"),
  ) as CurriculumDataset;

const flatten = (xs: KnowledgeItem[]): KnowledgeItem[] =>
  xs.flatMap((k) => [k, ...flatten(k.children)]);

describe.each(["ESO", "BACH"] as const)("currículo estatal %s", (stage) => {
  const ds = buildStateDataset(stage, raw(stage));

  it("los datos guardados coinciden con el importador (no se han editado a mano)", () => {
    expect(saved(stage)).toEqual(JSON.parse(JSON.stringify(ds)));
  });

  it("tiene las ocho competencias clave", () => {
    expect(ds.keyCompetences.map((k) => k.code)).toEqual([
      "CCL",
      "CP",
      "STEM",
      "CD",
      "CPSAA",
      "CC",
      "CE",
      "CCEC",
    ]);
  });

  it("cada criterio remite a una competencia específica de su materia", () => {
    for (const s of ds.subjects) {
      const numbers = new Set(s.competences.map((c) => c.number));
      for (const c of s.criteria)
        expect(numbers.has(c.competence), `${s.name} ${c.code}`).toBe(true);
    }
  });

  it("cada descriptor vinculado existe en el perfil de salida", () => {
    const known = new Set(ds.keyCompetences.flatMap((k) => k.descriptors.map((d) => d.code)));
    for (const s of ds.subjects)
      for (const c of s.competences)
        for (const d of c.descriptors) expect(known.has(d), `${s.name} ${d}`).toBe(true);
  });

  it("no repite códigos de materia, competencia ni criterio", () => {
    const codes = ds.subjects.map((s) => s.code);
    expect(new Set(codes).size).toBe(codes.length);
    for (const s of ds.subjects) {
      const nums = s.competences.map((c) => c.number);
      expect(new Set(nums).size, s.name).toBe(nums.length);
      const keys = s.criteria.map((c) => `${c.variant}|${c.courseGroup}|${c.code}`);
      expect(new Set(keys).size, s.name).toBe(keys.length);
    }
  });

  it("todos los criterios y saberes tienen curso, salvo los que fija la comunidad", () => {
    for (const s of ds.subjects) {
      if (s.code === "educacion-en-valores-civicos-y-eticos") continue;
      for (const c of s.criteria)
        expect(c.courses.length, `${s.name} ${c.code}`).toBeGreaterThan(0);
      for (const k of flatten(s.knowledge))
        expect(k.courses.length, `${s.name} ${k.text}`).toBeGreaterThan(0);
    }
  });

  it("solo quedan los avisos conocidos y revisados", () => {
    const known = [
      /^Segunda Lengua Extranjera: sin (competencias específicas|criterios de evaluación|saberes básicos)$/,
      /^Educación en Valores Cívicos y Éticos: sin cursos/,
      /errata de la norma\)$/,
      /que no existe; pendiente de revisión$/,
    ];
    for (const w of ds.warnings)
      expect(
        known.some((re) => re.test(w)),
        w,
      ).toBe(true);
  });
});

describe("migración SQL", () => {
  it("coincide con la que genera el importador (no se ha editado a mano)", () => {
    const sql = stateMigrationSql(
      (["ESO", "BACH"] as const).map((s) => buildStateDataset(s, raw(s))),
    );
    const file = readFileSync(
      join(root, "../../supabase/migrations", STATE_MIGRATION_FILE),
      "utf8",
    );
    expect(sql === file.replace(/\r\n/g, "\n")).toBe(true);
  });
});
