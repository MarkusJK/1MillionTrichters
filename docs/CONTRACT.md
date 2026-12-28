# 1 Million Trichter – Konzept und Schnittstellen (verbindlich)

First-Person-3D-Koop-Incremental im Browser (Three.js + Node-WebSocket). LAN, offline lauffähig, 1–8 Spieler (Ziel 4), ca. 5 h.
Spieltexte: Deutsch, trocken-witzig, kurz. Kein CDN, keine externen Assets/Fonts zur Laufzeit; alles prozedural. Keine echten Marken.

## Spielgefühl
Hausbooturlaub auf der Mecklenburgischen Seenplatte, Sommer, Sonne. Das Boot IST die eine Location und wächst; je Akt fährt es weiter
(Mirow → Priepert → Rechlin → Müritz → Mond). Die gebaute Fabrik fährt immer mit. Akt 5 hebt das Boot ab.
Akt 1: alles von Hand. Dosen von Deck und aus dem See sammeln (reinspringen, schwimmen), trichtern, Leergut in die Pfandkiste.
Dann Skilltree → Maschinen → Bänder → Kühlung → Klos/Strom → Gebinde → Absurdität. Handarbeit bleibt relevant (`handSeconds`).
Zähler = Trichter (Ziel 1.000.000). Währungen: **Punkte** (ein Trichter = ein Punkt × Qualität × Zeitbonus), **Pfand** (€-Leergut), **Legenden** (Aktwechsel/„Kater“, Bestzeiten, Events).
Nicht gespielte Freunde kommen ab `npcCount` als NPC-Helfer. Richard ruft „Dosenbier saufn!“ (leicht sächsisch).

## Regeln
- Skilltree geteilt: jeder kauft aus der gemeinsamen Kasse. Gebäude werden durch Tree-Knoten freigeschaltet (`{unlock:'kettle'}`), zusätzlich gilt BUILDINGS[].act.
- Aktwechsel: totalFunnels >= ACT.goal → jemand drückt am Steuerrad E („Leinen los“). Danach größeres Deck, +Legenden, 60 s „Kater“ (Client: leichtes Wabern, handTime ×1.3). Akt 5-Ziel → Sieg, danach Endlosmodus.
- Trichter-Minispiel (Client): F startet, wenn ≥1 Bier getragen. LMB/Leertaste halten = Druck steigt, loslassen = sinkt. In der grünen Zone läuft das Bier schnell, darüber schäumt es (Fortschritt stockt kurz). Dauer = Stoppuhr. Referenz Einsteiger ~4,0 s bei handTime 1. Zeitbonus = clamp(4*handTime/zeit, 0.5, 2). `clean` = nie geschäumt → Serie.
- Hand: trichter = Σ n der konsumierten Dosen (bis gulpCans) × handSize + (clean ? handSeconds × autoRate : 0). punkte = trichter × q × zeitbonus × combo × handPoints × pointMult.
- Automaten: trichter = n × def.funnel × funnelMult; punkte = trichter × q × pointMult. Leergut-Item n = konsumiertes n. Pfand = n × 0.25 × pfandMult. Leergut ohne Abnehmer (kein Band/keine Maschine an der Ausgangszelle) verfällt, blockiert nie.
- q: warm=warmQ, cold=coldQ, premium=premiumQ. Dosen (Pickups) sind cold.
- Klo-Faktor = min(1, looCap*(BASE_LOO+Σliefert)/Σbedarf), gilt erst ab Akt 3, bremst Trichtermaschinen. Strom-Faktor analog (powerUse auf Bedarf), ab Akt 3, bremst alle mit power>0. Untergrenze je 0.15.
- Bänder: Item-Positionen 0..1 je Zelle, max 2 Items je Zelle, Abstand 0.5, Tempo beltSpeed Zellen/s. Maschinen nehmen Items von Bändern (oder direkt angrenzenden Maschinenausgängen), die in ihren Footprint zeigen. Eingangspuffer je Sorte max 4 Vorgänge. Ausgangspuffer 3, dann Stopp.
- maltBatch: n je Malz-Item; Kessel gibt n = Σ malt.n × brewBatch. packer fasst round(packSize) Items gleicher Sorte zu einem mit Σn. pipeline: n = malt-n-Summe × brewBatch × batch.
- Abriss erstattet 100 % des zuletzt gezahlten Preises.
- NPC: laufen Dose → trinken → Leergut verschwindet (halber Pfand), zählen wie Handtrichter ohne Bonus × npcSize.
- Events alle ~6–9 min/eventRate ab Akt 1 Minute 6 (wapo erst ab 2, wespen erst wenn Maschinen). sync: jeder verbundene Spieler, der im Fenster trichtert, zählt; wenn alle → Belohnung syncMult × handtrichter für jeden + 1 Legende. wapo: Wer trichtert → Strafe wapoFine der Punkte; sauber → Belohnung.

