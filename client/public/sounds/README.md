# Eigene Rufe

Hier kommen echte Aufnahmen rein. Dann ruft im Spiel der echte Richard statt der Computerstimme.

## So geht's

1. Mit dem Handy aufnehmen. Ein bis drei Sekunden, vorne und hinten knapp abschneiden.
2. Datei in den Ordner der Person legen, zum Beispiel:

   ```
   client/public/sounds/richard/dosenbier.mp3
   client/public/sounds/richard/dosenbier-heiser.mp3
   client/public/sounds/paul/prost.ogg
   ```

3. Spiel neu starten: `npm start`. Ohne Neustart findet der Server die Dateien nicht.

## Regeln

- Formate: `mp3`, `ogg`, `wav`. `m4a` vom iPhone klappt meistens auch.
- Ordnernamen, alles klein: `erik`, `sebastian`, `max`, `markus`, `richard`, `plinski`, `franz`, `paul`.
- Dateien mit `dosenbier` im Namen sind der Schlachtruf (Taste G und Richards Event). Er gilt für alle, die keinen eigenen haben.
- Alle anderen Dateinamen sind für sonstige Sprüche. Liegen mehrere im Ordner, wird zufällig gewählt.
- Ordner `alle`: gilt für jeden, der keinen eigenen Ordner hat.
- Liegt nichts da, spricht die deutsche Stimme des Browsers. Hat der keine, tutet es.

Lautstärke im Spiel: Esc, Einstellungen, „Rufe“.
