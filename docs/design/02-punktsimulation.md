# 02 – Punktsimulation

Dieses Dokument beschreibt, **wie ein einzelner Punkt entsteht**. Es ist das Herzstück des Spiels und die einzige Stelle, an der Schlag- und Aufschlagtypen definiert werden.

## Grundidee

Ein Punkt ist eine **Abfolge von Schlägen**. Jeder Schlag wird mit derselben Regelkette aufgelöst. Druck baut sich über mehrere Schläge auf: Ein starker Ball führt zu einer schwierigen Ankunft, daraus folgt ein schwacher Ball, daraus eine Angriffschance.

Es gibt **keine echte Ballphysik**. Die Simulation arbeitet mit Koordinaten und Zuständen; die Darstellung animiert das Ergebnis (siehe [06 Darstellung](06-darstellung.md)).

## Koordinatenmodell

Alle Orte auf dem Platz sind **Koordinaten**: Spielerpositionen, Zielpunkte, Aufsetzpunkte und Schlagorte, auch außerhalb des Feldes. Die Engine rechnet ausschließlich mit Koordinaten; Zonen gibt es nur als Benennung im Protokoll. Die Werte entstehen deterministisch aus dem Zufallsgenerator mit Seed (ADR 0003). Das ist Geometrie, keine Ballphysik. Entschieden in Issue #51.

### Koordinatensystem

