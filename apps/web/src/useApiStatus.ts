import { useEffect, useState } from "react";
import { healthResponseSchema } from "@aulaia/shared";

export type ApiStatus =
  { state: "checking" } | { state: "online"; version: string } | { state: "offline" };

/** Comprueba si la API responde y cumple el contrato compartido. */
export function useApiStatus(url = "/api/health"): ApiStatus {
  const [status, setStatus] = useState<ApiStatus>({ state: "checking" });

  useEffect(() => {
    const controller = new AbortController();
    fetch(url, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((body: unknown) => {
        const parsed = healthResponseSchema.safeParse(body);
        setStatus(
          parsed.success ? { state: "online", version: parsed.data.version } : { state: "offline" },
        );
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus({ state: "offline" });
      });
    return () => controller.abort();
  }, [url]);

  return status;
}
