# 0019 – Keine Kommunikation mit dem Internet oder mit LLMs

- **Status:** angenommen
- **Datum:** 2026-12-20
- **Issue:** #59, ergänzt durch #190

## Kontext

Das Spiel wird allein und lokal gespielt. ADR 0009 legt fest, dass es eine statische Anwendung ohne Backend ist. „Keine Netzwerkzugriffe zur Laufzeit“ steht dort aber nur als Folge, nicht als eigene Regel. Die Auslieferung ist zurückgestellt und bekommt später einen neuen ADR, der ADR 0009 ersetzen kann. Der Grundsatz soll diesen Wechsel überstehen.

Gleichzeitig wird die Anwendung mit Unterstützung von KI entwickelt. Deshalb muss klar getrennt sein, was die Anwendung selbst tut und was nur beim Entwickeln passiert.

## Betrachtete Optionen

1. **Neuer, eigenständiger ADR**: Der Grundsatz steht für sich, mit Begründung und Geltungsbereich, und ist unabhängig von der Auslieferung.
2. **Ergänzung von ADR 0009**: weniger Dateien. Der Grundsatz hinge dann aber an einem ADR, der bei der Entscheidung über die Auslieferung ersetzt wird.

## Entscheidung

Option 1. **Die Anwendung kommuniziert zu keinem Zeitpunkt mit dem Internet oder mit LLMs.**

- **Keine Netzwerkzugriffe zur Laufzeit:**
  - keine Aufrufe von Servern oder APIs
  - keine Telemetrie oder Statistik
  - keine Fehlerberichte
  - keine automatischen Updates oder Versionsabfragen
- **Keine nachgeladenen Ressourcen von außen:** keine Bibliotheken aus einem CDN, keine Web-Schriften, keine externen Bilder.
- **Keine LLM- oder KI-Dienste in der Anwendung**, weder als Gegner noch für Texte oder Hilfsfunktionen. Die gegnerische KI ist regelbasiert mit festen Tendenzen und läuft vollständig lokal.
- **Alles, was die Anwendung braucht**, liegt in ihrem eigenen Bundle oder im lokalen Speicher des Browsers.
- **Keine Abhängigkeit mit Netzwerkzugriff zur Laufzeit** kommt hinzu.

### Geltungsbereich

Ausgeschlossen ist alles, was die Anwendung zur Laufzeit tut. Nicht darunter fallen:

- **das einmalige Laden des Bundles** von einem Host oder lokalen Server (siehe #48). Danach baut die Anwendung keine Verbindung mehr auf.
- **Entwicklungswerkzeuge:** Paketinstallation, CI, GitHub und Claude beim Entwickeln. Nichts davon wird Teil der Anwendung.
- **Export und Import von Spielständen per Datei** (ADR 0007). Dabei entsteht kein Netzwerkzugriff.
- **Tests und Skripte in `tools/`**: Sie gehören nicht zur Anwendung, laufen aber ebenfalls lokal und laden nichts aus dem Netz.

## Begründung

- **Datenschutz und Unabhängigkeit:** Ohne Verbindungen fließen keine Daten ab, und das Spiel funktioniert dauerhaft offline, unabhängig von fremden Diensten.
- **Determinismus und Testbarkeit:** Ohne Verbindungen gibt es keine Einflüsse von außen (ADR 0003, 0016).
- **Klarheit für Agenten:** Eine eigene Regel mit Geltungsbereich verhindert, dass jemand beim Entwickeln Abhängigkeiten oder Dienste mit Netzwerkzugriff einführt.

## Konsequenzen

- **Schriften, Grafiken und Bibliotheken** werden mit dem Build ausgeliefert. Externe Einbindungen sind nicht erlaubt.
- **Neue Laufzeit-Abhängigkeiten** werden darauf geprüft, ob sie Verbindungen aufbauen.
- **Funktionen, die Online-Dienste voraussetzen**, kommen nicht in Frage, etwa Online-Ranglisten, Cloud-Spielstände oder ein KI-Gegner über einen Dienst. Ein späterer Mehrspielermodus (offene Frage) bräuchte einen neuen ADR, der diesen ersetzt.
- **Technische Absicherung** (#129, Details in den Code-Konventionen):
  - ESLint verbietet in Engine, `match-text` und App `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `RTCPeerConnection`, `navigator.sendBeacon` und `import()` von URLs.
  - Die gebaute Anwendung enthält eine **Content-Security-Policy** `default-src 'self'; connect-src 'none'` (nur im Build, nicht im Entwicklungsserver, weil dieser zum Neuladen eine WebSocket-Verbindung braucht). Der Browser blockiert damit auch Verbindungen aus Abhängigkeiten. Braucht eine künftige Funktion mehr (z. B. Worker, Daten-URLs oder Inline-Styles für die Match-Darstellung), wird die Richtlinie bewusst und mit Begründung erweitert, nie um Verbindungen nach außen.
  - Nach dem Build prüft `pnpm tool check-build-offline` HTML und CSS auf externe Verweise und das Vorhandensein der Richtlinie.
  - Laufzeit-Abhängigkeiten von Engine, `match-text` und App stehen in einer Freigabeliste (`tools/src/check-dependencies.ts`), die `pnpm lint` prüft.
- **ADR 0009 bleibt unverändert.** Seine Folge „keine Netzwerkzugriffe zur Laufzeit“ wird hier zur eigenständigen Regel.
