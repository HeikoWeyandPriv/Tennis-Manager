# Versuch: Match als Windows-Programm

Versuch zu Issue #191. Er zeigt, ob das Match unter Windows im eigenen Fenster flüssig läuft, und vergleicht zwei Hüllen um denselben Build. **Dieser Branch wird nicht gemergt**; er bleibt als Vorlage für M12 liegen. Plan und Ergebnis stehen im Issue.

| Datei                                             | Zweck                                                                            |
| ------------------------------------------------- | -------------------------------------------------------------------------------- |
| `tauri/`                                          | Hülle mit Tauri: nutzt WebView2, den in Windows eingebauten Edge-Kern            |
| `electron/`                                       | Hülle mit Electron: bringt Chromium mit                                          |
| `measure.js`                                      | zählt Starts und misst Startzeit und Bilder je Sekunde, Anzeige im Fenstertitel  |
| `prepare.mjs`                                     | legt den Build des Spiels in beide Hüllen                                        |
| `check-on-windows.ps1`                            | startet ein Programm mehrmals zur Probe und meldet Größe, Titel und Netzzugriffe |
| `.github/workflows/windows-versuch.yml` (im Repo) | baut und prüft beide bei jedem Push auf diesen Branch                            |

## Ausprobieren

1. Beim letzten Lauf von „Windows-Versuch“ unter „Actions“ die Dateien `Tennis-Manager-Tauri` und `Tennis-Manager-Electron` herunterladen (Anmeldung bei GitHub nötig).
2. Jedes ZIP in einen eigenen Ordner entpacken und dort `Tennis Manager.exe` starten. Die Programme sind nicht signiert; Windows warnt deshalb beim ersten Start („Weitere Informationen“, dann „Trotzdem ausführen“).
3. Ein Match ansehen, auch mit „Vorspulen bis Ende von: Match“.
4. Das Programm schließen und noch einmal starten: Im Titel steht dann „Start 2“.

Im Titel steht zum Beispiel „Tennis Manager (Tauri) · Start 2 · 0,8 s · 60 Bilder/s“. Die Startzeit läuft vom Start des Programms, bis der Platz zu sehen ist.

## Aufräumen

Die Programme installieren nichts. Es bleiben nur ihre Daten zurück: `%LOCALAPPDATA%\de.tennis-manager.experiment` (Tauri) und `%APPDATA%\Tennis Manager` (Electron).
