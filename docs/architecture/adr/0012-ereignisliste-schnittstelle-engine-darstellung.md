# 0012 – Ereignisliste als Schnittstelle zwischen Engine und Darstellung

- **Status:** angenommen
- **Datum:** 2026-11-15
- **Issue:** #34
- **Ergänzt durch:** #51 (Koordinatenmodell), #139 (Koordinatensystem), #42 (Rechenmodell), #108 (Flugzeit und Zwischenwerte), #161 (Startpunkt und Endposition), #149 (Ankunft des Gegners, weitere Felder), #188 (Ausrollen des Balls), #189 (Laufwege beider Spieler), #106 und #201 (Volleypunkt), #202 (Schmetterball), #200 (Lauf zur Netzposition); Engine-Schnittstelle und M1-Ereignisse: siehe ADR 0015 (#74)

## Kontext

ADR 0003 legt fest, dass die Engine pro Punkt Ereignisse liefert und die Darstellung nichts erfindet. Die Darstellung eines Ballwechsels (siehe `docs/design/06-darstellung.md`) braucht dafür genaue Orte: Ein Marker am Aufsetzpunkt soll knappe Ausbälle erkennbar machen, auch außerhalb des Feldes. Die Zonen (3 × 3) reichen dafür nicht. Das Zonenmodell selbst wird in Issue #51 geklärt.

## Betrachtete Optionen

1. **Engine liefert den Aufsetzpunkt als Koordinate** (deterministisch aus dem Zufallsgenerator). Reproduzierbar, die Darstellung erfindet nichts.
2. **Engine liefert nur „Aus knapp / Aus weit“**, die Darstellung platziert den Marker selbst. Die Darstellung würde etwas erfinden und wäre nicht reproduzierbar.

## Entscheidung

Option 1. Die Ereignisliste je Punkt enthält pro Schlag mindestens: Spieler, Schlagtyp, Startposition, **Aufsetzpunkt** (Koordinate, auch außerhalb des Feldes), Ankunftsergebnis, Ausführungsqualität und Ergebnis (Netz, Aus, im Feld). Die Darstellung verwendet nur diese Werte.

