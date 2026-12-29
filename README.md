# 1 Million Trichter

Ein 3D-Koop-Incremental für die LAN-Party. Ein Hausboot auf der Mecklenburgischen Seenplatte, eine Palette Dosen und ein Ziel: 1.000.000 Trichter Bier.

Ausgelegt auf 4 Spieler und etwa 5 Stunden, spielbar mit 1 bis 8.

![Akt 1](docs/img/akt1.jpg)

![Akt 4 mit Fabrik](docs/img/akt4.jpg)

![Leitstand](docs/img/leitstand.jpg)

![Kiosk](docs/img/kiosk.jpg)

![Skilltree](docs/img/skilltree.jpg)

Kasse und Skilltree gehören dem ganzen Team: Ein gekauftes Upgrade gilt für alle.

## Starten

Nur ein Rechner braucht [Node.js](https://nodejs.org) ab Version 20.19. Alle anderen brauchen nur einen aktuellen Browser.

```
npm install
npm start
```

Der Server zeigt danach die Adresse für alle an, zum Beispiel `http://192.168.178.20:3000`. Alle Rechner müssen im selben Netz sein. Falls Windows nach der Firewall fragt: für private Netzwerke erlauben. Nach `npm install` läuft das Spiel ohne Internet.

| Befehl | Zweck |
|---|---|
| `npm start` | Bauen und Server starten, lädt den letzten Spielstand |
| `npm run serve -- --neu` | Neues Spiel, der alte Stand wird archiviert |
| `npm test` | Automatische Tests |
| `npm run sim` | Bot-Team spielt das Spiel durch (Balancing) |

Gespeichert wird automatisch in `saves/`.

## Steuerung

| Taste | Aktion |
|---|---|
| WASD, Maus, Umschalt, Leertaste | Laufen, Umsehen, Sprinten, Springen |
| 1–8 / Mausrad | Werkzeug wählen |
| Linke / rechte Maustaste | Werkzeug benutzen / Zweitfunktion |
| F | Trichtern, dann linke Maustaste halten und im grünen Bereich bleiben |
| E | Kurz: benutzen, einlegen. Halten: Ware aus Maschine nehmen |
| T | Ware ablegen, halten legt alles ab |
| K / Tab | Kiosk (Pfand, für Dinge) / Skilltree (Punkte, für Werte) |
| L | Leitstand: Warenfluss, Engpass, Aufträge |
| B | Baumenü: 1–9 wählen, 0 blättert, T wechselt die Ausbaustufe, R drehen, X abreißen, C kopiert einen Bereich, V fügt ihn ein |
| U | Bauteil gegen die nächste Ausbaustufe tauschen |
| Q / G | Markieren / „Dosenbier saufn!“ |
| C | Tauchen, in der Luft anhocken |
| Esc / F9 | Menü / Admin (nur am Host-Rechner) |

## Werkzeuge

Hand, Kescher, Dosensauger, Megafon, Zapfpistole, Harpunennetz, Magnetboje, Trichterdrohne. Einmal am Kiosk gekauft, hat sie jeder. Tipp: Boje werfen, dann mit der Harpune in den Schwarm.

## Fabrik

- **Akt 1:** Dosenkorb → Holzband → Trichterständer. Volle Dosen mit E in den Korb, der Rest läuft. Im Korb zählt jede frisch gesammelte Dose doppelt, in späteren Stufen drei- und vierfach.
- **Akt 2:** Malz → Braukessel → Kühler → Trichterautomat. Dann der Kreislauf: Leergut → Dosenpresse → Dosenfüller → Export.
- **Akt 3:** Kessel werfen Treber ab, die Wurstbude macht daraus einen Trichterbonus. Hopfen macht Fassbier zu Edelhell. Strom und Klos werden knapp.
- **Akt 4:** Radler und Seebock. Der Durst wechselt und wird vorher angesagt, Lagerkisten und Sortierer helfen.
- **Akt 5:** Edelhell, Radler und Seebock werden im Gärdom zu Kosmisch Export. Nur das nimmt der Mondtrichter.

**Ausbaustufen:** Fast jede Maschine hat zwei bis vier Bauteile, zum Beispiel Einkochtopf → Braukessel → Sudwerk → Sudturm. Freischalten am Kiosk, tauschen mit U am selben Platz.

**Pontons:** ab Akt 2, Seite „Platz“ im Baumenü. Andocken geht auch neben und hinter dem Boot.

## Endgame

Die Handarbeit wird von Akt zu Akt unwichtiger, die Fabrik übernimmt. Der Leitstand zeigt, was entsteht, was verbraucht wird und wo es klemmt. Ab Akt 3 nehmt ihr Aufträge an: Ware, die zum Versandsteg geht, zählt nicht als Trichter, bringt aber deutlich mehr Punkte, Pfand und manchmal Legenden.

## An Bord

Rechts neben der Bestzeitentafel führt eine Leiter aufs Kajütendach. Oben: Liegestühle, Kühlbox, Angel, Musikbox, Nebelhorn. Vom Dach in den See gibt es Haltungsnoten, Drehungen zählen. Unten steht der Grill: Wurst nach 10 bis 20 Sekunden runternehmen.

## Admin zum Testen

`F9` öffnet den Adminbereich: Währungen, Skilltree, Akte, Events und fertige Fabriken bis zum Endgame. Vor dem ersten Schummeln wird der Spielstand gesichert, „Zurück vor das Schummeln“ stellt ihn wieder her. Das geht nur am Rechner, auf dem der Server läuft. **Regie** (dort an/aus) hält die Runde bei etwa 4¾ Stunden: Hinkt ihr dem Zeitplan hinterher, gibt es mehr Punkte und Pfand, liegt ihr weit vorn, etwas weniger. Für alle im Netz: `npm start -- --admin`.

## Eigenes Etikett

Ein Bild als `eigenes/etikett.png` (Querformat 2:1, zum Beispiel 1024 × 512) klebt auf allen Dosen. Der Ordner wird von Git ignoriert und bleibt auf dem Rechner.

## Eigene Stimmen

Aufnahmen kommen nach `client/public/sounds/<name>/`, zum Beispiel `sounds/richard/dosenbier.mp3`. Danach `npm start` neu ausführen.

## Aufbau

- `shared/`: Spieldaten, Werte, Skilltree
- `server/`: Simulation und Netzwerk
- `client/`: 3D-Welt, Steuerung, Oberfläche, Sound
- `tools/`: Bot-Simulation
- `docs/`: Konzept, Schnittstellen, Balancing
