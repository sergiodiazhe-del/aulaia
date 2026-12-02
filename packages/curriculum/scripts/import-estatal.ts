/**
 * Importa el currículo estatal (RD 217/2022 y RD 243/2022) desde la API de
 * datos abiertos del BOE.
 *   pnpm --filter @aulaia/curriculum import:estatal            (descarga)
 *   pnpm --filter @aulaia/curriculum import:estatal --offline  (usa data/raw)
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { fetchConsolidated } from "../src/boe.js";
import { buildStateDataset } from "../src/dataset.js";
import { STATE_MIGRATION_FILE, stateMigrationSql } from "../src/sql.js";
import { STATE_NORMS } from "../src/sources.js";
import type { CurriculumDataset, Stage } from "../src/types.js";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const rawDir = join(root, "data", "raw");
const outDir = join(root, "data", "estatal");
mkdirSync(rawDir, { recursive: true });
mkdirSync(outDir, { recursive: true });
const offline = process.argv.includes("--offline");
const migrationPath = join(root, "..", "..", "supabase", "migrations", STATE_MIGRATION_FILE);
const datasets: CurriculumDataset[] = [];

for (const stage of ["ESO", "BACH"] as Stage[]) {
  const id = STATE_NORMS[stage].officialId;
  const rawPath = join(rawDir, `${id}.xml`);
  let xml: string;
  if (offline) {
    if (!existsSync(rawPath)) throw new Error(`Falta ${rawPath}`);
    xml = readFileSync(rawPath, "utf8");
  } else {
    xml = await fetchConsolidated(id);
    writeFileSync(rawPath, xml);
  }
  const ds = buildStateDataset(stage, xml);
  datasets.push(ds);
  writeFileSync(join(outDir, `${stage.toLowerCase()}.json`), JSON.stringify(ds, null, 2) + "\n");

  const count = (f: (s: (typeof ds.subjects)[number]) => number) =>
    ds.subjects.reduce((n, s) => n + f(s), 0);
  const countKnowledge = (xs: (typeof ds.subjects)[number]["knowledge"]): number =>
    xs.reduce((n, k) => n + 1 + countKnowledge(k.children), 0);
  console.log(`\n== ${stage} · ${ds.norm.number} (consolidado a ${ds.norm.consolidatedAsOf})`);
  console.log(
    `competencias clave ${ds.keyCompetences.length}, descriptores ${ds.keyCompetences.reduce((n, k) => n + k.descriptors.length, 0)}`,
  );
  console.log(
    `materias ${ds.subjects.length}, competencias específicas ${count((s) => s.competences.length)}, criterios ${count((s) => s.criteria.length)}, saberes ${count((s) => countKnowledge(s.knowledge))}`,
  );
  console.log(`avisos ${ds.warnings.length}`);
  for (const w of ds.warnings) console.log("  - " + w);
}

// Migración de datos: determinista (mismos datos, mismo SQL e identificadores).
writeFileSync(migrationPath, stateMigrationSql(datasets));
console.log(`\nMigración escrita en ${migrationPath}`);
