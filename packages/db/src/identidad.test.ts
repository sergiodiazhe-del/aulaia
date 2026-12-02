import { beforeEach, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { as, createTestDb, createUser } from "./testdb.js";

// Datos ficticios.
const ANA = "0193f4a0-0000-7000-8000-00000000000a"; // crea el centro
const BEA = "0193f4a0-0000-7000-8000-00000000000b"; // docente invitada
const CARLOS = "0193f4a0-0000-7000-8000-00000000000c"; // de otra organización

let db: PGlite;

async function createOrg(userId: string, name: string): Promise<string> {
  return as(db, userId, async (tx) => {
    const r = await tx.query<{ id: string }>(
      "insert into public.organizations (name, kind) values ($1, 'centro') returning id",
      [name],
    );
    return r.rows[0]!.id;
  });
}

async function addMember(adminId: string, orgId: string, userId: string, role: string) {
  await as(db, adminId, (tx) =>
    tx.query(
      "insert into public.memberships (organization_id, user_id, role) values ($1, $2, $3)",
      [orgId, userId, role],
    ),
  );
}

beforeEach(async () => {
  db = await createTestDb();
  await createUser(db, ANA, "ana@example.test", "Ana Ficticia");
  await createUser(db, BEA, "bea@example.test");
  await createUser(db, CARLOS, "carlos@example.test");
});

describe("perfiles", () => {
  it("se crean al registrarse, con el nombre o la parte local del email", async () => {
    const r = await db.query<{ id: string; display_name: string }>(
      "select id, display_name from public.profiles order by id",
    );
    expect(r.rows.map((p) => p.display_name)).toEqual(["Ana Ficticia", "bea", "carlos"]);
  });

  it("cada usuario ve solo su perfil si no comparte organización", async () => {
    const rows = await as(db, BEA, (tx) => tx.query("select id from public.profiles"));
    expect(rows.rows).toEqual([{ id: BEA }]);
  });

  it("los compañeros de organización se ven entre sí", async () => {
    const org = await createOrg(ANA, "IES Ficticio");
    await addMember(ANA, org, BEA, "docente");
    const rows = await as(db, BEA, (tx) => tx.query("select id from public.profiles order by id"));
    expect(rows.rows).toEqual([{ id: ANA }, { id: BEA }]);
  });

  it("nadie puede editar el perfil de otro", async () => {
    const org = await createOrg(ANA, "IES Ficticio");
    await addMember(ANA, org, BEA, "docente");
    const r = await as(db, ANA, (tx) =>
      tx.query("update public.profiles set display_name = 'X' where id = $1", [BEA]),
    );
    expect(r.affectedRows).toBe(0);
  });
});

describe("organizaciones", () => {
  it("quien crea una organización queda como administrador", async () => {
    const org = await createOrg(ANA, "IES Ficticio");
    const r = await as(db, ANA, (tx) =>
      tx.query("select role from public.memberships where organization_id = $1", [org]),
    );
    expect(r.rows).toEqual([{ role: "admin_organizacion" }]);
  });

  it("no se puede crear una organización a nombre de otro usuario", async () => {
    await expect(
      as(db, CARLOS, (tx) =>
        tx.query(
          "insert into public.organizations (name, kind, created_by) values ('X', 'centro', $1)",
          [ANA],
        ),
      ),
    ).rejects.toThrow();
  });

  it("aísla los datos entre organizaciones", async () => {
    await createOrg(ANA, "IES Ficticio");
    const rows = await as(db, CARLOS, (tx) => tx.query("select * from public.organizations"));
    expect(rows.rows).toHaveLength(0);
  });

  it("un docente ve su organización pero no puede modificarla", async () => {
    const org = await createOrg(ANA, "IES Ficticio");
    await addMember(ANA, org, BEA, "docente");
    const seen = await as(db, BEA, (tx) => tx.query("select name from public.organizations"));
    expect(seen.rows).toEqual([{ name: "IES Ficticio" }]);
    const upd = await as(db, BEA, (tx) =>
      tx.query("update public.organizations set name = 'Hackeado' where id = $1", [org]),
    );
    expect(upd.affectedRows).toBe(0);
  });

  it("los usuarios anónimos no tienen acceso", async () => {
    await createOrg(ANA, "IES Ficticio");
    await expect(
      as(db, null, (tx) => tx.query("select * from public.organizations")),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("centros y departamentos", () => {
  it("el administrador crea centros con su comunidad autónoma", async () => {
    const org = await createOrg(ANA, "IES Ficticio");
    await as(db, ANA, (tx) =>
      tx.query(
        "insert into public.schools (organization_id, name, school_code, region_code) values ($1, 'Sede', '45000001', 'ES-CM')",
        [org],
      ),
    );
    const r = await as(db, ANA, (tx) => tx.query("select region_code from public.schools"));
    expect(r.rows).toEqual([{ region_code: "ES-CM" }]);
  });

  it("rechaza códigos de comunidad mal formados", async () => {
    const org = await createOrg(ANA, "IES Ficticio");
    await expect(
      as(db, ANA, (tx) =>
        tx.query(
          "insert into public.schools (organization_id, name, region_code) values ($1, 'Sede', 'Castilla')",
          [org],
        ),
      ),
    ).rejects.toThrow(/check constraint/);
  });

  it("un docente no puede crear centros", async () => {
    const org = await createOrg(ANA, "IES Ficticio");
    await addMember(ANA, org, BEA, "docente");
    await expect(
      as(db, BEA, (tx) =>
        tx.query(
          "insert into public.schools (organization_id, name, region_code) values ($1, 'Sede', 'ES-CM')",
          [org],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("nadie puede crear centros en una organización ajena", async () => {
    const org = await createOrg(ANA, "IES Ficticio");
    await createOrg(CARLOS, "Otro centro");
    await expect(
      as(db, CARLOS, (tx) =>
        tx.query(
          "insert into public.schools (organization_id, name, region_code) values ($1, 'Intruso', 'ES-CM')",
          [org],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("un departamento no puede apuntar a un centro de otra organización", async () => {
    const orgA = await createOrg(ANA, "IES Ficticio");
    const schoolA = await as(db, ANA, async (tx) => {
      const r = await tx.query<{ id: string }>(
        "insert into public.schools (organization_id, name, region_code) values ($1, 'Sede', 'ES-CM') returning id",
        [orgA],
      );
      return r.rows[0]!.id;
    });
    const orgC = await createOrg(CARLOS, "Otro centro");
    await expect(
      as(db, CARLOS, (tx) =>
        tx.query(
          "insert into public.departments (organization_id, school_id, name) values ($1, $2, 'Matemáticas')",
          [orgC, schoolA],
        ),
      ),
    ).rejects.toThrow(/foreign key/);
  });
});

describe("membresías", () => {
  it("un docente no puede ascenderse a administrador", async () => {
    const org = await createOrg(ANA, "IES Ficticio");
    await addMember(ANA, org, BEA, "docente");
    const r = await as(db, BEA, (tx) =>
      tx.query("update public.memberships set role = 'admin_organizacion' where user_id = $1", [
        BEA,
      ]),
    );
    expect(r.affectedRows).toBe(0);
    await expect(
      as(db, BEA, (tx) =>
        tx.query(
          "insert into public.memberships (organization_id, user_id, role) values ($1, $2, 'admin_organizacion')",
          [org, BEA],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("un docente solo ve sus propias membresías", async () => {
    const org = await createOrg(ANA, "IES Ficticio");
    await addMember(ANA, org, BEA, "docente");
    const r = await as(db, BEA, (tx) => tx.query("select user_id from public.memberships"));
    expect(r.rows).toEqual([{ user_id: BEA }]);
  });

  it("no se puede dejar una organización sin administrador", async () => {
    const org = await createOrg(ANA, "IES Ficticio");
    await expect(
      as(db, ANA, (tx) =>
        tx.query("delete from public.memberships where organization_id = $1 and user_id = $2", [
          org,
          ANA,
        ]),
      ),
    ).rejects.toThrow(/al menos un administrador/);
  });

  it("con otro administrador, sí se puede retirar el primero", async () => {
    const org = await createOrg(ANA, "IES Ficticio");
    await addMember(ANA, org, BEA, "admin_organizacion");
    const r = await as(db, BEA, (tx) =>
      tx.query("delete from public.memberships where organization_id = $1 and user_id = $2", [
        org,
        ANA,
      ]),
    );
    expect(r.affectedRows).toBe(1);
  });

  it("no se puede trasladar una membresía a otro usuario", async () => {
    const org = await createOrg(ANA, "IES Ficticio");
    await addMember(ANA, org, BEA, "docente");
    await expect(
      as(db, ANA, (tx) =>
        tx.query("update public.memberships set user_id = $1 where user_id = $2", [CARLOS, BEA]),
      ),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("auditoría", () => {
  it("registra quién crea y modifica cada elemento", async () => {
    const org = await createOrg(ANA, "IES Ficticio");
    await addMember(ANA, org, BEA, "docente");
    await as(db, ANA, (tx) =>
      tx.query("update public.organizations set name = 'IES Renombrado' where id = $1", [org]),
    );
    const r = await as(db, ANA, (tx) =>
      tx.query<{ actor_id: string; action: string; table_name: string }>(
        "select actor_id, action, table_name from public.audit_log order by id",
      ),
    );
    expect(r.rows).toEqual([
      { actor_id: ANA, action: "insert", table_name: "organizations" },
      { actor_id: ANA, action: "insert", table_name: "memberships" },
      { actor_id: ANA, action: "insert", table_name: "memberships" },
      { actor_id: ANA, action: "update", table_name: "organizations" },
    ]);
  });

  it("un docente no puede leer la auditoría", async () => {
    const org = await createOrg(ANA, "IES Ficticio");
    await addMember(ANA, org, BEA, "docente");
    const r = await as(db, BEA, (tx) => tx.query("select * from public.audit_log"));
    expect(r.rows).toHaveLength(0);
  });

  it("los usuarios no pueden escribir en la auditoría", async () => {
    const org = await createOrg(ANA, "IES Ficticio");
    await expect(
      as(db, ANA, (tx) =>
        tx.query(
          "insert into public.audit_log (organization_id, action, table_name) values ($1, 'insert', 'x')",
          [org],
        ),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it("ni siquiera el propietario de la base de datos puede alterarla", async () => {
    await createOrg(ANA, "IES Ficticio");
    await expect(db.query("delete from public.audit_log")).rejects.toThrow(/no se puede modificar/);
    await expect(db.query("update public.audit_log set action = 'delete'")).rejects.toThrow(
      /no se puede modificar/,
    );
    await expect(db.query("truncate public.audit_log")).rejects.toThrow(/no se puede modificar/);
  });
});
