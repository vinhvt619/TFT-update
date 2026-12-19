import { readFileSync } from 'node:fs';
import {
  buildUnifiedComps,
  cardMatchesTierFilter,
  compareCardsDefault,
  evaluateUnifiedConsensus,
  getCardTierEvidence,
} from '../src/lib/consensus.ts';

const snapshot = JSON.parse(readFileSync(new URL('../src/data/snapshot.json', import.meta.url), 'utf8'));
const curated = JSON.parse(readFileSync(new URL('../src/data/curatedSources.json', import.meta.url), 'utf8'));

let failed = 0;
function assert(label, actual, expected) {
  const ok = actual === expected;
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}: ${actual} (expected ${expected})`);
}

function assertLiveInvariants(label, snap, cur) {
  const cards = buildUnifiedComps(snap, cur.enrichments);
  const uniqueIds = new Set(cards.map((c) => c.id));
  const activeAcad = snap.comps.tftAcademy.filter((c) => c.isPublic === true);
  const activeAcadIds = new Set(activeAcad.map((c) => c.id));
  const unmatchedTt = snap.comps.tacticsTools.filter(
    (t) => !t.equivalentCompId || !activeAcadIds.has(t.equivalentCompId),
  );

  assert(`${label}: unified count === active Academy + unmatched TT`, cards.length, activeAcad.length + unmatchedTt.length);
  assert(`${label}: zero duplicate canonical IDs`, uniqueIds.size, cards.length);
  assert(`${label}: all active Academy boards present`, activeAcad.every((a) => cards.some((c) => c.tftAcademy?.compId === a.id)), true);

  const ttDupOk = snap.comps.tacticsTools.every(
    (tt) => cards.filter((c) => c.tacticsTools?.compId === tt.id).length === 1,
  );
  assert(`${label}: every TT cluster appears exactly once`, ttDupOk, true);

  // Never conflate an active Academy X situational comp with a TT stats cluster
  const badXMerge = cards.some((c) => c.tftAcademy?.tier === 'X' && c.tacticsTools !== null);
  assert(`${label}: no conditional Academy X merged with TT`, badXMerge, false);

  // Verify sourcesCount, range badge consistency, and no false strong across mixed scopes
  let countOk = true;
  let badgeOk = true;
  let falseStrong = false;
  for (const card of cards) {
    const manualCount =
      (card.tacticsTools ? 1 : 0) +
      (card.tftAcademy ? 1 : 0) +
      (card.tftFlex ? 1 : 0) +
      (card.metaTft ? 1 : 0);
    if (card.sourcesCount !== manualCount) countOk = false;
    const ev = evaluateUnifiedConsensus(card, '19.2');
    const badge = getCardTierEvidence(card, 'all', '19.2', ev);
    if (ev.rankedSourceCount >= 2) {
      const expected = ev.lowestTier === ev.highestTier ? ev.lowestTier : `${ev.lowestTier}–${ev.highestTier}`;
      if (badge.label !== expected) badgeOk = false;
    }
    if (ev.status === 'strong') {
      const scopes = new Set(
        [card.tacticsTools, card.tftAcademy, card.tftFlex, card.metaTft]
          .filter((x) => x && (x.isRanked ?? true))
          .map((x) => `${x.patchId}|${x.rankScope}|${x.windowKind}`),
      );
      if (scopes.size !== 1) falseStrong = true;
    }
  }
  assert(`${label}: sourcesCount consistent`, countOk, true);
  assert(`${label}: range badges match consensus min/max`, badgeOk, true);
  assert(`${label}: zero false strong across mixed scopes`, falseStrong, false);

  // Rejected emblem slugs never leak into active tftFlex votes
  const rejectedSlugs = new Set(['qiyana-evelynn-reroll', 'draven-viego-kaisa-reroll']);
  const leakedRejected = cards.some((c) => c.tftFlex && rejectedSlugs.has(c.tftFlex.slug));
  assert(`${label}: no rejected emblem Flex slugs active`, leakedRejected, false);

  // Live verified matches remain intact (zero unexpectedly held references on unmodified live snapshot)
  if (label === 'live') {
    const heldCount = cards.reduce((acc, c) => acc + c.heldReferences.length, 0);
    assert(`${label}: zero valid curated links unexpectedly held`, heldCount, 0);
  }

  // Legacy patch 19.1d marks ALL cards reference_only with 0 comparable sources
  const legacyOk = cards.every((c) => {
    const ev = evaluateUnifiedConsensus(c, '19.1d');
    return ev.status === 'reference_only' && ev.comparableSourceCount === 0;
  });
  assert(`${label}: legacy 19.1d all reference_only`, legacyOk, true);
}

// 1. Live snapshot invariants (durable across legitimate roster rotation/add/remove!)
assertLiveInvariants('live', snapshot, curated);

// 2. Simulated legitimate roster change scenario (added Academy comp, dropped inactive comp, rotated TT cluster)
const rotatedSnap = structuredClone(snapshot);
rotatedSnap.comps.tftAcademy.push({
  ...rotatedSnap.comps.tftAcademy[0],
  id: 'tfta-set-19-new-meta-comp',
  name: 'New Meta Comp',
  isPublic: true,
  patchId: '19.2b',
});
rotatedSnap.comps.tftAcademy.push({
  ...rotatedSnap.comps.tftAcademy[0],
  id: 'tfta-set-19-retired-comp',
  name: 'Retired Comp',
  isPublic: false,
});
rotatedSnap.comps.tacticsTools = rotatedSnap.comps.tacticsTools.slice(0, -1); // rotate out 1 TT cluster
assertLiveInvariants('roster-rotated', rotatedSnap, curated);

// 3. Deterministic pinned fixture tests (badge ranges, default order, Flex/MetaTFT sensitivity, single-source isolation)
const makeSyn = (overrides) => ({
  id: 'mock',
  name: 'Mock',
  aliasVi: null,
  playstyle: 'Standard',
  boardSource: 'tftacademy',
  hasExactBoard: true,
  board: [],
  traits: [],
  recommendedAugments: [],
  carries: [],
  ttCarries: [],
  detailCompId: 'mock',
  isSituational: false,
  rejectedVariants: [],
  heldReferences: [],
  tacticsTools: null,
  tftAcademy: { compId: 'x', name: 'Mock', tier: 'A', isRanked: true, patchId: '19.2', playstyle: '', mayIncludeHotfix: false, updatedAt: null, rankScope: 'editorial', windowKind: 'editorial', sourceUrl: '' },
  tftFlex: { slug: 'x', title: 'x', tier: 'A', patchId: '19.2', rankScope: 'editorial', windowKind: 'editorial', methodologyNote: '', updatedAt: '', sourceUrl: '', matchNote: '' },
  metaTft: { title: 'x', tier: 'A', avgPlace: 4.3, pickRate: 0.4, winRate: 12, playstyleLabel: '', patchId: '19.2b', rankScope: 'diamond_plus', windowKind: 'last_3_days', windowLabel: '', capturedAt: '', sourceUrl: '', matchNote: '' },
  sourcesCount: 3,
  searchAliases: [],
  ...overrides,
});

const fixJax = makeSyn({
  id: 'jax',
  name: 'JAXDD',
  tacticsTools: { compId: 'tt-jax', name: 'Jax', tier: 'A', avgPlace: 4.15, top4Rate: 55.8, winRate: 19.8, games: 14000, patchId: '19.2', dateRange: null, mayIncludeHotfix: true, updatedAt: null, rankScope: 'diamond_plus', windowKind: 'mixed_hotfix', sourceUrl: '', carries: [], traits: [] },
  tftAcademy: { compId: 'ac-jax', name: 'JAXDD', tier: 'S', isRanked: true, patchId: '19.2', playstyle: '', mayIncludeHotfix: false, updatedAt: null, rankScope: 'editorial', windowKind: 'editorial', sourceUrl: '' },
  tftFlex: { slug: 'jax', title: 'Jax', tier: 'S', patchId: '19.2', rankScope: 'editorial', windowKind: 'editorial', methodologyNote: '', updatedAt: '', sourceUrl: '', matchNote: '' },
  metaTft: { title: 'Jax', tier: 'A', avgPlace: 4.35, pickRate: 0.5, winRate: 18.5, playstyleLabel: '', patchId: '19.2b', rankScope: 'diamond_plus', windowKind: 'last_3_days', windowLabel: '', capturedAt: '', sourceUrl: '', matchNote: '' },
  sourcesCount: 4,
});
const fixVayne = makeSyn({
  id: 'vayne',
  name: 'Vayne Graves',
  tacticsTools: { compId: 'tt-vayne', name: 'Vayne', tier: 'B', avgPlace: 4.3, top4Rate: 55.3, winRate: 9.5, games: 18000, patchId: '19.2', dateRange: null, mayIncludeHotfix: true, updatedAt: null, rankScope: 'diamond_plus', windowKind: 'mixed_hotfix', sourceUrl: '', carries: [], traits: [] },
  sourcesCount: 4,
});
const fixOlaf = makeSyn({
  id: 'olaf',
  name: 'Axe Crescendo Olaf',
  isSituational: true,
  tftAcademy: { compId: 'ac-olaf', name: 'Olaf', tier: 'X', isRanked: false, patchId: '19.2', playstyle: '', mayIncludeHotfix: false, updatedAt: null, rankScope: 'editorial', windowKind: 'editorial', sourceUrl: '' },
  tftFlex: { slug: 'olaf', title: 'Olaf', tier: 'D', patchId: '19.2', rankScope: 'editorial', windowKind: 'editorial', methodologyNote: '', updatedAt: '', sourceUrl: '', matchNote: '' },
  metaTft: null,
  sourcesCount: 2,
});

assert('fixture JAXDD all-source label === A–S', getCardTierEvidence(fixJax, 'all', '19.2').label, 'A–S');
assert('fixture JAXDD subLabel === 4 nguồn', getCardTierEvidence(fixJax, 'all', '19.2').subLabel, '4 nguồn');
assert('fixture JAXDD TT filter === A', getCardTierEvidence(fixJax, 'tactics_tools', '19.2').label, 'A');
assert('fixture JAXDD Academy filter === S', getCardTierEvidence(fixJax, 'tftacademy', '19.2').label, 'S');
assert('fixture Vayne all-source label === B–A', getCardTierEvidence(fixVayne, 'all', '19.2').label, 'B–A');
assert('fixture Olaf label === D + isSituational', `${getCardTierEvidence(fixOlaf, 'all', '19.2').label}/${getCardTierEvidence(fixOlaf, 'all', '19.2').isSituational}`, 'D/true');
assert('legacy 19.1d tooltip marks reference only', /Chỉ tham khảo 19\.2\/19\.2b/.test(getCardTierEvidence(fixJax, 'all', '19.1d').tooltip), true);
assert('unfiltered tier S matches JAXDD (A–S)', cardMatchesTierFilter(fixJax, 'S', 'all'), true);
assert('unfiltered tier A matches JAXDD (A–S)', cardMatchesTierFilter(fixJax, 'A', 'all'), true);
assert('TT filter tier S does NOT match JAXDD (TT=A)', cardMatchesTierFilter(fixJax, 'S', 'tactics_tools'), false);
assert('unfiltered tier X matches Olaf (Academy X)', cardMatchesTierFilter(fixOlaf, 'X', 'all'), true);

// MetaTFT-only and Flex-only sensitivity mutations
const alphaBase = makeSyn({ id: 'a', name: 'Alpha' });
const betaBase = makeSyn({ id: 'b', name: 'Beta' });
const betaMetaS = makeSyn({ id: 'b', name: 'Beta', metaTft: { ...betaBase.metaTft, tier: 'S' } });
assert('MetaTFT change alone flips Beta badge A -> A–S', getCardTierEvidence(betaMetaS, 'all', '19.2').label, 'A–S');
assert(
  'MetaTFT S alone moves Beta ahead of Alpha',
  [{ card: alphaBase, eval: evaluateUnifiedConsensus(alphaBase, '19.2') }, { card: betaMetaS, eval: evaluateUnifiedConsensus(betaMetaS, '19.2') }]
    .sort((x, y) => compareCardsDefault(x, y, 'all'))[0].card.id,
  'b',
);

const alphaFlexB = makeSyn({ id: 'a', name: 'Alpha', tftFlex: { ...alphaBase.tftFlex, tier: 'B' } });
assert('TFT Flex change alone flips Alpha badge A -> B–A', getCardTierEvidence(alphaFlexB, 'all', '19.2').label, 'B–A');
assert(
  'TFT Flex B alone drops Alpha below Beta',
  [{ card: alphaFlexB, eval: evaluateUnifiedConsensus(alphaFlexB, '19.2') }, { card: betaBase, eval: evaluateUnifiedConsensus(betaBase, '19.2') }]
    .sort((x, y) => compareCardsDefault(x, y, 'all'))[0].card.id,
  'b',
);
assert(
  'Academy filter sort ignores Flex/MetaTFT (Alpha stays first)',
  [{ card: alphaFlexB, eval: evaluateUnifiedConsensus(alphaFlexB, '19.2') }, { card: betaMetaS, eval: evaluateUnifiedConsensus(betaMetaS, '19.2') }]
    .sort((x, y) => compareCardsDefault(x, y, 'tftacademy'))[0].card.id,
  'a',
);

// No cross-provider avgPlace fallback
const tieZeta = makeSyn({ id: 't1', name: 'Zeta', metaTft: { ...alphaBase.metaTft, avgPlace: 3.9 } });
const tieAlpha = makeSyn({ id: 't2', name: 'Alpha', metaTft: { ...alphaBase.metaTft, avgPlace: 4.9 } });
assert(
  'default sort breaks ties by name, not raw avgPlace',
  [{ card: tieZeta, eval: evaluateUnifiedConsensus(tieZeta, '19.2') }, { card: tieAlpha, eval: evaluateUnifiedConsensus(tieAlpha, '19.2') }]
    .sort((x, y) => compareCardsDefault(x, y, 'all'))[0].card.id,
  't2',
);

// Synthetic strong & weak 3/3
assert(
  'synthetic 3/3 same-scope A/A/S -> strong',
  evaluateUnifiedConsensus(
    makeSyn({
      tftAcademy: { compId: 'x', name: 'x', tier: 'A', isRanked: true, patchId: '19.2', playstyle: '', mayIncludeHotfix: false, updatedAt: null, rankScope: 'editorial', windowKind: 'editorial', sourceUrl: '' },
      tftFlex: { slug: 'x', title: 'x', tier: 'A', patchId: '19.2', rankScope: 'editorial', windowKind: 'editorial', methodologyNote: '', updatedAt: '', sourceUrl: '', matchNote: '' },
      metaTft: { title: 'x', tier: 'S', avgPlace: 4.0, pickRate: 0.5, winRate: 18, playstyleLabel: '', patchId: '19.2', rankScope: 'editorial', windowKind: 'editorial', windowLabel: '', capturedAt: '', sourceUrl: '', matchNote: '' },
    }),
    '19.2',
  ).status,
  'strong',
);
assert(
  'synthetic 3/3 same-scope C/C/C -> moderate (not strong)',
  evaluateUnifiedConsensus(
    makeSyn({
      tftAcademy: { compId: 'x', name: 'x', tier: 'C', isRanked: true, patchId: '19.2', playstyle: '', mayIncludeHotfix: false, updatedAt: null, rankScope: 'editorial', windowKind: 'editorial', sourceUrl: '' },
      tftFlex: { slug: 'x', title: 'x', tier: 'C', patchId: '19.2', rankScope: 'editorial', windowKind: 'editorial', methodologyNote: '', updatedAt: '', sourceUrl: '', matchNote: '' },
      metaTft: { title: 'x', tier: 'C', avgPlace: 4.6, pickRate: 0.1, winRate: 7, playstyleLabel: '', patchId: '19.2', rankScope: 'editorial', windowKind: 'editorial', windowLabel: '', capturedAt: '', sourceUrl: '', matchNote: '' },
    }),
    '19.2',
  ).status,
  'moderate',
);

// Synthetic changed-board / X-transition drift guards inside buildUnifiedComps
const driftBaseSnap = structuredClone(snapshot);
const driftJax = driftBaseSnap.comps.tftAcademy.find((c) => c.id === 'tfta-set-19-jaxdd');
driftJax.board = driftJax.board.filter((u) => u.unitId !== 'DA_Seraphine19_Indie'); // drop required core unit!
const driftKayle = driftBaseSnap.comps.tftAcademy.find((c) => c.id === 'tfta-set-19-jazz-pentakill');
driftKayle.tier = 'X'; // non-situational comp flipped to conditional X!
const driftCards = buildUnifiedComps(driftBaseSnap, curated.enrichments);
const driftedJaxCard = driftCards.find((c) => c.id === 'tfta-set-19-jaxdd');
const driftedKayleCard = driftCards.find((c) => c.id === 'tfta-set-19-jazz-pentakill');
const olafDriftCard = driftCards.find((c) => c.id === 'tfta-set-19-axe-crescendo-olaf');

assert('changed board drops tftFlex from active vote', driftedJaxCard.tftFlex, null);
assert('changed board drops metaTft from active vote', driftedJaxCard.metaTft, null);
assert('changed board holds both references with date & reason', driftedJaxCard.heldReferences.length, 2);
assert('changed board held reference mentions cần đối chiếu lại', /cần đối chiếu lại/i.test(driftedJaxCard.heldReferences[0].reason), true);
assert('changed board excludes held sources from sourcesCount', driftedJaxCard.sourcesCount, 2); // only Academy + TT remain
const driftedJaxFlexRef = driftedJaxCard.heldReferences.find((r) => r.source === 'TFT Flex');
const driftedJaxMetaRef = driftedJaxCard.heldReferences.find((r) => r.source === 'MetaTFT');
assert('changed board suppresses tftFlex tier filter match', cardMatchesTierFilter(driftedJaxCard, driftedJaxFlexRef.tier, 'tftflex'), false);
assert('changed board suppresses metaTft tier filter match', cardMatchesTierFilter(driftedJaxCard, driftedJaxMetaRef.tier, 'metatft'), false);
assert('changed board observedSourceCount excludes held sources', evaluateUnifiedConsensus(driftedJaxCard, '19.2b').observedSourceCount, 2);
assert('changed board preserves original curated date on held reference', Boolean(driftedJaxCard.heldReferences[0].date), true);

assert('non-situational Academy -> X suppresses Flex/MetaTFT votes', `${driftedKayleCard.tftFlex}/${driftedKayleCard.metaTft}`, 'null/null');
assert('non-situational Academy -> X preserves heldReferences', driftedKayleCard.heldReferences.length, 2);
assert('non-situational Academy -> X has 0 rankedSourceCount', evaluateUnifiedConsensus(driftedKayleCard, '19.2b').rankedSourceCount, 0);
assert('known situational Olaf (isSituational=true, X) KEEPS Flex D vote intact', olafDriftCard.tftFlex?.tier, 'D');
assert('known situational Olaf has 0 heldReferences', olafDriftCard.heldReferences.length, 0);

if (failed > 0) {
  console.error(`\n${failed} consensus check(s) failed!`);
  process.exit(1);
}
console.log('\nAll durable & fixture 4-source consensus checks PASSED.');
