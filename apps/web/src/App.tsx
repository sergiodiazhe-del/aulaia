import { useApiStatus } from "./useApiStatus.js";

const LABELS = {
  checking: "Comprobando conexión con el servidor…",
  online: "Servidor conectado",
  offline: "Sin conexión con el servidor",
} as const;

export function App() {
  const api = useApiStatus();
  return (
    <main>
      <h1>AulaIA</h1>
      <p role="status">
        {LABELS[api.state]}
        {api.state === "online" ? ` (v${api.version})` : ""}
      </p>
    </main>
  );
}
