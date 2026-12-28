// Skilltree. Die Tabelle unten ist die Quelle, Positionen und Beschreibungen werden daraus deterministisch erzeugt,
// damit Text und Wirkung nie auseinanderlaufen. Kosten = Einheit × SCALE[cur][akt] (die Stellschraube fürs Balancing).
import { BUILDINGS, MK } from './defs.js';

export const ICONS = ['funnel', 'can', 'net', 'vacuum', 'belt', 'splitter', 'tunnel', 'malt', 'kettle', 'hops', 'snow', 'gear', 'bolt', 'toilet',
  'sun', 'keg', 'crew', 'star', 'music', 'clock', 'coin', 'moon', 'shoe', 'wave', 'arm', 'hand', 'foam', 'heart', 'rocket', 'megaphone',
  'anchor', 'bottle', 'bee', 'shield', 'wrench', 'flame', 'pizza', 'trophy', 'box', 'diamond'];

// Reihenfolge = Reihenfolge der Sektoren im Kreis (Nachbarn dürfen Querverbindungen haben).
export const BRANCHES = [
  { id: 'mann', name: 'Mann', color: '#e4572e', desc: 'Laufen, schwimmen, tragen. Der Körper als Betriebsmittel.' },
  { id: 'trichter', name: 'Trichter', color: '#f5b700', desc: 'Größer, schneller, sauberer. Von Hand und per Automat.' },
  { id: 'sammeln', name: 'Sammeln', color: '#2e86ab', desc: 'Dosen, Kescher, Pfand. Der See gibt, der See nimmt.' },
  { id: 'logistik', name: 'Logistik', color: '#8d99ae', desc: 'Bänder, Gebinde, Strom. Hier wird das Boot erwachsen.' },
  { id: 'brauen', name: 'Brauen', color: '#c96f1e', desc: 'Malz, Kessel, Kühlung, Hopfen. Nachschub aus eigener Herstellung.' },
  { id: 'legende', name: 'Legende', color: '#b388eb', desc: 'Bezahlt wird mit Legenden. Also mit Dingen, die keiner zugibt.' },
  { id: 'party', name: 'Party', color: '#ff8fab', desc: 'Musik, Klos, Events und das richtige Maß an Eskalation.' },
  { id: 'crew', name: 'Crew', color: '#3a7d44', desc: 'Wer nicht mitspielt, hilft trotzdem.' },
];

// Kosten-Einheiten je Akt
export const SCALE = {
  points: { 1: 32, 2: 650, 3: 11000, 4: 320000, 5: 4000000 },
  legends: { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1 },
};

// Texte: [Bezeichnung, Format für add]. '%' = Anteil als Prozentpunkte, sonst Einheit
const LABEL = {
  moveSpeed: ['Lauftempo', 'm/s'], swimSpeed: ['Schwimmtempo', 'm/s'], jump: ['Sprungkraft', ''], reach: ['Reichweite', 'm'], carryCap: ['Tragekapazität', ''],
  pickRadius: ['Sammelradius', 'm'], netRadius: ['Kescherradius', 'm'], netReach: ['Kescherreichweite', 'm'], netCd: ['Kescherpause', 's'],
  suckRange: ['Saugweite', 'm'], suckRate: ['Saugleistung', 'Dosen/s'], suckTank: ['Platz im Saugkanister', ''], wrenchBoost: ['Rohrzangen-Schub', 'x'], wrenchDur: ['Dauer des Rohrzangen-Schubs', 's'], wrenchCd: ['Pause der Rohrzange', 's'],
  megaBoost: ['Megafon-Schub', 'x'], megaDur: ['Megafon-Dauer', 's'], megaCd: ['Megafon-Pause', 's'], megaHand: ['Trichterdauer am Megafon', ''], gunRate: ['Schussfolge der Zapfpistole', '/s'], gunRange: ['Reichweite der Zapfpistole', 'm'], gunMult: ['Zapfpistolen-Faktor', 'x'],
  buoyRange: ['Wurfweite der Boje', 'm'], buoyRadius: ['Bojenradius', 'm'], buoyDur: ['Dauer der Boje', 's'], buoyCd: ['Pause der Boje', 's'], droneCount: ['Drohne je Spieler', ''], droneRange: ['Drohnenreichweite', 'm'], droneRadius: ['Suchradius der Drohne', 'm'], droneCarry: ['Tragkraft der Drohne', ''], droneSpeed: ['Drohnentempo', 'm/s'],
  harpRange: ['Harpunenreichweite', 'm'], harpRadius: ['Netzradius', 'm'], harpCd: ['Nachladezeit der Harpune', 's'], dual: ['Trichter gleichzeitig', ''],
  handSize: ['Trichter je Bier von Hand', ''], gulpCans: ['Dose je Trichtervorgang', ''], handTime: ['Trichterdauer', ''], handFoam: ['Schaumtoleranz', ''],
  handPoints: ['Punkte von Hand', ''], handSeconds: ['s Automatenleistung je sauberem Trichter', ''], comboStep: ['Punkte je Serientreffer', '%'], comboMax: ['Serien-Obergrenze', '%'],
  spawnRate: ['Dosennachschub', '/s'], spawnMax: ['Dosen gleichzeitig unterwegs', ''], canSize: ['Bier je Dose', ''], floatValue: ['Wert von Treibgut', ''],
  pointMult: ['alle Punkte', '%'], pfandMult: ['Pfand', '%'], buildCost: ['Baukosten', '%'], warmQ: ['Punkte je warmem Bier', 'x'], coldQ: ['Punkte je Fassbier', 'x'], premiumQ: ['Punkte je Edelhell', 'x'], exportQ: ['Punkte je Export', 'x'], radlerQ: ['Punkte je Radler', 'x'], bockQ: ['Punkte je Seebock', 'x'], kosmosQ: ['Punkte je Kosmisch Export', 'x'],
  wurstMax: ['Bonus bei satter Mannschaft', '%'], thirstMult: ['Punkte beim aktuellen Durst', '%'], canSpeed: ['Tempo von Presse und Füller', '%'], mixSpeed: ['Tempo von Zitronenpresse und Mischer', '%'], bockSpeed: ['Reifetempo', '%'], domSpeed: ['Tempo im Gärdom', '%'],
  beltSpeed: ['Bandtempo', 'Zellen/s'], machineSpeed: ['Tempo aller Maschinen', '%'], maltBatch: ['Malz je Lieferung', ''], brewBatch: ['Bier je Malz', ''], brewSpeed: ['Brautempo', '%'],
  coolSpeed: ['Kühltempo', '%'], hopsSpeed: ['Hopfenwachstum', '%'], refineSpeed: ['Veredlungstempo', '%'], funnelSpeed: ['Tempo der Trichtermaschinen', '%'], funnelMult: ['Trichter je Automat', '%'],
  packSize: ['Biere je Gebinde', ''], storageCap: ['Platz in Lagerkisten', '%'], djBonus: ['DJ-Bonus', '%'], looCap: ['Klokapazität', '%'], powerCap: ['Stromerzeugung', '%'], powerUse: ['Stromverbrauch', '%'],
  npcCount: ['Helfer aus der Crew', ''], npcSpeed: ['Lauftempo der Helfer', 'm/s'], npcCarry: ['Dosen je Helfergang', ''], npcSize: ['Trichter je Helferdose', ''], npcDrinkTime: ['Trinkdauer der Helfer', 's'],
  eventRate: ['Eventhäufigkeit', '%'], syncMult: ['Synchron-Faktor', 'x'], eventReward: ['Eventbelohnung', '%'], wapoFine: ['Bußgeld', '%'],
};
const MKS = Object.fromEntries([1, 2].map((i) => [MK.unlock[i], `Maschinen lassen sich auf Mk ${i + 1} ausbauen: ×${MK.speed[i]} Tempo, ×${String(MK.need[i]).replace('.', ',')} Strom und Klo`]));
const num = (v) => Math.abs(+v.toFixed(3)).toLocaleString('de-DE', { maximumFractionDigits: 2 });
const sign = (v) => (v < 0 ? '−' : '+');
export function effectText(e) {
  if (e.unlock) return MKS[e.unlock] || `Schaltet ${BUILDINGS[e.unlock].name} frei`;
  const [label, u] = LABEL[e.stat];
  if (e.op === 'mult') return `${sign(e.value - 1)}${num((e.value - 1) * 100)} % ${label}`;
  if (u === '%') return `${sign(e.value)}${num(e.value * 100)} % ${label}`;
  return `${sign(e.value)}${num(e.value)}${u ? (u === 'x' ? '' : u[0] === '/' ? u : ' ' + u) : ''} ${label}`;
}

