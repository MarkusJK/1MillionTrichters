# Balancing

**Alle Zahlen hier sind simuliert, nicht mit echten Menschen getestet.** `tools/bot.js` spielt gegen die echte Engine: Laufwege, Tragen, Trichterzeit mit Streuung, Pausen (rund 10 %), Einkaufen in Blicken alle ~45 s, begrenztes Bautempo. Der Bot baut saubere Module, sammelt fleißig und langweilt sich nie. Menschen sind mal langsamer, mal schlauer.

## Wie die Kurve läuft
| Akt | Ziel gesamt | Trichter von Hand | Was neu ist |
|---|---|---|---|
| 1 Mirow | 2.500 | ~90 % | Sammeln, Kescher, Doppeldose, erster Helfer |
| 2 Priepert | 24.000 | ~40 % | Brauen, Automat, Pfand, Kühler, Dosensauger |
| 3 Rechlin | 85.000 | ~35 % | Klo und Strom als Engpass, Hopfen, Edelhell |
| 4 Müritz | 290.000 | ~30 % | DJ, Megatrichter |
| 5 Mond | 1.000.000 | ~25 % | Pipeline, Mondtrichter |

- Durchsatz einer Kette = Tempo × Malz je Lieferung × Bier je Malz × Trichter je Automat. Diese Faktoren multiplizieren sich, deshalb sind die Schritte ab Akt 2 klein. Schon +25 % an zwei Stellen verkürzt Akt 5 spürbar.
- Die Zahl der Maschinen bremst das Preiswachstum (`growth` 1,3 bis 1,5), nicht nur der Platz.
- Punkte je Trichter steigen über Kühlung, Edelhell und `pointMult`. Knotenpreise steigen pro Akt entsprechend.
- Von Hand geht es immer weiter. Ein Lauf ganz ohne Gebäude hing nie fest, war nach 12 h aber noch in Akt 5.

## Bot-Ergebnisse (Akt- und Spielende in h:min)
| Team | Seed | Akt 1 | Akt 2 | Akt 3 | Akt 4 | Sieg | längste Kauflücke |
|---|---|---|---|---|---|---|---|
| 4 Spieler | 1 | 0:26 | 1:20 | 2:23 | 3:44 | 4:49 | 273 s |
| 4 Spieler | 2 | 0:26 | 1:10 | 2:09 | 3:23 | 4:25 | 279 s |
| 4 Spieler | 3 | 0:26 | 1:18 | 2:19 | 3:37 | 4:53 | 239 s |
| 4 Spieler | 4 | 0:25 | 1:20 | 2:24 | 3:50 | 5:03 | 250 s |
| 4 Spieler | 5 | 0:26 | 1:24 | 2:23 | 3:50 | 5:05 | 238 s |
| 4 Spieler | 6 | 0:26 | 1:19 | 2:24 | 3:45 | 4:49 | 223 s |
| 4 schwach* | 1 | 0:32 | 1:27 | 2:40 | 4:14 | 5:42 | 308 s |
| 4 schwach* | 2 | 0:31 | 1:34 | 2:51 | 4:24 | 5:45 | 245 s |
| 4 schwach* | 3 | 0:31 | 1:38 | 2:48 | 4:24 | 5:53 | 288 s |
| 2 Spieler | 1 | 0:46 | 2:03 | 3:22 | 5:17 | 6:39 | 337 s |
| 2 Spieler | 2 | 0:48 | 2:07 | 3:24 | 5:01 | 6:20 | 340 s |
| 1 Spieler | 1 | 1:29 | 3:28 | 4:59 | 7:07 | 8:48 | – |
| 8 Spieler | 1 | 0:19 | 1:05 | 2:01 | 3:13 | 4:13 | – |

\* ein Bauer statt zwei, 5 s statt 1,5 s je Gebäude, halb so sauber getrichtert (50 % statt 75 %).

Vier Spieler: erster Kauf nach gut einer Minute, Klo und Strom bremsen in Akt 3 und 4 je etwa 10 bis 40 % der Zeit, beim Sieg sind rund 98 % der Stufen gekauft (angepeilt waren 85 bis 95 %).

## Woran drehen
| Zu … | Stellschraube |
|---|---|
| langsam am Abend selbst | Host-Tempo im Spiel (0,5 bis 5), wirkt auf Fabrik, Dosen und Helfer |
| langsam/schnell in einem Akt | `ACTS[].goal` in `shared/defs.js`, Akte 1 bis 4 |
| viele Punkte übrig / lange Kauflücken | `SCALE` in `shared/tree.js` (Knotenpreis je Akt und Währung) |
| schneller Schluss | `pipeline.batch`, `moonfunnel.cost`, `SCALE.points[5]` |
| starke Handarbeit | `spawnRate`, `canSize`, `floatValue`, `handSeconds`-Knoten |
| harte Engpässe | `BASE_LOO`, `BASE_POWER`, `loo`/`power` je Gebäude, Preis von Dixi und Solar |

## Selbst nachmessen
`node tools/bot.js --seeds 1,2,3` · schwaches Team: `--builders 1 --place 5 --skill 0.5` · zu zweit: `--players 2 --builders 1` · Verlauf: `--log`

Nicht vom Bot abgedeckt: Fassabfüller, Verteiler, Tunnel, Kühltruhe und lange Bandstrecken. Der Bonus beim Synchrontrichtern ist auf 180 s der automatischen Rate gedeckelt.
