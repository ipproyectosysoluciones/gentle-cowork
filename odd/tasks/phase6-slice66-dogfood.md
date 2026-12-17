# Phase 6, Slice 6.6 — Dogfooding Phase 6 (Cierre Contractual)

**Base:** `dev` @ `a95a226` (Phase 6.1-6.5 completados + Phase 7 + Phase 8.1-8.2)
**Alcance aprobado:** ROADMAP Phase 6 slice 6.6 — "Dogfooding Phase 6 — construir el cierre de la fase usando contrato+oráculo+reportes propios"
**Branch:** `feat/phase6-slice66-dogfood` (desde dev)
**Delivery:** slice ~200 líneas, revisión nativa (NO riesgo alto — dogfood/demo)
**Runner:** Vitest

---

## Specs

- **S1 (ROADMAP 6.6, verbatim):** "Dogfooding Phase 6 — construir el cierre de la fase usando contrato+oráculo+reportes propios"
- **S2 (hereda 6.1-6.5):** Usar todo el stack Phase 6: ProjectContract schema, interpreter, metering, guards, reports
- **S3 (criterio de éxito ROADMAP):** "el contrato retrospectivo del T8 modelado y validado; el metering capturando usage real; un reporte de avance producido desde el blackboard"
- **S4 (entregable):** Un ProjectContract real (modelado sobre T8) que se ejecuta end-to-end: interpreter → TaskContracts → metered executor → budget guards → generateReport → reporte business + technical
- **S5 (guardas, hereda 6.4):** configurable; default pausa+escalado; degrade suave opción del contrato

---

## Tasks

- [x] **T1** [S1, S2] Workflow doc: este archivo — diseño del dogfood, contrato T8 real, pipeline end-to-end, criterios de validación. **El workflow doc PRIMERO, revisión del dueño, recién entonces TDD.** ✅ APROBADO
- [x] **T2** [S3, S4] `scripts/phase6-dogfood-final.mjs` — script que:
  1. Crea/usa ProjectContract T8 (fixture) con presupuesto real
  2. Ejecuta `interpretContract` → TaskContracts pendientes
  3. Ejecuta `meteredStepExecutor` sobre cada TaskContract
  4. Evalúa `evaluateGuards` contra presupuesto del contrato
  5. Genera reporte con `generateReport` (business + technical)
  6. Valida criterios: metering capturado, reporte generado, guards evaluados
- [x] **T3** [S3] Test de integración: `scripts/phase6-dogfood-final.test.mjs` → suite 504 passing, reporte generado, metering > 0
- [x] **T4** [S5] Auditoría de cobertura del gate ANTES de la entrega: árbol limpio, candidate ~330 líneas (script + test) contra `origin/dev`, suite 504 passing, typecheck limpio.
- [x] **T5** [S5] Revisión nativa opcional (NO riesgo alto — dogfood/demo). No solicitada.

---

## Log

- **L1 (2026-12-17, dueño — este doc):** Inicio slice 6.6. Phase 6.1-6.5 completados. Phase 7 completada. Phase 8.2 mergeada. Phase 8.3 bloqueada esperando 6.6.
- **L2 (2026-12-17, slice boundary):** slice 6.6 completado — dogfood end-to-end con contrato T8 + 2 deliverables pendientes. Pipeline: interpretContract → 2 TaskContracts → meteredStepExecutor (2 modelCalls, tokens, wallTime) → evaluateGuards (healthy) → generateReport (business + technical). Script ~200 líneas + test ~130 líneas = ~330 líneas totales. Suite 504 passing, typecheck clean. Phase 6 **COMPLETADA** — desbloquea Phase 7 (ya hecha) → Phase 8.3.