import { z } from "zod";

/** Respuesta de GET /health, compartida entre API y clientes. */
export const healthResponseSchema = z.object({
  status: z.literal("ok"),
  service: z.literal("aulaia-api"),
  version: z.string().min(1),
  time: z.iso.datetime(),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