Die genaue Form der Koordinaten und ein möglicher **optimaler Schlagort** sind **nicht** Teil dieser Entscheidung; sie hängen am Zonenmodell (Issue #51) und werden dort entschieden. Dieser ADR wird danach bei Bedarf ergänzt.

## Begründung

- Hält ADR 0003 ein: Engine deterministisch, Darstellung zeigt nur Berechnetes.
- Der Aufsetzpunkt wird einmal gewürfelt und lässt sich über Seed und Zustand exakt nachstellen.

## Geltungsbereich

- **Gilt bereits:** Ereignisliste je Punkt, Pflichtfelder je Schlag, Aufsetzpunkt als Koordinate (auch außerhalb des Feldes), Darstellung nutzt nur diese Werte.
- **Ergänzt durch #51:** Koordinaten in ganzen Dezimetern. Jedes Schlag-Ereignis enthält vier Punkte: Position des Schlägers beim Schlag (die „Startposition“), Aufsetzpunkt mit dem Merkmal „aufgesetzt ja/nein“ (bei Volley und Schmetterball der geplante Punkt), optimaler Schlagort für den Gegner und Endposition des Gegners. Beim Ausball gibt es keinen optimalen Schlagort, die Endposition des Gegners ist seine aktuelle Position; beim Netzball liefert die Engine den Punkt auf der Netzlinie. Die Ausführungsqualität ist schwach, solide oder stark; Netz ist ein eigenes Ergebnis, Aus folgt aus dem Aufsetzpunkt (siehe `docs/design/02-punktsimulation.md`).
- **Ergänzt durch #42:** Jedes Schlag-Ereignis enthält zusätzlich die **Geschwindigkeit** des Balls, damit die Darstellung das Tempo nicht erfindet. Eine Ausführungsqualität in Stufen (schwach, solide, stark) gibt es nicht mehr; die Ausführung liefert Netz ja/nein, Streuung und Geschwindigkeit. Die Ankunft ist eine Zahl (Ankunftsqualität); das Ankunftsergebnis im Ereignis ist das daraus abgeleitete Band (bequem, unter Druck, knapp, nicht erreicht). Zwischenwerte nach Issue #108.
- **Ergänzt durch #108:** Jedes Schlag-Ereignis enthält zusätzlich die **Flugzeit** des Balls. Die Geschwindigkeit dient der Anzeige und ist beim Aufschlag das Anfangstempo (#155), sie reicht für das Timing der Darstellung nicht aus. Dazu kommen **optional die Zwischenwerte** der Schlagauflösung (Liste in `docs/design/02-punktsimulation.md`, Abschnitt „Zwischenwerte“). Ob sie mitgeliefert werden, ändert das Ergebnis nicht; wie sie eingeschaltet werden, legt die Umsetzung fest.
- **Ergänzt durch #161:** Die Position des Schlägers ist der **Kontaktpunkt**, an dem der Ball ankam und von dem er startet; beim Aufschlag ist es die Aufschlagposition. Die **Endposition des Gegners** ist immer seine Position beim Eintreffen des Balls, auch bei bequemer Ankunft. Ausball und Netzball bleiben wie in #51 festgelegt. Ein Aufsetzpunkt außerhalb des Auslaufs wird an dessen Rand gesetzt.
- **Ergänzt durch #139:** Alle Koordinaten der Ereignisliste beziehen sich auf ein Koordinatensystem mit Nullpunkt in der Netzmitte, `y` nach oben und `x` nach rechts aus Sicht des Bildes. Sie sind absolut zum Platz, nicht relativ zum schlagenden Spieler (siehe `docs/design/02-punktsimulation.md`, Abschnitt „Koordinatensystem“).
- **Ergänzt durch #149:** Die Ankunft im Schlag-Ereignis ist die des **Gegners bei diesem Ball**. Das Ereignis erzählt den Ball damit vollständig: geschlagen, aufgesetzt, erreicht oder nicht. Wie der Schlagende selbst zum Ball kam, steht im Ereignis davor. Dazu kommen **Ergebnis** (im Feld, Linienball, Aus knapp, Aus weit, Netz) und **benannter Bereich**. Jeder Aufschlagversuch ist ein eigenes Ereignis mit der Nummer 1 oder 2. Die Zwischenwerte schaltet der Aufrufer ein, sonst fehlen sie. Das Merkmal „aufgesetzt“ ist bis zum Volley (#106) nur beim Netzball „nein“. Geschwindigkeiten stehen in m/s im Ereignis.
- **Ergänzt durch #188:** Der Weg des Balls endet im Ereignis am optimalen Schlagort, am Aufsetzpunkt im Aus oder an der Netzstelle. Das kurze Ausrollen nach dem Punktende ist die einzige Ausnahme, bei der die Darstellung etwas ergänzt (Grenzen siehe ADR 0003). Die Engine liefert dafür nichts.
- **Ergänzt durch #189:** Jedes Schlag-Ereignis enthält die **Laufwege beider Spieler** (`movements`), solange dieser Ball unterwegs ist: der Schlagende erholt sich, der Gegner läuft zum Ball. Ein Laufweg nennt Start und Ziel als Koordinaten sowie Beginn und Ende in Sekunden ab dem Schlag; vorher und nachher steht der Spieler. Reaktionszeit und Ausschwung stecken im Beginn. Bei Ausball und Netzball stehen beide, dann sind Start und Ziel gleich und beide Zeiten 0. Der Laufweg **ersetzt die Endposition des Gegners** als eigenes Feld; sie ist jetzt das Ziel seines Laufwegs. Die Engine stellt außerdem die Platzmaße (`COURT`) bereit, damit die Darstellung den Platz mit denselben Maßen zeichnet.
- **Ergänzt durch #106, #201 und #202:** Spielt der Gegner den Ball aus der Luft, nennt das Schlag-Ereignis zusätzlich den **Volleypunkt** (`volleyPoint` in der Ankunft des Gegners); sonst ist er `null`. „Aufgesetzt“ ist dann nein, der Aufsetzpunkt bleibt der geplante Punkt, der optimale Schlagort der nach dem Aufsetzen. Flugzeit und Laufweg enden am Volleypunkt, und der nächste Schlag startet dort. Volley und Schmetterball sind weitere Schlagtypen im Ereignis; die fünf Schlagtypen des Schlagmix haben einen eigenen Typ (`ShotMixType`). In den Zwischenwerten beider fehlt die Schlagwahl.
- **Ergänzt durch #200:** Der Laufweg des Schlagenden führt nach einem Rallyeschlag zur Erholungsposition oder, bei einem Netzangriff, zur Netzposition. Ein eigenes Feld für den Netzangriff gibt es nicht.

## Konsequenzen

- Die Punktsimulation muss pro Schlag einen Aufsetzpunkt bestimmen (siehe `docs/design/02-punktsimulation.md`).
- Die Ereignisliste wird zum öffentlichen, zu testenden Vertrag der Engine.
- Die Schlag-Ereignisse dieses ADR kommen ab M2 zu den Zählungs-Ereignissen aus ADR 0015 (Punkt, Game, Satz, Match, Changeover, Satzpause) hinzu.
- Das Koordinatenmodell (Issue #51) legt die Felder der Schlag-Ereignisse fest (siehe Geltungsbereich).
