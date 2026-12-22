'use strict';
/* Colonization as it happened. The empires of the Atlantic were strings of ports, not blocks of land.
   - Who and when: every Atlantic crown may try its hand in the New World from the start, but only on the coasts
     already found: the Americas open region by region in the order they were first reached, all of them by 1500
     (NW_OPENS below). Castile and Portugal still keep to their halves of the Tordesillas line (1494): Spain west of
     it, Portugal east, which gave Portugal Africa and the bulge of Brazil.
   - Where: by the sea. A colony is a harbour first. Settlers moved inland only for silver and gold (Zacatecas,
     Potosí, the Minas Gerais), onto the ruins of the native empires they conquered, and later along a frontier
     that crept slowly out from the coast settlements, Spain's quickly, the others' only after 1650.
   - Africa: forts and trading posts on the coast. Fever kept Europeans out of the interior for centuries.
   - Each crown had its own climes: Spain the Caribbean, Mexico and the Andes; Portugal Brazil and the African
     coast; France the St Lawrence and the sugar islands; England the Atlantic seaboard and Barbados; the Dutch the
     Hudson, Guiana, Curaçao and the forts of Guinea.
   - The pace: a crown planted a new town every few years, not every season. */
const CHARTER = {   // the first year each crown may plant colonies, by region: the New World is open to every crown
  spanish: { americas: 1492, africa: 1497 },        // from the first, but only as far as it has been found (below)
  portuguese: { americas: 1492, africa: 1492 },
  british: { americas: 1492, africa: 1631 },
  french: { americas: 1492, africa: 1638 },
  dutch: { americas: 1492, africa: 1612 },
  kalmar: { americas: 1492, africa: 1658 },
};
// the New World opens as it was found, in the order Europeans first reached each coast, the century of discovery
// pressed into the years to 1500: the islands of the Indies first, then the Main, the isthmus, Brazil and the
// Newfoundland banks, the Gulf and Mexico, the far coasts north and south, and last the interior
// [year, lat from, lat to, lon from, lon to, name, news]
const NW_OPENS = [
  [1492, 21, 27.5, -79.3, -72, 'the Bahamas', ''],   // announced with the Indies
  [1492, 17, 23.3, -85.5, -68, 'the Indies', 'Landfall in the west! Ships have found islands across the Ocean Sea: Hispaniola, Cuba and the Bahamas lie open to settlement.'],
  [1493, 10, 19, -68, -59, 'the Lesser Antilles', 'A second fleet charts the chain of islands to the south-east of the Indies: the Lesser Antilles and Borinquen.'],
  [1494, 1, 13, -78, -50, 'the Spanish Main', 'Ships coasting south find a great mainland: the coast of Paria, the Spanish Main and the Guianas.'],
  [1495, 7, 17, -92, -77, 'the isthmus', 'The coast of the isthmus is charted, from Honduras to Darién.'],
  [1496, -24, 2, -52, -34, 'Brazil', 'A fleet blown west sights a long green coast far to the south: the Land of the True Cross, Brazil.'],
  [1496, 46, 60, -68, -50, 'the New Found Land', 'Fishermen and explorers reach the New Found Land and its teeming cod banks.'],
  [1497, 24, 31.5, -98, -79, 'Florida and the Gulf', 'Pilots round Florida and sail the shores of the Gulf.'],
  [1497, 14, 24, -106, -86, 'Mexico', 'Reports reach the courts of Europe of a great land of temples and cities in Mexico and the Yucatán.'],
  [1498, 31, 46, -82, -64, 'the Atlantic seaboard', 'The long coast north of Florida is explored, from the Carolinas to New England.'],
  [1498, -42, -24, -66, -40, 'the River Plate', 'Ships sail up the estuary of a vast river, the Río de la Plata.'],
  [1498, -24, 1, -82, -66, 'Peru', 'Rumours of a golden empire in the mountains of Peru draw ships down the western coast.'],
  [1499, 41, 52, -93, -64, 'the St Lawrence', 'Explorers sail up a great river into the north, the St Lawrence, toward the inland seas.'],
  [1499, 20, 32, -118, -98, 'New Spain\'s north', 'Expeditions push north from Mexico into the dry country beyond.'],
];
const NW_ALL = 1500;   // by then the whole of the Americas is known and open
function nwOpenYear(tx, ty) {
  const la = tLat(ty), lo = tLon(tx); let y = NW_ALL;
  for (const o of NW_OPENS) if (la >= o[1] && la <= o[2] && lo >= o[3] && lo <= o[4] && o[0] < y) y = o[0];
  return y;
}
// the news as each coast opens
function nwNews() {
  const f = S.flags.nwOpen || (S.flags.nwOpen = {}), y = yearNow();
  for (const o of NW_OPENS) if (y >= o[0] && !f[o[5]]) { f[o[5]] = 1; if (o[6] && (dayNum() > 1 || o[0] > 1492)) log(o[6], true); }
  if (y >= NW_ALL && !f.all) { f.all = 1; log('The New World lies open: from the frozen north to Tierra del Fuego, every coast of the Americas has been charted and may be settled.', true); }
}
const TORDESILLAS = -46.5;   // the line, in degrees of longitude
// each crown's climes: [region, lat from, lat to, lon from, lon to, weight, from year]
const CLIMES = {
  spanish: [['americas', 17, 24, -86, -65, 40, 0, 1520], ['americas', 8, 30, -100, -59, 30], ['americas', -40, 8, -82, -60, 26], ['americas', 25, 31, -88, -79, 14, 1560], ['africa', 27, 36, -10, 11, 10]],
  portuguese: [['americas', -34, 0, -55, -34, 30], ['africa', -20, 16, -18, 20, 24], ['africa', 27, 36, -10, -5, 10]],
  british: [['americas', 31, 46, -82, -64, 30], ['americas', 10, 19, -66, -58, 18, 1620], ['americas', 46, 53, -60, -52, 12], ['africa', 4, 14, -17, 2, 8]],
  french: [['americas', 42, 50, -75, -58, 30], ['americas', 10, 20, -75, -59, 18, 1630], ['americas', 28, 31, -92, -86, 16, 1699], ['americas', 3, 6, -54, -51, 10], ['africa', 12, 17, -18, -14, 10]],
  dutch: [['americas', 38, 43, -76, -71, 26], ['americas', 3, 8, -59, -52, 18], ['americas', 10, 14, -70, -62, 18, 1630], ['africa', 3, 7, -4, 2, 18], ['africa', -35, -33, 17, 20, 12, 1652]],
  kalmar: [['americas', 17, 19, -66, -64, 20], ['africa', 4, 7, -1, 2, 16]],
};
const colonizer = civ => !!CHARTER[civ];
// does this founding cross the sea, or push a colony's frontier? (Europe itself was already settled)
const overseasFor = (P, tx, ty) => colonizer(P.civ) && regionAt(tx, ty) !== 'europe';
function charterOpen(civ, reg) { const c = CHARTER[civ]; return !!c && c[reg] !== undefined && yearNow() >= c[reg]; }
// how far inland a crown's settlers will go from its older towns, at this date
function frontierReach(civ) {
  const y = yearNow();
  if (civ === 'spanish') return y >= 1520 ? 36 * GS : 0;
  if (civ === 'portuguese') return y >= 1690 ? 28 * GS : y >= 1600 ? 12 * GS : 0;
  return y >= 1700 ? 30 * GS : y >= 1650 ? 20 * GS : 0;
}
// may this crown plant a town here?
function colonySiteOK(P, tx, ty) {
  if (!overseasFor(P, tx, ty)) return true;
  const civ = P.civ, reg = regionAt(tx, ty), i = idx(tx, ty), lat = tLat(ty), lon = tLon(tx), y = yearNow();
  if (!charterOpen(civ, reg)) return false;
  if (reg === 'americas' && y < nwOpenYear(tx, ty)) return false;   // not yet found
  // Tordesillas: the Iberian crowns keep to their halves (until the Union of the Crowns and the Restoration blur it)
  if (y < 1640) {
    if (civ === 'spanish' && ((reg === 'americas' && lon > TORDESILLAS) || (reg === 'africa' && lat < 27))) return false;
    if (civ === 'portuguese' && reg === 'americas' && lon < TORDESILLAS - 8) return false;
  }
  const coast = coastDist[i];
  // Africa: forts on the shore, never the fever country inland
  if (reg === 'africa') return coast <= 4;
  if (coast <= 6) return true;
  const ck = civ + ':' + dayNum() + ':' + S.kingdoms.length;
  if (!colonySiteOK.cache || colonySiteOK.cache.k !== ck) colonySiteOK.cache = { k: ck, towns: S.kingdoms.filter(K => K.civ === civ && !K.abandoned && regionOf(K) !== 'europe') };
  const own = colonySiteOK.cache.towns.filter(K => K.comp === landComp[i] && regionOf(K) === reg);
  // the silver and gold: Spain marches inland for it at once, Portugal finds its Minas only in the 1690s
  const L = lodeAt(tx, ty);
  if (L && (L.ware === 'silver' || L.ware === 'gold') && own.length && (civ === 'spanish' || (civ === 'portuguese' && y >= 1693) || y >= 1680)) return true;
  // the frontier: a day or two's ride beyond a settled town of some age
  const reach = frontierReach(civ); if (!reach) return false;
  return own.some(K => dayNum() - (K.founded || 0) > YEAR * 8 && Math.hypot(K.fire.tx - tx, K.fire.ty - ty) <= reach);
}
// how much a crown wants a site: its own climes, a good harbour, treasure
function colonyScore(P, tx, ty) {
  if (!overseasFor(P, tx, ty)) return 0;
  const reg = regionAt(tx, ty), lat = tLat(ty), lon = tLon(tx), y = yearNow();
  let best = -40;   // outside its usual climes a crown seldom bothers
  for (const [r, la0, la1, lo0, lo1, w, from, until] of CLIMES[P.civ] || []) if (r === reg && lat >= la0 && lat <= la1 && lon >= lo0 && lon <= lo1 && y >= (from || 0) && y < (until || 9999)) best = Math.max(best, w);
  const L = lodeAt(tx, ty); if (L && (L.ware === 'silver' || L.ware === 'gold')) best += 20;
  // settlements cluster: a new town goes near the crown's existing ones, a coast-hop away
  const near = S.kingdoms.filter(K => K.civ === P.civ && !K.abandoned && regionOf(K) === reg).reduce((m, K) => Math.min(m, Math.hypot(K.fire.tx - tx, K.fire.ty - ty)), 1e9);
  if (near < 1e9) best += near < 140 * GS ? 10 : near > 400 * GS ? -15 : 0;
  return best * 3 - coastDist[idx(tx, ty)] * 2;   // weighed heavily against the old preference for empty land
}
// the crown's pace: a new colony every few years, faster for the great colonial powers in their heyday
function colonyDue(civ) {
  const C = S.crowns && S.crowns[civ]; if (!C) return true;
  return dayNum() >= (C.nextColony || 0);
}
function colonyPlanted(civ) {
  const C = S.crowns && S.crowns[civ]; if (!C) return;
  const y = yearNow(), base = civ === 'spanish' ? (y < 1600 ? 14 : 28) : civ === 'portuguese' ? 20 : 26;
  C.nextColony = dayNum() + Math.round(base * R(.8, 1.4));
}
// may a crown keep a town it has beaten in war? Taking another European's colony, yes; a native town only where
// it could have planted one itself, or, for Spain after Cortés, the cities of the native empires it conquers
function mayHold(A, D, tx, ty) {
  if (!A || !colonizer(A.civ) || regionAt(tx, ty) === 'europe') return true;
  if (CV(D).european) return true;
  if (regionAt(tx, ty) === 'africa') return coastDist[idx(tx, ty)] <= 4;
  return (A.civ === 'spanish' && yearNow() >= 1519) || colonySiteOK(A, tx, ty);
}
