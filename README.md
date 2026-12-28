# 1 Million Trichter

Ein 3D-Koop-Incremental für die LAN-Party. Ein Hausboot auf der Mecklenburgischen Seenplatte, eine Palette Dosen und ein Ziel: 1.000.000 Trichter Bier.

Ausgelegt auf 4 Spieler und etwa 5 Stunden, spielbar mit 1 bis 8.

![Akt 1](docs/img/akt1.jpg)

![Akt 4 mit Fabrik](docs/img/akt4.jpg)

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
| Linke / rechte Maustaste | Dose nehmen / Dosensauger |
| F | Trichtern, dann linke Maustaste halten und im grünen Bereich bleiben |
| E | Benutzen, einlegen, entnehmen |
| B | Baumenü: 1–9 wählen, R drehen, X abreißen |
| Tab | Skilltree |
| Q / G | Markieren / „Dosenbier saufn!“ |
| C | Tauchen, bei der Arschbombe anhocken |
| Esc | Menü |
| F9 | Adminbereich (nur am Host-Rechner) |

## An Bord

Rechts neben der Bestzeitentafel führt eine Leiter aufs Kajütendach. Oben: Liegestühle, Kühlbox, Angel, Musikbox, Nebelhorn. Vom Dach in den See gibt es Haltungsnoten, Drehungen zählen. Unten steht der Grill: Wurst nach 10 bis 20 Sekunden runternehmen.

## Admin zum Testen

`F9` öffnet den Adminbereich: Währungen, Skilltree, Akte, Events und fertige Fabriken bis zum Endgame. Vor dem ersten Schummeln wird der Spielstand gesichert, „Zurück vor das Schummeln“ stellt ihn wieder her. Das geht nur am Rechner, auf dem der Server läuft. Für alle im Netz: `npm start -- --admin`.

## Eigene Stimmen

Aufnahmen kommen nach `client/public/sounds/<name>/`, zum Beispiel `sounds/richard/dosenbier.mp3`. Danach `npm start` neu ausführen.

## Aufbau

- `shared/`: Spieldaten, Werte, Skilltree
- `server/`: Simulation und Netzwerk
- `client/`: 3D-Welt, Steuerung, Oberfläche, Sound
- `tools/`: Bot-Simulation
- `docs/`: Konzept, Schnittstellen, Balancing
