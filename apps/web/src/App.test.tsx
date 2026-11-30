import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { App } from "./App.js";

function mockFetch(impl: () => Promise<Response>) {
  vi.stubGlobal("fetch", vi.fn(impl));
}

describe("App", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("muestra el servidor conectado cuando /health cumple el contrato", async () => {
    mockFetch(async () =>
      Response.json({
        status: "ok",
        service: "aulaia-api",
        version: "1.2.3",
        time: new Date().toISOString(),
      }),
    );
    render(<App />);
    expect(await screen.findByText("Servidor conectado (v1.2.3)")).toBeInTheDocument();
  });

  it("muestra sin conexión si la API falla", async () => {
    mockFetch(async () => new Response(null, { status: 500 }));
    render(<App />);
    expect(await screen.findByText("Sin conexión con el servidor")).toBeInTheDocument();
  });

  it("muestra sin conexión si la respuesta no cumple el contrato", async () => {
    mockFetch(async () => Response.json({ status: "ok" }));
    render(<App />);
    expect(await screen.findByText("Sin conexión con el servidor")).toBeInTheDocument();
  });
});