## Koordinaten
Meter, y oben, Deck y=0, Wasser WATER_Y. Rasterzelle (x,z) belegt [x,x+1)×[z,z+1). Gebäude-Mittelpunkt = (x+s/2, z+s/2). Blickrichtung yaw 0 = nach +z?? NEIN: Three-Standard, yaw 0 = Blick nach -z. Richtungen r siehe DIRS. Modelle werden mit Vorderseite nach +z modelliert und mit rotation.y = r*π/2 gedreht (r=1 → +x).

## Protokoll (JSON über ws, Pfad /ws, Port 3000, HTTP serviert dist/)
Client → Server
- `{t:'join',crew,token}` (token aus localStorage, Reconnect) · `{t:'pos',p:[x,y,z],yaw,pitch,a}` 15 Hz, a∈idle|walk|swim|drink|carry
- `{t:'pick',ids:[…]}` · `{t:'drink',start:true}` · `{t:'drink',time,clean}` · `{t:'deposit'}` (Leergut an Pfandkiste)
- `{t:'build',b,x,z,r}` · `{t:'remove',x,z}` · `{t:'rotate',x,z}` · `{t:'take',id}` / `{t:'put',id}` (Gebäude-id: storage nimmt Bier; put auch in jede Maschine, die das getragene Item annimmt; take aus jeder Maschine mit Ausgangspuffer) · `{t:'fix',id}` (Wespen)
- `{t:'buy',node}` · `{t:'advance'}` · `{t:'emote',id}` · `{t:'host',speed}` (0.5–5) · `{t:'ping',x,y,z}` Markierung

Server → Client
- `{t:'welcome',you:pid,state:FULL}`; FULL = `{act,total,points,pfand,legends,levels:{},buildings:[B],pickups:[P],players:[PL],npcs:[N],records:[{crew,time}],event,won,speed,playtime}`
- `{t:'tick',pl:[[pid,x,y,z,yaw,pitch,a]],np:[[nid,x,y,z,yaw,a]],it:[[itemId,kindIdx,tier,x,z]],m:[[bid,progress0..1,stateIdx,bufCount]]}` 10 Hz. it-Koordinaten Meter (2 Dezimalen); tier 0 Dose(n<6) 1 Sixpack(<24) 2 Kasten(<100) 3 Fass(<1000) 4 Tank. stateIdx 0 läuft 1 wartet auf Eingang 2 Ausgang blockiert 3 Wespen. m nur geänderte.
- `{t:'eco',total,points,pfand,legends,rate,pps,looF,powF,loo:[bedarf,liefert],pow:[…],kater,counts:{bid-typ:anzahl}}` 4 Hz
- `{t:'you',carry:[{k,n}],combo}` privat, bei Änderung (carry enthält Bier/Malz/… und empty; carryCap zählt alle Einträge außer empty; empties stapeln in einem Eintrag)
- `{t:'ent',add:[B|P|PL|N],del:[id],upd:[B]}` mit `e:'b'|'p'|'pl'|'n'` je Eintrag; del = `[e,id]`
- `{t:'levels',levels,by,node}` · `{t:'act',act,legends}` · `{t:'event',ev:{type,left,data}|null,result?}` · `{t:'records',records}` · `{t:'won',playtime}`
- `{t:'fx',k,…}`: `funnel{pid|nid|bid,x,y,z,n,time?,clean?}` `buy{by,node}` `emote{pid,id}` `ping{pid,x,y,z}` `error{msg}` (deutsch, nur an Absender) `shout{crew,text}`
- B=`{id,b,x,z,r}` P=`{id,x,y,z,n,w}` (w=1 im Wasser) PL=`{id,crew,name,on}` N=`{id,crew}`

