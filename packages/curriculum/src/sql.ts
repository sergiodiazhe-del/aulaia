import { v5 as uuidv5 } from "uuid";
import type { CurriculumDataset, KnowledgeItem, Stage } from "./types.js";

/** Espacio de nombres fijo: los mismos datos generan siempre los mismos identificadores. */
const NAMESPACE = "6f1c1d1e-5a39-4c55-9c3e-8a7f0b2d4e10";

export function stableId(...parts: (string | number)[]): string {
  return uuidv5(parts.join("|"), NAMESPACE);
}

function lit(value: string | null | undefined): string {
  if (value === null || value === undefined || value === "") return "null";
  return `'${value.replace(/'/g, "''")}'`;
}

function arr(nums: number[]): string {
  return `'{${nums.join(",")}}'`;
}

function insert(table: string, columns: string[], rows: string[][]): string {
  if (!rows.length) return "";
  const values = rows.map((r) => `  (${r.join(", ")})`).join(",\n");
  return `insert into public.${table} (${columns.join(", ")}) values\n${values};\n\n`;
}

export interface SqlOptions {
  /** Nombre visible de la versión. */
  versionName: string;
  /** Fecha desde la que se aplica la versión (por defecto, la de entrada en vigor de la norma). */
  effectiveFrom?: string;
  notes?: string;
}

/** Genera el SQL que carga un conjunto de datos de currículo estatal como versión en borrador. */
export function datasetToSql(ds: CurriculumDataset, opts: SqlOptions): string {
  const n = ds.norm;
  const normId = stableId("norm", n.officialId);
  const versionId = stableId("version", "estatal", ds.stage, n.officialId);
  let sql = `-- ${ds.stage}: ${n.title}\n-- Fuente: ${n.url} (consolidado a ${n.consolidatedAsOf ?? "texto original"})\n\n`;

  sql += insert(
    "curriculum_norms",
    [
      "id",
      "scope",
      "rank",
      "number",
      "title",
      "journal",
      "official_id",
      "published_on",
      "effective_from",
      "url",
      "consolidated_as_of",
      "imported_at",
    ],
    [
      [
        lit(normId),
        "'estatal'",
        lit(n.rank),
        lit(n.number),
        lit(n.title),
        lit(n.journal),
        lit(n.officialId),
        lit(n.publishedOn),
        lit(n.effectiveFrom),
        lit(n.url),
        lit(n.consolidatedAsOf),
        "now()",
      ],
    ],
  );
  sql += insert(
    "curriculum_versions",
    ["id", "scope", "stage", "name", "effective_from", "status", "notes"],
    [
      [
        lit(versionId),
        "'estatal'",
        lit(ds.stage),
        lit(opts.versionName),
        lit(opts.effectiveFrom ?? n.effectiveFrom),
        "'borrador'",
        lit(opts.notes),
      ],
    ],
  );
  sql += insert(
    "curriculum_version_norms",
    ["version_id", "norm_id", "role"],
    [[lit(versionId), lit(normId), "'base'"]],
  );

  // Competencias clave y descriptores
  const descriptorIds = new Map<string, string>();
  const kcRows: string[][] = [];
  const descRows: string[][] = [];
  ds.keyCompetences.forEach((kc, i) => {
    const kcId = stableId(versionId, "kc", kc.code);
    kcRows.push([
      lit(kcId),
      lit(versionId),
      lit(kc.code),
      lit(kc.name),
      lit(kc.description),
      String(i + 1),
    ]);
    kc.descriptors.forEach((d, j) => {
      const id = stableId(versionId, "desc", d.code);
      descriptorIds.set(d.code, id);
      descRows.push([lit(id), lit(versionId), lit(kcId), lit(d.code), lit(d.text), String(j + 1)]);
    });
  });
  sql += insert(
    "key_competences",
    ["id", "version_id", "code", "name", "description", "position"],
    kcRows,
  );
  sql += insert(
    "operational_descriptors",
    ["id", "version_id", "key_competence_id", "code", "text", "position"],
    descRows,
  );

  // Materias
  const subjRows: string[][] = [];
  const compRows: string[][] = [];
  const linkRows: string[][] = [];
  const critRows: string[][] = [];
  const knowRows: string[][] = [];
  ds.subjects.forEach((s, i) => {
    const subjectId = stableId(versionId, "subject", s.code);
    subjRows.push([
      lit(subjectId),
      lit(versionId),
      lit(normId),
      lit(s.code),
      lit(s.name),
      arr(s.courses),
      lit(s.introduction),
      String(i + 1),
    ]);
    const compIds = new Map<number, string>();
    for (const c of s.competences) {
      const id = stableId(subjectId, "comp", c.number);
      compIds.set(c.number, id);
      compRows.push([
        lit(id),
        lit(subjectId),
        String(c.number),
        lit(c.statement),
        lit(c.description),
      ]);
      for (const code of c.descriptors) {
        const d = descriptorIds.get(code);
        if (!d) throw new Error(`${s.name} ${c.number}: descriptor desconocido ${code}`);
        linkRows.push([lit(id), lit(d)]);
      }
    }
    s.criteria.forEach((c, j) => {
      const compId = compIds.get(c.competence);
      if (!compId) throw new Error(`${s.name} ${c.code}: competencia ${c.competence} inexistente`);
      const id = stableId(subjectId, "crit", c.variant, c.courseGroup, c.code);
      critRows.push([
        lit(id),
        lit(subjectId),
        lit(compId),
        lit(c.code),
        lit(c.text),
        quoted(c.courseGroup),
        quoted(c.variant),
        arr(c.courses),
        String(j + 1),
      ]);
    });
    let pos = 0;
    const walk = (k: KnowledgeItem, parentId: string | null, path: string) => {
      const id = stableId(subjectId, "know", path);
      knowRows.push([
        lit(id),
        lit(subjectId),
        lit(parentId),
        String(k.level),
        lit(k.code),
        lit(k.text),
        lit(k.description),
        quoted(k.courseGroup),
        quoted(k.variant),
        arr(k.courses),
        String(++pos),
      ]);
      k.children.forEach((ch, idx) => walk(ch, id, `${path}/${idx}`));
    };
    s.knowledge.forEach((k, idx) => walk(k, null, `${k.variant}|${k.courseGroup}|${idx}`));
  });
  sql += insert(
    "curriculum_subjects",
    ["id", "version_id", "source_norm_id", "code", "name", "courses", "introduction", "position"],
    subjRows,
  );
  sql += insert(
    "specific_competences",
    ["id", "subject_id", "number", "statement", "description"],
    compRows,
  );
  sql += insert(
    "specific_competence_descriptors",
    ["specific_competence_id", "descriptor_id"],
    linkRows,
  );
  sql += insert(
    "evaluation_criteria",
    [
      "id",
      "subject_id",
      "specific_competence_id",
      "code",
      "text",
      "course_group",
      "variant",
      "courses",
      "position",
    ],
    critRows,
  );
  sql += insert(
    "basic_knowledge",
    [
      "id",
      "subject_id",
      "parent_id",
      "level",
      "code",
      "text",
      "description",
      "course_group",
      "variant",
      "courses",
      "position",
    ],
    knowRows,
  );
  return sql;
}

