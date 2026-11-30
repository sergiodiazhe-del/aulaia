import { describe, expect, it } from "vitest";
import { healthResponseSchema } from "./health.js";

describe("healthResponseSchema", () => {
  it("acepta una respuesta correcta", () => {
    const r = healthResponseSchema.safeParse({
      status: "ok",
      service: "aulaia-api",
      version: "0.0.0",
      time: new Date().toISOString(),
    });
    expect(r.success).toBe(true);
  });

  it("rechaza una fecha inválida", () => {
    const r = healthResponseSchema.safeParse({
      status: "ok",
      service: "aulaia-api",
      version: "0.0.0",
      time: "ayer",
    });
    expect(r.success).toBe(false);
  });
});