## Skilltree-Knoten (`shared/tree.js`, export `TREE`, `BRANCHES`)
`{id,branch,x,y,name,desc,icon,max,cost,growth,cur:'points'|'pfand'|'legends',act,req:[ids],any?:true,effects:[{stat,op,value}|{unlock}],key?:true}`
x,y = Layoutkoordinaten (Einheit 1 = Knotenabstand, Wurzel 0,0). req erfüllt ab Level 1. ≥150 Knoten, 8 Zweige: `trichter, mann, sammeln, brauen, logistik, crew, party, legende`.

## Client-Module (jedes Modul nur vom zuständigen Agenten ändern)
`client/src/store.js` – `store` mit Feldern wie FULL + `me,eco,you,stats,unlock,items,machines,event`, `on(evt,fn)`, `emit(evt,data)`. Evts = Protokoll-`t` + `ui:*`.
`client/src/world/index.js` – `createEnvironment({scene,renderer,camera})` → `{setAct(act,{animate}), update(dt,t,camPos), waveHeight(x,z,t), deckGroup, boatGroup, render(), setQuality('low'|'mid'|'high'), resize(w,h), setKater(0..1), setEvent(type|null)}`. Zeichnet Himmel, Licht, Wasser, Ufer, Boot+Deck+Kajüte+Fixtures, Postprocessing.
`client/src/models/index.js` – `createModels({scene,camera})` → `{syncBuildings(list,machines), syncItems(arr), syncPickups(list,waveHeight,t), syncPlayers(list,meId), syncNpcs(list), setRecords(records), ghost(b|null,x,z,r,valid), highlight(target|null), viewmodel:{setCarry(carry), setTool('hand'|'net'|'vacuum'|'build'), funnel(phase0..1,pressure,foam)|null, swing()}, fx(name,data), bubble(entityId,text), update(dt,t), pickRay(raycaster)→{type:'building'|'pickup'|'player',id}|null, icon(b)→dataURL}`.
`client/src/ui/index.js` – `createUI({store,send,actions})` → `{showMenu(),toast(msg,kind),openTree(),closeAll(),isOpen(),setPrompt(text|null),funnelHud({pressure,zone:[a,b],progress,time,foam}|null),buildBar(selected|null),update(dt)}`; `actions={join(crew),selectBuild(b|null),lock(),unlock(),setSetting(k,v)}`.
`client/src/audio/index.js` – `createAudio()` → `{unlock(),play(name,{vol,pos}),music(act),shout(crew,text),setVolume(kind,v),listener(pos,yaw)}`.
Gameplay: `client/index.html, client/src/main.js, store.js, net.js, player.js, interact.js, build.js, funnel.js`.

## Tastatur
WASD, Maus, Leertaste springen/hoch schwimmen, Shift sprinten, LMB nehmen, RMB saugen, E benutzen/einlegen/entnehmen, F trichtern, B Baumenü (1–9 / Mausrad, R drehen, LMB setzen inkl. Ziehen für Bänder, X abreißen), Tab Skilltree, Q Ping, G Emote „Dosenbier saufn!“, Esc Menü.

## Look
Stylisiertes Low-Poly mit weichem Licht, warm, satt, Spätnachmittag; ACES/AgX, Schatten, Wasser mit Fresnel, Glitzer und Schaumkante. Palette: Seeblau #1c6e8c, Bernstein #f5b700, Schaum #fff6dc, Holz #a8703f, Kiefer #2f5d3a, Signalrot #e4572e, Nacht #14213d. UI: Bierdeckel-/Bootsschild-Ästhetik, keine Glas-Karten, keine Verläufe-Lila-Optik.
Performance: 60 fps auf normalem Laptop; InstancedMesh für Items/Pickups/Bänder; <400 Draw Calls; geometrien mergen.

# Nachtrag 2: Endgame (verbindlich, geht bei Widerspruch vor)