// 'stat*1.1' Faktor je Stufe, 'stat+1' Zuschlag je Stufe, '!id' Freischaltung
const parse = (s) => s.split(' ').map((t) => {
  if (t[0] === '!') return { unlock: t.slice(1) };
  const m = /^(\w+)([*+])(-?[\d.]+)$/.exec(t);
  return { stat: m[1], op: m[2] === '*' ? 'mult' : 'add', value: +m[3] };
});

// Zeile: [id, Name, icon, Akt, Kosten-Einheiten, Stufen, Kostenwachstum, Voraussetzungen, Wirkung, Spruch, Optionen]
// Voraussetzungen: 'a b' = beide, 'a|b' = eine reicht. Optionen: L Legenden, K Schlüsselknoten.
// Jede innere Liste ist ein Ring (von innen nach außen), Reihenfolge = Position im Ring.
const T = {
  mann: [
    [['m_latschen', 'Adiletten', 'shoe', 1, 1, 3, 1.5, 'root', 'moveSpeed*1.05', 'Nasses Deck, glatte Sohle, großes Vertrauen.']],
    [['m_arsch', 'Arschbombe', 'wave', 1, 1.2, 2, 1.6, 'm_latschen', 'swimSpeed*1.2', 'Haltungsnote egal, Wasserverdrängung zählt.'],
      ['m_beutel', 'Jutebeutel', 'box', 1, 1.6, 2, 2, 'm_latschen', 'carryCap+1', 'Aufdruck: Bio-Markt. Inhalt: Dosenbier.']],
    [['m_seepferd', 'Seepferdchen', 'wave', 1, 2.5, 1, 1, 'm_arsch', 'swimSpeed*1.25 reach+0.5', 'Endlich offiziell. Abzeichen bitte auf die Badehose.'],
      ['m_leiter', 'Badeleiter-Technik', 'arm', 1, 2, 2, 1.6, 'm_arsch|m_beutel', 'jump*1.1 moveSpeed*1.03', 'Raus aus dem See wie ein junger Otter. Klingt wie ein alter.'],
      ['m_packesel', 'Packesel', 'box', 1, 4, 1, 1, 'm_beutel', 'carryCap+2', 'Meckert nicht, frisst nur Chips.', 'K']],
    [['m_tauch', 'Tauchschein vom Kumpel', 'wave', 2, 0.7, 2, 1.6, 'm_seepferd', 'swimSpeed*1.15 reach+0.2', 'Prüfung bestanden, Prüfer nass.'],
      ['m_konter', 'Konterbier', 'heart', 2, 1.2, 3, 1.6, 'm_leiter', 'handTime*0.96 moveSpeed*1.02', 'Medizinisch umstritten, an Bord Lehrmeinung.'],
      ['m_schuerze', 'Kellnerschürze', 'box', 2, 1.2, 2, 1.8, 'm_packesel', 'carryCap+1 reach+0.4', 'Zwölf Taschen. In elf davon steckt Bier.']],
    [['m_schleuse', 'Schleusensprint', 'shoe', 3, 0.5, 3, 1.6, 'm_tauch|m_konter', 'moveSpeed*1.04', 'Die Schleuse öffnet in vier Minuten. Der Bäcker schließt in drei.'],
      ['m_magen', 'Zweiter Magen', 'heart', 3, 1.2, 2, 2, 'm_konter', 'handTime*0.94', 'Kühe haben vier. Also Luft nach oben.'],
      ['m_kiste', 'Kasten auf der Schulter', 'arm', 3, 1, 2, 1.8, 'm_schuerze', 'carryCap+2', 'Der Rücken meldet sich dann Montag.'],
      ['m_greif', 'Teleskoparm', 'hand', 3, 0.8, 2, 1.7, 'm_schuerze', 'reach+0.6 pickRadius+0.3', 'Aus der Angelabteilung. Der Verkäufer hat nicht gefragt.']],
    [['m_seebaer', 'Seebär', 'anchor', 4, 0.4, 2, 1.8, 'm_schleuse', 'swimSpeed*1.15 jump*1.08', 'Riecht nach Diesel, Sonnencreme und Erfahrung.'],
      ['m_energie', 'Elektrolyte', 'bolt', 4, 0.3, 3, 1.5, 'm_schleuse|m_magen', 'moveSpeed*1.04', 'Steht auf der Dose. Muss stimmen.'],
      ['m_tief', 'Tiefenatmung', 'heart', 4, 1.4, 2, 1.8, 'm_magen', 'handTime*0.94 handFoam*1.06', 'Ein durch die Nase, runter durch den Schlauch.'],
      ['m_exo', 'Exoskelett aus Campingstühlen', 'gear', 4, 2, 1, 1, 'm_kiste m_greif', 'carryCap+5 moveSpeed*1.06', 'TÜV-frei seit Rechlin.', 'K']],
    [['m_null', 'Halbe Schwerkraft', 'moon', 5, 0.35, 2, 1.8, 'm_seebaer|m_energie', 'jump*1.35 moveSpeed*1.05', 'Auf dem Mond wiegt der Bierbauch nur ein Sechstel.'],
      ['m_leber', 'Titanleber', 'shield', 5, 0.8, 2, 1.6, 'm_tief', 'handTime*0.92 looCap+0.1', 'Drei Jahre Garantie, danach Kulanz.'],
      ['m_pocket', 'Raumanzug mit Kühltasche', 'rocket', 5, 0.6, 2, 1.8, 'm_exo', 'carryCap+4 reach*1.1', 'Lebenserhaltung im weiteren Sinne.']],
  ],
  trichter: [
    [['t_schlauch', 'Längerer Schlauch', 'funnel', 1, 1, 3, 1.5, 'root', 'handTime*0.94', 'Physik ist, wenn es von oben kommt.']],
    [['t_schraeg', 'Schräg anhalten', 'foam', 1, 1, 3, 1.5, 't_schlauch', 'handFoam*1.1', 'Das einzige Fachwissen, das alle teilen.'],
      ['t_halbe', 'Halbliterklasse', 'funnel', 1, 5, 1, 1, 't_schlauch', 'handSize+1', 'Ab hier zählt jede Dose doppelt. Der Kopf morgen auch.', 'K']],
    [['t_serie', 'Serientäter', 'star', 1, 1.6, 3, 1.5, 't_schraeg', 'comboStep+0.01', 'Einmal ist Glück, fünfmal ist ein Lebensstil.'],
      ['t_uhr', 'Stoppuhr am Band', 'clock', 1, 1.8, 3, 1.5, 't_schraeg|t_halbe', 'handPoints*1.1', 'Was nicht gestoppt wurde, ist nicht passiert.'],
      ['t_doppel', 'Doppeldose', 'can', 1, 5, 1, 1, 't_halbe', 'gulpCans+1', 'Zwei Dosen, ein Schlauch, keine Fragen.', 'K']],
    [['t_lauf', 'Lauf haben', 'star', 2, 1, 2, 1.8, 't_serie', 'comboMax+0.2', 'Jetzt bloß nicht hinsetzen.'],
      ['t_klar', 'Klarsicht-Trichter', 'foam', 2, 1, 2, 1.7, 't_uhr', 'handFoam*1.12 handPoints*1.08', 'Man sieht, was auf einen zukommt.'],
      ['t_anzeige', 'Füllstandsanzeige', 'gear', 2, 1.5, 1, 1, 't_uhr|t_doppel', 'funnelSpeed*1.15', 'Zeigt voll an. Immer.', 'K']],
    [['t_eimer', 'Eimertrichter', 'funnel', 3, 2, 1, 1, 't_lauf|t_klar', 'handPoints*1.25', 'Stand im Baumarkt bei Teichbau.', 'K'],
      ['t_halfter', 'Zapfhalfter', 'hand', 3, 1, 2, 1.7, 't_klar|t_anzeige', 'gunRate*1.2 gunRange+1.5', 'Für die Zapfpistole. Zwölf Uhr mittags, elfter Schluck.'],
      ['t_ventil', 'Doppelventil', 'gear', 3, 1.3, 2, 1.8, 't_anzeige', 'funnelMult*1.05', 'Dichtungen aus der Hausapotheke.'],
      ['t_druck', 'Druckluft', 'bolt', 3, 1, 3, 1.6, 't_anzeige', 'funnelSpeed*1.1', 'Der Kompressor läuft nur außerhalb der Mittagsruhe. Angeblich.']],
    [['t_drei', 'Dreifachkupplung', 'can', 4, 1.2, 1, 1, 't_eimer|t_halfter', 'gulpCans+1', 'Ursprünglich für Gartenschläuche zugelassen.', 'K'],
      ['t_magnum', 'Doppelläufig', 'funnel', 4, 1, 2, 1.8, 't_halfter|t_eimer', 'gunMult+0.15', 'Do you feel thirsty, Schwager?'],
      ['t_statik', 'Statik nach Gefühl', 'funnel', 4, 3, 1, 1, 't_ventil', 'funnelMult*1.1', 'Statiker angerufen. Er hat aufgelegt.', 'K'],
      ['t_schmier', 'Schmiernippel', 'wrench', 4, 1.2, 3, 1.6, 't_druck', 'funnelSpeed*1.07', 'Großes Wort, kleines Fett.']],
    [['t_fass', 'Fassdurchlass', 'keg', 5, 0.8, 2, 1.7, 't_drei|t_magnum', 'packSize+4 funnelSpeed*1.06', 'Anatomisch nicht vorgesehen, für Automaten freigegeben.'],
      ['t_doping', 'Volle Pulle', 'flame', 5, 1, 1, 1, 't_magnum|t_statik', 'funnelSpeed*1.35 looCap*0.8', 'Schneller rein heißt auch schneller raus.', 'K'],
      ['t_schwere', 'Schwerelos gießen', 'moon', 5, 2.5, 1, 1, 't_statik', 'funnelMult*1.25', 'Eine kleine Dose für einen Menschen.', 'K'],
      ['t_vakuum', 'Vakuumansaugung', 'vacuum', 5, 1.2, 3, 1.6, 't_statik|t_schmier', 'funnelMult*1.06', 'Im All kostenlos enthalten.']],
  ],
  sammeln: [
    [['s_palette', 'Noch eine Palette', 'can', 1, 1, 3, 1.5, 'root', 'spawnRate*1.08', 'War im Angebot. Ist es immer.']],
    [['s_knoten', 'Seemannsknoten', 'net', 1, 1.4, 2, 1.6, 's_palette', 'netRadius+0.2 netCd*0.92', 'Hält jeden Kescher zusammen. Lösen kann ihn niemand.'],
      ['s_treib', 'Treibgut', 'wave', 1, 1.4, 2, 1.6, 's_palette', 'floatValue+0.15', 'Finderlohn: der Inhalt.']],
    [['s_maschen', 'Engere Maschen', 'net', 1, 1.8, 2, 1.7, 's_knoten', 'netRadius+0.25 netReach+0.5', 'Kein Dosenring entkommt. Auch gut für die Enten.'],
      ['s_lager', 'Dosenlager am Bug', 'box', 1, 1.6, 3, 1.5, 's_knoten|s_treib', 'spawnMax+8 spawnRate*1.05', 'Das Boot liegt vorn jetzt etwas tiefer.'],
      ['s_pfand', 'Pfandehre', 'coin', 1, 2, 2, 1.6, 's_treib', 'pfandMult+0.15', 'Fünfundzwanzig Cent sind fünfundzwanzig Cent.']],
    [['s_schlauch', 'Saugschlauch XXL', 'vacuum', 2, 1, 2, 1.7, 's_maschen', 'suckRange+1 suckTank+5', 'Vom Nachbarn. Der vermisst jetzt auch den.'],
      ['s_halbliter', 'Halbliterdosen', 'can', 2, 1.6, 1, 1, 's_lager', 'canSize+0.2', 'Mehr Inhalt, gleiche Ausrede.'],
      ['s_sorten', 'Sortenrein gesammelt', 'bottle', 2, 2.5, 3, 1.6, 's_pfand|s_lager', 'pfandMult+0.3', 'Weiß, grün, braun, fragwürdig.']],
    [['s_duese', 'Breitdüse', 'vacuum', 3, 0.6, 3, 1.5, 's_schlauch', 'suckRate*1.15 suckTank*1.15', 'Saugt Dosen, Mützen und einmal fast den Grill.'],
      ['s_ziel', 'Zielwasser', 'net', 3, 0.8, 2, 1.6, 's_schlauch|s_halbliter', 'harpRange+3 harpRadius+0.4', 'Zwei Schluck vor jedem Schuss. Drei bei Seegang.'],
      ['s_stroemung', 'Günstige Strömung', 'wave', 3, 0.8, 3, 1.5, 's_halbliter', 'spawnMax+6 floatValue+0.05', 'Flussaufwärts feiert offenbar noch jemand.'],
      ['s_sixpack', 'Sixpack-Regen', 'can', 3, 2, 1, 1, 's_halbliter', 'canSize+0.1', 'Wetterlage: heiter bis hopfig.'],
      ['s_bon', 'Pfandbon-Poesie', 'coin', 3, 1.5, 3, 1.5, 's_sorten', 'pfandMult+0.3', 'Die Schlange hinter uns applaudiert nicht.']],
    [['s_turbo', 'Turbinensauger', 'vacuum', 4, 0.5, 2, 1.7, 's_duese', 'suckRange+3 suckRate*1.4', 'Lautstärke: Militärflugplatz Rechlin.'],
      ['s_haken', 'Doppelt geflickte Netze', 'net', 4, 0.6, 2, 1.7, 's_ziel', 'harpRadius+0.8 buoyRadius+1.5', 'Der Fischer aus Priepert hat sich abgewandt.'],
      ['s_winde', 'Elektrische Winde', 'gear', 4, 0.6, 3, 1.5, 's_ziel|s_stroemung', 'harpCd*0.88 buoyCd*0.9', 'War mal der Anker. Wir bleiben jetzt einfach so liegen.'],
      ['s_kasten', 'Kastenweise', 'keg', 4, 2, 2, 1.8, 's_sixpack', 'canSize+0.15', 'Aus dem Himmel fallend nur bedingt empfehlenswert.'],
      ['s_kartell', 'Pfandkartell', 'coin', 4, 1.2, 3, 1.5, 's_bon', 'pfandMult*1.12', 'Alle Bons führen nach Priepert.']],
    [['s_schwarm', 'Schwarmverhalten', 'vacuum', 5, 0.7, 2, 1.7, 's_turbo', 'droneRadius+4 droneSpeed*1.2 droneCarry*1.5', 'Drohnen lernen voneinander. Vor allem schlechte Angewohnheiten.', 'K'],
      ['s_kometen', 'Dosenkometen', 'rocket', 5, 0.5, 2, 1.6, 's_haken|s_winde', 'harpRadius+1 floatValue+0.15', 'Der Schweif ist Schaum.'],
      ['s_bank', 'Pfand-Zentralbank', 'coin', 5, 0.9, 3, 1.5, 's_kartell', 'pfandMult*1.12 buildCost*0.98', 'Leitzins: 25 Cent.']],
  ],
  logistik: [
    [['l_ordnung', 'Deck aufräumen', 'box', 1, 1.2, 2, 1.6, 'root', 'moveSpeed*1.03 spawnMax+4', 'Wer hat die Angel auf den Grill gelegt?']],
    [['l_werkzeug', 'Werkzeugkasten', 'wrench', 1, 2, 2, 1.7, 'l_ordnung', 'buildCost*0.94', 'Ein Hammer, zwölf Inbusschlüssel, kein passender.'],
      ['l_kuehlbox', 'Kühlboxen stapeln', 'snow', 1, 2, 2, 1.6, 'l_ordnung', 'carryCap+1', 'Tetris, aber mit Konsequenzen.']],
    [['l_hebel', 'Längerer Hebel', 'wrench', 2, 1, 2, 1.7, 'l_werkzeug|s_pfand', 'wrenchBoost+0.1 wrenchDur+4', 'Archimedes hätte die Rohrzange geliebt.'],
      ['l_klappe', 'Ladeluke frei', 'tunnel', 2, 1.5, 1, 1, 'l_werkzeug|l_kuehlbox', 'machineSpeed*1.08', 'Führt an der Bilgepumpe vorbei. Nicht hinschauen.', 'K'],
      ['l_kisten', 'Kisten beschriften', 'box', 2, 0.8, 1, 1, 'l_kuehlbox', 'storageCap+0.5', 'Edding auf Holz. Auf allen steht „Sonstiges“.']],
    [['l_kugel', 'Kugellager', 'belt', 2, 1, 3, 1.5, 'l_hebel', 'beltSpeed+0.4', 'Aus einem Rollkoffer. Der Besitzer kam mit Rucksack heim.'],
      ['l_plan', 'Bauplan auf Bierdeckel', 'wrench', 2, 1.3, 3, 1.5, 'l_hebel|l_klappe', 'buildCost*0.92', 'Maßstab: ungefähr.'],
      ['l_stapel', 'Blechbiegen', 'can', 2, 1, 3, 1.6, 'l_kisten', 'canSpeed*1.12', 'Presse und Füller haben einen Rhythmus. Es ist Schlager.']],
    [['l_spund', 'Spundlochfinder', 'keg', 3, 0.8, 1, 1, 'l_kugel', 'packSize+2', 'Laut Anleitung oben. Laut Boden unten.'],
      ['l_takt', 'Taktgeber', 'clock', 3, 1.5, 3, 1.6, 'l_plan', 'machineSpeed*1.06', 'Tack. Tack. Tack. Prost.'],
      ['l_mk2', 'Umbausatz Mk 2', 'wrench', 3, 1.4, 1, 1, 'l_plan', '!mk2', 'Gleiche Maschine, mehr Schrauben, weniger Garantie.', 'K'],
      ['l_sonne', 'Sonnenseite gebucht', 'sun', 3, 0.8, 1, 1, 'l_plan|l_stapel', 'powerCap+0.2', 'Mecklenburg hat Sonne. Der Prospekt hatte recht.'],
      ['l_spar', 'Energiesparmodus', 'bolt', 3, 0.8, 3, 1.5, 'l_stapel', 'powerUse*0.94', 'Kühlschranklicht aus, Problem gelöst.']],
    [['l_gross', 'Großgebinde', 'keg', 4, 0.8, 3, 1.6, 'l_spund', 'packSize+2', 'Wird mit dem Kran serviert.'],
      ['l_express', 'Expressband', 'belt', 4, 0.6, 3, 1.5, 'l_spund|l_takt', 'beltSpeed+0.6', 'Hausboote dürfen 10 km/h. Bänder nicht. Bänder können.'],
      ['l_schicht', 'Dreischichtbetrieb', 'gear', 4, 1.6, 3, 1.6, 'l_takt', 'machineSpeed*1.04', 'Früh, spät und Kater.'],
      ['l_mk3', 'Umbausatz Mk 3', 'gear', 4, 3, 1, 1, 'l_mk2', '!mk3', 'Der Typ im Baumarkt duzt uns inzwischen.', 'K'],
      ['l_wechsel', 'Bessere Wechselrichter', 'sun', 4, 0.8, 3, 1.5, 'l_sonne|l_spar', 'powerCap+0.15', 'Summen jetzt in B-Dur.']],
    [['l_tank', 'Tanklogistik', 'keg', 5, 0.8, 3, 1.6, 'l_gross|l_express', 'packSize*1.25', 'Die Müritz wäre auch noch ein Tank.'],
      ['l_overdrive', 'Übertaktung', 'bolt', 5, 1.2, 1, 1, 'l_express|l_schicht', 'machineSpeed*1.2 powerUse*1.35', 'Die Drehzahlanzeige zeigt jetzt nach unten. Eine Runde weiter.', 'K'],
      ['l_antrieb', 'Warp-Getriebe', 'rocket', 5, 1.4, 3, 1.6, 'l_schicht|l_mk3', 'machineSpeed*1.06', 'Rückwärtsgang klemmt.'],
      ['l_fusion', 'Hopfenfusion', 'bolt', 5, 0.8, 3, 1.5, 'l_wechsel', 'powerCap+0.25 powerUse*0.96', 'Abfallprodukt: Helium. Stimmen entsprechend.']],
  ],
  brauen: [
    [['b_gebot', 'Reinheitsgebot (grob)', 'malt', 1, 1.2, 2, 1.6, 'root', 'handPoints*1.08', 'Wasser, Malz, Hopfen, Zuversicht.']],
    [['b_anleitung', 'Anleitung übersetzt', 'kettle', 2, 0.8, 1, 1, 'b_gebot', 'brewSpeed*1.15', 'War auf Finnisch. Schritt vier fehlt trotzdem.', 'K'],
      ['b_probe', 'Probierglas', 'bottle', 1, 2, 2, 1.6, 'b_gebot', 'pointMult+0.05', 'Reine Qualitätssicherung. Seit heute Morgen.']],
    [['b_schrot', 'Grob geschrotet', 'malt', 2, 2.2, 1, 1, 'b_anleitung', 'maltBatch+0.4', 'Die Kaffeemühle ist jetzt anderweitig verplant.', 'K'],
      ['b_ruehr', 'Rührpaddel', 'kettle', 2, 1, 3, 1.5, 'b_anleitung', 'brewSpeed*1.07', 'War mal vom Kanu. Das Kanu treibt jetzt.'],
      ['b_warm', 'Warm geht auch', 'flame', 2, 1.2, 2, 1.6, 'b_anleitung|b_probe', 'warmQ*1.1 coldQ*1.05', 'Eine Lüge, aber eine nützliche.']],
    [['b_sack', 'Malz im Großsack', 'malt', 2, 8, 1, 1, 'b_schrot', 'maltBatch*1.25', 'Trägt sich wie ein schlafender Schwager.'],
      ['b_hefe', 'Fleißige Hefe', 'kettle', 2, 7, 1, 1, 'b_schrot|b_ruehr', 'brewBatch*1.25', 'Arbeitet nachts, verlangt nur Zucker.', 'K'],
      ['b_eisblock', 'Eisblock vom Fischer', 'snow', 2, 1.4, 2, 1.7, 'b_ruehr|b_warm', 'coolSpeed*1.1 exportQ*1.15', 'Riecht minimal nach Zander.', 'K']],
    [['b_silo', 'Silo auf dem Kajütdach', 'malt', 3, 3.5, 1, 1, 'b_sack', 'maltBatch*1.25', 'Der Vermieter fragt nach Fotos. Wir schicken alte.'],
      ['b_feuer', 'Kesselfeuer', 'flame', 3, 1.07, 3, 1.5, 'b_hefe', 'brewSpeed*1.1', 'Offenes Feuer auf Holzboot. Haben wir besprochen.'],
      ['b_eis', 'Eiskalt', 'snow', 3, 0.7, 3, 1.5, 'b_eisblock', 'coldQ*1.1 exportQ*1.1 coolSpeed*1.07', 'Schmerz in der Stirn heißt: richtig temperiert.'],
      ['b_rank', 'Rankhilfe', 'hops', 3, 0.6, 1, 1, 'b_eisblock', 'hopsSpeed*1.25', 'Die Reling war frei. Der Anker ist schon weg.', 'K']],
    [['b_mais', 'Maische im Rettungsboot', 'malt', 4, 2, 1, 1, 'b_silo', 'maltBatch*1.25', 'Zur Not trinken wir uns frei.'],
      ['b_gaer', 'Gärkönig', 'kettle', 4, 2.6, 1, 1, 'b_silo|b_feuer', 'brewBatch*1.12', 'Bitte nicht schütteln. Bitte wirklich nicht.', 'K'],
      ['b_frost', 'Polarkühlung', 'snow', 4, 1, 3, 1.5, 'b_eis', 'coolSpeed*1.12 radlerQ*1.1', 'Ein Pinguin hat sich beworben.'],
      ['b_reife', 'Reifeprüfung', 'keg', 4, 1.2, 3, 1.6, 'b_eis', 'bockQ*1.15 bockSpeed*1.15', 'Der Seebock hat bestanden. Wir knapp nicht.', 'K'],
      ['b_edelsud', 'Edler Sud', 'star', 3, 0.9, 3, 1.6, 'b_eis b_rank', 'premiumQ*1.12 refineSpeed*1.08', 'Schmeckt nach Uferzone und Erfolg.', 'K'],
      ['b_zitrone', 'Zitronenernte Rechlin', 'sun', 4, 1, 3, 1.5, 'b_edelsud|b_rank', 'mixSpeed*1.15 radlerQ*1.1', 'Klimawandel hat auch eine Speisekarte.'],
      ['b_dolde', 'Doldenflüsterer', 'hops', 3, 0.8, 3, 1.5, 'b_rank', 'hopsSpeed*1.15 refineSpeed*1.08', 'Man muss ihnen gut zureden. Oder schreien.']],
    [['b_mond', 'Mondgerste', 'malt', 5, 1.2, 2, 1.8, 'b_mais', 'maltBatch*1.15', 'Wächst ohne Luft, schmeckt auch so.'],
      ['b_turbo', 'Turbohefe', 'kettle', 5, 1.8, 1, 1, 'b_gaer', 'brewBatch*1.25 brewSpeed*1.15', 'Hat sich einen Künstlernamen gegeben.', 'K'],
      ['b_masse', 'Masse statt Klasse', 'keg', 5, 2, 1, 1, 'b_gaer', 'brewBatch*1.3 kosmosQ*0.8', 'Mehr auf dem Zähler, weniger im Portemonnaie. Bitte kurz beraten.', 'K'],
      ['b_klang', 'Kathedralenklang', 'star', 5, 1.5, 2, 1.7, 'b_gaer|b_reife', 'domSpeed*1.2 bockSpeed*1.1', 'Im Gärdom bitte Mütze ab und Mund auf.', 'K'],
      ['b_klasse', 'Klasse statt Masse', 'diamond', 5, 2, 1, 1, 'b_siegel', 'kosmosQ*1.4 brewSpeed*0.92', 'Weniger auf dem Zähler, mehr im Portemonnaie. Bitte weiter beraten.', 'K'],
      ['b_siegel', 'Goldenes Siegel', 'diamond', 4, 1.4, 3, 1.6, 'b_edelsud', 'premiumQ*1.12 bockQ*1.05', 'Selbst verliehen, notariell bedauert.'],
      ['b_urwald', 'Hopfendschungel', 'hops', 4, 0.9, 3, 1.5, 'b_dolde', 'hopsSpeed*1.15 refineSpeed*1.12', 'Letzte Sichtung eines Schwagers: Dienstag.']],
  ],
  legende: [
    [['g_story', 'Weißt du noch, Mirow?', 'star', 1, 1, 2, 2, 'root', 'pointMult+0.08', 'Jedes Jahr kommt ein Meter Hecht dazu.', 'L']],
    [['g_routine', 'Alte Hasen', 'trophy', 2, 1, 2, 1.5, 'g_story', 'handTime*0.96 handFoam*1.05', 'Zusammen hundert Jahre Erfahrung. Mit was, bleibt offen.', 'L'],
      ['g_ruf', 'Zweifelhafter Ruf', 'megaphone', 2, 1, 2, 1.5, 'g_story', 'eventRate*1.1', 'Eilt uns voraus, etwa zwei Schleusen.', 'L']],
    [['g_reserve', 'Eiserne Reserve', 'can', 2, 2, 1, 1, 'g_routine', 'spawnRate*1.05 spawnMax+10', 'Unter der Koje, hinter den Schwimmwesten.', 'L'],
      ['g_meister', 'Bootsführerschein-Bluff', 'anchor', 2, 2, 2, 1.7, 'g_routine|g_ruf', 'machineSpeed*1.03', 'Charterschein reicht. Für alles.', 'L'],
      ['g_blau', 'Blaulicht-Charme', 'shield', 2, 1, 2, 1.7, 'g_ruf', 'wapoFine*0.7', 'Guten Tag, die Herren. Schönes Boot haben Sie.', 'L']],
    [['g_hand', 'Hand aufs Bier', 'hand', 3, 2, 2, 1.6, 'g_reserve', 'handTime*0.93 handPoints*1.15', 'Schwur von Priepert, bei Nieselregen erneuert.', 'L'],
      ['g_chronik', 'Bordchronik', 'clock', 3, 2, 3, 1.4, 'g_meister', 'pointMult+0.08', 'Seite 4 fehlt. Aus Gründen.', 'L'],
      ['g_stamm', 'Stammkundschaft', 'box', 3, 2, 1, 1, 'g_meister|g_blau', 'pointMult*1.1 pfandMult*1.1', 'Schriftlich gibt es nichts. Gezahlt wird trotzdem.', 'LK'],
      ['g_bekannt', 'Hafenbekannt', 'coin', 3, 2, 2, 1.6, 'g_blau', 'buildCost*0.95 pfandMult*1.1', 'Liegeplatz nur gegen Vorkasse.', 'L']],
    [['g_mythos', 'Mythos Handtrichter', 'funnel', 4, 5, 1, 1, 'g_hand', 'handTime*0.8 handPoints*1.4', 'Es heißt, er war aus Messing. Es war Plastik.', 'LK'],
      ['g_saga', 'Die Rechlin-Saga', 'star', 4, 3, 2, 1.5, 'g_hand|g_chronik', 'funnelMult*1.04', 'In vier Teilen, davon drei erfunden.', 'L'],
      ['g_nacht', 'Lange Nacht von Rechlin', 'moon', 4, 3, 2, 1.5, 'g_chronik', 'machineSpeed*1.04', 'Hell wurde es trotzdem.', 'L'],
      ['g_denkmal', 'Denkmal am Anleger', 'anchor', 4, 4, 1, 1, 'g_bekannt', 'pointMult*1.12', 'Bronze. Der Trichter ist poliert vom Anfassen.', 'LK']],
    [['g_wieder', 'Nächstes Jahr wieder', 'heart', 5, 3, 2, 1.4, 'g_mythos|g_saga', 'machineSpeed*1.04 npcSize*1.2', 'Wird jedes Mal gesagt. Stimmt jedes Mal.', 'L'],
      ['g_stern', 'Eigenes Sternbild', 'star', 5, 4, 2, 1.4, 'g_saga|g_nacht', 'funnelMult*1.08', 'Der Große Trichter. Zeigt immer nach unten.', 'L'],
      ['g_unesco', 'Weltkulturerbe', 'trophy', 5, 6, 1, 1, 'g_denkmal', 'pointMult*1.2 pfandMult*1.2', 'Immateriell, aber laut.', 'LK']],
  ],
  party: [
    [['p_box', 'Bluetooth-Box', 'music', 1, 1.2, 2, 1.6, 'root', 'comboStep+0.01', 'Akku: 4 %. Stimmung: 100 %.']],
    [['p_ruf', 'Dosenbier saufn!', 'megaphone', 1, 2, 2, 1.6, 'p_box', 'eventReward+0.15', 'Leicht sächsisch, gut hörbar bis Neustrelitz.'],
      ['p_kommando', 'Auf drei!', 'clock', 1, 1.8, 2, 1.6, 'p_box', 'syncMult+1', 'Bei drei oder nach drei? Jedes Mal.']],
    [['p_grill', 'Senf und Verstand', 'flame', 2, 0.9, 2, 1.6, 'p_ruf', 'handPoints*1.08 npcDrinkTime*0.95', 'Mittelscharf. Beides.'],
      ['p_playlist', 'Playlist ohne Diskussion', 'music', 2, 1, 3, 1.5, 'p_ruf|p_kommando', 'comboMax+0.1', 'Lied vier wird übersprungen. Immer.'],
      ['p_welle', 'La Ola', 'wave', 2, 1, 2, 1.7, 'p_kommando', 'syncMult+1 eventRate*1.06', 'Das Nachbarboot macht widerwillig mit.']],
    [['p_fliege', 'Wespenfalle', 'bee', 2, 1.1, 2, 1.6, 'p_grill', 'eventReward+0.15 machineSpeed*1.02', 'Limo, Spüli und ein bisschen Groll.'],
      ['p_licht', 'Lichterkette', 'sun', 2, 1.1, 2, 1.6, 'p_playlist', 'pointMult+0.05', 'Drei von achtzig leuchten. Atmosphärisch.'],
      ['p_polonaese', 'Polonaise', 'shoe', 2, 1, 2, 1.6, 'p_welle', 'moveSpeed*1.03 npcSpeed*1.1', 'Endet traditionell im See.']],
    [['p_wurst', 'Extra Wurst', 'flame', 3, 1, 3, 1.6, 'p_fliege|p_licht', 'wurstMax+0.03', 'Außen schwarz, innen Mirow, insgesamt satt.', 'K'],
      ['p_schild', 'Dreilagig', 'toilet', 3, 0.8, 3, 1.5, 'p_licht', 'looCap+0.2', 'Wer hier spart, spart am Falschen.'],
      ['p_nebel', 'Nebelmaschine', 'foam', 3, 1, 2, 1.6, 'p_licht|p_polonaese', 'eventReward+0.2 handFoam*1.05', 'Verdeckt das Gröbste.'],
      ['p_anlage', 'Endstufe', 'megaphone', 3, 1.1, 3, 1.5, 'p_polonaese', 'megaDur+4 megaBoost+0.2 syncMult+0.5', 'Das Wasser wellt sich im Takt.']],
    [['p_spuel', 'Spülung mit Wumms', 'toilet', 4, 0.8, 3, 1.5, 'p_schild', 'looCap+0.25', 'Seegang im Porzellan.'],
      ['p_durst', 'Durst ist schlimmer als Heimweh', 'music', 4, 1.2, 3, 1.6, 'p_wurst|p_nebel', 'thirstMult*1.15', 'Und auf dem Wasser hat man beides.', 'K'],
      ['p_feuer', 'Seefest-Feuerwerk', 'rocket', 4, 1.3, 2, 1.7, 'p_nebel|p_anlage', 'pointMult+0.1 eventReward+0.2', 'Genehmigung liegt vor. Von wem, ist unklar.'],
      ['p_chor', 'Shantychor', 'crew', 4, 1.1, 2, 1.7, 'p_anlage', 'megaCd*0.85 syncMult+1', 'Textsicher bis zur ersten Strophe.']],
    [['p_gold', 'Goldenes Klo', 'toilet', 5, 0.6, 3, 1.5, 'p_spuel', 'looCap+0.4', 'Nummer eins. Und Nummer zwei.'],
      ['p_bass', 'Bass im Vakuum', 'music', 5, 1, 3, 1.6, 'p_durst', 'djBonus+0.05', 'Hört keiner, spürt jeder.'],
      ['p_disko', 'Mondscheindisko', 'moon', 5, 1.1, 3, 1.6, 'p_durst|p_feuer', 'pointMult+0.12', 'Eintritt frei, Rückflug nicht.'],
      ['p_urknall', 'Urknall mit Ansage', 'megaphone', 5, 0.6, 2, 1.7, 'p_chor', 'syncMult*1.15 eventReward+0.25', 'Drei, zwei, eins, Universum.']],
  ],
  crew: [
    [['c_gruppe', 'Gruppenchat', 'crew', 1, 1, 2, 1.6, 'root', 'spawnRate*1.05 moveSpeed*1.02', '147 neue Nachrichten. Keine zum Einkauf.']],
    [['c_erster', 'Erster Mann an Deck', 'crew', 1, 4, 1, 1, 'c_gruppe', 'npcCount+1', 'Er hat ausgeschlafen und stellt Fragen.', 'K'],
      ['c_plan', 'Spülplan', 'clock', 1, 1.5, 2, 1.6, 'c_gruppe', 'handPoints*1.06', 'Hängt am Kühlschrank. Dort hängt er gut.']],
    [['c_schuhe', 'Bordschuhe für alle', 'shoe', 2, 0.8, 3, 1.5, 'c_erster', 'npcSpeed*1.1', 'Größe 43. Passt oder wird passend.'],
      ['c_becher', 'Größere Becher', 'can', 2, 1, 3, 1.6, 'c_erster', 'npcSize+0.5', 'Offiziell Zahnputzbecher.'],
      ['c_pizza', 'Pizza auf die Schleuse', 'pizza', 2, 1, 2, 1.6, 'c_erster|c_plan', 'npcDrinkTime*0.88 handTime*0.98', 'Der Lieferdienst hat jetzt ein Paddel.']],
    [['c_koje', 'Koje frei', 'heart', 2, 3, 1, 1, 'c_schuhe|c_becher', 'npcCount+1', 'Oben links. Nicht nach dem Geruch fragen.', 'K'],
      ['c_tablett', 'Tablett-Diplom', 'hand', 2, 1.1, 2, 1.7, 'c_becher', 'npcCarry+1', 'Freihändig ab der zweiten Runde.'],
      ['c_wecker', 'Nebelhorn-Wecker', 'megaphone', 2, 0.9, 2, 1.6, 'c_pizza', 'npcDrinkTime*0.9', 'Sieben Uhr dreißig. Ganz Priepert ist wach.']],
    [['c_beiboot', 'Beiboot voller Helfer', 'anchor', 3, 1.6, 1, 1, 'c_koje', 'npcCount+1', 'Kamen eigentlich nur zum Grillen.', 'K'],
      ['c_kraft', 'Schluckschule', 'funnel', 3, 1.5, 2, 1.8, 'c_koje|c_tablett', 'npcSize*1.2', 'Abschluss anerkannt in ganz Mecklenburg-Vorpommern.'],
      ['c_gurt', 'Dosengürtel', 'can', 3, 0.8, 2, 1.6, 'c_tablett', 'npcCarry+1', 'Zwölf Schuss, alle kalt.'],
      ['c_schicht', 'Schichtplan mit Kater', 'clock', 3, 0.9, 2, 1.6, 'c_wecker', 'npcDrinkTime*0.88 npcSpeed*1.08', 'Spalte 3 heißt: liegt.']],
    [['c_voll', 'Volle Besatzung', 'crew', 4, 1.5, 1, 1, 'c_beiboot', 'npcCount+1', 'Zulässige Personenzahl: ja.', 'K'],
      ['c_profi', 'Profi-Kehlen', 'trophy', 4, 1.4, 3, 1.7, 'c_kraft', 'npcSize*1.2', 'Aufwärmen, dehnen, abkippen.'],
      ['c_kran', 'Bordkran', 'arm', 4, 0.5, 2, 1.6, 'c_gurt', 'npcCarry+2 carryCap+1', 'Hebt Kästen und die Laune.'],
      ['c_vorbild', 'Mit gutem Beispiel', 'hand', 4, 1.1, 2, 1.7, 'c_schicht', 'npcDrinkTime*0.9 npcSpeed*1.1', 'Einer trichtert vor, alle anderen erinnern sich nicht.']],
    [['c_astro', 'Astronautentraining', 'rocket', 5, 0.8, 3, 1.6, 'c_voll|c_profi', 'npcSize*1.15', 'Zentrifuge: Bürostuhl. Trainer: auch.'],
      ['c_droh', 'Zapfdrohnen', 'gear', 5, 0.7, 2, 1.7, 'c_kran', 'npcCarry+2 npcSpeed*1.15', 'Fliegen auf Sicht, also nach Gehör.'],
      ['c_ewig', 'Einer geht noch', 'heart', 5, 0.8, 3, 1.6, 'c_kran|c_vorbild', 'npcDrinkTime*0.88 handTime*0.96', 'Mathematisch der wichtigste Satz an Bord.']],
  ],
};

