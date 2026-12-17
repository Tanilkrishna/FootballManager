import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { PlayerValuationEngine } from '../../packages/engine/dist/transfer/player-valuation.js';

const ROOT = 'C:/Projects/FBM_GAME';
const CORE_DB = path.join(ROOT, 'data/fbm_core.db');
const ENRICHED_DB = path.join(ROOT, 'data/fbm_enriched_v1.db');
const WIKIDATA_STADIUM_CACHE = path.join(ROOT, 'data/raw/wikidata_stadiums_cache.json');
const MANIFEST_OUT = path.join(ROOT, 'data/processed/enrichment_v1_manifest.json');

function norm(s) {
  if (!s) return '';
  return s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\b(fc|cf|sc|ac|as|us|ss|rc|cd|ud|sd|rcd|ca|sv|vfl|vfb|tsg|fsv|rb|1|real|club|de|futbol|calcio|stade|stadio|stadion|stadium|estadio|arena|park|ground|the)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Explicit verified Wikidata QIDs for sponsor-named or alternate-labeled stadiums in cache
const EXPLICIT_STADIUM_QID = {
  std_1148: 'Q4961609',  // Gtech Community Stadium (Brentford Community Stadium) -> London Borough of Hounslow
  std_12: 'Q159884',     // Olimpico di Roma -> Rome
  std_398: 'Q159884',    // Olimpico di Roma -> Rome
  std_3302: 'Q1130617',  // Power Horse Stadium (Estadio de los Juegos Mediterráneos)
  std_1049: 'Q202762',   // Mestalla -> Valencia (39.474722, -0.358333)
};

function countryMatches(dbCountry, wdCountry) {
  if (!wdCountry) return true;
  const d = (dbCountry || '').toLowerCase();
  const w = wdCountry.toLowerCase();
  if (d === 'england') return w.includes('united kingdom') || w.includes('england');
  if (d === 'france') return w.includes('france') || w.includes('monaco');
  return w.includes(d);
}

// Verified CC0 Wikidata DOBs for players missing DOB in transfermarkt-datasets
const VERIFIED_WIKIDATA_DOBS = {
  '31599': { birthDate: '1987-01-24', wikidataId: 'Q1779180', name: 'Norman Theuerkauf' },
  '810826': { birthDate: '2005-04-26', wikidataId: 'Q131320918', name: 'Luca Novodomsky' },
};

// 1. Copy fbm_core.db -> fbm_enriched_v1.db (never touching fbm_core.db)
fs.copyFileSync(CORE_DB, ENRICHED_DB);
const db = new DatabaseSync(ENRICHED_DB);
db.exec('PRAGMA foreign_keys = ON;');

const manifest = {
  generatedAt: new Date().toISOString(),
  sourceCoreDb: 'data/fbm_core.db',
  candidateDb: 'data/fbm_enriched_v1.db',
  snapshotCutoffDate: '2026-07-06',
  marketValues: { beforeZero: 0, recoveredFromSource: 0, estimatedByEngine: 0, remainingZero: 0 },
  birthDates: { beforeUnknown: 0, enrichedFromWikidata: 0, remainingUnknown: 0, details: [] },
  stadiums: { total: 0, cityCorrected: 0, coordsEnriched: 0, unresolved: [] },
};

// 2. Enrich zero market values using deterministic PlayerValuationEngine
const clubs = new Map(db.prepare('SELECT id, reputation FROM "Club"').all().map((c) => [c.id, c.reputation]));
const positions = new Map(
  db.prepare('SELECT playerId, position FROM "PlayerPosition" WHERE isPrimary = 1').all().map((p) => [p.playerId, p.position])
);

const zeroPlayers = db.prepare(`
  SELECT id, firstName, lastName, commonName, birthDate, nationality, clubId, overallRating, potentialRating, marketValueEur, wageWeeklyEur, provenanceJson
  FROM "Player"
  WHERE marketValueEur IS NULL OR marketValueEur <= 0
`).all();
manifest.marketValues.beforeZero = zeroPlayers.length;

const updatePlayerMv = db.prepare(`UPDATE "Player" SET marketValueEur = ?, provenanceJson = ? WHERE id = ?`);

db.exec('BEGIN TRANSACTION;');
for (const p of zeroPlayers) {
  const clubRep = clubs.get(p.clubId) ?? 70;
  const primaryPos = positions.get(p.id) ?? 'CM';
  const simPlayer = {
    id: p.id,
    clubId: p.clubId,
    name: p.commonName || `${p.firstName} ${p.lastName}`.trim(),
    primaryPosition: primaryPos,
    overallRating: p.overallRating,
    potentialRating: p.potentialRating,
    condition: 100,
    wageWeeklyEur: p.wageWeeklyEur,
    marketValueEur: 0,
    nationality: p.nationality,
    dateOfBirth: p.birthDate !== 'UNKNOWN' ? p.birthDate : undefined,
  };
  const defaultContract = p.clubId
    ? { id: `c_${p.id}`, playerId: p.id, clubId: p.clubId, startDate: '2024-07-01', endDate: '2027-06-30', weeklyWageEur: p.wageWeeklyEur, squadRole: 'ROTATION' }
    : undefined;
  const breakdown = PlayerValuationEngine.calculateValuation(simPlayer, clubRep, defaultContract, 70, '2026-07-06');
  const estimatedMv = Math.max(5000, Math.round(breakdown.estimatedMarketValueEur));

  let prov = {};
  try { prov = JSON.parse(p.provenanceJson || '{}'); } catch {}
  prov.marketValueSource = 'SIMULATION_ESTIMATE_PLAYER_VALUATION_ENGINE';
  prov.marketValueStatus = 'MISSING_IN_SOURCE_ESTIMATED';
  prov.marketValueReferenceDate = '2026-07-06';

  updatePlayerMv.run(estimatedMv, JSON.stringify(prov), p.id);
  manifest.marketValues.estimatedByEngine++;
}
db.exec('COMMIT;');

manifest.marketValues.remainingZero = db.prepare(`SELECT COUNT(1) AS c FROM "Player" WHERE marketValueEur IS NULL OR marketValueEur <= 0`).get().c;

// 3. Enrich verified Wikidata DOBs (leave inconclusive 849390 Max Wendt as UNKNOWN)
const unknownDobPlayers = db.prepare(`SELECT id, commonName, birthDate, provenanceJson FROM "Player" WHERE birthDate IS NULL OR birthDate = '' OR birthDate = 'UNKNOWN'`).all();
manifest.birthDates.beforeUnknown = unknownDobPlayers.length;

const updatePlayerDob = db.prepare(`UPDATE "Player" SET birthDate = ?, provenanceJson = ? WHERE id = ?`);
db.exec('BEGIN TRANSACTION;');
for (const p of unknownDobPlayers) {
  const verified = VERIFIED_WIKIDATA_DOBS[p.id];
  if (verified) {
    let prov = {};
    try { prov = JSON.parse(p.provenanceJson || '{}'); } catch {}
    delete prov.dobStatus;
    prov.dobSource = 'wikidata';
    prov.dobWikidataId = verified.wikidataId;
    prov.dobLicense = 'CC0 1.0';
    updatePlayerDob.run(verified.birthDate, JSON.stringify(prov), p.id);
    manifest.birthDates.enrichedFromWikidata++;
    manifest.birthDates.details.push({ id: p.id, name: p.commonName, status: 'ENRICHED_WIKIDATA', birthDate: verified.birthDate, wikidataId: verified.wikidataId });
  } else {
    manifest.birthDates.details.push({ id: p.id, name: p.commonName, status: 'PRESERVED_UNKNOWN', birthDate: 'UNKNOWN' });
  }
}
db.exec('COMMIT;');
manifest.birthDates.remainingUnknown = db.prepare(`SELECT COUNT(1) AS c FROM "Player" WHERE birthDate IS NULL OR birthDate = '' OR birthDate = 'UNKNOWN'`).get().c;

// 4. Enrich Stadium city, latitude, longitude from cached CC0 Wikidata
const bindings = JSON.parse(fs.readFileSync(WIKIDATA_STADIUM_CACHE, 'utf-8'));
const byQid = new Map();
const byStad = new Map();
const byClub = new Map();

for (const b of bindings) {
  const qid = b.stadium.value.split('/').pop();
  const sLbl = b.stadiumLabel?.value || '';
  const cLbl = b.clubLabel?.value || '';
  const countryLbl = b.countryLabel?.value || '';
  const city = b.cityLabel?.value || '';
  const coord = b.coord?.value || '';
  let lat = null, lon = null;
  if (coord.startsWith('Point(') && coord.endsWith(')')) {
    const parts = coord.slice(6, -1).split(' ');
    if (parts.length === 2) {
      const pLon = Number(parts[0]);
      const pLat = Number(parts[1]);
      if (Number.isFinite(pLat) && Number.isFinite(pLon) && pLat >= -90 && pLat <= 90 && pLon >= -180 && pLon <= 180) {
        lat = Number(pLat.toFixed(6));
        lon = Number(pLon.toFixed(6));
      }
    }
  }
  const rec = { qid, sLbl, countryLbl, city, lat, lon };
  if (!byQid.has(qid)) byQid.set(qid, []);
  byQid.get(qid).push(rec);
  const ns = norm(sLbl);
  if (ns) {
    if (!byStad.has(ns)) byStad.set(ns, []);
    byStad.get(ns).push(rec);
  }
  const nc = norm(cLbl);
  if (nc) {
    if (!byClub.has(nc)) byClub.set(nc, []);
    byClub.get(nc).push(rec);
  }
}

const dbStadiums = db.prepare(`
  SELECT s.id, s.name, s.city, s.country, c.name AS clubName
  FROM "Stadium" s LEFT JOIN "Club" c ON c.stadiumId = s.id
`).all();
manifest.stadiums.total = dbStadiums.length;

const updateStadium = db.prepare(`UPDATE "Stadium" SET city = ?, latitude = ?, longitude = ? WHERE id = ?`);
db.exec('BEGIN TRANSACTION;');
for (const s of dbStadiums) {
  const explicitQid = EXPLICIT_STADIUM_QID[s.id];
  const rawCands = (explicitQid ? byQid.get(explicitQid) : null) || byStad.get(norm(s.name)) || byClub.get(norm(s.clubName)) || [];
  const cands = rawCands.filter((r) => countryMatches(s.country, r.countryLbl));
  const best = cands.find((r) => r.city && !r.city.startsWith('Q') && r.lat !== null) || cands.find((r) => r.lat !== null) || cands[0] || null;
  if (best) {
    let newCity = best.city && !best.city.startsWith('Q') ? best.city : s.city;
    if (s.id === 'std_1049' && newCity === 'Mestalla') newCity = 'Valencia';
    updateStadium.run(newCity, best.lat, best.lon, s.id);
    if (newCity !== s.city) manifest.stadiums.cityCorrected++;
    if (best.lat !== null && best.lon !== null) manifest.stadiums.coordsEnriched++;
  } else {
    manifest.stadiums.unresolved.push({ id: s.id, name: s.name, clubName: s.clubName, country: s.country });
  }
}
db.exec('COMMIT;');

// 5. Integrity & FK checks on candidate DB
const integrity = db.prepare('PRAGMA integrity_check;').get();
const fkViolations = db.prepare('PRAGMA foreign_key_check;').all();
manifest.validation = {
  integrityCheck: integrity.integrity_check,
  foreignKeyViolations: fkViolations.length,
};

db.close();
fs.mkdirSync(path.dirname(MANIFEST_OUT), { recursive: true });
fs.writeFileSync(MANIFEST_OUT, JSON.stringify(manifest, null, 2), 'utf-8');
console.log(JSON.stringify(manifest, null, 2));
