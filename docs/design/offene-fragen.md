# Offene Fragen

## Match-Loop

- **Gegnerische KI:** Wie erkennt sie Muster des Spielers? Wie und wie stark passt sie ihre Tendenzen beim Changeover an? Welche Rolle spielt die Spielintelligenz dabei?
- **Druck, Wichtigkeit, mentale Stärke und Momentum:** Wie wirken sie auf die Ergebnisse des Rechenmodells, und wie hängen sie zusammen (Dämpfung durch die Lage, Bezug auf den einzelnen Spieler, Wirkung je mentaler Stärke)? Wird in Issue #38 geklärt.
- **Weitere Zählformate:** Die Variante „Standard“ ist festgelegt (zwei Gewinnsätze, Tiebreak in allen Sätzen, Einstand mit Vorteil). M1 bleibt bewusst bei den drei Parametern Gewinnsätze, Games pro Satz und Tiebreak-Punkte (Issue #94). Damit lassen sich ein Entscheidungssatz ohne Tiebreak, ein Tiebreak erst bei 12:12 und ein Match-Tiebreak statt eines dritten Satzes nicht abbilden; das wird nach dem MVP eigens entschieden. Offen: Welche realen Turnierformate kommen dazu (andere Gewinnsätze, Games pro Satz, Tiebreak-Punkte), und wie wird einem Match sein Zählformat zugeordnet, z. B. über das Turnier?
- **Herkunft der Attribute im fertigen Spiel:** Im MVP gibt es drei Archetypen und eine Einstiegsmaske (siehe [05 Attribute](05-attribute.md)). Im fertigen Spiel kommen die Attribute aus dem Spielkontext; offen ist, woher sie dort konkret kommen (Karriere, Turnier, vorbereitete Profile) und ob die Maske bleibt. Der Match-Start wird in Issue #35 geklärt.

## Darstellung

- **Kommentarzeile nach dem MVP:** Textbausteine und Mustererkennung für Ballwechsel, inklusive Kommentare wie „wirkt müde“ (siehe [06 Darstellung](06-darstellung.md)). Im MVP nicht enthalten.

## Simulation

- **Wirkung der Beläge:** Sand, Rasen und Hartplatz beeinflussen die Ausführung der Schlagtypen (siehe [02 Punktsimulation](02-punktsimulation.md)). Offen: Wie stark wirkt jeder Belag je Typ? Beeinflusst der Belag zusätzlich Ankunft, Laufwege oder Energieverbrauch? Wie wird einem Match sein Belag zugeordnet, z. B. über das Turnier?
- **Extremer Schlagmix:** Steht ein Schlagtyp auf 100 %, bleibt der Situationsfilter wirkungslos, weil auf 100 % hochgerechnet wird. Wie damit umgegangen wird, klärt Issue #45.
- **Cross-Tendenz und Körperaufschlag:** Ob es einen Regler für Cross-Duelle und einen Aufschlag auf den Körper gibt, klärt Issue #45.
- **Konter-Dynamik:** Ob und wie Konter-Beziehungen zwischen Schlagtypen (und der Rückhandtyp gegen hohen Topspin) wirken. Issue #144.
- **Regler ganz auf „Grundlinie halten“:** Auch bei Häufigkeit 0 läuft ein Spieler ans Netz, wenn er den Ball weit vor der Grundlinie spielt, weil die Position mitzählt. Ob der Regler auch das verhindern soll, klärt Issue #45 (M6).
- **Passierschlag:** Braucht er eine eigene Zielwahl, z. B. näher an die Seitenlinie oder flach vor die Füße? Zu beurteilen beim Zusehen in M4 (Issue #106).
- **Erreichbarkeit von Stopps:** Ein Stop im Feld wird bisher praktisch nie erreicht. Issue #198.
- **Lob gegen Netzspieler:** Steht der Gegner vor der Aufschlaglinie, verliert der Lobber den Punkt fast immer; nur direkt am Netz gelingt der Lob öfter. Issue #212. Weniger Tempo bei schlechter Ankunft (Issue #213) hilft dem Lob, löst die Frage aber nicht allein.
- **Tagesform:** Favoriten gewinnen in echt seltener, als es ihr Punktvorteil erwarten lässt. Der Massentest in M5 zeigt, ob die Simulation dafür eine Tagesform braucht. Überraschungen entstehen immer aus der Berechnung, nie aus einem Skript (Issue #43).
- **Laufgeschwindigkeit:** Die seitliche Bewegung wirkt beim Zusehen etwas langsam. Ob sie schneller werden soll, zeigt der Massentest in M5 (Issue #43).
- **Slice-Ablenkung:** In welche Richtung und wie stark ein Slice nach dem Aufsetzen abweicht. Vorerst ist sie null (Issue #161).
- **Umfang von Energie und Momentum im MVP:** Das Konzept ist vollständig beschrieben. Welche Teile (Abklingen, abnehmender Zuwachs, Comeback-Ausschläge, abgestufte Ausschläge, schwächere Regeneration bei langen Matches) im MVP aktiv sind, wird später entschieden.

## Darstellung

- **Größe der Figuren und Schlagort:** Die Figuren sind größer gezeichnet, als die Engine rechnet. Passen optimale Entfernung und Ankunft zum Bild, oder braucht es später eine Anpassung? Zu beurteilen beim Zusehen (Issue #189).
- **Ablaufmodus und Ansichtsmodus:** Wie spielen Ablaufmodus, Vorspulen und „Sofort zum Ergebnis“ mit den Ansichtsmodi zusammen (M8, z. B. Vorspulen neben „Games überspringen“)? Und halten Vorspulen und „Sofort zum Ergebnis“ beim Changeover an, sobald man dort eingreifen kann (M6)? Siehe [01 Match-Loop](01-match-loop.md#ablaufmodus-und-vorspulen), Issue #188.
- **Globale Einstellung für das Animationstempo:** Im MVP gilt die Stufe nur pro Match. Offen ist, ob sie später als globale Spieleinstellung gespeichert wird (würde die Persistenz berühren, ADR 0007).
- **Richtwert für die Matchdauer:** Bewusst kein Zeitziel im MVP; ob und welcher Richtwert später gilt, wird nach dem ersten spielbaren Prototyp aus gemessener Spielzeit abgeleitet.
- **Sound:** Im MVP nicht enthalten (Issue #50). Schiedsrichteransage des Spielstands und weitere Geräusche kommen im Design noch nicht vor; eigenes Issue nach dem MVP.
- **Optional später:** Händigkeit und Rückhandtyp könnten sich in der Spielerfigur zeigen (kein MVP-Muss, nicht entschieden).

## Später

- **Coaches:** Welche Coach-Typen gibt es, und was verbessern sie? (Idee aus der Konzeptphase: Coaches verbessern vor allem die Qualität der Informationen beim Changeover.)
- **Karriereebene:** Turnierkalender, Training, Finanzen, Ranking.
- **Situative Taktikregeln:** z. B. „bei Breakbällen sicherer spielen“.
- **Spielintelligenz:** Soll sie später durch Matcherfahrung wachsen?
- **Start-Energie über mehrere Matches:** Ermüdung innerhalb eines Turniers.
- **Mehrspielermodus:** vorerst nicht vorgesehen – das Spiel wird allein gespielt und hat kein Backend (ADR 0009). Würde ein neues ADR erfordern.
- **Auslieferung:** Wie wird das Spiel später ausgeliefert und gestartet (z. B. PWA oder Desktop-App mit Tauri)? Bewusst zurückgestellt (ADR 0009).
