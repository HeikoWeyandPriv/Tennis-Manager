# 01 – Match-Loop

Dieses Dokument beschreibt den **Ablauf** eines Matches: wann Punkte gespielt werden, wann der Spieler eingreifen kann und was er dabei sieht. Wie ein einzelner Punkt entsteht, steht in [02 Punktsimulation](02-punktsimulation.md).

## Ablauf

1. **Vor dem Match:** Die Attribute beider Spieler werden festgelegt (im MVP frei einstellbar, siehe [05 Attribute](05-attribute.md)). Danach stellt der Spieler seine Tendenzen ein (Rallye, 1. Aufschlag, 2. Aufschlag, Return – siehe [04 Taktik](04-taktik.md)).
2. **Punkte spielen:** Die Simulation berechnet jeden Punkt. Je nach Ansichtsmodus wird er animiert oder übersprungen.
3. **Changeover:** Der Spieler sieht Statistiken, eigene Energie und Momentum und kann seine Tendenzen anpassen. Die gegnerische KI passt sich ebenfalls an.
4. **Wiederholen** bis zum Matchende.
5. **Nach dem Matchende:** Der Spieler sieht den Ergebnisbildschirm und entscheidet, wie es weitergeht (siehe [Nach dem Matchende](#nach-dem-matchende)).

Ein Match hat feste Rahmenbedingungen: das **Zählformat** (siehe unten) und den **Belag** (siehe [02 Punktsimulation](02-punktsimulation.md)).

## Zählung

Die Zählung folgt dem echten Tennis: Punkte im Game (0, 15, 30, 40, Einstand, Vorteil), Games im Satz, Sätze im Match. Steht es im Satz bei den Games unentschieden, entscheidet ein Tiebreak.

Aufschlag:

- Den **ersten Aufschläger** bestimmt immer ein **Münzwurf**, den die Engine einmal beim Match-Start aus dem Seed zieht (kein `Math.random`, siehe [ADR 0003](../architecture/adr/0003-trennung-engine-oberflaeche-darstellung.md)). Im MVP kann der Spieler ihn nicht wählen. Für Tests und Massentests kann die Match-Konfiguration den ersten Aufschläger zusätzlich vorgeben; diese Vorgabe ist nur eine Eingabe der Engine und nicht in der Oberfläche sichtbar. Die spätere Wahl von Aufschlag oder Return durch den Gewinner des Münzwurfs ist Issue #86.
- Der Aufschlag wechselt nach jedem Game.
- Jedes Game und jeder Tiebreak beginnt auf der **Einstandseite**. Danach wechselt die Aufschlagseite nach jedem Punkt, auch bei Einstand und Vorteil.
- Im Tiebreak schlägt ein Spieler den ersten Punkt auf, danach wechselt der Aufschlag alle zwei Punkte.
- Im folgenden Satz schlägt der Spieler auf, der im Tiebreak zuerst zurückgeschlagen hat.

### Match-Konfiguration

Die **Match-Konfiguration** ist die vollständige Eingabe, mit der die Engine ein Match beginnt:

- Zählformat (siehe unten)
- Belag
- beide Spieler mit allen Attributen einschließlich Körpergröße, Händigkeit und Rückhandtyp (Aufbau und Prüfung siehe [05 Attribute](05-attribute.md#spieler-in-der-match-konfiguration)); ab M6 auch mit Start-Tendenzen
- Balancing-Werte: Sie gelten für das ganze Match, auch wenn sie sich danach ändern (Issue #175)
- Seed
- optional: erster Aufschläger (nur für Tests und Massentests, sonst Münzwurf aus dem Seed)

**Stand der Umsetzung:** Die Engine nimmt alles außer dem Belag an. Er folgt später, die Start-Tendenzen kommen mit M6 (Issue #45).

**Platzhälften:** Spieler A beginnt immer auf der unteren Platzhälfte, Spieler B auf der oberen. Der Münzwurf bestimmt nur den ersten Aufschläger (Issue #175). Wann sie die Hälften tauschen, steht unter [Changeover-Rhythmus](#changeover-rhythmus).

Gleiche Match-Konfiguration einschließlich Seed ergibt exakt dasselbe Match, auch denselben Münzwurf. Zur Match-Konfiguration gehört die Händigkeit: Sie folgt nicht aus dem Seed.

### Zählformat

Wie ein Match gezählt wird, legt das **Zählformat** fest. Es besteht aus drei Parametern, die von Match zu Match verschieden sein können:

- **Gewinnsätze:** Sätze, die für den Matchgewinn nötig sind
- **Games pro Satz:** Games, die für einen Satzgewinn nötig sind (mit zwei Games Vorsprung); bei Gleichstand auf diesem Wert folgt der Tiebreak
- **Tiebreak-Punkte:** Punkte, die für den Tiebreak-Gewinn nötig sind (mit zwei Punkten Vorsprung)

Der Match-Start **lehnt ungültige Zählformate mit einem Fehler ab**. Mindestwerte: Gewinnsätze mindestens 1, Games pro Satz mindestens 1, Tiebreak-Punkte mindestens 3. Bei weniger als 3 Tiebreak-Punkten würde die Regel „Gleichstand ab Tiebreak-Punkte minus 2“ (siehe [Wichtigkeit von Punkten](#wichtigkeit-von-punkten)) schon bei 0:0 greifen.

Die Logik des Aufschlagspiels ist fest und gilt für jedes Format: Zählweise im Game mit Einstand und Vorteil, Aufschlagwechsel und Changeover-Rhythmus (siehe unten).

Aktuell definiert ist die Variante **Standard**: zwei Gewinnsätze, sechs Games pro Satz, Tiebreak bis sieben Punkte in jedem Satz. Weitere reale Turnierformate folgen später (siehe [Offene Fragen](offene-fragen.md)); das Zählformat ist deshalb bewusst als austauschbarer Parameter angelegt.

Die Grenze der drei Parameter ist bewusst akzeptiert: Ein Entscheidungssatz ohne Tiebreak, ein Tiebreak erst bei 12:12 oder ein Match-Tiebreak statt eines dritten Satzes lassen sich damit nicht abbilden (siehe [Offene Fragen](offene-fragen.md)).

## Changeover-Rhythmus

Der Rhythmus folgt dem echten Tennis:

- nach dem 1. Game eines Satzes
- danach alle zwei Games
- im Tiebreak alle 6 Punkte
- zusätzlich in jeder Satzpause

Am Satzende gibt es **nur die Satzpause und keinen zusätzlichen Changeover**, auch wenn die Zahl der Games ungerade ist (z. B. 6:3) oder der Satz im Tiebreak endet. Nach dem letzten Satz gibt es keine Satzpause, nur das Matchende. Im nächsten Satz gilt wieder der Rhythmus „nach dem 1. Game, danach alle zwei Games“.

**Seitenwechsel** (Issue #174): Bei jedem Changeover tauschen beide Spieler die Platzhälfte, auch im Tiebreak. In der Satzpause gilt die Regel des echten Tennis: Sie tauschen nur nach einem Satz mit **ungerader Zahl von Games** (z. B. 6:3 oder 7:6; der Tiebreak zählt als ein Game). Nach einem Satz mit gerader Zahl (z. B. 6:4) bleiben sie stehen und tauschen erst nach dem 1. Game des nächsten Satzes. Nach dem Matchende wird nicht mehr getauscht.

Das ergibt pro Satz etwa 5–7 Entscheidungsmomente.

Changeovers und Satzpausen haben zusätzlich eine spielmechanische Wirkung: Sie regenerieren Energie und lassen das Momentum abklingen (siehe [03 Energie & Momentum](03-energie-momentum.md)).

## Ansichtsmodi

| Modus                        | Verhalten                                                                                                                                      |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| **Alle Punkte** (Default)    | Jeder Punkt wird animiert.                                                                                                                     |
| **Nur entscheidende Punkte** | Nur Punkte, deren Wichtigkeit mindestens der Schwelle entspricht, werden animiert (siehe [Wichtigkeit von Punkten](#wichtigkeit-von-punkten)). |
| **Games überspringen**       | Ganze Aufschlagspiele werden berechnet, man sieht nur das Ergebnis.                                                                            |

Die Logik berechnet **immer** jeden Punkt vollständig. Der Ansichtsmodus entscheidet nur, was animiert wird.

Der Modus soll **während des Matches wechselbar** sein – spannt sich ein Satz zu, will man wieder jeden Punkt sehen.

### Startbild in M3

Bis es Menüs gibt (M9), beginnt jedes Match auf dem Startbild (Issue #190): Beide Spieler stehen bereit, der Ablaufmodus wird gewählt. Der zufällige **Seed** steht in einem Feld und lässt sich dort überschreiben, um ein bestimmtes Match anzusehen. Ist die Eingabe kein gültiger Seed, sagt eine Meldung das, und das Match lässt sich nicht starten. Ab M5 steht dort auch der Schalter für den Entwicklermodus (Issue #207, siehe [07 Entwickler-Werkzeuge](07-entwickler-werkzeuge.md#entwickleransicht-in-m5)).

### Ablaufmodus und Vorspulen

Festgelegt in Issue #188, sichtbar ab M3. Der **Ablaufmodus** bestimmt, ob das Match nach einem Punkt von selbst weitergeht:

| Modus               | Verhalten                                                                                                                              |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| **Durchlaufen**     | Der nächste Punkt folgt von selbst, bis zum Matchende.                                                                                 |
| **Punkt für Punkt** | Das Match wartet nach jedem Punkt auf dem [Schlussbild](06-darstellung.md#zwischen-den-punkten), bis der Spieler den nächsten auslöst. |

- Der Modus wird beim Start des Matches gewählt und ist **jederzeit wechselbar**. Der Wechsel wirkt sofort: Wer auf dem Schlussbild zu „Durchlaufen“ wechselt, wartet nicht noch einmal. Während des Vorspulens gilt der neue Modus, sobald das Vorspulen endet (Issue #190).
- **Vorspulen** zeigt das Match beschleunigt (Tempo siehe [Balancing](balancing.md#animationstempo)), wahlweise bis zum Ende des Aufschlagspiels, des Satzes oder des Matches. Jeder Punkt bleibt sichtbar. Am Ziel gelten wieder normales Tempo und der gewählte Ablaufmodus.
- Das Ziel lässt sich **während des Vorspulens wechseln**. Direkt nach einem Game ist das nächste Aufschlagspiel gemeint.
- Ein Tiebreak zählt als ein Game: Das Vorspulen bis zum Ende des Aufschlagspiels endet dort mit dem Tiebreak.
- Das Vorspulen lässt sich **jederzeit abbrechen**, auch im Ballwechsel. Danach gelten sofort normales Tempo und der gewählte Ablaufmodus.
- **Sofort zum Ergebnis** berechnet den Rest des Matches, ohne ihn zu zeigen, und springt zum Endstand. Der Platz zeigt dann das Schlussbild des letzten Punkts.
- Ablaufmodus, Vorspulen und „Sofort zum Ergebnis“ ändern nie das Ergebnis eines Matches.

Der Ablaufmodus ist unabhängig vom Ansichtsmodus: Der eine regelt, wann es weitergeht, der andere, was animiert wird. Wie beide zusammenspielen, sobald es die Ansichtsmodi und Eingriffe beim Changeover gibt, steht in [Offene Fragen](offene-fragen.md).

### Textprotokoll einblenden

Festgelegt in Issue #194 und #196, ab M3. Neben dem Match lässt sich das **Textprotokoll** jederzeit ein- und ausblenden, auch auf dem Startbild, in der Pause und beim Endstand. Es zeigt immer alle bisherigen Punkte und läuft im aktuellen Punkt Schlag für Schlag mit dem Bild mit, auch wenn es erst später eingeblendet wird. Die Detailtiefe ist jederzeit zwischen „Kurz“ und „Voll“ umschaltbar. Nach „Sofort zum Ergebnis“ ist es vollständig.

Beim Öffnen der Anwendung ist es ausgeblendet und steht auf „Kurz“. Mit einem neuen oder dem gleichen Match beginnt es von vorn; ob es eingeblendet ist und welche Detailtiefe gilt, bleibt erhalten. Kann ein Punkt nicht berechnet werden, bleiben die bisherigen stehen. Aussehen und Reihenfolge stehen in [06 Darstellung](06-darstellung.md#textprotokoll-neben-dem-platz).

### Geschwindigkeit und Pause

- Im MVP gibt es ab M8 einen **Geschwindigkeitsregler** für die Animation mit den Stufen **1x, 1,25x, 1,5x, 2x und 4x** (Startwerte, siehe [Balancing](balancing.md#animationstempo)). **1x** entspricht etwa der realen Geschwindigkeit eines Ballwechsels.
- Bis dahin läuft das Match mit 1x, schneller geht es nur mit dem [Vorspulen](#ablaufmodus-und-vorspulen).
- Es gibt **keinen festen Richtwert für die Matchdauer**. Die Dauer ergibt sich aus Ansichtsmodus und Geschwindigkeit.
- Der Regler ist **jederzeit wechselbar**, auch während eines Ballwechsels. Für die Wartezeiten zwischen den Punkten gilt für die Geschwindigkeit dieselbe Regel wie für das Spiel; was dort inhaltlich passiert, steht für M3 in [06 Darstellung](06-darstellung.md#zwischen-den-punkten) und wird für M8 in Issue #56 geklärt.
- Das Match kann **jederzeit pausiert** werden (nur Pause und Weiter, keine Taktikänderung). Die Pause friert auch Schlussbild und Pauseneinblendung ein; „Weiter“ setzt auch ein Vorspulen fort. Wer ein Ziel zum Vorspulen wählt oder wechselt, die Pauseneinblendung überspringt oder „Sofort zum Ergebnis“ nutzt, beendet damit die Pause (Issue #190). Wartet das Match ohnehin auf „Nächster Punkt“, gibt es keine Pause; eine bestehende endet dann.
- Die gewählte Stufe gilt im MVP **nur pro Match**; ein neues Match startet mit 1x. Eine globale Spieleinstellung ist später möglich.
- Tempo und Pause betreffen nur die Darstellung und ändern nie das Ergebnis eines Matches.

## Wichtigkeit von Punkten

Jeder Punkt hat eine **Wichtigkeit** (Stufe 0 bis 5): wie entscheidend er für das Gesamtmatch ist. Sie bezieht sich auf den **Punkt**, nicht auf einen Spieler, und ist eine reine Funktion des Spielstands. Die Engine legt die Wichtigkeit des zuletzt gespielten Punktes dennoch im Zustand ab und liefert sie im Punkt-Ereignis (ADR 0015); ein Test stellt sicher, dass sie zum Spielstand passt. Die Wichtigkeit ist **nicht gedämpft**: Wie stark die Lage (z. B. 5:0 im Satz mit drei Matchbällen) den Druck verändert, gehört nur in die Druck-Berechnung (Issue #38).

Es gilt immer die **höchste zutreffende Stufe**, es gibt keine Zuschläge. Ein Breakball oder Spielball, der zugleich den Satz oder das Match beenden kann, zählt als Satzball bzw. Matchball.

| Stufe | Punkt im normalen Game                                                                              | Punkt im Tiebreak                        |
| ----- | --------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| 5     | **Matchball:** Punkt kann das Match beenden                                                         | Matchball                                |
| 4     | **Satzball:** Punkt kann den Satz beenden                                                           | Satzball                                 |
| 3     | **Breakball:** Punkt kann das Aufschlagspiel des Gegners gewinnen (ohne Satz oder Match zu beenden) | Gleichstand ab „Tiebreak-Punkte minus 2“ |
| 2     | **Spielball:** Punkt kann das eigene Aufschlagspiel gewinnen (ohne Satz oder Match zu beenden)      | alle übrigen Tiebreak-Punkte             |
| 1     | 30:30 oder Einstand, in jedem Game                                                                  | –                                        |
| 0     | alle anderen Punkte                                                                                 | –                                        |

Tiebreak:

- Ein Tiebreak ist ein Game, daher gibt es dort keinen Breakball und keinen Spielball. Die Stufen 2 und 3 gelten dort direkt.
- Gleichstand zählt nur ab „Tiebreak-Punkte minus 2“ (Standard, Tiebreak bis 7: 5:5, 6:6, 7:7 …). Frühere Gleichstände wie 1:1 oder 3:3 haben Stufe 2.
- Der Zielwert kommt aus dem Zählformat, nicht fest aus dem Code.

Verwendung:

- **Ansicht:** Im Modus „Nur entscheidende Punkte“ wird ein Punkt animiert, wenn seine Wichtigkeit mindestens der **Schwelle** entspricht. Die Schwelle ist ein Konfigurationswert (siehe [Balancing](balancing.md)). Bei Schwelle 2 oder weniger wird jeder Tiebreak-Punkt animiert, bei Schwelle 3 nur Tiebreak-Gleichstände, Breakbälle, Satzbälle und Matchbälle.
- **Druck:** Die Wichtigkeit ist die Eingabe der Druck-Mechanik (siehe [03 Energie & Momentum](03-energie-momentum.md), Konzeption in Issue #38).

## Changeover-Bildschirm

### Statistiken (wie bei TV-Übertragungen)

| Statistik                          | Beide Spieler |
| ---------------------------------- | ------------- |
| Asse                               | ✓             |
| Doppelfehler                       | ✓             |
| 1. Aufschlag in %                  | ✓             |
| 2. Aufschlag in % (im Feld)        | ✓             |
| Gewonnene Punkte nach 1. Aufschlag | ✓             |
| Gewonnene Punkte nach 2. Aufschlag | ✓             |
| Winner                             | ✓             |
| Unerzwungene Fehler                | ✓             |
| Netzpunkte gewonnen / gespielt     | ✓             |
| Breakbälle genutzt                 | ✓             |
| Gewonnene Punkte gesamt            | ✓             |

Die **Quote 2. Aufschlag** ist der Anteil der 2. Aufschläge im Feld, also ohne Doppelfehler. Doppelfehler sind eine eigene Kategorie und zählen nicht als Unerzwungene Fehler.

### Zustand

- **Eigene Energie:** exakt sichtbar
- **Gegnerische Energie:** verborgen, nur indirekt erkennbar (siehe [06 Darstellung](06-darstellung.md))
- **Momentum:** sichtbar als gemeinsame Leiste

### Anpassung

Alle Taktik-Regler aus [04 Taktik](04-taktik.md) können verändert werden.

Die **Tendenzen des Gegners sind nicht sichtbar.** Der Spieler muss sie aus Animation und Statistiken ableiten. Später können Coaches zusätzliche Analysen liefern.

## Nach dem Matchende

### Endstand in M3

Bis es den Ergebnisbildschirm gibt (M9), zeigt M3 am Matchende nur den Endstand. Vorher bleibt das Schlussbild des letzten Punkts kurz frei (Dauer siehe [Balancing](balancing.md#animationstempo), Issue #190), in beiden Ablaufmodi und auch nach dem Vorspulen. Vorspulen geht dann nicht mehr, Pause und „Sofort zum Ergebnis“ schon. Bei „Sofort zum Ergebnis“ erscheint der Endstand gleich. Er zeigt (Issue #188):

- den **Endstand** in der Form des Textprotokolls aus Sicht des Gewinners, z. B. „B gewinnt 2:0 (6:4, 7:6 (5))“
- den **Seed**, damit sich das Match auch mit `match-log` nachlesen lässt
- zwei Knöpfe: **Neues Match** (neuer, zufälliger Seed) und **Gleiches Match** (gleicher Seed, also derselbe Verlauf). Beide führen zum Startbild zurück, auf dem Ablaufmodus und Seed gewählt werden (Issue #190).

### Ziel im MVP

Im MVP gibt es keine Karriere. Nach dem Matchende sieht der Spieler den **Ergebnisbildschirm** und wählt, wie es weitergeht.

### Ergebnisbildschirm

- **Endstand** des Matches
- **Vollständige Statistik** für das ganze Match, mit denselben Statistiken wie auf dem Changeover-Bildschirm (siehe Tabelle oben)
- **Momentum-Verlauf** über das Match: Verlauf des Momentums **pro Punkt**, mit markierten **Satzgrenzen** und **Aufschlagspiel-Grenzen** (jedes Game wird als Aufschlagspiel des jeweiligen Aufschlägers markiert)

Der Verlauf zeigt nur das Momentum, nicht die Energie. Es wird **nichts Verborgenes aufgedeckt**: weder die Tendenzen noch die Energie des Gegners. Das Prinzip „das Match lesen“ gilt auch im Rückblick; der Spieler leitet Schlüsse aus Statistiken und Momentum-Verlauf ab.

Dafür muss die Engine das Momentum nach jedem Punkt im Spielzustand festhalten.

### Weiter

Der Spieler hat zwei Optionen:

- **Match nochmal starten:** gleiches Match „genau so“, also mit den gleichen Einstellungen wie zuvor (Attribute und Start-Tendenzen). Auch der **Seed** bleibt gleich, das Match beginnt also mit demselben Münzwurf. Der Seed kann bei Bedarf geändert werden; wo das geschieht (Oberfläche oder Entwickler-Werkzeuge), klärt Issue #35.
- **Neues Match:** zurück an den Anfang, Attribute und Tendenzen werden neu eingestellt wie beim ersten Start des MVP.

## Gegnerische KI

Die gegnerische KI passt ihre Tendenzen ebenfalls beim Changeover an. Wie sie Muster erkennt und reagiert, ist noch offen (siehe [Offene Fragen](offene-fragen.md)).
