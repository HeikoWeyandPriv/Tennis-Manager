# 06 – Darstellung

## Draufsicht

Matches werden in einer **Draufsicht** dargestellt. Jeder Punkt kann verfolgt werden (abhängig vom Ansichtsmodus, siehe [01 Match-Loop](01-match-loop.md)).

### Zwei Schichten

| Schicht         | Aufgabe                                                                                        |
| --------------- | ---------------------------------------------------------------------------------------------- |
| **Logik**       | Berechnet den Punkt in Zonen und Zuständen (siehe [02 Punktsimulation](02-punktsimulation.md)) |
| **Darstellung** | Animiert das Ergebnis flüssig: Ballflug, Laufwege, Positionen                                  |

Die Darstellung erfindet keine Ereignisse; sie visualisiert ausschließlich, was die Logik berechnet hat. Einzige Ausnahme ist das [Ausrollen des Balls](#ausrollen-des-balls) nach dem Punktende.

## Darstellung eines Ballwechsels

Entschieden in Issue #34. Die Darstellung zeigt nur, was die Engine als Ereignisse liefert (siehe [ADR 0012](../architecture/adr/0012-ereignisliste-schnittstelle-engine-darstellung.md)).

- **Reine Draufsicht.** Keine Seitenansicht, keine schräge Perspektive.
- **Höhe über Ballgröße:** Je höher der Ball fliegt, desto größer wird er (näher am Beobachter), ein Lob zeigt sich also als deutlich größerer Ball.
- **Aufsetzpunkt:** Ein kleiner Marker zeigt, wo der Ball den Boden berührt, auch außerhalb des Feldes. Das macht knappe Ausbälle erkennbar. Die Koordinate liefert die Engine; die Darstellung wählt sie nicht selbst.
- **Schlagtyp erkennbar** über **Flugbahn, Farbe der Ballspur und Geschwindigkeit**. Es gibt keine zusätzlichen Formunterschiede.
- **Ablauf pro Schlag:** Der Spieler läuft los, während der Ball fliegt. Kurz vor dem Ball holt er mit dem Schläger aus. Das Treffen des Balls oder das Nichterreichen ist die **Ankunft**.
- **Aufschläge** werden normal durchgeführt und dargestellt, Fehler (Netz, Aus) sind zu sehen. Ein zweiter Aufschlag folgt wie im Tennis. Keine Sonderdarstellung.
- **Punktende:** Der neue Spielstand wird über dem Platz eingeblendet (in M3 noch nicht, siehe [Umfang in M3](#umfang-in-m3)). Die **Art des Punktendes** (Winner, Fehler, Ass) wird **nicht** zusätzlich angezeigt. Eine Schiedsrichteransage per Sound ist ein eigenes Thema (siehe [Offene Fragen](offene-fragen.md)).
- **Spieler** werden von oben stark reduziert dargestellt; Schlägerschwung und Ballkontakt sind erkennbar.

## Umfang in M3

Festgelegt in Issue #188. M3 zeigt ein ganzes Match in schlichter Form; die volle Darstellung folgt in M8. Bedienung und Endstand stehen in [01 Match-Loop](01-match-loop.md#ablaufmodus-und-vorspulen).

### Bild

- **Alles aus Code gezeichnet**, keine Bilddateien. Die Farben liegen an einer zentralen Stelle.
- **Figuren** wie im [Mockup](mockups/01-spielerfigur.svg): Sie gleiten über den Platz und schwingen beim Treffen. Laufen und Ausholen als eigene Phasen folgen in M8.
- **Spieler A und Spieler B** unterscheiden sich durch die Trikotfarbe.
- **Ein Belag** (Hartplatz).
- **Doppelfeld:** Der Platz zeigt auch die Linien des Doppelfelds, und das Netz reicht darüber hinaus, wie auf einem echten Platz. Gespielt wird im Einzelfeld; ein Ball zwischen den beiden Seitenlinien ist Aus (Issue #189).
- **Größen:** Der Platz ist maßstabsgetreu. Figuren und Ball sind größer als in Wirklichkeit, damit sie erkennbar bleiben, die Figuren etwa doppelt so breit.
- **Farbe der Ballspur** je Schlagtyp, ohne Linienmuster. Aufschläge haben die Farbe des verwandten Schlagtyps: Power wie Power, Slice wie Slice, Kick wie Topspin. Eine **Legende** erklärt die Farben.
- **Aufsetzpunkt** und **Höhe über Ballgröße** wie unter [Darstellung eines Ballwechsels](#darstellung-eines-ballwechsels).
- **Ballhöhe:** Die Engine kennt keine Höhe. Die Darstellung hat deshalb je Schlagtyp ein festes Profil für die Größe des Balls (Issue #189). Zusätzlich rückt ein **Schatten** umso weiter vom Ball weg, je höher er fliegt.
- **Marker** liegen über den Figuren, damit ein Ausball neben einem Spieler erkennbar bleibt.
- **Spielstand** immer sichtbar, als Tabelle neben dem Platz: je Spieler eine Zeile mit Trikotfarbe, Zeichen für den Aufschläger, zuerst den Punkten im laufenden Game und dann einer Spalte je Satz mit den Games, auch für den laufenden Satz. Die Zahl gewonnener Sätze wird nicht eigens gezeigt. Bei Einstand steht 40 bei beiden, bei Vorteil „Vorteil“ (Issue #190). Nach dem letzten Punkt bleiben nur die Sätze stehen. Er springt erst nach dem Punktende um. Über dem Platz wird er in M3 nicht zusätzlich eingeblendet.

### Textprotokoll neben dem Platz

Festgelegt in Issue #194 und #196. Auf Wunsch zeigt eine Box das Textprotokoll des laufenden Matches. Wann es sich ein- und ausblenden lässt, steht in [01 Match-Loop](01-match-loop.md#textprotokoll-einblenden).

- **Ort:** rechts vom Platz unter der Bedienung, so breit wie diese und bis zur Unterkante des Platzes. Nur die Box scrollt. Platz, Spielstand und Bedienung bleiben vollständig sichtbar.
- **Knopf:** neben der Überschrift, damit er keine eigene Zeile braucht und die Legende auch in niedrigen Fenstern Platz hat.
- **Legende:** Solange das Protokoll zu sehen ist, ist die Legende der Ballspur ausgeblendet. Für beides reicht die Höhe auf kleinen Bildschirmen nicht.
- **Detailtiefe:** umschaltbar oben in der Box zwischen **Kurz** (Voreinstellung) und **Voll**. Der Wechsel wirkt sofort auf alle Punkte. Markierungen sind in beiden Formen gleich.
  - **Kurz:** je Schlag eine Zeile ohne Umbruch, z. B. „2 B: Topspin, A erreicht bequem“ oder „4 B: Topspin, Netz“. Die erste Zeile eines Punkts nennt Nummer, Spielstand und Aufschläger, die letzte den Gewinner, das Punktende und den neuen Spielstand. Alles andere steht nur in der vollen Form, auch Zielbereich und Linienball.
  - **Voll:** nach dem Punktende jede Zeile Wort für Wort wie in `match-log` ohne Zusatzoptionen. Lange Zeilen werden eingerückt umbrochen.
- **Reihenfolge:** Das Neueste steht oben, bei den Punkten wie bei den Schlägen. Die erste Zeile eines Punkts bleibt als Überschrift über seinen Schlägen, darunter folgen die letzte Zeile und die Schläge vom letzten bis zum Aufschlag. Markierungen (Game, Satz, Changeover, Satzpause, Matchende) stehen über ihrem Punkt. Die Kopfzeile mit Seed und erstem Aufschläger bleibt über der Liste stehen.
- **Mitlaufen:** Der laufende Punkt wächst mit dem Bild, nach derselben Uhr. Das Protokoll verrät dabei nichts, was auf dem Platz noch nicht zu sehen war:
  - Die erste Zeile erscheint, wenn beide Spieler zum Aufschlag bereitstehen, aber noch nicht auf dem Startbild.
  - Wird der Ball getroffen, erscheint der Schlag, in der vollen Form mit Geschwindigkeit.
  - Ist der Ball angekommen, kommen Ankunft des Gegners oder Fehler dazu, in der vollen Form auch der Zielbereich. Bei einem Aufschlag erscheint die Schlagnummer am Zeilenanfang erst jetzt, weil ein Aufschlagfehler nicht mitzählt.
  - Die letzte Zeile und die Markierungen kommen mit dem Schlussbild, zusammen mit dem neuen Spielstand.
- **Scrollen:** Ganz oben sind immer der neueste Punkt und sein aktueller Schlag zu sehen. Wer nach unten gescrollt hat, behält seine Stelle, wenn etwas dazukommt. Nach dem Aus- und Wiedereinblenden steht wieder der neueste Punkt oben.

### Ergänzung in M4: Netzspiel

Festgelegt in Issue #106.

- **Volley** und **Schmetterball** haben je eine eigene Farbe der Ballspur und stehen in der Legende.
- Wird ein Ball aus der Luft gespielt, gibt es für ihn **keinen Marker** am Aufsetzpunkt.
- Der Ball fliegt dann nur bis zum Volleypunkt und kommt dort auf der normalen Treffhöhe an. Der Spieler schwingt wie bei Vorhand und Rückhand, auch beim Schmetterball (Issues #201 und #202).
- Der Schmetterball fliegt fast gerade.
- Einblendungen wie „Netzangriff“ folgen erst mit M8.

### Zwischen den Punkten

- Nach dem Punktende bleibt das **Schlussbild** stehen: Figuren, Ball, Marker und der neue Spielstand. Es ist erreicht, wenn der Ball ausgerollt ist, frühere Spuren verblasst sind und niemand mehr schwingt. Beim Durchlaufen gilt dafür eine feste Dauer (siehe [Balancing](balancing.md#animationstempo)), bei „Punkt für Punkt“ wartet es auf den Spieler. Nach dem letzten Punkt des Matches ist es kürzer, dann folgt der [Endstand](01-match-loop.md#endstand-in-m3).
- Danach folgt ein **Schnitt**: Beide Spieler stehen sofort auf den Positionen für den nächsten Punkt. Sie gehen nicht sichtbar dorthin.
- Vor **jedem Aufschlag**, auch vor dem zweiten, stehen beide Spieler kurz bereit (Dauer siehe [Balancing](balancing.md#animationstempo), Issue #189). Der Ball ist dabei beim Aufschläger. Marker und Spur eines Aufschlagfehlers verblassen in dieser Zeit und sind beim zweiten Aufschlag verschwunden.
- Bei **Seitenwechsel und Satzpause** steht vor dem Schnitt eine **Pauseneinblendung** über dem Platz (Dauer siehe [Balancing](balancing.md#animationstempo), Issue #190). Sie geht von selbst weiter und lässt sich überspringen. Bei „Punkt für Punkt“ kommt sie nach dem Klick auf „Nächster Punkt“.
- Beim Vorspulen laufen auch Schlussbild und Einblendungen schneller.

### Fester Platz

Der Platz bleibt immer gleich ausgerichtet. Beim Seitenwechsel tauschen die Spieler sichtbar die Hälfte, die Ansicht dreht sich nicht. Das gilt auch nach M3.

### Ausrollen des Balls

Die Engine liefert den Weg des Balls nur bis zum optimalen Schlagort oder Volleypunkt, zum Aufsetzpunkt im Aus oder zur Netzstelle. Damit er dort nicht stehen bleibt, darf die Darstellung ihn **nach dem Punktende kurz geradeaus in Flugrichtung ausrollen** lassen. Ein Netzball bleibt im Netz liegen. Das ist die einzige Ausnahme von der Regel, dass die Darstellung nichts erfindet ([ADR 0003](../architecture/adr/0003-trennung-engine-oberflaeche-darstellung.md)). Sie ist reine Optik und ändert weder Marker noch Spielstand oder Ergebnis.

### Nur für M3

M8 entscheidet neu über das Aussehen (Issue #46) und über alles zwischen den Ballwechseln (Issue #56), vor allem:

- ob die Spieler zwischen den Punkten zu ihren Positionen gehen, statt per Schnitt zu wechseln
- wie der Seitenwechsel gezeigt wird
- ob der Spielstand nach dem Punkt zusätzlich über dem Platz erscheint

## Taktik sichtbar machen

Ziel: Der Spieler soll erkennen, **welche taktischen Mittel angewendet werden**.

| Mittel                      | Beschreibung                                                                                                                                                        |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Positionen**              | Weit aus dem Feld gedrängte Spieler und offene Ecken sind direkt sichtbar.                                                                                          |
| **Flugkurven je Schlagtyp** | Power gerade und schnell, Topspin hoher Bogen, Slice flach, Stop kurz, Lob hoch über den Gegner (siehe Schlagtypen in [02 Punktsimulation](02-punktsimulation.md)). |
| **Farbige Ballspuren**      | Kurzer Schweif, der das Muster eines Ballwechsels zeigt.                                                                                                            |
| **Einblendungen**           | Kleine Labels im Moment des Schlags, z. B. „Stop“, „Netzangriff“, „Passierschlag“.                                                                                  |
| **Kommentarzeile**          | Ein Satz nach dem Punkt, der das Muster benennt, z. B. „Öffnet das Feld über die Rückhand und beendet den Punkt am Netz.“                                           |

Einblendungen und Kommentarzeile sind **abschaltbar**.

### Umfang im MVP

Die Taktik des Gegners wird über sein **sichtbares Verhalten** erkennbar, z. B. über die verwendeten Schlagtypen. Gezeigt wird nur, was gespielt wurde, nie die eingestellte Tendenz.

| Mittel                  | MVP                                                                                                   |
| ----------------------- | ----------------------------------------------------------------------------------------------------- |
| Positionen              | ja                                                                                                    |
| Flugkurven je Schlagtyp | ja                                                                                                    |
| Farbige Ballspuren      | ja                                                                                                    |
| Einblendungen           | ja, **standardmäßig an**, für **beide Spieler**, abschaltbar                                          |
| Kommentarzeile          | nein, folgt nach dem MVP (siehe [Offene Fragen](offene-fragen.md)); abschaltbar, sobald sie existiert |

Die konkrete Darstellung eines Ballwechsels (Bedeutung der Ballspur-Farben, Dauer und Ort der Einblendungen, Ablauf der Animation) wird in Issue #34 festgelegt.

## Indirekte Ermüdungshinweise

Die Energie des Gegners ist verborgen (siehe [03 Energie & Momentum](03-energie-momentum.md)). Sie wird indirekt sichtbar über:

- langsamere Laufanimationen (im MVP der einfache Ermüdungshinweis)
- Kommentare wie „wirkt müde“ (gehören zur Kommentarzeile, folgen nach dem MVP)
- steigende Fehlerzahlen in den Statistiken

## Weitere UI-Elemente im Match

- Spielstand
- Eigene Energie (Balken)
- Momentum-Leiste (gemeinsam für beide Spieler)
- Ansichtsmodus-Wahl (während des Matches wechselbar)
- Ablaufmodus, Vorspulen und „Sofort zum Ergebnis“ (ab M3, siehe [01 Match-Loop](01-match-loop.md#ablaufmodus-und-vorspulen))
- Geschwindigkeitsregler (ab M8; Stufen 1x, 1,25x, 1,5x, 2x, 4x; jederzeit wechselbar; gilt nur pro Match)
- Pause/Weiter (jederzeit; nur Pause und Weiter, keine Taktikänderung)

Der Regler skaliert die gesamte zeitliche Darstellung gemeinsam, also auch die Wartezeiten zwischen den Punkten. 1x entspricht etwa der realen Geschwindigkeit eines Ballwechsels; Regeln siehe [Geschwindigkeit und Pause in 01 Match-Loop](01-match-loop.md#geschwindigkeit-und-pause). Was zwischen den Ballwechseln passiert, steht für M3 unter [Zwischen den Punkten](#zwischen-den-punkten); für M8 klärt es Issue #56.

## Changeover-Bildschirm

Inhalt siehe [01 Match-Loop](01-match-loop.md).

## Ergebnisbildschirm

Inhalt und Optionen für das Weiterspielen siehe [Nach dem Matchende in 01 Match-Loop](01-match-loop.md#nach-dem-matchende). Zur Darstellung:

- **Momentum-Verlauf** als Verlaufsgrafik über alle Punkte des Matches, mit markierten Satzgrenzen und Aufschlagspiel-Grenzen. Gezeigt wird nur das Momentum, nicht die Energie.
- Verborgene Werte des Gegners (Tendenzen, Energie) werden nicht eingeblendet.