/** Texto obligatorio (columnas not null con '' por defecto). */
function quoted(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

export const STATE_MIGRATION_FILE = "20261202130000_curriculo_estatal.sql";

const VERSION_NAMES: Record<Stage, string> = {
  ESO: "ESO · enseñanzas mínimas estatales (RD 217/2022)",
  BACH: "Bachillerato · enseñanzas mínimas estatales (RD 243/2022)",
};

const HEADER = `-- =============================================================================
-- AulaIA · Migración 3: currículo estatal (enseñanzas mínimas)
-- -----------------------------------------------------------------------------
-- GENERADO por packages/curriculum/scripts/import-estatal.ts a partir del texto
-- consolidado del BOE (API de datos abiertos). No editar a mano: corregir el
-- importador y regenerar. Las versiones quedan en estado 'borrador' hasta su
-- revisión.
-- =============================================================================

`;

/** Migración completa del currículo estatal (ESO y Bachillerato), determinista. */
export function stateMigrationSql(datasets: CurriculumDataset[]): string {
  const body = datasets
    .map((ds) => {
      const pending = ds.subjects.flatMap((s) =>
        s.competences.flatMap((c) =>
          (c.unresolvedDescriptors ?? []).map((d) => `${s.name} ${c.number}: ${d}`),
        ),
      );
      const notes = [
        "Importado del texto consolidado del BOE. Pendiente de revisión docente.",
        pending.length
          ? `Referencias a descriptores inexistentes en la norma (sin vincular): ${pending.join("; ")}.`
          : "",
      ]
        .filter(Boolean)
        .join(" ");
      return datasetToSql(ds, { versionName: VERSION_NAMES[ds.stage], notes });
    })
    .join("");
  return HEADER + body.trimEnd() + "\n";
}