Ziel des Auftraggebers: Handarbeit wird zum Ende deutlich weniger; neue Werkzeuge machen sie stark schneller; spannend wird das Managen der Fabrik (Ressourcen, Planung, Output). Decks sind ab Akt 2 viel größer (ACTS).

## Werkzeuge
- **Harpunennetz**: Taste R außerhalb des Baumodus, wenn `harpRange>0`. Client → `{t:'harpoon',x,z}`; Server prüft Distanz ≤ harpRange+Toleranz und harpCd, holt alle Pickups im Umkreis harpRadius (Deck und Wasser) bis Hände voll, antwortet `{t:'fx',k:'harpoon',pid,x,z,n}` an alle. Wasserdosen zählen × floatValue.
- **Doppeltrichter/Trichterhelm**: stat `dual`. Je Vorgang werden floor(gulpCans)*floor(dual) Dosen getrunken. Viewmodel zeigt zwei Trichter bzw. den Helm (`viewmodel.setDual(n)`).

## Ausbaustufen
- Gebäude tragen `lv` 1..3 (B = `{id,b,x,z,r,lv}`). `{t:'upgrade',x,z}`: Preis = price(b) × MK.up[lv], Währung des Gebäudes, braucht unlock MK.unlock[lv]. Tempo × MK.speed, Strom- und Klobedarf × MK.need (nur Bedarf; Lieferer loo/solar sind nicht ausbaubar). Abriss erstattet alles Gezahlte dieses Gebäudes. Taste U aufs Gebäude, U gedrückt/erneut = nächste Stufe.
- Modelle: Mk 2/3 sichtbar anders (Zusatzteile, Streifen, Typenschild), nicht nur Farbe.

## Leitstand (Taste L)
eco zusätzlich: `flow:{kind:[proMinErzeugt,proMinVerbraucht]}` in Bier/Einheiten (n), geglättet ~20 s; `mach:{b:[läuft,wartet,blockiert,wespen]}`. UI: Tafel mit Erzeugung/Verbrauch/Saldo je Gut, Maschinen mit Auslastung, Klo/Strom, klar benannter Engpass („Braukessel warten auf Malz: 2 Silos oder Mk 2 fehlen“), Aufträge.
Klick auf Maschinentyp → `ui:locate` {b} → Welt markiert diese Maschinen kurz.

## Aufträge (ab Akt 3)
`{t:'orders',offers:[O],active:A|null,next}`; O=`{id,name,kind,n,sec,reward:{points,pfand,legends}}`, A=O+`{done,left}`. `{t:'order',id}` annehmen, `{t:'order',cancel:true}` abbrechen (keine Strafe, Angebot weg). Bei Änderung und 1 Hz während active. Versandsteg nimmt nur kind des aktiven Auftrags bis n erreicht; alle Stege zählen zusammen; Spieler dürfen auch per E einlegen. Fertig → Belohnung + `fx {k:'order',ok:true,...}`; Zeit um → ok:false, keine Strafe. Menge und Belohnung skalieren mit dem tatsächlichen Durchsatz, sodass ein Auftrag die Linie 3–6 min spürbar fordert. Angebote erneuern sich alle ORDERS.refresh s. HUD zeigt den laufenden Auftrag. Gelieferte Ware zählt nicht als Trichter: das ist die Entscheidung.

## Balance-Ziele (4 Spieler)
Aktenden ca. 0:30, 1:20, 2:25, 3:40, 5:00. Handanteil je Akt ca. 90 / 45 / 22 / 12 / ≤6 %. Harpune in Akt 3, Doppeltrichter Akt 3, Trichterhelm Akt 4; mk2 Akt 3, mk3 Akt 4. Akt 5 soll neue Entscheidungen haben, nicht nur größere Zahlen.

# Nachtrag 3: Kiosk, Werkzeugleiste, Sorten (verbindlich, geht bei Widerspruch vor)

Auftrag: Trennung Skilltree (Werte, **Punkte**; Zweig Legende mit Legenden) und Kiosk (Dinge, **Pfand**: Werkzeuge, Ausrüstung, Maschinenpläne; auch das Aufstellen und Mk-Ausbauen kostet Pfand). Echte Incremental-Kurve: jede neue Stufe macht deutlich schneller, Preise ziehen exponentiell nach. Fabrik darf komplex sein. Daten: `shared/shop.js`, `shared/defs.js` (ITEMS, DRINKS, BUILDINGS, TOOLS, THIRST, WURST), `shared/stats.js`.

