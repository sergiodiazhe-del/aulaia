import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { PGlite, type Transaction } from "@electric-sql/pglite";

const here = fileURLToPath(new URL(".", import.meta.url));
const migrationsDir = join(here, "..", "..", "..", "supabase", "migrations");

export function migrationFiles(): string[] {
  return readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();
}

async function buildMigratedDb(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(readFileSync(join(here, "supabase-auth-stub.sql"), "utf8"));
  for (const file of migrationFiles()) {
    await db.exec(readFileSync(join(migrationsDir, file), "utf8"));
  }
  return db;
}

// Las migraciones se aplican una sola vez por archivo de pruebas; cada prueba
// arranca de una copia limpia de esa base de datos.
let snapshot: Promise<File | Blob> | undefined;

/** Base de datos en memoria con el stub de Supabase y todas las migraciones aplicadas. */
export async function createTestDb(): Promise<PGlite> {
  snapshot ??= buildMigratedDb().then(async (db) => {
    const dump = await db.dumpDataDir("none");
    await db.close();
    return dump;
  });
  return PGlite.create({ loadDataDir: await snapshot });
}

export async function createUser(db: PGlite, id: string, email: string, fullName?: string) {
  await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [
    id,
    email,
    JSON.stringify(fullName ? { full_name: fullName } : {}),
  ]);
}

type Role = "authenticated" | "anon";

/**
 * Ejecuta fn como lo haría una petición de Supabase: rol de base de datos
 * restringido y JWT con el usuario. Todo dentro de una transacción.
 */
export async function as<T>(
  db: PGlite,
  userId: string | null,
  fn: (tx: Transaction) => Promise<T>,
  role: Role = userId ? "authenticated" : "anon",
): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify(userId ? { sub: userId, role } : { role }),
    ]);
    await tx.exec(`set local role ${role}`);
    return fn(tx);
  });
}