// Akt 1 startet sanft: innere Ringe sind billiger, damit nach gut einer Minute schon etwas zu kaufen ist.
const EARLY = [0.35, 0.9, 1.8, 1];
const STEP = 1.25, HALF = Math.PI / 8;
const round3 = (v) => { const p = 10 ** Math.max(0, Math.floor(Math.log10(v)) - 1); return Math.max(1, Math.round(v / p) * p); }; // zwei gültige Stellen
const make = ([id, name, icon, act, cost, max, growth, req, fx, joke, opt = ''], branch, x, y, ring) => {
  const cur = opt.includes('L') ? 'legends' : 'points';
  const effects = parse(fx);
  const n = { id, branch, x: +x.toFixed(2), y: +y.toFixed(2), name, icon, act, max, cost: round3(cost * SCALE[cur][act] * (act === 1 && cur === 'points' ? EARLY[ring] : 1)), growth, cur, req: [], effects,
    desc: effects.map(effectText).join(', ') + (max > 1 ? ' je Stufe. ' : '. ') + joke };
  if (req.includes('|')) { n.any = true; n.req = req.split('|'); } else if (req) n.req = req.split(' ');
  if (opt.includes('K')) n.key = true;
  return n;
};

export const TREE = [
  make(['root', 'Kaution bezahlt', 'anchor', 1, 0.5, 1, 1, '', 'carryCap+1', 'Die sehen wir nie wieder.', 'K'], 'trichter', 0, 0, 0),
  ...BRANCHES.flatMap((b, i) => T[b.id].flatMap((ring, k) => {
    const d = k + 2, w = Math.tan(HALF) * d - 0.5, a = i * 2 * HALF - Math.PI / 2;
    const gap = ring.length > 1 ? Math.min(1.3, 2 * w / (ring.length - 1)) : 0;
    return ring.map((row, j) => {
      const v = (j - (ring.length - 1) / 2) * gap;
      return make(row, b.id, STEP * (d * Math.cos(a) - v * Math.sin(a)), STEP * (d * Math.sin(a) + v * Math.cos(a)), k);
    });
  })),
];