## Kiosk
Bordgerät `kiosk` an der Kajüte (E) und Taste K von überall. `{t:'shop',id}` kauft eine Stufe; Regeln wie Knoten (act, req, max, nodeCost, Pfand). Stufen stehen getrennt in state.shop; FULL und `levels`-Nachricht tragen zusätzlich `shop:{id:stufe}`. Stats = computeStats({...levels,...shop},[...TREE,...SHOP]). `{t:'fx',k:'buy',by,shop:id}`.
Der Skilltree enthält KEINE Freischaltungen von Gebäuden/Werkzeugen/dual mehr, nur Werte (auch der Werkzeuge) und mk2/mk3 als Wissen.

## Werkzeugleiste
Tasten 1–9 bzw. Mausrad außerhalb des Baumodus; leere Plätze werden übersprungen, Taste zeigt „gibt es im Kiosk“. LMB benutzt das Werkzeug, RMB die Zweitfunktion. E, F, B, Tab, K, L unabhängig vom Werkzeug. R (Harpune) entfällt außerhalb des Baumodus, G bleibt Emote. Auswahl ist lokal, wird mit pos als `tool` gesendet und in pl-Zeilen als 8. Feld (Index in TOOLS) verteilt.
- hand: LMB nimmt anvisierte Dose. Maschinenware wird NUR noch mit gehaltenem E (0,4 s) entnommen, kurzes E legt ein. `{t:'drop',all?}` Taste T: letzten Eintrag ablegen (halten = alles). Zielt man auf ein Band/eine Maschine, dorthin (`x,z`/`id` optional), sonst als Pickup aufs Deck. Pickups haben jetzt `k` (Vorgabe 'cold') und können jede Ware sein; Abgelegtes verfällt nicht.
- kescher: `{t:'net',x,z}`; Server: Distanz ≤ netReach+Tol, alle Pickups in netRadius, netCd.
- sauger: hält eigenen Kanister `you.tank:[{k,n}]` (max suckTank Einträge). `{t:'pick',ids,suck:true}` füllt den Kanister. RMB `{t:'blow',id}` je Tick: schiebt bis zu suckRate Einträge/s in Maschine/Kiste in ≤ suckRange+Tol, die sie annimmt. F trichtert aus Händen, dann Kanister.
- zange: `{t:'wrench',id}`: Maschine ×wrenchBoost für wrenchDur s (Feld `boost` im m-Eintrag als 5. Wert, Restsekunden), beendet Wespen.
- megafon: `{t:'mega'}`: alle NPCs ×megaBoost, Mitspieler ≤12 m Trichterdauer ×megaHand (`you.buffs.mega`), Ruf = Aufnahme „dosenbier“. megaCd je Team.
- pistole: `{t:'gun',e:'b'|'pl'|'n',id}` mit gunRate: verbraucht 1 Bier (Hände/Kanister) → Trichter n×handSize×gunMult, Punkte q×pointMult×gunMult; Ziel in gunRange. Bei `b` nur Trichtermaschinen (zählt sofort + deren funnel-Faktor). `{t:'fx',k:'gun',pid,e,id,n}`.
- harpune: `{t:'harpoon',x,z}` wie bisher (Kanister zählt als Platz, falls vorhanden).
- boje: `{t:'buoy',x,z}`; Entity e:'t' `{id,tool:'boje',x,z,left}`; zieht Pickups im Radius über 3 s zur Boje (Server bewegt sie, `ent.upd` für p mit neuen x,z).
- drohne: `{t:'drone',x,z}` / `{t:'drone',back:true}`; je Spieler droneCount Drohnen, Entity e:'t' tool 'drohne', Positionen im tick `dr:[[id,x,y,z,tragend]]`; sammelt im droneRadius um den Punkt, liefert dem Besitzer in Hände/Kanister, sonst wartet sie.
Alle Abklingzeiten serverseitig (Echtzeit), Client zeigt sie an der Leiste.

