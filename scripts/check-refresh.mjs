import { readFileSync } from 'node:fs';
import {
  applyMetaTftUpdate,
  applyTftFlexUpdate,
  auditCuratedEnrichments,
  buildMetaTftEntries,
  buildTftFlexEntries,
  discoverDdragonVersion,
  hasSemanticChange,
  isOlderThanExisting,
  parseTftFlexHtml,
  preserveVerifiedTtLinks,
  stripVolatileCuratedFields,
  stripVolatileSnapshotFields,
  transformTacticsTools,
  transformTftAcademy,
  validateMetaTftProbe,
} from './lib/refresh-core.mjs';
import { extractMetaTftDom, validateMetaTftDomPayload } from './lib/metatft-dom.mjs';

const snapshot = JSON.parse(readFileSync(new URL('../src/data/snapshot.json', import.meta.url), 'utf8'));
const curated = JSON.parse(readFileSync(new URL('../src/data/curatedSources.json', import.meta.url), 'utf8'));

let failed = 0;
function assert(label, actual, expected) {
  const ok = actual === expected;
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}: ${actual} (expected ${expected})`);
}
function assertThrowsCode(label, fn, expectedCode) {
  try {
    fn();
    failed++;
    console.log(`FAIL ${label}: did not throw (expected ${expectedCode})`);
  } catch (err) {
    const ok = !expectedCode || err.code === expectedCode;
    if (!ok) failed++;
    console.log(`${ok ? 'PASS' : 'FAIL'} ${label}: threw ${err.code || err.name} (${err.message.slice(0, 70)})`);
  }
}

// 1. Semantic diff vs no-op (volatile capturedAt ignored)
const snapClone = structuredClone(snapshot);
snapClone.meta.capturedAt = '2099-01-01T00:00:00.000Z';
assert('no-op snapshot ignores capturedAt', hasSemanticChange(snapshot, snapClone, stripVolatileSnapshotFields), false);

const snapMut = structuredClone(snapshot);
snapMut.comps.totalGames192 += 1;
assert('real snapshot change detected', hasSemanticChange(snapshot, snapMut, stripVolatileSnapshotFields), true);

const curClone = structuredClone(curated);
curClone.meta.consensusCapturedAt = '2099-01-01T00:00:00.000Z';
assert('no-op curated ignores consensusCapturedAt', hasSemanticChange(curated, curClone, stripVolatileCuratedFields), false);

// 2. Data Dragon discovery & Set guard
assert('discoverDdragonVersion picks latest 16.x', discoverDdragonVersion(['16.25.1', '16.24.1', '15.9.1']), '16.25.1');
assertThrowsCode('discoverDdragonVersion fails closed on unknown major', () => discoverDdragonVersion(['17.1.1', '17.0.1']), 'needs_review');

// 3. TFTAcademy valid patch rollover (19.2 -> 19.2b / 19.3) & fail-closed checks
const makeTftaFixtures = (patch = '19.2b', setNum = 19, badBoardIdx = false) => ({
  compsRaw: {
    guides: [
      {
        set: setNum,
        isPublic: true,
        compSlug: 'set-19-test',
        title: 'Test Comp',
        tier: 'X',
        style: 'Fast 8',
        updated: '2026-12-19 07:00:00.000Z',
        finalComp: [
          { apiName: 'DA_Jax19', stars: 3, items: [], boardIndex: 0 },
          { apiName: 'DA_Nasus19', stars: 2, items: [], boardIndex: badBoardIdx ? 0 : 1 },
        ],
        augments: [],
      },
    ],
  },
  compsPatch: patch,
  itemsRaw: {
    items_tierlists: [
      { type: 'craftables', updated: '2026-12-18', tier: { S: Array.from({ length: 25 }, (_, i) => `Item_${i}`) } },
    ],
  },
  itemsPatch: patch,
  augsRaw: {
    augments_tierlists: [
      { set: setNum, augmenttier: 1, stage: 'All', updated: '2026-12-19', tier: { S: Array.from({ length: 55 }, (_, i) => `Aug_${i}`) } },
    ],
  },
  augsPatch: patch,
  expectedSet: 19,
  augmentsDict: Object.fromEntries(Array.from({ length: 55 }, (_, i) => [`Aug_${i}`, { nameVi: `Aug ${i}` }])),
});

const rolled = transformTftAcademy(makeTftaFixtures('19.2b'));
assert('TFTA rollover 19.2b accepted', rolled.compsPatch, '19.2b');
assert('TFTA preserves X tier without conversion', rolled.comps[0].tier, 'X');
assertThrowsCode('TFTA fails closed on Set 20', () => transformTftAcademy(makeTftaFixtures('19.2b', 20)), 'needs_review');
assertThrowsCode('TFTA fails closed on duplicate boardIndex', () => transformTftAcademy(makeTftaFixtures('19.2b', 19, true)), 'validation_failed');
assertThrowsCode('TFTA fails closed on Set 20 patch string', () => transformTftAcademy(makeTftaFixtures('20.1', 19)), 'needs_review');

// 4. Tactics.Tools unknown patch code rollover -> fail-closed needs_review (no relabeling)
const fakeTtTrends = {
  prevPatch: 16243,
  currPatch: 16299, // unknown future patch code!
  pastStats: { totalEntries: 5000, lastUpdated: 1797376271, units: {}, items: [] },
  currStats: { totalEntries: 5000, lastUpdated: 1797670000, units: {}, items: [] },
};
const fakeTtComps = {
  aperture: { patch: { _0: 16299 }, rankGroup: 1, queue: 1100 },
  initialData: { count: 1000, groups: [{}] },
};
assertThrowsCode(
  'TT unknown patch code fails closed (needs_review)',
  () =>
    transformTacticsTools({
      trendsPP: fakeTtTrends,
      compsPP: fakeTtComps,
      championsDict: snapshot.dictionaries.champions,
      traitsDict: snapshot.dictionaries.traits,
    }),
  'needs_review',
);
assertThrowsCode(
  'TT wrong rankGroup fails closed (needs_review)',
  () =>
    transformTacticsTools({
      trendsPP: { ...fakeTtTrends, currPatch: 16250 },
      compsPP: { ...fakeTtComps, aperture: { patch: { _0: 16250 }, rankGroup: 2, queue: 1100 } },
      championsDict: snapshot.dictionaries.champions,
      traitsDict: snapshot.dictionaries.traits,
    }),
  'needs_review',
);

// 5. Safe variant-preserving TT -> TFTA linking (no blind auto-merge by champion set alone)
const champsDict = { DA_Jax19: {}, DA_Nasus19: {}, DA_Xayah19: {}, DA_LeeSin19: {}, DA_DrMundo19: {} };
const prevTt = [
  { id: 'tt-verified', equivalentCompId: 'tfta-1', board: [{ unitId: 'DA_Jax19' }, { unitId: 'DA_Nasus19' }] },
  { id: 'tt-drifted', equivalentCompId: 'tfta-2', board: [{ unitId: 'DA_Xayah19' }, { unitId: 'DA_LeeSin19' }] },
];
const currAcad = [
  { id: 'tfta-1', isPublic: true, tier: 'S', board: [{ unitId: 'DA_Jax19' }, { unitId: 'DA_Nasus19' }] },
  { id: 'tfta-2', isPublic: true, tier: 'X', board: [{ unitId: 'DA_Xayah19' }, { unitId: 'DA_LeeSin19' }] },
  { id: 'tfta-new', isPublic: true, tier: 'A', board: [{ unitId: 'DA_Xayah19' }, { unitId: 'DA_DrMundo19' }] },
];
const currTt = [
  { id: 'tt-verified', board: [{ unitId: 'DA_Jax19' }, { unitId: 'DA_Nasus19' }] },
  { id: 'tt-drifted', board: [{ unitId: 'DA_Xayah19' }, { unitId: 'DA_LeeSin19' }] },
  { id: 'tt-brand-new', board: [{ unitId: 'DA_Xayah19' }, { unitId: 'DA_DrMundo19' }] },
];
const linkRes = preserveVerifiedTtLinks(currTt, prevTt, currAcad, champsDict);
assert('verified unchanged TT -> TFTA link preserved', linkRes.comps[0].equivalentCompId, 'tfta-1');
assert('target turning situational X detaches link', linkRes.comps[1].equivalentCompId, null);
assert('new matching TT cluster is NOT auto-merged', linkRes.comps[2].equivalentCompId, null);
assert('new matching TT cluster surfaced as candidate', linkRes.newCandidates.length, 1);

// 5b. Stale-timestamp guard & curated board-drift audit
assert('isOlderThanExisting detects older row', isOlderThanExisting('2026-12-18T00:00:00Z', '2026-12-19T00:00:00Z'), true);
assert('isOlderThanExisting accepts newer row', isOlderThanExisting('2026-12-19T12:00:00Z', '2026-12-19T10:00:00Z'), false);
const driftWarnings = auditCuratedEnrichments(
  { enrichments: [{ canonicalId: 'tfta-1', expectedCoreUnits: ['DA_Jax19', 'DA_Missing19'] }] },
  currAcad,
  currTt,
);
assert('auditCuratedEnrichments flags missing core unit', driftWarnings.some((w) => /DA_Missing19/.test(w)), true);

// 6. TFT Flex SSR parser + curated-slug-only enforcement (never imports rejected emblem slugs)
const mockFlexSlugs = Array.from({ length: 22 }, (_, i) => `<li><a href="/en/meta/set-19/filler-${i}">Filler ${i}</a></li>`).join('');
const mockFlexGroupItems = Array.from(
  { length: 22 },
  (_, i) => `$R[${40 + i}]={id:"f${i}",name:"Filler ${i}",slug:"filler-${i}",externalUrl:null,champions:$R[${80 + i}]=["Jax"],carry:"DA_Jax19"}`,
).join(',');
const mockFlexHtml = `
<html><head><title>TFT Set 19 Meta Tier List | Patch 19.2</title></head><body>
<div>siteMeta:$R[16]={set:19,patchVersion:"19.2",isPbe:!1,patchDocumentId:"abc",patchUpdatedAt:"2026-12-19T12:00:00.000Z"}</div>
<h3>Tier S</h3><ul><li><a href="/en/meta/set-19/jax-reroll">Jax</a></li></ul>
<h3>Tier A</h3><ul><li><a href="/en/meta/set-19/qiyana-evelynn-reroll">Qiyana KDA</a></li><li><a href="/en/meta/set-19/graves-beach-pop-20261124">Graves</a></li></ul>
<h3>Tier B</h3><ul><li><a href="/en/meta/set-19/jhin-co-dien">Jhin</a></li>${mockFlexSlugs}</ul>
<script>groups:$R[26]=[$R[27]={tier:"s",comps:$R[28]=[$R[29]={id:"id1",name:"Jax Reroll",slug:"jax-reroll",externalUrl:null,champions:$R[30]=["Jax","UnknownFakeChamp"],carry:"DA_Jax19"}]},$R[31]={tier:"a",comps:$R[32]=[$R[33]={id:"id2",name:"Qiyana KDA",slug:"qiyana-evelynn-reroll",externalUrl:null,champions:$R[34]=["Qiyana"],carry:"DA_Qiyana19"},$R[35]={id:"id3",name:"Graves",slug:"graves-beach-pop-20261124",externalUrl:null,champions:$R[36]=["Graves"],carry:"DA_Graves19"}]},$R[37]={tier:"b",comps:$R[38]=[$R[39]={id:"id4",name:"Jhin",slug:"jhin-co-dien",externalUrl:null,champions:$R[120]=["Jhin"],carry:"DA_Jhin19"},${mockFlexGroupItems}]}]}</script>
<p>${'padding '.repeat(600)}</p>
</body></html>`;
const parsedFlex = parseTftFlexHtml(mockFlexHtml);
assert('TFT Flex parser extracts patch 19.2', parsedFlex.patchId, '19.2');
assert('TFT Flex parser extracts jax-reroll S', parsedFlex.tierBySlug.get('jax-reroll'), 'S');
assert('TFT Flex parser extracts jax-reroll carry', parsedFlex.carryBySlug.get('jax-reroll'), 'DA_Jax19');
assert('TFT Flex parser extracts siteMeta patchUpdatedAt', parsedFlex.latestUpdatedAt, '2026-12-19T12:00:00.000Z');
const liveFlexEntries = buildTftFlexEntries(parsedFlex, snapshot.dictionaries.champions);
const flexJaxEntry = liveFlexEntries.find((e) => e.id === 'tftflex-jax-reroll');
assert('buildTftFlexEntries builds stable tftflex- slug id', Boolean(flexJaxEntry), true);
assert('buildTftFlexEntries maps verified Data Dragon IDs only', flexJaxEntry.board.map((u) => u.unitId).join(','), 'DA_Jax19');
assert('buildTftFlexEntries sets boardIndex=null (no fake coords)', flexJaxEntry.board.every((u) => u.boardIndex === null), true);
assert('buildTftFlexEntries sets stars=0 (no fake stars)', flexJaxEntry.board.every((u) => u.stars === 0), true);

// Fail-closed HTML-vs-groups cross-validation checks
const conflictHtml = mockFlexHtml.replace('id:"id1",name:"Jax Reroll"', 'id:"id1",name:"Jax Reroll"').replace('tier:"s",comps:', 'tier:"b",comps:');
assertThrowsCode('TFT Flex rejects HTML vs groups tier mismatch', () => parseTftFlexHtml(conflictHtml), 'needs_review');
const truncatedHtml = mockFlexHtml.replace(',$R[39]={id:"id4",name:"Jhin",slug:"jhin-co-dien",externalUrl:null,champions:$R[120]=["Jhin"],carry:"DA_Jhin19"}', '').replace('$R[39]={id:"id4",name:"Jhin",slug:"jhin-co-dien",externalUrl:null,champions:$R[120]=["Jhin"],carry:"DA_Jhin19"},', '');
assertThrowsCode('TFT Flex rejects truncated structured groups', () => parseTftFlexHtml(truncatedHtml), 'needs_review');
const dupSlugHtml = mockFlexHtml.replace('slug:"filler-0"', 'slug:"jhin-co-dien"');
assertThrowsCode('TFT Flex rejects duplicate slug in structured groups', () => parseTftFlexHtml(dupSlugHtml), 'needs_review');

const applied = applyTftFlexUpdate(curated, parsedFlex);
assert('TFT Flex updates curated jax-reroll', applied.curated.enrichments.find((e) => e.canonicalId === 'tfta-set-19-jaxdd').tftFlex.tier, 'S');
assert('TFT Flex does NOT import rejected qiyana-evelynn-reroll', applied.curated.enrichments.find((e) => e.canonicalId === 'tfta-set-19-samira-qiyana').tftFlex, null);

// New patch Flex rows can appear standalone with their honest patch while old curated matches stay protected
const rolledEntries = buildTftFlexEntries({ ...parsedFlex, patchId: '19.2b' }, snapshot.dictionaries.champions);
assert('buildTftFlexEntries tags new patch row honestly as 19.2b', rolledEntries.find((e) => e.id === 'tftflex-jax-reroll').patchId, '19.2b');

// Patch rollover guard & carry mismatch guard on TFT Flex
const movedFlex = applyTftFlexUpdate(curated, { ...parsedFlex, patchId: '19.2b' });
assert('TFT Flex patch rollover flags needsReview', movedFlex.needsReview, true);
assert('TFT Flex patch rollover preserves old patch', movedFlex.curated.meta.tftFlex.patch, '19.2');

const carryDriftFlex = applyTftFlexUpdate(curated, {
  ...parsedFlex,
  carryBySlug: new Map([['jax-reroll', 'DA_DifferentCarry19']]),
});
assert('TFT Flex carry drift flags needsReview', carryDriftFlex.needsReview, true);
assert('TFT Flex carry drift skips updating tier', carryDriftFlex.curated.enrichments.find((e) => e.canonicalId === 'tfta-set-19-jaxdd').tftFlex.tier, curated.enrichments.find((e) => e.canonicalId === 'tfta-set-19-jaxdd').tftFlex.tier);
assertThrowsCode('TFT Flex fails closed on broken HTML', () => parseTftFlexHtml('<html><title>Patch 19.2</title></html>' + 'x'.repeat(6000)), 'needs_review');

// 7. MetaTFT probe validation (preserves curated entries, fails on override/wrong set)
const validMetaData = {
  tft_set: 'TFTSet19',
  queue_id: 1100,
  cluster_id: 431,
  results: { data: { cluster_details: Object.fromEntries(Array.from({ length: 25 }, (_, i) => [`c${i}`, {}])) } },
};
const validMetaStats = {
  updated: 1797679617607,
  resolved_patch: { patch: '19.2', b_patch_version: 'b' },
  results: [{ cluster: '', places: [137000] }],
};
const metaProbe = validateMetaTftProbe(validMetaData, validMetaStats);
assert('MetaTFT probe resolves 19.2b', metaProbe.resolvedPatch, '19.2b');
assert('MetaTFT probe records sampleSize', metaProbe.sampleSize, 137000);
assertThrowsCode(
  'MetaTFT fails closed if Diamond+ filter overridden',
  () => validateMetaTftProbe(validMetaData, { ...validMetaStats, filter_adjustment: { override_applied: true } }),
  'needs_review',
);
assertThrowsCode(
  'MetaTFT fails closed on Set 20',
  () => validateMetaTftProbe({ ...validMetaData, tft_set: 'TFTSet20' }, validMetaStats),
  'needs_review',
);

// 8. MetaTFT DOM payload validator & entry builder (Diamond+ enforcement, zero placeholders, no emblem merges)
const makeMetaDomRows = (n = 22) =>
  Array.from({ length: n }, (_, i) => ({
    rowId: `row_431${String(i).padStart(3, '0')}`,
    slugKey: `DA_Test19-${i}`,
    tier: i === 0 ? 'S' : 'A',
    classTier: i === 0 ? 'S' : 'A',
    badgeTier: i === 0 ? 'S' : 'A',
    title: i === 0 ? 'Bodyguard Jax' : i === 1 ? 'Classical Thresh' : `Test Comp ${i}`,
    playstyle: 'Fast 8',
    avgPlace: 4.2 + i * 0.01,
    pickRate: 0.3,
    winRate: 12.5,
    top4Rate: 52.0,
    championNames: i === 0 ? ['Jax', 'Seraphine', 'Nasus'] : i === 1 ? ['Thresh', 'Jhin', 'Vladimir'] : ['Jax', 'Nasus'],
    hasEmblem: i === 1,
    emblemHints: i === 1 ? ['SlayerEmblem'] : [],
  }));
const validDomPayload = {
  url: 'https://www.metatft.com/comps',
  patchId: '19.2b',
  queue: 'Ranked',
  window: 'Last 3 Days',
  rank: 'Diamond+',
  checkedRanks: ['Diamond', 'Master', 'Grandmaster', 'Challenger'],
  compsAnalyzed: 145000,
  totalWrappers: 22,
  placeholdersRemaining: 0,
  rows: makeMetaDomRows(22),
};
assert('MetaTFT DOM validator accepts valid Diamond+ payload', validateMetaTftDomPayload(validDomPayload).ok, true);
assert('MetaTFT DOM validator rejects missing/foreign URL', validateMetaTftDomPayload({ ...validDomPayload, url: 'https://evil.example/comps' }).ok, false);
assert('MetaTFT DOM validator rejects Platinum+', validateMetaTftDomPayload({ ...validDomPayload, rank: 'Platinum+' }).ok, false);
assert('MetaTFT DOM validator rejects remaining placeholders', validateMetaTftDomPayload({ ...validDomPayload, placeholdersRemaining: 2 }).ok, false);
assert('MetaTFT DOM validator rejects missing checkedRanks', validateMetaTftDomPayload({ ...validDomPayload, checkedRanks: null }).ok, false);
assert('MetaTFT DOM validator rejects wrong checkedRanks set', validateMetaTftDomPayload({ ...validDomPayload, checkedRanks: ['Emerald', 'Diamond', 'Master', 'Grandmaster', 'Challenger'] }).ok, false);
assert('MetaTFT DOM validator rejects totalWrappers mismatch', validateMetaTftDomPayload({ ...validDomPayload, totalWrappers: 25 }).ok, false);
assert('MetaTFT DOM validator rejects duplicate rowId', validateMetaTftDomPayload({ ...validDomPayload, rows: [validDomPayload.rows[0], ...validDomPayload.rows.slice(0, 21)] }).ok, false);
assert('MetaTFT DOM validator rejects out-of-range avgPlace', validateMetaTftDomPayload({ ...validDomPayload, rows: [{ ...validDomPayload.rows[0], avgPlace: 9.5 }, ...validDomPayload.rows.slice(1)] }).ok, false);
assert('MetaTFT DOM validator rejects out-of-range winRate', validateMetaTftDomPayload({ ...validDomPayload, rows: [{ ...validDomPayload.rows[0], winRate: 140 }, ...validDomPayload.rows.slice(1)] }).ok, false);

const builtMeta = buildMetaTftEntries(validDomPayload, snapshot.dictionaries.champions, '2026-12-19T12:30:00Z');
assert('buildMetaTftEntries builds exact 22 entries', builtMeta.length, 22);
assert('buildMetaTftEntries sets stars=0 and boardIndex=null', builtMeta[0].board.every((u) => u.stars === 0 && u.boardIndex === null), true);
assert('buildMetaTftEntries preserves hasEmblem flag', builtMeta[1].hasEmblem, true);
const appliedMeta = applyMetaTftUpdate(curated, builtMeta, '19.2b', '2026-12-19T12:30:00Z');
assert('applyMetaTftUpdate updates exact non-emblem Bodyguard Jax to S', appliedMeta.curated.enrichments.find((e) => e.canonicalId === 'tfta-set-19-jaxdd').metaTft.tier, 'S');
assert('applyMetaTftUpdate flags missing/emblem curated matches as needsReview', appliedMeta.needsReview, true);

// Ambiguous duplicate compatible MetaTFT candidates must NOT pick first
const dupMetaClone = { ...builtMeta[0], id: 'metatft-row_999999', rowId: 'row_999999', tier: 'D' };
const appliedAmbigMeta = applyMetaTftUpdate(curated, [...builtMeta, dupMetaClone], '19.2b', '2026-12-19T12:30:00Z');
assert('applyMetaTftUpdate flags ambiguous Bodyguard Jax as needsReview', appliedAmbigMeta.reviewReasons.some((r) => /ambiguous/i.test(r)), true);
assert('applyMetaTftUpdate preserves old Bodyguard Jax tier on ambiguity', appliedAmbigMeta.curated.enrichments.find((e) => e.canonicalId === 'tfta-set-19-jaxdd').metaTft.tier, curated.enrichments.find((e) => e.canonicalId === 'tfta-set-19-jaxdd').metaTft.tier);

// Async lifecycle error handling tests (bad Chrome binary + hanging process deadline)
async function runAsyncLifecycleTests() {
  let badSpawnRejected = false;
  try {
    await extractMetaTftDom({ chromePath: 'C:/nonexistent-dir/definitely-missing-chrome.exe', timeoutMs: 2500 });
  } catch (err) {
    badSpawnRejected = /spawn|enoent|exited/i.test(err.message);
  }
  assert('extractMetaTftDom rejects cleanly on bad chromePath (no unhandled error)', badSpawnRejected, true);

  const t0 = Date.now();
  let hangRejected = false;
  try {
    await extractMetaTftDom({
      chromePath: process.execPath,
      chromeArgs: ['-e', 'setTimeout(() => {}, 10000)'],
      timeoutMs: 900,
    });
  } catch (err) {
    hangRejected = /timed out|aborted/i.test(err.message);
  }
  const elapsed = Date.now() - t0;
  assert('extractMetaTftDom rejects promptly on hanging process', hangRejected && elapsed < 4500, true);

  if (failed > 0) {
    console.error(`\n${failed} refresh check(s) failed!`);
    process.exit(1);
  }
  console.log('\nAll refresh & fail-closed checks PASSED.');
}

await runAsyncLifecycleTests();
