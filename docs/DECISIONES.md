# Registro de decisiones — AulaIA

Cada decisión estructural se registra aquí con su estado. Solo las marcadas **Aprobada** se ejecutan.

Estados: `Propuesta` · `Aprobada` · `Rechazada` · `Sustituida`

| ID   | Decisión                      | Recomendación                                                                                                                                         | Estado   | Fecha      |
| ---- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ---------- |
| D-01 | Nombre del producto           | «AulaIA» como nombre de trabajo; definitivo antes de Fase 8                                                                                           | Aprobada | 2026-11-30 |
| D-02 | Público inicial               | Profesor individual, arquitectura multi-centro preparada                                                                                              | Aprobada | 2026-11-30 |
| D-03 | Comunidad autónoma de partida | Castilla-La Mancha (Decreto 82/2022 ESO y Decreto 83/2022 Bachillerato, ambos modificados en 2024; referencias exactas a verificar en DOCM al cargar) | Aprobada | 2026-11-30 |
| D-04 | Arquitectura general          | Monolito modular local-first: React/TS + Tauri + Capacitor, API TypeScript (Hono), PostgreSQL                                                         | Aprobada | 2026-11-30 |
| D-05 | Trabajo sin conexión          | Sí, desde Fase 1, con PowerSync                                                                                                                       | Aprobada | 2026-11-30 |
| D-06 | Proveedor BD y autenticación  | Supabase región UE (gratis en desarrollo, Pro en piloto)                                                                                              | Aprobada | 2026-11-30 |
| D-07 | Plataformas y orden           | Web/PWA desde Fase 1; instaladores en Fase 8                                                                                                          | Aprobada | 2026-11-30 |
| D-08 | Proveedor de IA por defecto   | Claude vía pasarela intercambiable; Mistral/local como alternativa                                                                                    | Aprobada | 2026-11-30 |
| D-09 | Permisos Google Calendar      | `calendar.app.created` + importación solo lectura opcional; sin escritura en el calendario principal                                                  | Aprobada | 2026-11-30 |
| D-10 | IA y datos de alumnos         | Nivel 0 por defecto, nivel 1 (seudonimizado) activable, nivel 2 solo con contrato de centro                                                           | Aprobada | 2026-11-30 |
| D-11 | Integración 4Docent           | Agentes propios + enlaces; solicitud formal para conector OAuth                                                                                       | Aprobada | 2026-11-30 |
| D-12 | Editor de documentos          | TipTap + Univer con exportación DOCX/ODT/PDF; ONLYOFFICE opcional                                                                                     | Aprobada | 2026-11-30 |
| D-13 | Estilo visual                 | Dirección de los prototipos de la Fase 0                                                                                                              | Aprobada | 2026-11-30 |
| D-14 | Repositorio                   | Git + GitHub privado + GitHub Actions                                                                                                                 | Aprobada | 2026-11-30 |
| D-15 | Modelo de negocio             | Dejar abierto; límites por plan configurables, sin pagos en Fase 1                                                                                    | Aprobada | 2026-11-30 |

Detalle y alternativas de cada decisión: [fase-0/propuesta.html](fase-0/propuesta.html), apartado 14.

## Notas técnicas (decisiones menores, sin necesidad de aprobación)

| Fecha      | Nota                                                                                                                                                                                                                                                         |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 2026-11-30 | TypeScript fijado en 6.x: typescript-eslint aún no soporta TypeScript 7. Revisar al publicarse soporte.                                                                                                                                                      |
| 2026-11-30 | Node.js 26 como versión de referencia (`.nvmrc`), mínimo 24. pnpm 12 con lista explícita de paquetes autorizados a ejecutar scripts de instalación (`allowBuilds`).                                                                                          |
| 2026-11-30 | Pruebas de base de datos sin Docker: se usará Postgres embebido (PGlite) en las pruebas y un proyecto Supabase de desarrollo para el entorno local.                                                                                                          |
| 2026-12-02 | Currículo estatal: cuando el Anexo II no indica el curso de una materia, se toma del articulado (RD 217/2022, arts. 8–9; RD 243/2022, arts. 9–13) y se guarda la procedencia. Educación en Valores Cívicos y Éticos queda sin curso: lo fija cada comunidad. |
| 2026-12-02 | Currículo estatal: erratas del BOE en referencias a descriptores. Solo se corrige la inequívoca (Música ESO, «CCE3» → «CCEC3»); las 7 dudosas de Bachillerato quedan sin vincular y anotadas en la versión para revisión.                                    |
| 2026-12-02 | La migración de datos del currículo se genera con el importador y una prueba impide editarla a mano. Se guarda el XML original del BOE en el repositorio como fuente auditable.                                                                              |
