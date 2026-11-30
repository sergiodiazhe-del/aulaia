import { describe, expect, it } from "vitest";
import { healthResponseSchema } from "@aulaia/shared";
import { createApp } from "./app.js";

describe("API", () => {
  const app = createApp();

  it("GET /health responde con el contrato compartido", async () => {
    const res = await app.request("/health");
    expect(res.status).toBe(200);
    expect(healthResponseSchema.safeParse(await res.json()).success).toBe(true);
  });

  it("aplica cabeceras de seguridad", async () => {
    const res = await app.request("/health");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("x-frame-options")).toBe("SAMEORIGIN");
  });

  it("devuelve 404 en JSON para rutas desconocidas", async () => {
    const res = await app.request("/no-existe");
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "not_found" });
  });
});