## Fabrik neu
- out2 (Treber): kleiner zweiter Ausgang an der Rückseite, gespiegelte Zelle zu outCell (helper `outCell2` in defs von der Engine ergänzen). Erst ab WURST.act. Menge n wie Malz. Puffer voll (treberBuffer Einträge) → Kessel ×WURST.slow, kein Stopp. Stößt nur aus, wenn ein Band/eine Maschine anliegt.
- grill: Sättigung = geglättet min(1, Treber je Minute / Bedarf der Trichtermaschinen); alle Automaten-Trichter × (1+wurstMax×Sättigung). eco: `wurst:0..1`.
- filter: Gebäude tragen `k` (Ware), `{t:'filter',x,z,k}`; k geradeaus, Rest links/rechts abwechselnd. B hat `k`.
- storage: jede Ware, sortenrein; gibt vorn aus. sum:true → n = Summe aller Eingänge.
- presse/filler/limo/mixer/bocktank/dom je Rezept; Tempo-Stats canSpeed (presse, filler), mixSpeed (limo, mixer), bockSpeed, domSpeed.
- Durst ab THIRST.act: `thirst:{kind,left,next,nextIn}` in eco; kind aus DRINKS, die das Team herstellt; Trichter ×THIRST.funnel, Punkte ×THIRST.points×thirstMult, für Automaten, Hand und Pistole. Wechsel als fx `{k:'thirst',kind}`.
- Qualität aus ITEMS[k].stat. Trichtermaschinen nehmen gemischte Sorten je Vorgang sortenrein.

## Eigenes Etikett
Ordner `eigenes/` im Projektwurzelverzeichnis (gitignored, mit eingecheckter `eigenes/LIESMICH.md`). Server liefert `/eigenes/*` (nur Bilder/Audio) und `/eigenes.json`. Liegt dort `etikett.png|jpg|webp`, nutzt das Modell-Modul es als Dosentextur (Seitenverhältnis 2:1, umlaufend) statt „Seenplatte Export“. Wir selbst zeichnen und nennen KEINE echten Marken.

## Balance (4 Spieler, Sieg 4:30–5:30)
Trichterrate am Aktende grob 1,5 / 8 / 45 / 200 / 700+ pro Sekunde, Verdopplungen deutlich spürbar, die letzten 100.000 in ≤ 4 min. Punkte und Pfand dürfen in Millionen/Milliarden wachsen. Aktgoals entsprechend. Handanteil wie Nachtrag 2. Kescher nach ~3 min kaufbar, danach alle 5–10 min ein neues Ding im Kiosk; nie länger als 5 min ohne sinnvollen Kauf. Beide Kassen müssen knapp bleiben. Kosmisch Export muss sich gegen mehr einfache Linien klar lohnen, jede Sorte in ihrem Akt ebenso.

## Hände
Neue Cartoon-Hände: klobige Fäustlinge/Vierfinger-Handschuh mit glatten, zusammenhängenden Formen, kurzer dicker Unterarm mit Armband in Crewfarbe, keine Einzelfinger-Würste, korrekt um Griffe gelegt.

## Alte Spielstände
v1/v2-Stände laden ohne Absturz: vorhandene Gebäude schalten ihren Kioskplan frei, entfernte Gebäude (pipeline) werden mit gezahltem Preis in Pfand erstattet, weggefallene Knoten in Punkten.

# Nachtrag 4: Bauteilstufen, Dosenkorb, Pontons (verbindlich, geht bei Widerspruch vor)

Nutzerwünsche: Grundbauteile kostenlos freigeschaltet (`FREE`), echte unterschiedliche Bauteile je Funktion im Laufe des Spiels, Dosenkorb als Brücke Handarbeit → Fabrik, viel mehr Dosen, Rohrzange raus, Sauganimation, mehr Platz auch rund ums Boot, Grill aufs Dach, Spielzeit weiter ca. 5 h.

