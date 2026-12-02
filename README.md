# AulaIA

Plataforma integral de gestión docente para ESO y Bachillerato (nombre de trabajo).

**Estado:** Fase 1 (fundamentos), tarea 1 terminada: estructura del proyecto, pruebas e integración continua.

## Documentación

- [Propuesta Fase 0](docs/fase-0/propuesta.html): análisis, arquitectura, modelo de datos, prototipos, costes, plan y decisiones.
- [Registro de decisiones](docs/DECISIONES.md)
- [Registro de funcionalidades](docs/FUNCIONALIDADES.md)

## Estructura

```
apps/
  api/      API (TypeScript + Hono)
  web/      Aplicación web (React + Vite)
packages/
  shared/   Esquemas y utilidades compartidas (Zod, identificadores UUIDv7)
```

## Requisitos

- Node.js 24 o superior (ver `.nvmrc`)
- pnpm (`npm install -g pnpm`)

## Comandos

```powershell
pnpm install      # instalar dependencias
pnpm dev          # API en :8787 y web en :5173 (la web llama a la API por /api)
pnpm check        # formato, lint, tipos, pruebas y build (lo mismo que ejecuta la CI)
pnpm test         # solo pruebas
pnpm --filter @aulaia/curriculum import:estatal  # reimportar el currículo estatal del BOE y regenerar su migración
```
