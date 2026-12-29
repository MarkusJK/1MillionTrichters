# Balancing

**Alle Zahlen sind simuliert, nicht mit echten Menschen getestet.** `tools/bot.js` spielt gegen die echte Engine: Laufwege, Trichterzeit mit Streuung, Pausen, Einkauf in Blicken alle ~45 s, begrenztes Bautempo. Gebaut wird nach festem Plan (`tools/blueprints.js`). In freien Minuten macht jeder Bot Handarbeit, bis zum Schluss (rund 70 % der Zeit). Der sinkende Handanteil kommt also aus der Fabrik, nicht aus angenommener Faulheit.

## Stand nach dem ersten Praxistest (Markus, Akt 1)
Start mit 1 Dose, erste Trageplätze billig im Skilltree. Lauftempo 4,4 m/s, Obergrenze 10 m/s auch im Sprint. Pontons ab Akt 2, 140 €, je Stück +28 %. Crew mit eigenen Rollen.
Bots: 4 Spieler 4:40–4:48, 1 bis 8 Spieler rund 4:30 bis 4:50. Verbaut sich ein Team in Akt 5 (Schlüsselmaschine fehlt), 5:30: Dann hebt die Regie zusätzlich die Automatentrichter an.

## Kurve (4 Spieler, Seeds 1 bis 6)
| Akt | Ziel gesamt | Ende | Trichter/s am Ende | Handanteil | Vorgabe |
|---|---|---|---|---|---|
| 1 Mirow | 3.900 | 0:23–0:27 | 2,6–3,2 | 76–78 % | 75 % |
| 2 Priepert | 25.000 | 1:25–1:31 | 6,0–7,1 | 48–51 % | 40 % |
| 3 Rechlin | 105.000 | 2:45–2:54 | 19–23 | 29–33 % | 20 % |
| 4 Müritz | 255.000 | 3:49–4:00 | 69–101 | 11–16 % | 10 % |
| 5 Mond | 1.000.000 | 4:42–4:50 | 484–1.177 | 1–2 % | ≤ 5 % |

Die erste Minifabrik (Dosenkorb, Holzband, Trichterständer) läuft nach 6 bis 7 Minuten. Akt 2 und 3 liegen beim Handanteil etwa 10 Punkte über der Vorgabe; in Akt 3 macht die Zapfpistole 10 bis 14 Punkte davon aus. Die letzten 100.000 dauern 152 bis 231 s.

| Lauf | Seeds | Sieg | längste Kauflücke |
|---|---|---|---|
| 4 Spieler | 1–6 | 4:48, 4:43, 4:45, 4:43, 4:42, 4:50 | 354 s |
| 4 schwach (ein Bauer, 5 s je Teil, 50 % sauber) | 1–2 | 5:15, 4:57 | 323 s |
| 2 Spieler | 1–2 | 6:29, 6:31 | 500 s |
| nur Grundkette (`--base`, mit Ausbaustufen) | 1–4 | 6:23, 6:10, 6:11, 6:11 | |

Zu zweit dauert es deutlich zu lang: Host-Tempo auf etwa 1,3 stellen. Das verkürzt nur die Fabrik, nicht das Trichtern von Hand, ist also geschätzt und nicht gemessen.

## Lohnen sich die Ketten?
Sieg im Schnitt der Seeds 1 bis 4. Mit allem: 4:45.

| Ohne … | Sieg | Unterschied |
|---|---|---|
| alle Sorten, nur Grundkette mit Wurst | 6:14 | +1:29 |
| Treberbänder und Wurstbude der alten Stränge | 5:45 | +1:00 |
| Edelhell-Linie in Akt 3 | 5:19 | +0:34 |
| Export (Dosenkreislauf) | 5:00 | +0:15 |
| Kosmisch (Gärdom, Mondtrichter) | 5:00 | +0:15 |
| Radler und Kosmisch | 4:57 | +0:12 |

- Radler bringt allein nichts, sein Nutzen ist die Zutat für den Gärdom. Der Unterschied zur Zeile darüber ist Rauschen.
- Der Gärdom steht im Bot-Lauf nach 4:19 bis 4:31. Danach fehlen noch etwa 20 bis 25 Minuten. Mondtrichter zählen achtfach.
- Ein einzelner Lauf streut um etwa ±10 Minuten.

## Ausbaustufen
| Stufen | Tempo | Umbaupreis, Vielfaches des aktuellen Neupreises |
|---|---|---|
| Hauptkette (Malz, Kessel, Kühler, Trichter) | 1 / 2,2 / 5 / 12 | 1 / 2,2 / 5,2 |
| Nebenlinien mit drei Stufen | 1 / 2,5 / 8 | 1,2 / 3,8 |
| Klo, Solar (Liefermenge) | 1 / 4 / 20 | 2,4 / 11 |

