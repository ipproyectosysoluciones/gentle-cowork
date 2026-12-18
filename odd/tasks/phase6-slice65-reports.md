# Phase 6, Slice 6.5 — Generador de Reportes

**Base:** `dev` @ `b4f1c8c` (Phase 6.1-6.4 completados + Phase 7 + Phase 8.1-8.2)
**Alcance aprobado:** ROADMAP Phase 6 slice 6.5 — "Generador de reportes — avance desde blackboard+contrato: % entregables, SLA status, evidencias, justificaciones; formatos business + técnico"
**Branch:** `feat/phase6-slice65-reports` (desde dev)
**Delivery:** slice ~400 líneas, revisión nativa (NO riesgo alto — reporte, no lógica de contrato)
**Runner:** Vitest

---

## Specs

- **S1 (ROADMAP 6.5, verbatim):** "Generador de reportes — avance desde blackboard+contrato: % entregables, SLA status, evidencias, justificaciones; formatos business + técnico"
- **S2 (hereda de 6.1/6.2/6.3/6.4):** Fuentes de datos: `ProjectContract` (entregables, criterios, plazos, presupuesto), `UsageLedger` (modelCalls, tokens, wallTime), `TaskContract.history` (estado, gates, evidence), `ContractStore.changelog` (versiones, auditoría)
- **S3 (formatos):** Dos salidas: (a) **business** — resumen ejecutivo: % completado, SLA health, budget burn, risks; (b) **technical** — detalle por entregable: criteria status, gate evidence, usage breakdown, changelog refs
- **S4 (integración):** Función pura `generateReport(contract, blackboardSnapshot, options)` — sin side effects; testable sin runtime
- **S5 (guardas, hereda 6.4):** configurable por contrato; default business + technical; onError: fail-closed

---

## Tasks

- [x] **T1** [S1, S2] Workflow doc: este archivo — diseño del reporte, fuentes, formatos, integración con blackboard/contract. **El workflow doc PRIMERO, revisión del dueño, recién entonces TDD.** ✅ APROBADO
- [x] **T2** [S3, S4] `src/reports.ts` — `generateReport(contract, blackboard, options)` con tipos `ReportOptions { format: 'business' | 'technical' | 'both'; includeEvidences: boolean; includeChangelog: boolean }` y salida `ProjectReport { generatedAt, contractId, summary, deliverables[], budgetUsage, slaStatus, evidences[], changelog[] }`; tests RED→GREEN primero.
- [x] **T3** [S3] Tests de integración: reporte con contrato T8 (fixture), contrato vacío, contrato con gates paused/exceeded, contrato sin usage.
- [x] **T4** [S5] Auditoría de cobertura del gate ANTES de la entrega: árbol limpio, candidate 511 líneas (implementación + tests) contra `origin/dev`, suite 503 passing, typecheck limpio.
- [x] **T5** [S5] Revisión nativa opcional (NO riesgo alto — reporte es read-only). No solicitada.

---

## Log

- **L1 (2026-12-17, dueño — este doc):** Inicio slice 6.5. Phase 6.1-6.4 completados y mergeados. Phase 7 completada. Phase 8.2 mergeada hoy. Phase 8.3 bloqueada esperando 6.5+6.6.
- **L2 (2026-12-17, slice boundary):** slice 6.5 completado en 511 líneas (implementación + tests), excede norma ~400. Decisión del dueño: **boundary registrado en este commit** — el reporte es una función pura autocontenida con tests; dividirlo fragmentaría la lógica cohesiva y añadiría overhead de chained PRs sin valor. Suite 503 passing, typecheck limpio.
