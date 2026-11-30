import { describe, expect, it } from "vitest";
import { isId, newId } from "./ids.js";

describe("newId", () => {
  it("genera UUIDv7 válidos", () => {
    expect(isId(newId())).toBe(true);
  });

  it("genera identificadores únicos y ordenados por tiempo", () => {
    const ids = Array.from({ length: 1000 }, () => newId());
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual(ids);
  });

  it("rechaza valores que no son UUIDv7", () => {
    expect(isId("not-an-id")).toBe(false);
    expect(isId(42)).toBe(false);
    expect(isId("9b2c0f3e-6f1a-4c3b-8a2d-1e5f6a7b8c9d")).toBe(false); // v4
  });
});