Je Pfand bringt der Umbau immer mehr als ein weiteres gleiches Bauteil, dazu kommen Platz, Strom und Klo. `test/shop.test.js` prüft das mit 10 % Abstand. Gebremst wird über die Kioskpreise (`UCOST` je Akt: 150, 2.200, 9.500, 18.000; `UF` = Rabatt für Nebenlinien). Der Bot erreicht Stufe 4 kaum und hat am Ende rund 66 % des Kiosks und 65 % des Skilltrees gekauft, es gibt also immer noch etwas zum Sparen.

Pontons: 12 Pfand, je Stück ×1,35, Baukosten-Knoten wirken mit. Der Bot kauft sechs, den Ring neben und hinter dem Boot, für Strom, Klos und Fangkörbe. Zwang sind sie nicht: Das Grunddeck reicht für alle Produktionsketten.

## Kiosk in der Reihenfolge des Bots (Seed 2)
Kescher 0:01 · Taucherflossen 0:10 · Bollerwagen 0:16 · Pfandautomat 0:27 · Dosensauger 0:34 · Dosenpresse 0:37 · Dosenfüller 0:38 · Braukessel 0:43 · Malzsilo 0:46 · Megafon 0:59 · Fangkorb 1:08 · Durchlaufkühler 1:12 · Trichterautomat 1:18 · Rollschuhe 1:27 · Dixi-Klo 1:27 · Solardeck 1:30 · Wurstbude 1:37 · Harpunennetz 1:44 · Fassabfüller 1:46 · Hopfengarten 1:46 · Veredler 1:46 · Versandsteg 1:55 · Zapfpistole 2:04 · Sudwerk 2:11 · Gummiband 2:15 · Hopfengarten 2:18 · Pfandautomat 2:22 · Malzturm 2:28 · Trichterkarussell 2:34 · Doppeltrichter 2:45 · Magnetboje 2:48 · Lagertank 3:01 · Lagerkiste 3:01 · Megatrichter 3:01 · Klowagen 3:14 · Zitronenpresse 3:25 · Radlermischer 3:27 · Trichterdrohne 3:41 · Expressband 3:45 · Wurstbude 3:51 · Trichterhelm 3:56 · Großsudhaus 4:01 · Gärdom 4:22 · Mondtrichter 4:22

## Fallen, die echte Teams treffen werden
- Leergut am Megatrichter: Staut es sich vor einer Pfandannahme (Stufe 1), steht die ganze Mitte.
- Der Gärdom braucht von jeder Sorte ein Stück je Vorgang. Radler nicht vorher zu Fässern packen.
- Mondtrichter geben kein Leergut zurück. Danach ist Pfand knapp, also vorher ausbauen.

## Regie
Der Zeitplan steht in `REGIE` (`shared/defs.js`). Liegt die Runde hinter dem Plan, steigen Punkte und Pfand sanft bis ×3, liegt sie weit vorn, sinken sie bis ×0,7. Damit landen im Bot 1 bis 8 Spieler, starke wie schwache, zwischen 4:31 und 4:49. Abschaltbar unter F9.

Der Dosenkorb zählt frisch gesammelte Dosen ×2/×3/×4 (`TIERS.korb.chill`), damit der Weg über die Fabrik besser ist als selbst zu trinken. Die Tabellen oben stammen von vor dieser Änderung.

## Woran drehen
| Zu … | Stellschraube |
|---|---|
| langsam am Abend selbst | Host-Tempo im Spiel (0,5 bis 5) |
| langsam/schnell insgesamt | `time` von `kettle` in `shared/defs.js` (häufigster Engpass) |
| langsam/schnell in einem Akt | `ACTS[].goal`, Akte 1 bis 4 |
| viele Punkte übrig | `SCALE` in `shared/tree.js` |
| viel Pfand übrig | Preise in `shared/shop.js`, `UCOST`; `growth` und `TIERS` in `shared/defs.js` |
| wenig Nutzen von Export | `filler.in`, `exportQ`, Pfandknoten in `shared/tree.js` |
| viel Handarbeit | `gunRate`, `floatValue`, `spawnRate`, `canSize` |

## Nachmessen
`node tools/bot.js --seeds 1,2,3` · schwach `--builders 1 --place 5 --skill 0.5` · Grundkette `--base` · Kette weglassen `--skip E` (Projektnamen in `tools/blueprints.js`) · Verlauf `--log` · Demo-Fabriken `node tools/demo.js`

Nicht abgedeckt: freie Baupläne, Sortierer, Pistole auf Mitspieler, Aufträge nach dem Gärdom.