- **Stufen**: `MK`, mk2/mk3 entfallen. `TIERS`, `tierName`, `tierOpen`, `maxTier` in defs; Kioskkategorie `tier` (`u_<b>`, `shopCost`, `shopAct`; auch für alle anderen Artikel benutzen). lv 1..4 mit Faktoren speed/need, Sonderfelder cap, catch, water, supply (Liefermenge loo/solar), pack. `{t:'upgrade',x,z}` = nächste offene Stufe; `{t:'build',…,lv}` baut direkt auf Stufe lv (Preis = Neupreis + Summe der up-Preise) oder tauscht ein gleiches Bauteil niedrigerer Stufe an gleicher Stelle/Rotation aus (Bänder: Drüberziehen rüstet auf). Verteiler, Sortierer, Tunnel laufen immer mit der höchsten freigeschalteten Bandstufe. Überall `tierName` anzeigen.
- **Dosenkorb** (`korb`, ab Akt 1, frei): nimmt alles Trinkbare gemischt bis cap (Einträge), gibt vorn aus. Einlegen: E = alle getragenen Biere auf einmal; Sauger pustet hinein; NPC-Helfer bringen Dosen in den nächsten Korb mit Platz (≤ 25 m) statt sie zu trinken, wenn einer mit Abnehmer davor existiert. Ab Stufe 2 sammelt er selbst Deckdosen im Radius `catch`, ab Stufe 3 auch Wasserdosen. Dosen behalten n.
- **Akt 1** hat damit eine Minifabrik: Korb → Holzband → Trichterständer. Trichterständer gibt Leergut aus, das vor Akt 2 aufs Deck fällt? NEIN: liegt nichts an, sammelt der nächste Dosenkorb nichts davon; Leergut ohne Abnehmer verfällt wie bisher. Leergut darf per Hand entnommen werden (E halten) und zur Pfandkiste.
- **Pontons**: `{t:'ponton',x,z}`, Preis PONTON.cost*growth^Anzahl (Gesamtzahl je Spielstand), state.pontons=[[x,z]], `pontonFree`= Gutschriften. Wächst beim Aktwechsel das Grunddeck über einen Ponton, wird er zur Gutschrift (nächster gratis). FULL + Nachricht `{t:'deck',pontons,free}`. Rückbau `{t:'ponton',x,z,remove:true}` nur wenn leer und Rest verbunden, volle Erstattung. Alle nutzen `makeDeck`/`pontonError`; ACTS[].deck nur noch als Grunddeck. Bauen auf HULL-Zellen und z=0-Reihe zwischen x -6..6 verboten. Laufen, Aufklettern, Spawns, NPC-Wege, Kollision, Schatten, Wasserkante folgen der echten Fläche. Neben und hinter dem Boot ist normales Deck. Gesetzt im Baumenü (Seite „Platz“, Eintrag `ponton`).
- **Dosen**: spawnRate/spawnMax deutlich höher; auf dem See als Schwärme (4–12 Dosen dicht beieinander, treibend) und gelegentlich Sixpacks/Kisten (n 6/20, sichtbar als Gebinde). Wert je Dose so, dass die Fabrik trotzdem gewinnt.
- **Rohrzange** samt wrench-Stats/Nachrichten entfernen; Wespen per E wie bisher. Werkzeuge jetzt 8.
- **Sauger**: sichtbarer Sog: Luftwirbel/Speedlines im Kegel, Dosen fliegen taumelnd auf einer Kurve in die Düse und schrumpfen, Schlauch pulsiert, Kanister füllt sich, Rückstoß/Zittern; auch bei Mitspielern sichtbar. Nur aus Bestandsdaten, kein neues Protokoll außer `{t:'fx',k:'suck',pid,ids}` gedrosselt.
- Alte Stände: lv 2/3 → Stufe 2/3 (geklemmt) samt freigeschalteter Kioskstufe; Zange → Erstattung; Bauten außerhalb der neuen Fläche → Erstattung.
- **Balance**: Sieg 4:30–5:30 mit 4 Spielern, Akt 1 weiter ~25–30 min, aber erste Minifabrik nach 6–10 min; Handanteil ca. 75 / 40 / 20 / 10 / ≤5 %; Stufensprung immer besser als zweites gleiches Bauteil, sobald bezahlbar; Maschinenzahl darf dadurch sinken, Deck wirkt luftiger; Pontons ein echter Kauf, aber nie Zwang.
