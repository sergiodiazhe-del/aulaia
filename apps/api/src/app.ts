import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import type { HealthResponse } from "@aulaia/shared";

export const API_VERSION = "0.0.0";

export function createApp() {
  const app = new Hono();

  app.use("*", secureHeaders());

  app.get("/health", (c) => {
    const body: HealthResponse = {
      status: "ok",
      service: "aulaia-api",
      version: API_VERSION,
      time: new Date().toISOString(),
    };
    return c.json(body);
  });

  app.notFound((c) => c.json({ error: "not_found" }, 404));

  app.onError((err, c) => {
    console.error(err);
    return c.json({ error: "internal_error" }, 500);
  });

  return app;
}
