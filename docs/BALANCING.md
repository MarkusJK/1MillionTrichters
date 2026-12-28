# Balancing

**Alle Zahlen sind simuliert, nicht mit echten Menschen getestet.** `tools/bot.js` spielt gegen die echte Engine: Laufwege, Trichterzeit mit Streuung, Pausen, Einkauf in Blicken alle ~45 s, begrenztes Bautempo. Gebaut wird nach festem Plan (`tools/blueprints.js`). In freien Minuten macht jeder Bot Handarbeit, bis zum Schluss (rund 70 % der Zeit). Der sinkende Handanteil kommt also aus der Fabrik, nicht aus angenommener Faulheit.

## Kurve (4 Spieler, Seeds 1 bis 6)
| Akt | Ziel gesamt | Ende | Trichter/s am Ende | Richtwert | Handanteil | Vorgabe |
|---|---|---|---|---|---|---|
| 1 Mirow | 2.200 | 0:26–0:28 | 1,2–1,4 | 1,5 | 88–94 % | 90 % |
| 2 Priepert | 12.500 | 1:20–1:27 | 3,6–4,5 | 8 | 61–65 % | 45 % |
| 3 Rechlin | 42.000 | 2:29–2:35 | 10–13 | 45 | 26–29 % | 22 % |
| 4 Müritz | 130.000 | 3:24–3:38 | 15–75 | 200 | 10–13 % | 12 % |
| 5 Mond | 1.000.000 | 4:30–4:44 | 477–2.610 | 700+ | 2 % | ≤ 6 % |

Die Richtwerte für Akt 3 und 4 passen nicht zu 1 Million Trichter in 4:30 bis 5:30 Stunden: Mit 200/s am Ende von Akt 4 wäre das Ziel erreicht, bevor Akt 5 seine Maschinen zeigt. Deshalb steigt die Kurve später und steiler. Die letzten 100.000 dauern 74 bis 173 s. In Akt 2 liegt der Handanteil klar über der Vorgabe: Export frisst Leergut, die Fabrik wächst dort langsamer.

| Lauf | Seeds | Sieg | längste Kauflücke |
|---|---|---|---|
| 4 Spieler | 1–6 | 4:37, 4:44, 4:30, 4:32, 4:35, 4:37 | 284 s |
| 4 schwach (ein Bauer, 5 s je Teil, 50 % sauber) | 1–2 | 5:10, 5:09 | 373 s |
| 2 Spieler | 1–2 | 5:27, 5:35 | 282 s |
| nur Grundkette (`--base`) | 1–4 | 7:53, 7:56, 7:48, 7:59 | |

## Lohnen sich die Ketten?
Sieg im Schnitt der Seeds 1 bis 4. Mit allem: 4:36.

| Ohne … | Sieg | Unterschied |
|---|---|---|
| alle Sorten, nur Grundkette mit Wurst | 7:54 | +3:18 |
| Treberbänder und Wurstbude der alten Stränge | 5:40 | +1:04 |
| **Export (Dosenkreislauf)** | **4:55** | **+0:19 (rund 7 %)** |
| Edelhell-Linie in Akt 3 | 4:50 | +0:14 |
| Radler und Kosmisch | 4:49 | +0:13 |
| Kosmisch (Gärdom, Mondtrichter) | 4:43 | +0:07 |

- Export auf den Seeds 5 bis 8: nur rund 3,5 % Vorsprung, aber in allen acht Läufen schneller als ohne.
- Kosmisch ist mit 7 Minuten kaum vom Rauschen zu trennen. Gärdom und Mondtrichter für 7.000 statt 15.000 Pfand (Plan) helfen, dann enden aber zwei von vier Läufen vor 4:30. Deshalb nicht übernommen.
- Seebock ist nicht einzeln gemessen.

**Warum Export sich jetzt lohnt:** Er bringt viele Punkte, frisst aber Leergut, und Pfand ist der Engpass beim Bauen. Ein höherer Punktwert allein half nicht. Es wirkt zusammen:
- Eine Dose reicht für drei Bier (`filler.in`), ein Teiler schickt das übrige Leergut zum Pfandautomaten.
- Punktwerte: Export 9, Radler 9,5, Edelhell 11, Bock 20, Kosmisch 60.
- Punkte sind knapper (`SCALE`) und kaufen stärkere Knoten für Pfand, Baukosten und Chargengröße.
- Braukessel brauchen 6 s, also zählt der Wert je Bier mehr.

## Kiosk in der Reihenfolge des Bots (Seed 2)
Kescher 0:02 · Flossen 0:05 · Bollerwagen 0:14 · Grundkette 0:29–0:46 · Teiler, Presse, Füller 0:49–0:51 · Sauger 1:20 · Rohrzange 1:27 · Klo, Solar 1:28–1:32 · Megafon 1:41 · Wurstbude 1:45 · Pistole 1:52 · Edelhell 1:54 · Versand 2:07 · Rollschuhe 2:25 · Doppeltrichter 2:37 · Harpune 2:40 · Bock, Megatrichter 3:17–3:21 · Boje 3:31 · Radler 3:43 · Drohne 3:50 · Helm 3:54 · Großsudhaus 4:10 · DJ 4:24 · Gärdom, Mondtrichter 4:34

## Fallen, die echte Teams treffen werden
- Leergut am Megatrichter: Staut es sich vor einem Pfandautomaten auf Mk 1, steht die ganze Mitte.
- Der Gärdom braucht von jeder Sorte ein Stück je Vorgang. Radler nicht vorher zu Fässern packen.
- Mondtrichter geben kein Leergut zurück. Danach ist Pfand knapp, also vorher ausbauen.

## Woran drehen
| Zu … | Stellschraube |
|---|---|
| langsam am Abend selbst | Host-Tempo im Spiel (0,5 bis 5) |
| langsam/schnell insgesamt | `time` von `kettle` in `shared/defs.js` (häufigster Engpass) |
| langsam/schnell in einem Akt | `ACTS[].goal`, Akte 1 bis 4 |
| viele Punkte übrig | `SCALE` in `shared/tree.js` |
| viel Pfand übrig | Preise in `shared/shop.js`, `growth` und `MK.up` in `shared/defs.js` |
| wenig Nutzen von Export | `filler.in`, `exportQ`, Pfandknoten in `shared/tree.js` |
| viel Handarbeit | `spawnRate`, `gunMult`, `canSize` |

## Nachmessen
`node tools/bot.js --seeds 1,2,3` · schwach `--builders 1 --place 5 --skill 0.5` · Grundkette `--base` · Kette weglassen `--skip E` (Projektnamen in `tools/blueprints.js`) · Verlauf `--log` · Demo-Fabriken `node tools/demo.js`

Nicht abgedeckt: freie Baupläne, Sortierer, Handbelieferung, Pistole auf Mitspieler, Aufträge nach dem Gärdom.
