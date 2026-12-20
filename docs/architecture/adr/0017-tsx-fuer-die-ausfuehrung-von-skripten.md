# 0017 – `tsx` für die Ausführung der Skripte in `tools/`

- **Status:** angenommen
- **Datum:** 2026-12-20
- **Issue:** #100
- **Offene Klärung:** –

## Kontext

`pnpm tool <name>` startete `tools/run.ts` bisher mit reinem `node` (Type Stripping, ab Node 22.18; `docs/architecture/overview.md`). Node verlangt dabei Dateiendungen in relativen Importen. Die Engine importiert intern ohne Endung (z. B. `./rng/rng`), wie es für Vite und Vitest üblich ist. Skripte in `tools/` konnten die Engine deshalb nicht laden, obwohl sie sie nutzen müssen (Test-Punktquelle und Spielstandverlauf für M1, später Massentest und Textprotokoll, ADR 0008).

## Betrachtete Optionen

1. **`tsx` als Entwicklungsabhängigkeit.** `pnpm tool` startet damit. Keine Änderung an der Engine, eine zusätzliche Abhängigkeit.
2. **Dateiendungen `.ts` in allen relativen Importen der Engine.** Kein neues Paket, aber eine Konvention für den ganzen Code und eine Abweichung vom üblichen Vite-Stil.
3. **Engine vor dem Aufruf bauen** und das Ergebnis laden. Mehr Aufwand und langsamer im Alltag.

## Entscheidung

Option 1. Der Projektinhaber hat sie im Issue #100 festgelegt: `tsx` ist Entwicklungsabhängigkeit im Wurzel-`package.json`, `pnpm tool` führt `tsx tools/run.ts` aus. `@tennis-manager/engine` ist Workspace-Abhängigkeit von `tools`. Die Engine bleibt unverändert.

## Begründung

- Die Engine behält die Importe ohne Endung und bleibt unverändert; keine neue Konvention für den ganzen Code.
- Kein Build-Schritt vor dem Aufruf.
- `tsx` ist nur ein Entwicklungswerkzeug; es gelangt nicht in die ausgelieferte Anwendung und nicht in die Engine.

## Konsequenzen

- Eine zusätzliche Entwicklungsabhängigkeit (`tsx`); diese Entscheidung ersetzt die Aussage in `overview.md`, Node selbst führe die Skripte aus.
- Skripte in `tools/` importieren die Engine über `@tennis-manager/engine` (öffentliche Schnittstelle, ADR 0003). Importe innerhalb von `tools/` behalten die Endung `.ts`, `erasableSyntaxOnly` bleibt gesetzt.
- `engines.node` bleibt `>=22.18`.
