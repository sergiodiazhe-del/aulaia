# Registro de funcionalidades — AulaIA

Estados: `Pendiente` · `En diseño` · `En desarrollo` · `En pruebas` · `Completada` · `Bloqueada`

Una funcionalidad solo pasa a **Completada** cuando funciona de verdad y tiene sus pruebas (unitarias, integración, funcionales, permisos y, si aplica, sincronización y responsive). Una integración externa solo se marca Completada tras probarla contra el servicio real.

| Módulo              | Funcionalidad                                 | Fase  | Estado     | Notas                                                                                                   |
| ------------------- | --------------------------------------------- | ----- | ---------- | ------------------------------------------------------------------------------------------------------- |
| Fundamentos         | Monorepo y CI                                 | 1     | Completada | CI #1 en verde en GitHub (30/11/2026)                                                                   |
| Fundamentos         | Migraciones de base de datos                  | 1     | Completada | Aplicada en Supabase (aulaia-dev) el 02/12/2026                                                         |
| Fundamentos         | Autenticación (Google, email, MFA)            | 1     | En diseño  |                                                                                                         |
| Fundamentos         | Organizaciones, centros, roles, RLS           | 1     | En pruebas | 23 pruebas locales; en Supabase: 7 tablas con RLS y 13 políticas. Prueba con usuarios reales en tarea 5 |
| Fundamentos         | Auditoría                                     | 1     | En pruebas | Solo inserción; aplicada en Supabase. Prueba con usuarios reales en tarea 5                             |
| Fundamentos         | Diseño global, temas, navegación              | 1     | En diseño  | Prototipos Fase 0                                                                                       |
| Fundamentos         | PWA + sincronización sin conexión             | 1     | En diseño  | Depende de D-05                                                                                         |
| Currículo           | Modelo versionado (normas, vigencias)         | 1     | En diseño  |                                                                                                         |
| Currículo           | Carga estatal (RD 217/2022, RD 243/2022)      | 1     | Pendiente  |                                                                                                         |
| Currículo           | Carga Castilla-La Mancha                      | 1     | Pendiente  | D-03                                                                                                    |
| 1 · Panel           | Widgets personalizables                       | 1–4   | En diseño  |                                                                                                         |
| 2 · Cuaderno        | Rejilla (prueba técnica)                      | 2     | Pendiente  |                                                                                                         |
| 2 · Cuaderno        | Grupos, alumnos, clases, importación CSV/XLSX | 2     | Pendiente  |                                                                                                         |
| 2 · Cuaderno        | Columnas tipadas, pestañas, fórmulas          | 2     | En diseño  |                                                                                                         |
| 2 · Cuaderno        | Edición masiva, historial                     | 2     | Pendiente  |                                                                                                         |
| 2 · Cuaderno        | Asistencia, plano de aula                     | 2     | Pendiente  |                                                                                                         |
| 3 · Alumnos         | Ficha individual, adjuntos, seguimiento       | 2–3   | En diseño  |                                                                                                         |
| 4 · Evaluación      | Criterios, competencias, instrumentos         | 3     | En diseño  |                                                                                                         |
| 4 · Evaluación      | Rúbricas, listas de cotejo, escalas           | 3     | Pendiente  |                                                                                                         |
| 4 · Evaluación      | Informes individuales y de grupo              | 3     | Pendiente  |                                                                                                         |
| 5 · Organización    | Horarios, calendario escolar, eventos         | 4     | Pendiente  |                                                                                                         |
| 5 · Organización    | Google Calendar bidireccional                 | 4     | En diseño  | Requiere verificación Google                                                                            |
| 9 · Tareas          | Lista, calendario, Kanban, recurrencias       | 4     | En diseño  |                                                                                                         |
| 6 · Programación    | Programaciones y situaciones de aprendizaje   | 5     | Pendiente  |                                                                                                         |
| 7 · Documentación   | Textos, hojas, presentaciones, PDF            | 5     | Pendiente  |                                                                                                         |
| 8 · IA              | Pasarela IA + seudonimización                 | 4     | En diseño  |                                                                                                         |
| 8 · IA              | Asistente general y 14 agentes                | 6     | En diseño  |                                                                                                         |
| 8 · IA              | Integración 4Docent (enlaces)                 | 6     | Pendiente  |                                                                                                         |
| 8 · IA              | Integración 4Docent (conector oficial)        | 6     | Bloqueada  | Sin API pública; requiere autorización de 4Docent                                                       |
| 10 · Analítica      | Estadísticas e interpretación IA              | 7     | Pendiente  |                                                                                                         |
| 11 · Administración | Usuarios, roles, grupos de trabajo            | 1 / 7 | En diseño  |                                                                                                         |
| Distribución        | Tauri (escritorio), Capacitor (móvil)         | 8     | Pendiente  |                                                                                                         |
| Distribución        | Despliegue, copias, restauración              | 8     | Pendiente  |                                                                                                         |
