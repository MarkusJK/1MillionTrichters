# Balancing

**Alle Zahlen sind simuliert, nicht mit echten Menschen getestet.** `tools/bot.js` spielt gegen die echte Engine: Laufwege, Trichterzeit mit Streuung, Pausen, Einkauf in Blicken alle ~45 s, begrenztes Bautempo. Gebaut wird nach festem Plan (`tools/blueprints.js`): Reihen mit Bändern dazwischen, Gänge, Sammelschiene mit Tunnel, Verteiler, Abfüller, Versandstege. Menschen planen chaotischer, finden aber auch Besseres.

Wichtige Annahme: Je größer die Fabrik, desto seltener trichtert der Bot von Hand (`DUTY`: 100, 95, 70, 50, 40 % der Runden). Wer stur weitertrichtert, landet bei einem höheren Handanteil.

## Kurve (4 Spieler, Seeds 1 bis 6)
| Akt | Ziel gesamt | Ende laut Bot | Vorgabe | Handanteil | Vorgabe | Was neu ist |
|---|---|---|---|---|---|---|
| 1 Mirow | 2.500 | 0:28 | 0:30 | 84–93 % | 90 % | Sammeln, Kescher, Doppeldose |
| 2 Priepert | 15.000 | 1:17–1:21 | 1:20 | 46–50 % | 45 % | Brauen, Kühlen, Pfand, Dosensauger |
| 3 Rechlin | 48.000 | 2:16–2:26 | 2:25 | 27–30 % | 22 % | Harpune, Doppeltrichter, Edelhell, Mk 2, Aufträge |
| 4 Müritz | 150.000 | 3:29–3:52 | 3:40 | 13–17 % | 12 % | Trichterhelm, Megatrichter, Sammelschiene, Mk 3 |
| 5 Mond | 1.000.000 | 4:43–5:18 | 5:00 | 2–3 % | ≤ 6 % | Pipeline, Mondtrichter, Masse oder Klasse |

| Team | Seeds | Sieg | längste Kauflücke |
|---|---|---|---|
| 4 Spieler | 1–6 | 5:04, 5:18, 4:43, 4:46, 5:00, 5:12 | 366 s |
| 4 schwach (ein Bauer, 5 s je Teil, 50 % sauber) | 1–2 | 5:56, 5:54 | 313 s |
| 2 Spieler | 1–2 | 6:20, 6:07 | 320 s |
| 1 Spieler / 8 Spieler | 1 | 7:57 / 4:18 | – |

## Was die Fabrik spannend hält
- **Der Engpass wandert:** Akt 3 Strom, Kessel, Automaten, Hopfen. Akt 4 Malz, Veredler, Hopfen. Akt 5 Kühler, Malz, Pipeline, Strom.
- **Ausbau statt Masse:** Preise wachsen je Stück um 30 bis 50 %, Mk 2 kostet 1,5×, Mk 3 kostet 3× den Neupreis bei Tempo ×1,6 und ×2,5. Am Ende stehen rund 90 ausbaubare Maschinen, etwa 40 davon auf Mk 3.
- **Aufträge** zahlen Punkte, Pfand und Legenden, bringen aber keine Trichter. Dafür stellt der Bot die Weichen vor den Stegen um.
- **Mondtrichter gegen Megatrichter:** Der Mond zählt dreifach, gibt aber kein Leergut zurück. Wer alles umstellt, dem geht das Pfand aus.
- **Knoten mit Haken in Akt 5:** Masse statt Klasse, Klasse statt Masse, Übertaktung (mehr Strom), Volle Pulle (mehr Klo).

## Woran drehen
| Zu … | Stellschraube |
|---|---|
| langsam am Abend selbst | Host-Tempo im Spiel (0,5 bis 5) |
| langsam/schnell in einem Akt | `ACTS[].goal` in `shared/defs.js`, Akte 1 bis 4 |
| viele Punkte übrig / lange Kauflücken | `SCALE` in `shared/tree.js` |
| viel Handarbeit | `spawnRate`, `floatValue`, Knoten mit `canSize` und `handSize` |
| immer derselbe Engpass | `time` der betroffenen Maschine |
| viele Maschinen | `growth` hoch oder `MK.up` runter |

## Nachmessen
`node tools/bot.js --seeds 1,2,3` · schwach: `--builders 1 --place 5 --skill 0.5` · Verlauf: `--log` · Demo-Fabriken neu erzeugen: `node tools/demo.js`

Nicht abgedeckt: Kühltruhe, Aufträge über andere Sorten als Edelhell, Beliefern per Hand, freie Baupläne.