Alle Koordinaten (Positionen, Aufsetzpunkte) beziehen sich auf ein gemeinsames Koordinatensystem für den ganzen Platz (Issue #139):

- **Nullpunkt** ist die **Netzmitte**. Das Netz liegt auf `y = 0`, die Mittellinie auf `x = 0`.
- **Achsen:** `y` wächst nach oben, `x` nach rechts, beides aus Sicht des Bildes (Draufsicht, fester Platz). „Unten links“ ist negativ in `x` und `y`.
- **Untere Platzhälfte** heißt `y < 0`. Das ist eine feste Platzhälfte. Beim Match-Start steht dort Spieler A (siehe [01](01-match-loop.md#match-konfiguration)); das Koordinatensystem kennt keine Spieler.
- **Absoluter Bezug:** Spielzustand und Ereignisse sind absolut zum Platz. Ob die Engine intern in der Sicht des schlagenden Spielers rechnet und dafür spiegelt, ist ein Detail der Umsetzung (Rechenmodell, Issue #42).
- **Benennung aus Sicht des Schlagenden:** Bereiche im Protokoll sind so benannt, wie der schlagende Spieler sie sieht. „Tief links“ heißt: Er hat tief nach links gespielt, egal auf welcher Platzhälfte er steht (Issue #163).
- **Doppeltauglich:** Der Nullpunkt bleibt gültig, wenn sich der Auslauf ändert oder später ein Doppelfeld hinzukommt. Dessen Seitenlinie gehört schon zu den Platzmaßen, wird aber nur gezeichnet (Issue #189). Doppel selbst ist nicht Teil des Designs.

Grund: Rohe Koordinaten lesen nur Entwickler und Tests; mit der Netzmitte sind die Linien symmetrisch und sofort erkennbar, und die Platzhälfte folgt aus dem Vorzeichen von `y`. Die Koordinaten der Linien und des Auslaufs stehen in [Balancing](balancing.md#platz-und-koordinaten).

### Einheit, Platz und Auslauf

- **Einheit:** ganze Dezimeter (1 dm = 10 cm); alle Koordinaten sind Ganzzahlen. Erzeugt die Engine einen Punkt, wird er sofort auf ganze Dezimeter gerundet. Zwischenrechnungen der [Ankunft](#1-ankunft) (Wege, Zeiten, verbleibende Abweichung) bleiben ungerundet (Issue #155).
- **Maße:** Die Platzmaße sind auf ganze Dezimeter gerundet (Abweichung höchstens 3 cm, weniger als eine Linienbreite). Die Koordinaten der Linien stehen in [Balancing](balancing.md#platz-und-koordinaten).
- **Auslauf** nach ITF-Maß: 64 dm hinter der Grundlinie und 37 dm neben der Seitenlinie. Die Grenze gilt für Spieler **und** Aufsetzpunkte; außerhalb gibt es keine Werte. Ein Punkt, der rechnerisch weiter außen läge, wird an den Rand des Auslaufs gesetzt (Issue #161).

### In, Aus und Linienball

- **In:** Der Aufsetzpunkt liegt im gegnerischen Feld; die Linie zählt dazu.
- **Linienball:** Der Ball landet genau auf der Linie. Er zählt als In und wird im Protokoll eigens vermerkt, außer der Gegner spielt ihn schon aus der Luft (Issue #201); für die Berechnung ist er ein normales In.
- **Aus knapp:** 1 bis 5 dm hinter der Linie. **Aus weit:** mehr als 5 dm. Liegt der Ball an einer Ecke hinter zwei Linien, zählt der größere der beiden Abstände (Issue #163).
- **Netz** ist ein eigenes Ergebnis: Es zählt nur, ob der Ball das Netz trifft oder nicht. Es gibt keine Netzhöhe und keinen Flugbahn-Spielraum. Läge der Aufsetzpunkt durch die Streuung auf der eigenen Platzhälfte oder auf der Netzlinie, ist der Ball nicht übers Netz gekommen und zählt ebenfalls als Netz (Issue #161).

### Spielerposition

Die Position eines Spielers ist eine Koordinate. Der [Situationsfilter](#situationsfilter) nutzt den Abstand des Gegners zum Netz stufenlos, ohne feste Bereiche.

### Zielpunkt, Aufsetzpunkt und optimaler Schlagort

- **Zielpunkt:** Die Schlagwahl bestimmt einen Zielpunkt (statt einer Zielzone), siehe [Zielwahl](#zielwahl).
- **Aufsetzpunkt:** Die Ausführung bestimmt, wo der Ball tatsächlich aufsetzt. Wie stark er um den Zielpunkt streut, steht im [Rechenmodell](#rechenmodell).
- **Flugprofil:** Jeder Schlagtyp hat ein festes Flugprofil, ohne Ballphysik (z. B. springt Topspin weit nach hinten ab, ein Stop kurz). Aus dem Schlag folgt der Aufsetzpunkt und daraus der **optimale Schlagort** für den Gegner: der **Kontaktpunkt des Balls**, an dem der Gegner ihn am besten trifft. Beim Slice enthält das Flugprofil zusätzlich eine **Ablenkung nach dem Aufsetzen**; sie steckt im optimalen Schlagort und ist größer, je stärker der Slice des Spielers und je höher das Risiko ist. Vorerst ist sie null, bis ihre Richtung geklärt ist (Issue #161). Werte: [Balancing](balancing.md#rechenmodell).
- **Volley und Schmetterball:** Der Ball wird vor dem Aufsetzen geschlagen, am [Volleypunkt](#volleypunkt). Der Aufsetzpunkt bleibt als geplanter Punkt bestehen; ein Merkmal „aufgesetzt ja/nein“ zeigt, ob der Ball wirklich aufgesetzt hat.

### Benannte Bereiche

Für Protokoll, Statistik und Kommentare werden Koordinaten in **benannte Bereiche** übersetzt: **3 × 3** je Platzhälfte (links, Mitte, rechts × kurz, mittel, tief), dazu **Aus knapp**, **Aus weit** und **Netz**. Benannt wird aus Sicht des schlagenden Spielers (siehe [Koordinatensystem](#koordinatensystem)); die Grenzen stehen im [Balancing](balancing.md#platz-und-koordinaten). Die Bereiche gibt es nur dort, wo ein Protokoll entsteht; für die Berechnungen der Engine spielen sie keine Rolle.

## Schlagauflösung

Jeder Schlag durchläuft vier Schritte.

### 1. Ankunft

Wie gut erreicht der Spieler den Ball? Die Ankunft ist ein **Wettlauf über Zeit** (Issue #42):

- **Ball:** Die Flugzeit ergibt sich aus der **Geschwindigkeit** des Schlags und der Strecke bis zu dem Ort, an dem der Spieler ihn spielt: dem optimalen Schlagort oder dem [Volleypunkt](#volleypunkt). Beim Aufschlag ist die Geschwindigkeit das Anfangstempo; weil der Ball unterwegs deutlich langsamer wird, rechnet die Flugzeit dort mit einem Faktor (Issue #155). Rallye-Geschwindigkeiten gelten schon als Durchschnitt.
- **Spieler:** Dieser Ort ist ihm bekannt. Er startet nach einer **Reaktionszeit** (Spielintelligenz) und läuft mit seiner **Laufgeschwindigkeit** (Schnelligkeit, Körpergröße, Energie) zur Zielposition daneben, ohne Beschleunigungsphase.
- **Vorhand oder Rückhand (Schlagseite):** Entscheidend ist, auf welcher Seite des Spielers der optimale Schlagort liegt, wenn der Gegner schlägt. Auf der Vorhandseite oder genau auf seiner Höhe spielt er Vorhand, sonst Rückhand. Umlaufen gibt es nicht (Issue #161). Nimmt ein Spieler den Ball aus der Luft, zählt der [Volleypunkt](#volleypunkt) statt des optimalen Schlagorts (Issue #106).
- **Optimale Entfernung:** Der Spieler will nicht auf dem Kontaktpunkt stehen, sondern in einer **optimalen Entfernung** seitlich davon. Sie hängt von Körpergröße und Händigkeit ab (der Ball liegt auf der Vorhand- oder Rückhandseite) und ist auf der Vorhand am größten, auf der Rückhand geringer, bei beidhändiger Rückhand noch etwas geringer als bei einhändiger.
- **Zielposition:** Er läuft auf geradem Weg zu dem Ort in optimaler Entfernung seitlich neben dem Kontaktpunkt, auf gleicher Höhe zum Netz (Issue #164). Die Reaktionszeit vergeht immer, auch wenn er schon richtig steht.
- **Ankunftsqualität:** Eine Zahl dafür, wie gut der Spieler den Ball mit dem Schläger trifft (siehe unten). Sie ist die Grundlage für alle weiteren Schritte.

**Ankunftsqualität als Treffpunkt am Schläger** (Issue #155): Der höchste Wert heißt mittig getroffen, ein sehr niedriger heißt Rahmentreffer, 0 heißt verpasst. Zwei Größen bestimmen sie nacheinander:

1. **Zeitreserve:** Erreicht der Spieler die Zielposition rechtzeitig, zählt die Zeit, die ihm bis zum Eintreffen des Balls bleibt. Mit genug Reserve trifft er mittig. Je knapper er ankommt, desto mehr schlägt er in Eile und desto schlechter trifft er.
2. **Verbleibende Abweichung:** Kommt er zu spät, zählt der **Weg, der ihm bis zur Zielposition noch fehlt**, seitlich und in der Tiefe (Issue #164). Eine Zeitreserve hat er dann nicht. Die Qualität sinkt vom Wert der punktgenauen Ankunft weiter, bis der Ball außerhalb der Reichweite des Schlägers liegt und verpasst ist.

Werte und Verlauf stehen im [Balancing](balancing.md#rechenmodell).

**Bänder** (nur für Statistik, Protokoll und Ereignis abgeleitet, nicht zum Rechnen):

- **bequem**
- **unter Druck**
- **knapp**
- **nicht erreicht** – Winner für den Gegner

Wie sinnvoll ein Schlag bei welcher Ankunftsqualität ist, berechnet der [Situationsfilter](#situationsfilter).

### 2. Schlagwahl

Welcher Schlag wird gespielt, und wohin?

1. Der **Situationsfilter** bestimmt je Schlagtyp, wie gut er zur Situation passt: aus Ankunftsqualität, Fähigkeit und Position des Gegners (siehe [Situationsfilter](#situationsfilter)).
2. Der **Schlagmix** aus der Taktik wird damit gewichtet; die Anteile werden auf 100 % hochgerechnet. Daraus würfelt die Engine den Schlagtyp.
3. Die **Zielwahl** bestimmt aus Zielseite, Schlagtyp, Risiko, Ankunftsqualität und Position des Gegners den **Zielpunkt** (siehe [Zielwahl](#zielwahl)). **Grundlinie ↔ Netz** bestimmt, wie oft auf den Schlag ein [Netzangriff](#netzangriff) folgt.

Bei einem Ball aus der Luft gibt es keine Schlagwahl nach Schlagmix: Er ist immer ein Volley oder ein Schmetterball (siehe [Netzspiel](#netzspiel)).

Siehe [04 Taktik](04-taktik.md) für die Regler.

### 3. Ausführung

Gelingt der Schlag?

**Fähigkeit des gewählten Schlags** ist der kombinierte Wert aus Seite und Schlagtyp (siehe [05 Attribute](05-attribute.md); bei Rückhandschlägen modifiziert ihn der Rückhandtyp, der Belag wirkt als Ausgleichswert). Sie ist auch mit diesem Bonus auf 100 begrenzt. Beim Aufschlag ist die Fähigkeit das Attribut des Aufschlagtyps; ab 190 cm kommt der Größen-Bonus dazu, für ihn gilt die Obergrenze nicht (Issue #163). Bei Volley und Schmetterball ist die Fähigkeit allein das Attribut **Netzspiel**, ohne Seite und Rückhandtyp (Issue #106).

**Startpunkt des Balls** ist der Kontaktpunkt, an dem er beim Spieler ankam, beim Aufschlag die Aufschlagposition (Issue #161).

**Ergebnis:**

1. **Netz ja/nein:** Zuerst entscheidet die Engine, ob der Ball im Netz landet. Er bleibt an der **Netzstelle** hängen, wo die Linie vom Startpunkt zum Zielpunkt das Netz kreuzt. Das gilt auch, wenn die Streuung den Aufsetzpunkt auf die eigene Platzhälfte oder die Netzlinie legt (Issue #165).
2. Sonst bestimmt sie die **Streuung**: wie weit der Aufsetzpunkt vom Zielpunkt abweicht, längs und quer zum Platz, beide mit eigenen Werten (Issue #231). Ein abweichender Ball kann im Aus landen oder für den Gegner leichter zu erreichen sein.
3. Dazu bestimmt sie die **Geschwindigkeit** des Balls (beim Slice auch die Ablenkung, siehe Flugprofil). Ein schneller Ball ist für den Gegner schwerer zu erreichen.
4. **Aus** ist kein eigenes Würfelergebnis: Es folgt daraus, dass der Aufsetzpunkt außerhalb der Linien liegt (siehe [In, Aus und Linienball](#in-aus-und-linienball)).

Die Einflüsse je Ergebnis stehen im [Rechenmodell](#rechenmodell).

### 4. Übergabe

Der Ball setzt am Aufsetzpunkt auf oder wird vorher aus der Luft gespielt. Liegt der Aufsetzpunkt im Feld, beginnt der Gegner wieder bei Schritt 1; seine Ankunft ergibt sich aus dem Wettlauf zum optimalen Schlagort oder zum [Volleypunkt](#volleypunkt).

**Erholung:** Nach dem Schlag vergeht zuerst eine feste Zeit, der **Ausschwung** (nach dem Aufschlag länger als in der Rallye, Issue #155). Danach läuft der Spieler mit seiner Laufgeschwindigkeit Richtung **Erholungsposition** (Mitte der Grundlinie), aber nur so lange, bis der Gegner schlägt. Wo er dann steht, beginnt sein nächster Wettlauf. Wer weit herauslaufen musste, kommt also nicht ganz zurück; so baut sich Druck über mehrere Schläge auf. Bei einem [Netzangriff](#netzspiel) läuft er stattdessen zur Netzposition.

### Rechenmodell

Festgelegt in Issue #42, ergänzt durch Issue #161, Issue #213 und Issue #231.

**Rechenform:** Jedes Ergebnis hat eine **eigene Liste von Einflüssen**, die gewichtet summiert werden. Bei **Netz und Streuung** übersetzt eine **glatte Kurve** die Summe in das Ergebnis (Wahrscheinlichkeit oder Größe). **Geschwindigkeit, Laufgeschwindigkeit und Reaktionszeit** steigen dagegen gleichmäßig (linear) in ihrer Spanne. Jedes Ergebnis liefert seine Zwischenwerte mit (Issue #108).

| Ergebnis                                    | Einflüsse                                                                                                                                |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Streuung des Aufsetzpunkts um den Zielpunkt | Ankunftsqualität, Fähigkeit des gewählten Schlags, Energie                                                                               |
| Netz ja/nein                                | Fähigkeit des gewählten Schlags, Risiko, Energie, Ankunftsqualität (nur unter dem Grenzwert)                                             |
| Geschwindigkeit, beim Slice auch Ablenkung  | Risiko, Fähigkeit des gewählten Schlags; auf die Geschwindigkeit auch Ankunftsqualität (nur unter einem eigenen Grenzwert, je Schlagtyp) |
| Laufgeschwindigkeit                         | Schnelligkeit, Körpergröße (Malus ab 190 cm), Energie                                                                                    |

- **Relativ und absolut:** Welchen Schlag ein Spieler wählt, zählt relativ zum Spieler ([Situationsfilter](#situationsfilter)). Die Ergebnisse rechnen absolut: Ein schwacher Spieler wählt seinen relativ besten Schlag, trifft aber trotzdem schlechter als ein starker.
- **Länge und Seite streuen verschieden stark** (Issue #231): Beide nutzen dieselben Einflüsse, Gewichte, dieselbe Kurve und denselben Zuschlag. Für die Länge gilt aber eine eigene, größere Spanne, beim Aufschlag wieder eine andere als im Ballwechsel. So entstehen kürzere Bälle und mehr Fehler, ohne dass das Ziel kürzer wird. Das gilt für alle Schlagtypen gleich. Die Regel wird zuerst ohne Wirkung eingebaut und im ersten Balancing-Schritt von M5 eingeschaltet (siehe [Balancing](balancing.md#streuung-in-der-länge)).
- **Zuschläge bei schlechter Ankunft:** Unter einem Grenzwert der Ankunftsqualität (siehe [Balancing](balancing.md#zielwahl), Issue #147) steigen Netzwahrscheinlichkeit und Streuung zusätzlich an, zuerst langsam, dann immer schneller. Am Grenzwert ist der Zuschlag null.
- **Weniger Tempo bei schlechter Ankunft** (Issue #213): Ein knapp erreichter Ball soll sichtbar schwächer zurückkommen. Ab einem eigenen Grenzwert der Ankunftsqualität gilt das volle Tempo, darunter sinkt es linear. Was übrig bleibt, ist der **Tempoanteil**. Bei Ankunftsqualität 0 hat er **je Schlagtyp einen eigenen Wert**: beim Schmetterball den kleinsten, dann Power, Topspin, Volley und Slice; Lob und Stop verlieren nichts. Die Fähigkeit mildert den Verlust nicht. Der Aufschlag ist nicht betroffen. Die Zuschläge auf Netz und Streuung bleiben daneben bestehen. Die Regel ist ohne Wirkung eingebaut (Issue #230) und wird im ersten Balancing-Schritt von M5 eingeschaltet (siehe [Balancing](balancing.md#tempo-bei-schlechter-ankunft)).
- **Risiko** legt den Zielpunkt näher an die Linie (seitlich und an der Grundlinie), macht den Ball schneller und Netzfehler wahrscheinlicher. Auf die Streuung wirkt es nicht direkt.
- **Energie** ist in den Listen vorgesehen, wirkt bis M7 aber neutral (Issue #105).
- **Länge des Ballwechsels** ist kein eigener Einfluss (Issue #107). Sie wirkt nur indirekt über die Energie: Sinkt sie im Ballwechsel, werden Fehler wahrscheinlicher und Bälle schwerer erreichbar.
- **Körpergröße** wirkt ab 190 cm: als Malus auf die Laufgeschwindigkeit und als Bonus auf den Aufschlag (Issue #110, siehe [05 Attribute](05-attribute.md#körpergröße)).
- **Nicht im Rechenmodell:** mentale Stärke, Druck und Momentum (Issue #38) sowie Konter-Dynamik (Issue #144).

Gewichte, Kurven und Startwerte stehen im [Balancing](balancing.md#rechenmodell).

### Zwischenwerte

Jedes Schlag-Ereignis kann ab M2 **optional** die Zwischenwerte seiner Berechnung enthalten (Issue #108). Sie zeigen, warum ein Schlag so ausging, zuerst in den Textprotokollen von M2, später im Entwicklermodus (siehe [07 Entwickler-Werkzeuge](07-entwickler-werkzeuge.md)). Am Ergebnis ändern sie nichts. Die Werte der Ankunft gehören zu dem Ort, an dem der Ball gespielt wird, bei Volley und Schmetterball also zum Volleypunkt. Bei Aufschlag, Volley und Schmetterball fehlt die Schlagwahl. Der Tempoanteil steht bewusst nicht dabei, er steckt nur im Ergebnis der Geschwindigkeit (Issue #230).

| Schritt                  | Zwischenwerte                                                                                                                          |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| Ankunft                  | Reaktionszeit, Laufgeschwindigkeit, gelaufene Strecke, optimale Entfernung, Zeitreserve, verbleibende Abweichung, Ankunftsqualität     |
| Schlagwahl, je Schlagtyp | Anteil im Schlagmix, persönlicher Anspruch, Machbarkeit, Eignung, Anteil nach dem Hochrechnen                                          |
| Zielwahl                 | Wahrscheinlichkeit beider Seiten, gewählte Zielseite, Linienabstand, Zielpunkt                                                         |
| Ausführung, je Ergebnis  | gewichteter Beitrag jedes Einflusses, gewichtete Summe, Ergebnis; bei Netz und Streuung zusätzlich der Zuschlag bei schlechter Ankunft |

### Ereignisse für die Darstellung

Die Engine liefert pro Punkt eine Ereignisliste, Schlag für Schlag. Schnittstelle: [ADR 0012](../architecture/adr/0012-ereignisliste-schnittstelle-engine-darstellung.md); Darstellung: [06 Darstellung](06-darstellung.md). Jedes Schlag-Ereignis enthält die **Geschwindigkeit** des Balls für die Anzeige (Issue #42), seine **Flugzeit** für das Timing der Animation (Issue #108) und vier Punkte als Koordinaten. Beim Aufschlag ist die Geschwindigkeit das Anfangstempo, deshalb lässt sich die Flugzeit nicht aus ihr ableiten.

1. **Position des Schlägers** beim Schlag: der Kontaktpunkt, von dem der Ball startet
2. **Aufsetzpunkt** mit dem Merkmal „aufgesetzt ja/nein“
3. **optimaler Schlagort** für den Gegner
4. **Endposition des Gegners** als Ziel seines Laufwegs: seine Position beim Eintreffen des Balls, bei jeder Ankunft (Issue #161). Erreicht er die Zielposition rechtzeitig, steht er dort, sonst dort, wie weit er gekommen ist

Dazu kommen Spieler, Schlagtyp und Schlagseite (beim Aufschlag Aufschlagtyp und Nummer des Aufschlags), das **Ergebnis** (im Feld, Linienball, Aus knapp, Aus weit, Netz), der **benannte Bereich** und das **Band der Ankunft**. Es ist die Ankunft des **Gegners bei diesem Ball**; wie der Schlagende zum Ball kam, steht im Ereignis davor (Issue #149). Jeder Aufschlagversuch ist ein eigenes Ereignis.

- **Laufwege:** Für beide Spieler nennt das Ereignis, wie sie sich bewegen, solange dieser Ball unterwegs ist (Issue #189): Start, Ziel sowie Beginn und Ende des Laufs in Sekunden ab dem Schlag. Der Schlagende läuft nach dem Ausschwung zur Erholungsposition oder zur Netzposition, der Gegner nach der Reaktionszeit zum Ball. Bei Ausball und Netzball stehen beide.
- **Ausball:** Es gibt einen Aufsetzpunkt, aber keinen optimalen Schlagort. Die Endposition des Gegners ist seine aktuelle Position.
- **Netzball:** Die Engine liefert die Netzstelle, an der der Ball hängen bleibt.
- **Volleypunkt:** Das Ereignis nennt ihn nur, wenn der Gegner diesen Ball wirklich aus der Luft spielt (Issue #201). Der optimale Schlagort steht weiter daneben; der nächste Schlag startet dann am Volleypunkt.
- **Flugzeit:** Sie reicht bis zum optimalen Schlagort, bei einem Ball aus der Luft bis zum Volleypunkt, beim Ausball bis zum Aufsetzpunkt und beim Netzball bis zur Netzstelle.

### Punktende

Ein Punkt endet durch:

- **Winner** – Ball nicht erreicht
- **Unerzwungener Fehler** – Fehler bei bequemer Ankunft
- **Erzwungener Fehler** – Fehler bei Ankunft unter Druck oder knapp
- beim Aufschlag zusätzlich **Ass** und **Doppelfehler** (siehe [Aufschlagablauf](#aufschlagablauf))

Ob ein Fehler erzwungen ist, richtet sich nach der Ankunft, mit der der Spieler zu diesem Schlag kam. Gezählt werden die Schläge ab dem Aufschlag, der ins Spiel kommt; ein fehlerhafter Aufschlag zählt nicht mit. Diese **Schlagzahl** liefert die Engine mit dem Punkt (Issue #172). Ein Punkt mit Doppelfehler hat deshalb keinen Schlag, auch in der Statistik (Issue #149).

**Technische Obergrenze:** Die Zahl der Schläge pro Punkt ist begrenzt (Wert im [Balancing](balancing.md#rechenmodell), Issue #107). Das ist keine Spielregel, sondern eine Absicherung: Wird die Grenze erreicht, meldet die Engine einen Fehler und erfindet kein Punktende, damit die Ursache im Modell sichtbar wird. Im normalen Spiel darf das nicht vorkommen; geprüft wird es mit den Textprotokollen (M2) und dem Massentest (M5).

## Situationsfilter

Die Situation schlägt die Tendenz. Festgelegt in Issue #140.

> Gewicht eines Schlagtyps = Schlagmix × Machbarkeit × Eignung

Die Gewichte werden auf 100 % hochgerechnet. Der Filter ist **weich**: Schlagtypen werden allmählich seltener, aber nie ganz unmöglich; es bleibt immer einer übrig. Er gilt für alle Schläge aus dem Schlagmix einschließlich des Returns, nicht für den Aufschlag und nicht für Bälle aus der Luft. Der Aufschlagtyp wird direkt nach dem Aufschlagmix gewürfelt. Bis M6 kommen beide aus der [Standardtaktik](04-taktik.md#standardtaktik) (Issue #104).

### Machbarkeit

Die Machbarkeit sagt, wie gut ein Schlagtyp zur **Ankunftsqualität** passt:

1. **Anspruch:** Jeder Schlagtyp hat einen festen Anspruch an die Ankunftsqualität. Er steht im [Balancing](balancing.md#situationsfilter) und gilt für alle Spieler gleich. Slice und Lob sind anspruchslos, Power und Stop anspruchsvoll.
2. **Eigener Durchschnitt:** Mittelwert der Fähigkeiten des Spielers in allen fünf Schlagtypen des Schlagmix auf der Seite, auf der er den Ball spielt. „Fähigkeit“ ist derselbe Wert wie in der [Ausführung](#3-ausführung).
3. **Persönlicher Anspruch** = Anspruch − (Fähigkeit − eigener Durchschnitt). Was ein Spieler relativ gut beherrscht, spielt er auch bei schlechterer Ankunft.
4. **Machbarkeit** = 1 / (1 + e^(−(Ankunftsqualität − persönlicher Anspruch) / Breite)). Das ist die logistische Kurve des [Rechenmodells](#rechenmodell). Liegt die Ankunftsqualität genau auf dem persönlichen Anspruch, ergibt sie 50 %.

Die Machbarkeit ist **keine Erfolgschance**: Sie beeinflusst nur, wie oft ein Schlagtyp gewählt wird. Ob der Schlag gelingt, entscheidet danach die [Ausführung](#3-ausführung) mit absoluten Werten. Ein Rechenbeispiel steht im [Balancing](balancing.md#situationsfilter).

### Eignung

Die Eignung sagt, wie gut ein Schlagtyp zur **Position des Gegners** passt. Sie wirkt stufenlos über seinen Abstand zum Netz:

- Je **tiefer** der Gegner steht, desto eher wird ein **Stop** gespielt.
- Je **näher am Netz** er steht, desto eher werden **Lob** und **Power** (als Passierschlag) gespielt.

Topspin und Slice hängen nicht von der Position des Gegners ab. Werte: [Balancing](balancing.md#situationsfilter).

Die Eignung steuert nur die Wahl. Ob der Gegner den Ball erreicht, ergibt sich aus dem Wettlauf bei der [Ankunft](#1-ankunft).

### Nicht Teil des Filters

- **Volley und Schmetterball:** Sie stehen nicht im Schlagmix und folgen allein aus der Situation (siehe [Netzspiel](#netzspiel))
- **Netzangriff:** eigene Regel (siehe [Netzspiel](#netzspiel)); bis M6 mit fester Häufigkeit, danach über die Tendenz Grundlinie ↔ Netz

## Zielwahl

Die Zielwahl bestimmt den Zielpunkt eines Schlags. Festgelegt in Issue #147. Sie gilt für alle Rallyeschläge einschließlich des Returns; für den Aufschlag siehe [Zielwahl beim Aufschlag](#zielwahl-beim-aufschlag). Alle Werte stehen im [Balancing](balancing.md#zielwahl).

### Seite

- **Zielseite** ist die **linke oder rechte Seite des gegnerischen Felds**, auf der die Vorhand oder Rückhand des Gegners bei mittiger Stellung liegt, nicht seine Körperseite. Steht er weit außen, trifft er den Ball dort eventuell mit der anderen Seite.
- Die Seite wird **gewürfelt**. Die Taktik verschiebt die Wahrscheinlichkeiten; „ausgewogen“ heißt 50:50, nicht Platzmitte. Bis M6 gilt immer „ausgewogen“ (Issue #104).
- **Offenes Feld:** Je weiter der Gegner außen steht, desto öfter geht der Ball auf die freie Seite. Der Einfluss wächst stufenlos, bis der Gegner an der Seitenlinie steht, und bleibt dahinter gleich. Er wird mit der Taktik **malgenommen**, wie beim [Situationsfilter](#situationsfilter): Das Gewicht der freien Seite wächst stufenlos von einfach bis zum Höchstwert an der Seitenlinie (Issue #165). Eine Seite, die die Taktik ausschließt, bleibt ausgeschlossen.

### Vom Sicherheitsziel zum taktischen Ziel

- **Sicherheitsziel:** Bei schlechter Ankunft zielt der Spieler in die Platzmitte, um den Ball irgendwie im Feld zu halten. Jeder Schlagtyp hat eine eigene Sicherheitstiefe: Power, Topspin und Slice gehen zwischen Aufschlaglinie und Grundlinie, der Lob wird kürzer als sonst, der Stop länger. Volley und Schmetterball verhalten sich wie Power.
- **Taktisches Ziel:** Bei guter Ankunft zielt er auf die gewürfelte Seite, in der typischen Tiefe des Schlagtyps. Das **Risiko** bestimmt den **Linienabstand**, also wie nah das Ziel an Seiten- und Grundlinie liegt: Er schrumpft stufenlos, je höher das Risiko ist, und ist bei Risiko 100 null (Issue #215). Beim Stop wirkt er nur seitlich. Wie tief die Bälle landen, ergibt sich aus Risiko und Streuung; eine eigene Regel für kurze Bälle schwächerer Spieler gibt es nicht (Issue #43). Ob sie kürzer spielen, hat auch kein eigenes Ziel (Issue #231).
- **Übergang:** Das Ziel wandert stufenlos vom Sicherheitsziel zum taktischen Ziel. Mit besserer Ankunft wächst **erst die Tiefe, dann die Seite**. Bei mittlerer Ankunft entsteht so der lange Verteidigungsball in die Mitte.

### Kein Zufall im Zielpunkt

Gleiche Situation, gleicher Schlagtyp, gleiches Risiko und gleiche Seite ergeben immer denselben Zielpunkt. Verschieden werden die Bälle nur durch die Streuung. Im Protokoll bleibt damit klar, was gewollt war und was misslungen ist.

## Schlagtypen (Rallye)

| Schlagtyp   | Stärke                                                                                | Schwäche                                               | Energie                       | Flugkurve                    |
| ----------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------ | ----------------------------- | ---------------------------- |
| **Power**   | Hohes Tempo, Gegner kommt öfter unter Druck oder gar nicht an den Ball                | Höchste Fehlerquote, braucht bequeme Ankunft           | hoch                          | gerade, schnell              |
| **Topspin** | Sicher, tief, hoher Absprung; solider Rallyeschlag zum Druckaufbau                    | Wenig direkte Winner                                   | mittel                        | hoher Bogen, springt hoch ab |
| **Slice**   | Gut aus der Defensive, verschafft Zeit, flacher Absprung; idealer Anlaufball          | Wenig Druck, lädt zum Angriff ein                      | niedrig                       | flach, gleitend              |
| **Stop**    | Sehr effektiv gegen Gegner weit hinter der Grundlinie; kostet den Gegner viel Energie | Hohes Risiko; wird bestraft, wenn der Gegner nah steht | niedrig (für den Gegner hoch) | kurz hinter dem Netz         |
| **Lob**     | Gegen Netzspieler; als Defensivlob Zeitgewinn                                         | Zu kurz gespielt folgt ein Schmetterball               | niedrig                       | hoher Bogen über den Gegner  |

**Volley** und **Schmetterball** sind eigene Schlagtypen, stehen aber nicht im Schlagmix. Sie sind im Abschnitt [Netzspiel](#netzspiel) definiert.

### Konter-Beziehungen

Konter-Beziehungen haben im Rechenmodell vorerst **keine eigene Wirkung**; sie werden in Issue #144 geklärt. Stop und Lob wirken bis dahin nur über die Erreichbarkeit (Wettlauf). Bisher beschriebene Beziehungen, die #144 aufgreift:

- Stop gegen Gegner, die tief stehen
- Lob gegen Netzangriffe
- Slice als Anlaufball, Power als Abschluss
- Hoher Topspin gegen eine einhändige Rückhand

## Netzspiel

Festgelegt in Issue #106, geändert beim Planen von Issue #200, umgesetzt in M4. Alle Werte stehen im [Balancing](balancing.md#netzspiel).

### Netzangriff

Nach **jedem Rallyeschlag**, auch nach dem Return, entscheidet der Spieler neu, wohin er nach dem Ausschwung läuft: zur **Netzposition** (Netzangriff) oder zur Erholungsposition an der Grundlinie. Einen eigenen Zustand „im Angriff“ gibt es nicht (Issue #200).

Die Chance auf den Netzangriff hat drei Einflüsse:

1. **Taktik:** Die Häufigkeit der Netzangriffe gehört zur [Standardtaktik](04-taktik.md#standardtaktik) und ist bis M6 für alle Spieler gleich.
2. **Ankunftsqualität:** Je besser er den Ball erreicht hat, den er gerade gespielt hat, desto mehr von der Häufigkeit kommt zum Tragen (logistische Kurve). Eine gute Ankunft bringt meist auch einen besseren Schlag. Er wird so von selbst zum Vorbereitungsschlag.
3. **Position:** Je weiter vorne er beim Schlag steht, desto wahrscheinlicher läuft er ans Netz. An der Grundlinie und dahinter wirkt die Position nicht, ab der Aufschlaglinie läuft er immer ans Netz, dazwischen steigt der Einfluss gleichmäßig.

> Grundchance = Häufigkeit × Kurve(Ankunftsqualität)
>
> Chance = Grundchance + (1 − Grundchance) × Nähe zum Netz (0 bis 1)

- **Laufen:** Ausschwung und Laufgeschwindigkeit sind dieselben wie sonst. Ein Lauf reicht von der Grundlinie nicht bis ans Netz; der Spieler rückt über mehrere Schläge vor. Dabei hilft der Volley, denn für einen Ball aus der Luft muss er nicht zurück.
- **Zurück zur Grundlinie:** Muss er einen Ball weit hinten spielen, zum Beispiel einen Lob, fällt der Einfluss der Position weg, und er läuft meist zur Grundlinie.
- **Nach dem eigenen Aufschlag** läuft er bis M6 immer zur Grundlinie (kein Serve-and-Volley).

### Volleypunkt

Umgesetzt mit Issue #201.

Ein Rallyeball, der im Feld landet, hat drei Punkte: **Volleypunkt**, Aufsetzpunkt und optimalen Schlagort. Nur wenn er zu dicht hinter dem Netz aufsetzt, gibt es keinen Volleypunkt. Der Volleypunkt ist die Stelle der Flugbahn zwischen Netz und Aufsetzpunkt, an der **dieser Spieler** den Ball mit der höchsten Ankunftsqualität erreicht. Bei gleicher Ankunftsqualität zählt die größte Zeitreserve. Er hängt also vom Ball und von der Position des Spielers ab.

- **Mindestabstand:** Der Volleypunkt liegt ein Stück vor dem Aufsetzpunkt. Kurz vor dem Aufsetzen ist der Ball für einen Volley zu tief; ohne diese Grenze würden auch Spieler an der Grundlinie ständig vollieren. Weil er auf ganze Dezimeter gerundet wird, kann er die Grenze um weniger als 1 dm verfehlen; das gilt auch für den Lob.
- **Lob:** Er ist aus der Luft nur im letzten Stück vor diesem Mindestabstand spielbar. Vorher fliegt er zu hoch. Weil die Engine keine Ballhöhe kennt, würde ein Spieler am Netz sonst jeden Lob bequem erreichen.
- **Wahl:** Jeder Spieler nimmt den Ball dort, wo er ihn besser erreicht, am Volleypunkt oder am optimalen Schlagort. Erreicht er ihn an beiden Stellen gleich gut, lässt er ihn aufsetzen. Die [Ankunft](#1-ankunft) wird an beiden Stellen gleich berechnet.
- **Return:** Er ist nie ein Volley, denn ein Aufschlag muss nach den Tennisregeln aufsetzen.
- **Ausbälle** lässt er immer durch.

### Volley und Schmetterball

| Schlagtyp         | Wann                                      | Profil                        |
| ----------------- | ----------------------------------------- | ----------------------------- |
| **Schmetterball** | Jeder Lob, der aus der Luft gespielt wird | schnellster Schlag der Rallye |
| **Volley**        | Jeder andere Ball aus der Luft            | verkürzt die Zeit des Gegners |

- **Wo gespielt wird:** Beide spielt der Spieler am [Volleypunkt](#volleypunkt). Der Schmetterball ist mit Issue #202 umgesetzt.
- **Ausführung:** wie bei jedem Rallyeschlag, mit dem Attribut Netzspiel als Fähigkeit.
- **Ziel:** Es gilt die [Zielwahl](#zielwahl) mit offenem Feld und Risiko. Geschwindigkeit, Tiefe und Flugprofil haben eigene Werte.

### Antworten auf den Netzangriff

Gegen einen Gegner am Netz werden **Lob** und **Power** (als Passierschlag) über die [Eignung](#eignung) häufiger. Eine eigene Zielwahl für Passierschläge gibt es vorerst nicht. Ob das reicht, zeigt das Zusehen in M4.

## Aufschlagtypen

| Aufschlagtyp      | Profil                                                                      |
| ----------------- | --------------------------------------------------------------------------- |
| **Power** (flach) | Viele Asse und direkte Punkte, niedrigste Quote; klassischer 1. Aufschlag   |
| **Kick**          | Sicher, springt hoch ab; klassischer 2. Aufschlag, stark gegen die Rückhand |
| **Slice**         | Zieht nach außen und öffnet das Feld für den nächsten Schlag                |

### Aufschlagablauf

Der Aufschlag wird wie ein Schlag aufgelöst, mit **derselben Mechanik** wie ein Rallyeschlag: Netz ja/nein, Streuung um den Zielpunkt im Aufschlagfeld, Geschwindigkeit. Die Ankunftsqualität des Aufschlägers ist immer optimal. Spieler ab 190 cm bekommen einen Bonus auf den Aufschlag (siehe [05 Attribute](05-attribute.md#körpergröße)). Danach folgt die Ankunft des Rückschlägers. Ablauf:

1. **1. Aufschlag:** Landet er im Aufschlagfeld, geht der Ball ins Spiel. Ist er ein **Aufschlagfehler**, folgt der 2. Aufschlag.
2. **2. Aufschlag:** Ist auch er ein Aufschlagfehler, endet der Punkt als **Doppelfehler** zugunsten des Rückschlägers.
3. **Fehlerarten:** nur **Netz** und **Aus**. „Aus“ heißt: Der Aufsetzpunkt liegt außerhalb des diagonalen Aufschlagfelds (zu kurz, zu lang oder seitlich daneben). Einen Fußfehler gibt es nicht. Jede Netzberührung ist ein Fehler.
4. **Let und Netzroller** (Netzberührung mit Aufschlag im Feld) gibt es im MVP nicht. Dafür werden bei Bedarf eigene Issues angelegt.
5. **Ass:** Ein Ass liegt nur vor, wenn der Rückschläger den Aufschlag nicht erreicht (Ankunft „nicht erreicht“). Erreicht er den Ball und patzt beim Return, ist es kein Ass, sondern ein normaler Return-Fehler (erzwungen oder unerzwungen, je nach Ankunft).
6. **Statistik:** Aufschlagfehler werden wie im echten Tennis erfasst (Quote 1. Aufschlag, Quote 2. Aufschlag, Doppelfehler als eigene Kategorie, siehe [01 Match-Loop](01-match-loop.md#statistiken-wie-bei-tv-übertragungen)). Ein Doppelfehler zählt **nicht** als Unerzwungener Fehler.

**Aufschlagfeld und Positionen (Koordinatenmodell):** Aus Sicht des Aufschlägers liegt die **Einstandseite rechts** und die **Vorteilseite links** von der Mittellinie. Das Aufschlagfeld ist ein Koordinatenbereich, diagonal zur Position des Aufschlägers, begrenzt durch Netz, Aufschlaglinie, Mittellinie und Seitenlinie; Mittellinie und Aufschlaglinie gelten als Linien (Linienball zählt als In). Aufschlag- und Returnposition sind feste Startwerte im [Balancing](balancing.md#platz-und-koordinaten); taktische Varianten kommen später.

**Abgrenzung der Modelle:** Positionen, Ballpositionen und das Aufschlagfeld gehören ins Koordinatenmodell (oben). Alles, was vom konkreten Ziel des Balls und von den konkreten Spielerpositionen abhängt, gehört ins [Rechenmodell](#rechenmodell).

### Zielwahl beim Aufschlag

Die Taktik legt die Zielseite als **Vorhand oder Rückhand des Gegners** fest. Die Engine rechnet das abhängig von der Aufschlagseite (Einstand/Vorteil) und Händigkeit des Gegners intern in _außen_ oder _durch die Mitte_ um. Bei ausgewogener Zielseite wird 50:50 gewürfelt. Einen Körperaufschlag gibt es vorerst nicht; er wird mit den Tendenzen geklärt (Issue #45).

Das Risiko bestimmt wie in der Rallye den Linienabstand, der Aufschlag hat dafür aber **eigene Werte** (siehe [Balancing](balancing.md#zielwahl)). Auch hier zielt der Spieler bei Risiko 100 genau auf die Linien (Issue #215). Bis M6 hat der 1. Aufschlag Risiko 50 und der 2. Aufschlag Risiko 10 (Issue #147). Weil die Ankunftsqualität des Aufschlägers immer optimal ist, gibt es beim Aufschlag weder Sicherheitsziel noch Zuschläge.

Die Seite hat **keine eigene Wirkung**, sondern wirkt implizit über die Erreichbarkeit: Zielpunkt und Position des Rückschlägers bestimmen den Laufweg und damit die Ankunft. Ein Aufschlag auf die Rückhandseite kann also einen weiten Weg bedeuten, sodass der Rückschläger den Ball nicht erreicht.

## Return

Es gibt **keinen Schlagtyp „Return“** (Issue #42). Der erste Rückschlag nach dem Aufschlag wird wie jeder Rallyeschlag gewählt und aufgelöst; „Return“ heißt nur, dass es der erste Rückschlag ist. Ein eigenes Attribut dafür gibt es nicht: Die Ausführung nutzt den kombinierten Wert aus Seite und Schlagtyp (Issue #145, siehe [05 Attribute](05-attribute.md#kein-eigenes-attribut-für-den-return)).

Das **Return-Risiko** bleibt ein eigener Regler der [Taktik](04-taktik.md#return). Es gilt für den ersten Rückschlag:

- **sicher:** mit großem Linienabstand, Ballwechsel neutralisieren
- **aggressiv:** Angriff mit dem Return, höhere Fehlerquote

## Belag

Der **Belag** ist, wie das Zählformat, ein Parameter des Matches (siehe [01 Match-Loop](01-match-loop.md)). Vorgesehen sind drei Beläge: **Sand**, **Rasen** und **Hartplatz**.

Der Belag beeinflusst, wie gut die einzelnen Schlagtypen und Aufschlagtypen gelingen. Er wirkt in der **Ausführung** (Schritt 3) als Bonus oder Malus je Typ, zusätzlich zu den Attributen des Spielers. Die Richtung ist vorgegeben: Slice ist zum Beispiel auf Rasen stärker, Topspin auf Sand. So verschiebt der Belag, welche Taktik und welche Spielertypen im Vorteil sind.

Der Belag ändert die Regelkette der Schlagauflösung nicht, sondern nur die Werte, mit denen sie rechnet. Jeder Belag hat dafür je Schlag- und Aufschlagtyp einen eigenen Ausgleichswert; die Zahlen stehen im [Balancing](balancing.md).

**Im MVP** wird kein Belag-Einfluss angewendet: Alle Ausgleichswerte sind neutral. Das Design ist aber so angelegt, dass Beläge später ergänzt werden können, ohne die Schlagauflösung zu verändern. Offen ist unter anderem, ob der Belag zusätzlich Ankunft, Laufwege oder Energieverbrauch beeinflusst (siehe [Offene Fragen](offene-fragen.md)).

## Einfluss von Energie und Momentum

**Energie** wirkt im Rechenmodell auf Streuung, Netz und Laufgeschwindigkeit; bis M7 ist sie neutral (Issue #105). Wie **Momentum**, Druck und mentale Stärke wirken, klärt Issue #38. Details: [03 Energie & Momentum](03-energie-momentum.md).
