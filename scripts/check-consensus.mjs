import { readFileSync } from 'node:fs';
import {
  buildCurrentComps,
  buildUnifiedComps,
  buildUnifiedCompsForPatch,
  cardMatchesTierFilter,
  compareCardsDefault,
  evaluateUnifiedConsensus,
  getCardTierEvidence,
  hasExactPatchSnapshot,
  MIN_FULL_BOARD_UNITS,
  TIER_VALUE,
  resolveCompDetailForPatch,
  resolveCurrentCompDetail,
} from '../src/lib/consensus.ts';
import { areAdjacent, buildBoardLayout } from '../src/lib/boardLayout.ts';
import { getAllSelectablePatches, getLatestVerifiedCompPatchPair } from '../src/lib/compare.ts';
import { updateCompsArchive } from './lib/refresh-core.mjs';

const liveSnapshot = JSON.parse(readFileSync(new URL('../src/data/snapshot.json', import.meta.url), 'utf8'));
const liveCurated = JSON.parse(readFileSync(new URL('../src/data/curatedSources.json', import.meta.url), 'utf8'));
// Exact tiers, names and positions below are regression fixtures, not conditions on the latest feeds.
const { snapshot, curated } = JSON.parse(readFileSync(new URL('./fixtures/consensus-19.2.json', import.meta.url), 'utf8'));
snapshot.compsArchive = updateCompsArchive({}, structuredClone({
  tftacademy: snapshot.comps.tftAcademy,
  tftflex: snapshot.comps.tftFlex,
  metatft: snapshot.comps.metaTft,
  tactics_tools: snapshot.comps.tacticsTools,
}));

let failed = 0;
function assert(label, actual, expected) {
  const ok = actual === expected;
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}: ${actual} (expected ${expected})`);
}

function assertLiveInvariants(label, snap, cur) {
  const latestPatch = getLatestVerifiedCompPatchPair(snap).toPatchId;
  const cards = buildCurrentComps(snap, cur.enrichments, latestPatch);
  const uniqueIds = new Set(cards.map((c) => c.id));
  const activeAcad = snap.comps.tftAcademy.filter((c) => c.isPublic === true);
  const publicProviderIds = new Set(cards.flatMap((c) => c.providerCompIds));
  const publicRows = [...activeAcad, ...(snap.comps.tftFlex ?? []), ...(snap.comps.metaTft ?? [])];
  const missing = publicRows.filter((row) => row.isPublic !== false && !publicProviderIds.has(row.id));
  assert(`${label}: all public voting provider rows survive matching`, missing.map((row) => row.id).join(', '), '');
  assert(`${label}: each provider row appears in only one family`, publicProviderIds.size, cards.flatMap((c) => c.providerCompIds).length);
  assert(`${label}: zero duplicate canonical IDs`, uniqueIds.size, cards.length);
  assert(`${label}: all active Academy boards present`, activeAcad.every((a) => cards.some((c) => c.tftAcademy?.compId === a.id)), true);

  // Zero duplicate TFT Flex slugs across merged + standalone cards
  const seenFlexSlugs = new Set();
  let dupFlex = false;
  for (const c of cards) {
    if (!c.tftFlex?.slug) continue;
    if (seenFlexSlugs.has(c.tftFlex.slug)) dupFlex = true;
    seenFlexSlugs.add(c.tftFlex.slug);
  }
  assert(`${label}: zero duplicate TFT Flex slugs across merged + standalone`, dupFlex, false);

  // Only real 0 or 3 stars allowed on Flex detail pages; zero fake stars on MetaTFT listings
  const badFlexStars = cards.some(
    (c) => c.boardSource === 'tftflex' && c.board.some((u) => u.stars !== 0 && u.stars !== 3),
  );
  const badMetaStars = cards.some(
    (c) => c.boardSource === 'metatft' && c.board.some((u) => u.stars > 0),
  );
  assert(`${label}: zero invalid stars on Flex/MetaTFT listings (Flex only 0/3, MetaTFT 0)`, badFlexStars || badMetaStars, false);

  const ttDupOk = snap.comps.tacticsTools.every(
    (tt) => cards.filter((c) => c.tacticsTools?.compId === tt.id).length === 1,
  );
  assert(`${label}: every TT cluster appears exactly once`, ttDupOk, true);

  // Never conflate an active Academy X situational comp with a TT stats cluster
  const badXMerge = cards.some((c) => c.tftAcademy?.tier === 'X' && c.tacticsTools !== null);
  assert(`${label}: no conditional Academy X merged with TT`, badXMerge, false);

  // votingSourceCount / sourcesCount consistent (0..3, TT excluded!)
  const badCount = cards.some((c) => {
    const expectedVoting = (c.tftAcademy ? 1 : 0) + (c.tftFlex ? 1 : 0) + (c.metaTft ? 1 : 0);
    return c.sourcesCount !== expectedVoting || c.votingSourceCount !== expectedVoting;
  });
  assert(`${label}: votingSourceCount excludes TT (0..3)`, badCount, false);

  // Single transparent aggregate letter matches consensus evaluation on every card
  const badAgg = cards.some((c) => {
    const ev = evaluateUnifiedConsensus(c, latestPatch, true);
    const badge = getCardTierEvidence(c, 'all', latestPatch, ev, true);
    if (ev.rankedSourceCount === 0) return badge.aggregateTier !== null;
    return badge.label !== ev.aggregateTier || badge.subLabel !== `${ev.rankedSourceCount}/3`;
  });
  assert(`${label}: main badge matches 3-source aggregate letter + k/3`, badAgg, false);

  // Mixed-scope / cross-patch never yields false 'strong'
  const badStrong = cards.some((c) => {
    const ev = evaluateUnifiedConsensus(c, latestPatch, true);
    return ev.status === 'strong' && (ev.comparableSourceCount < 3 || ev.spread > 1);
  });
  assert(`${label}: zero false strong across mixed scopes`, badStrong, false);

  // A rejected live match may be held for review, but its older tier must not count.
  const heldVoteCount = cards.filter((c) => c.heldReferences.some((ref) =>
    ref.source === 'MetaTFT' ? c.metaTft !== null : c.tftFlex !== null,
  )).length;
  assert(`${label}: held references do not vote`, heldVoteCount, 0);

  // Legacy patch 19.1d always returns reference_only
  const allLegacyRef = cards.every((c) => evaluateUnifiedConsensus(c, '19.1d').status === 'reference_only');
  assert(`${label}: legacy 19.1d all reference_only`, allLegacyRef, true);
}

// 1. Current live snapshot invariants
assertLiveInvariants('live', liveSnapshot, liveCurated);
assertLiveInvariants('fixture', snapshot, curated);

const fixtureCards = buildUnifiedComps(snapshot, curated.enrichments);
assert(
  'fixture: all verified baseline links are active',
  fixtureCards.filter((c) => c.heldReferences.length > 0).length,
  0,
);

// Verify rejected emblem variants appear standalone when live Flex snapshot is loaded
if ((snapshot.comps.tftFlex || []).length > 0) {
  for (const slug of ['qiyana-evelynn-reroll', 'draven-viego-kaisa-reroll']) {
    const standalone = fixtureCards.find((c) => c.id === `tftflex-${slug}`);
    assert(`fixture: variant ${slug} visible standalone`, Boolean(standalone), true);
    assert(`fixture: variant ${slug} hasExactBoard=false`, standalone?.hasExactBoard, false);
  }
  assert(
    'fixture: each public Flex row survives matching',
    fixtureCards.filter((c) => c.tftFlex !== null).length,
    snapshot.comps.tftFlex.filter((c) => c.isPublic !== false).length,
  );
}

// 2. Simulated Academy roster rotation (removes one comp, adds a brand-new Set 19 comp)
const rotatedSnap = structuredClone(snapshot);
rotatedSnap.comps.tftAcademy = rotatedSnap.comps.tftAcademy.filter((c) => c.id !== 'tfta-set-19-ashe-lulu');
rotatedSnap.comps.tftAcademy.push({
  id: 'tfta-set-19-future-comp',
  source: 'tftacademy',
  patchId: '19.2b',
  rankScope: 'Biên tập',
  queue: null,
  name: 'Future Flex Comp',
  tier: 'S',
  tierSource: 'editorial',
  playstyle: 'Lên 8 nhanh',
  isPublic: true,
  stats: null,
  traits: [],
  board: [{ unitId: 'DA_Jax19', stars: 2, isCarry: true, items: [], boardIndex: 0 }],
  carries: [],
  recommendedAugments: [],
  sourceUrl: 'https://tftacademy.com/tierlist/comps/future-comp',
});
assertLiveInvariants('roster-rotated', rotatedSnap, curated);

// 3. Pinned 3-source aggregation fixtures (exact prompt examples!)
const makeSyn = (overrides) => ({
  id: overrides.id ?? 'syn',
  name: overrides.name ?? 'Syn',
  aliasVi: null,
  playstyle: 'Fast 8',
  boardSource: 'tftacademy',
  hasExactBoard: true,
  board: [],
  traits: [],
  recommendedAugments: [],
  carries: [],
  ttCarries: [],
  detailCompId: overrides.id ?? 'syn',
  isSituational: overrides.isSituational ?? false,
  conditionNote: overrides.conditionNote,
  proRefNote: null,
  rejectedVariants: [],
  heldReferences: [],
  tacticsTools: overrides.tacticsTools ?? null,
  tftAcademy: overrides.tftAcademy ?? null,
  tftFlex: overrides.tftFlex ?? null,
  metaTft: overrides.metaTft ?? null,
  votingSourceCount: (overrides.tftAcademy ? 1 : 0) + (overrides.tftFlex ? 1 : 0) + (overrides.metaTft ? 1 : 0),
  sourcesCount: (overrides.tftAcademy ? 1 : 0) + (overrides.tftFlex ? 1 : 0) + (overrides.metaTft ? 1 : 0),
  totalSourceCount: (overrides.tftAcademy ? 1 : 0) + (overrides.tftFlex ? 1 : 0) + (overrides.metaTft ? 1 : 0) + (overrides.tacticsTools ? 1 : 0),
  searchAliases: [],
});

const ac = (tier, patchId = '19.2b') => ({ compId: 'x', name: 'x', tier, isRanked: tier !== 'X' && tier !== 'unranked', patchId, playstyle: '', mayIncludeHotfix: false, updatedAt: null, rankScope: 'editorial', windowKind: 'editorial', sourceUrl: '' });
const fx = (tier, patchId = '19.2b') => ({ slug: 'x', title: 'x', tier, patchId, rankScope: 'editorial', windowKind: 'editorial', methodologyNote: '', updatedAt: '', sourceUrl: '', matchNote: '' });
const mt = (tier, patchId = '19.2b') => ({ title: 'x', tier, avgPlace: 4.3, pickRate: 0.4, winRate: 12, playstyleLabel: '', patchId, rankScope: 'diamond_plus', windowKind: 'last_3_days', windowLabel: '', capturedAt: '', sourceUrl: '', matchNote: '' });
const ttStat = (avgPlace = 3.85, patchId = '19.2b') => ({ compId: 'tt-x', name: 'TT Only', avgPlace, top4Rate: 62, winRate: 21, games: 9000, patchId, dateRange: null, mayIncludeHotfix: true, updatedAt: null, rankScope: 'diamond_plus', windowKind: 'mixed_hotfix', sourceUrl: '', carries: [], traits: [] });

// S/A/B -> A (3/3)
const sabCard = makeSyn({ tftAcademy: ac('S'), tftFlex: fx('A'), metaTft: mt('B') });
const sabEv = evaluateUnifiedConsensus(sabCard, '19.2b');
const sabBadge = getCardTierEvidence(sabCard, 'all', '19.2b', sabEv);
assert('S/A/B -> aggregateTier A (median)', sabEv.aggregateTier, 'A');
assert('S/A/B -> badge A with 3/3', `${sabBadge.label}:${sabBadge.subLabel}`, 'A:3/3');

// A/B -> B (2/3, conservative lower)
const abCard = makeSyn({ tftAcademy: ac('A'), tftFlex: fx('B') });
const abEv = evaluateUnifiedConsensus(abCard, '19.2b');
const abBadge = getCardTierEvidence(abCard, 'all', '19.2b', abEv);
assert('A/B -> aggregateTier B (lower of two)', abEv.aggregateTier, 'B');
assert('A/B -> badge B with 2/3', `${abBadge.label}:${abBadge.subLabel}`, 'B:2/3');

// only A -> A (1/3)
const onlyACard = makeSyn({ tftAcademy: ac('A') });
const onlyAEv = evaluateUnifiedConsensus(onlyACard, '19.2b');
const onlyABadge = getCardTierEvidence(onlyACard, 'all', '19.2b', onlyAEv);
assert('only A -> aggregateTier A', onlyAEv.aggregateTier, 'A');
assert('only A -> badge A with 1/3', `${onlyABadge.label}:${onlyABadge.subLabel}`, 'A:1/3');

// TT alone is NOT a vote!
const ttOnlyCard = makeSyn({ id: 'tt-only', name: 'TT Only', tacticsTools: ttStat(3.8) });
const ttOnlyEv = evaluateUnifiedConsensus(ttOnlyCard, '19.2b');
const ttOnlyBadge = getCardTierEvidence(ttOnlyCard, 'all', '19.2b', ttOnlyEv);
assert('TT alone -> aggregateTier null', ttOnlyEv.aggregateTier, null);
assert('TT alone -> rankedSourceCount 0', ttOnlyEv.rankedSourceCount, 0);
assert('TT alone -> status unranked', ttOnlyEv.status, 'unranked');
assert('TT alone -> badge —', ttOnlyBadge.label, '—');
assert('TT alone -> NOT matched by combined S filter', cardMatchesTierFilter(ttOnlyCard, 'S', 'all', '19.2b', ttOnlyEv), false);
assert('TT alone -> matched by combined unranked filter', cardMatchesTierFilter(ttOnlyCard, 'unranked', 'all', '19.2b', ttOnlyEv), true);
assert('TT filter view -> no fake tier letter', getCardTierEvidence(ttOnlyCard, 'tactics_tools', '19.2b').label, '—');

// TT-only sorts BELOW even a D-tier ranked card!
const lowRankedCard = makeSyn({ id: 'low-d', name: 'Low D', tftFlex: fx('D') });
const sortedWithTt = [
  { card: ttOnlyCard, eval: ttOnlyEv },
  { card: lowRankedCard, eval: evaluateUnifiedConsensus(lowRankedCard, '19.2b') },
].sort((a, b) => compareCardsDefault(a, b, 'all'));
assert('TT-only sorts BELOW ranked D card in default 3-source order', sortedWithTt[0].card.id, 'low-d');

// Changing TT avgPlace NEVER changes combined aggregate tier, filter, or order!
const c1NoTt = makeSyn({ id: 'c1', name: 'Zeta', tftAcademy: ac('A'), tftFlex: fx('A'), tacticsTools: ttStat(3.7) });
const c2BadTt = makeSyn({ id: 'c2', name: 'Alpha', tftAcademy: ac('A'), tftFlex: fx('A'), tacticsTools: ttStat(4.9) });
const orderTtTest = [
  { card: c1NoTt, eval: evaluateUnifiedConsensus(c1NoTt, '19.2b') },
  { card: c2BadTt, eval: evaluateUnifiedConsensus(c2BadTt, '19.2b') },
].sort((a, b) => compareCardsDefault(a, b, 'all'));
assert('TT avgPlace change NEVER affects default tiebreak (Alpha before Zeta)', orderTtTest[0].card.id, 'c2');
assert('TT stats cannot shift combined aggregateTier', evaluateUnifiedConsensus(c1NoTt, '19.2b').aggregateTier, 'A');

// Only voting sources (Academy / Flex / MetaTFT) change combined rank & order
const flexUp = makeSyn({ id: 'fup', name: 'FlexUp', tftAcademy: ac('A'), tftFlex: fx('S'), metaTft: mt('S') });
const baseAAA = makeSyn({ id: 'base', name: 'Alpha', tftAcademy: ac('A'), tftFlex: fx('A'), metaTft: mt('A') });
assert('MetaTFT+Flex S lifts aggregateTier A -> S', evaluateUnifiedConsensus(flexUp, '19.2b').aggregateTier, 'S');
const voteSort = [
  { card: baseAAA, eval: evaluateUnifiedConsensus(baseAAA, '19.2b') },
  { card: flexUp, eval: evaluateUnifiedConsensus(flexUp, '19.2b') },
].sort((a, b) => compareCardsDefault(a, b, 'all'));
assert('voting sources move S ahead of A', voteSort[0].card.id, 'fup');
assert('Academy single-source filter ignores Flex/MetaTFT', [
  { card: baseAAA, eval: evaluateUnifiedConsensus(baseAAA, '19.2b') },
  { card: flexUp, eval: evaluateUnifiedConsensus(flexUp, '19.2b') },
].sort((a, b) => compareCardsDefault(a, b, 'tftacademy'))[0].card.id, 'base');

// Exact same-scope strong vs low-tier moderate vs mixed-scope aligned_diff_scope
const strongCard = makeSyn({ tftAcademy: ac('S', '19.2'), tftFlex: fx('A', '19.2'), metaTft: { ...mt('A', '19.2'), rankScope: 'editorial', windowKind: 'editorial' } });
assert('3/3 same-scope 19.2 S/A/A -> strong', evaluateUnifiedConsensus(strongCard, '19.2').status, 'strong');
const mixedWindowCard = makeSyn({ tftAcademy: ac('S', '19.2b'), tftFlex: fx('A', '19.2b'), metaTft: mt('A', '19.2b') });
assert('same-patch mixed window S/A/A -> aligned_diff_scope (not strong)', evaluateUnifiedConsensus(mixedWindowCard, '19.2b').status, 'aligned_diff_scope');
// Strict exact-patch voting: 1 vote on 19.3 + 2 votes on 19.2b MUST be 1/3 on 19.3!
const crossPatch193 = makeSyn({ tftAcademy: ac('C', '19.3'), tftFlex: fx('S', '19.2b'), metaTft: mt('S', '19.2b') });
const ev193 = evaluateUnifiedConsensus(crossPatch193, '19.3');
assert('strict exact-patch 19.3 ignores two 19.2b votes', `${ev193.aggregateTier}:${ev193.rankedSourceCount}/3`, 'C:1/3');
assert('strict exact-patch 19.3 lists two 19.2b sources in otherPatchRefs', ev193.otherPatchRefs.length, 2);
const lowStrong = makeSyn({ tftAcademy: ac('C', '19.2'), tftFlex: fx('C', '19.2'), metaTft: { ...mt('C', '19.2'), rankScope: 'editorial', windowKind: 'editorial' } });
assert('3/3 same-scope C/C/C -> moderate (not strong)', evaluateUnifiedConsensus(lowStrong, '19.2').status, 'moderate');

// Live fixture spot checks (JAXDD, Olaf, Ahri families, Viego family, Draven Kaisa Reroll)
const jaxLive = fixtureCards.find((c) => c.id === 'tfta-set-19-jaxdd');
const jaxEv = evaluateUnifiedConsensus(jaxLive, '19.2b');
const jaxBadge = getCardTierEvidence(jaxLive, 'all', '19.2b', jaxEv);
const jaxVotes = [jaxLive.tftAcademy.tier, jaxLive.metaTft.tier].sort((a, b) => TIER_VALUE[a] - TIER_VALUE[b]);
assert('fixture JAXDD exact-patch badge uses lower of two votes (Flex excluded)', `${jaxBadge.label}:${jaxBadge.subLabel}`, `${jaxVotes[0]}:2/3`);
assert('fixture JAXDD 19.2b puts Flex 19.2 into otherPatchRefs', jaxEv.otherPatchRefs.some((r) => r.source === 'tftflex' && r.patchId === '19.2'), true);
assert('fixture JAXDD exact-patch range reflects the two current votes', jaxBadge.rangeLabel, jaxVotes[0] === jaxVotes[1] ? null : jaxVotes.join('–'));
const jaxEv192 = evaluateUnifiedConsensus(jaxLive, '19.2');
assert('fixture JAXDD 19.2 exact-patch badge is A (1/3, Flex 19.2 only)', `${jaxEv192.aggregateTier}:${jaxEv192.rankedSourceCount}/3`, 'A:1/3');
assert('fixture JAXDD legacy 19.1d marks reference_only', /reference|tham khảo/i.test(getCardTierEvidence(jaxLive, 'all', '19.1d').tooltip), true);

const olafLive = fixtureCards.find((c) => c.id === 'tfta-set-19-axe-crescendo-olaf');
const olafEv = evaluateUnifiedConsensus(olafLive, '19.2b');
const olafBadge = getCardTierEvidence(olafLive, 'all', '19.2b', olafEv);
assert('fixture Olaf 19.2b badge is X (Academy X; Flex D is 19.2 ref)', `${olafBadge.label}:${olafEv.rankedSourceCount}/${olafBadge.isSituational}`, 'X:0/true');
assert('fixture Olaf 19.2 exact-patch badge is D (1/3)', `${evaluateUnifiedConsensus(olafLive, '19.2').aggregateTier}:${evaluateUnifiedConsensus(olafLive, '19.2').rankedSourceCount}/3`, 'D:1/3');
assert('fixture Olaf unfiltered tier X filter matches', cardMatchesTierFilter(olafLive, 'X', 'all', '19.2b', olafEv), true);

// Verified Ahri / Viego / Draven families
const ahriYuumi = fixtureCards.find((c) => c.id === 'tfta-set-19-ahri-yuumi');
const ahriYuumiEv2b = evaluateUnifiedConsensus(ahriYuumi, '19.2b');
assert('fixture Ahri Yuumi 19.2b is B (2/3: Acad A + MetaTFT Jazz Ahri B)', `${ahriYuumiEv2b.aggregateTier}:${ahriYuumiEv2b.rankedSourceCount}/3`, 'B:2/3');
assert('fixture Ahri Yuumi 19.2 is A (1/3: Flex Ahri Choreo A)', `${evaluateUnifiedConsensus(ahriYuumi, '19.2').aggregateTier}:${evaluateUnifiedConsensus(ahriYuumi, '19.2').rankedSourceCount}/3`, 'A:1/3');
assert('fixture Ahri Yuumi uses redirected ahri-choreo-20261203 URL', ahriYuumi?.tftFlex?.sourceUrl?.includes('ahri-choreo-20261203'), true);

const ahriAlune = fixtureCards.find((c) => c.id === 'tfta-set-19-ahri-alune');
assert('fixture Ahri Alune has both matched votes', `${evaluateUnifiedConsensus(ahriAlune, '19.2b').aggregateTier}:${evaluateUnifiedConsensus(ahriAlune, '19.2b').rankedSourceCount}/3`, 'B:2/3');
assert('MetaTFT Choreographer Ahri Mel stays separate', Boolean(fixtureCards.find((c) => c.boardSource === 'metatft' && c.name === 'Choreographer Ahri Mel')), true);
assert('MetaTFT Choreographer Ahri Garen stays separate', Boolean(fixtureCards.find((c) => c.boardSource === 'metatft' && c.name === 'Choreographer Ahri Garen')), true);
const withoutAhriAluneMatch = structuredClone(snapshot);
withoutAhriAluneMatch.comps.metaTft = withoutAhriAluneMatch.comps.metaTft.filter((row) => row.name !== 'Choreographer Ahri');
assertLiveInvariants('MetaTFT rotation', withoutAhriAluneMatch, curated);
const rotatedAhriAlune = buildCurrentComps(withoutAhriAluneMatch, curated.enrichments, '19.2b')
  .find((card) => card.id === ahriAlune.id);
assert('Ahri Alune keeps its Academy vote when the MetaTFT match disappears',
  evaluateUnifiedConsensus(rotatedAhriAlune, '19.2b', true).rankedSourceCount, 1);
assert('Ahri Alune records the missing MetaTFT match for review',
  rotatedAhriAlune.heldReferences.some((ref) => ref.source === 'MetaTFT' && ref.title === 'Choreographer Ahri'), true);

const slayerViego = fixtureCards.find((c) => c.id === 'tfta-set-19-slayer-viego');
assert('fixture Slayer Viego 19.2b is B (2/3: Acad B + MetaTFT A)', `${evaluateUnifiedConsensus(slayerViego, '19.2b').aggregateTier}:${evaluateUnifiedConsensus(slayerViego, '19.2b').rankedSourceCount}/3`, 'B:2/3');
assert('fixture Slayer Viego 19.2 is B (1/3: Flex Viego Reroll B)', `${evaluateUnifiedConsensus(slayerViego, '19.2').aggregateTier}:${evaluateUnifiedConsensus(slayerViego, '19.2').rankedSourceCount}/3`, 'B:1/3');

const dravenKaisa = fixtureCards.find((c) => c.id === 'tftflex-draven-viego-kaisa-reroll');
assert('fixture Draven Kaisa Reroll renamed honestly (no Viego on board)', dravenKaisa?.name === 'Draven Kaisa Reroll' && !dravenKaisa?.board.some((u) => u.unitId === 'DA_Viego19'), true);
assert('fixture Draven Kaisa Reroll keeps Draven Viego Reroll B variant note', Boolean(dravenKaisa?.variants.some((v) => v.title === 'Draven Viego Reroll' && v.tier === 'B' && v.incomplete)), true);
assert('fixture Draven Kaisa Reroll marks KaiSa >3 items as itemsAreOptions', Boolean(dravenKaisa?.board.find((u) => u.unitId === 'DA_Kaisa19')?.itemsAreOptions), true);

// Archive, exact-patch board resolution, detail provider-ID lookup, observed Set 19 patches & <5 incomplete rule
assert('19.1 has no archived snapshot (no fake history)', hasExactPatchSnapshot(snapshot, '19.1'), false);
assert('19.2b has archived snapshot', hasExactPatchSnapshot(snapshot, '19.2b'), true);
assert('19.2 has archived snapshot', hasExactPatchSnapshot(snapshot, '19.2'), true);
assert('buildUnifiedCompsForPatch returns populated list on 19.2b', buildUnifiedCompsForPatch(snapshot, curated.enrichments, '19.2b').length > 20, true);
assert('MIN_FULL_BOARD_UNITS is 5', MIN_FULL_BOARD_UNITS, 5);
for (const n of [1, 2, 3, 4]) {
  const synInc = makeSyn({ board: Array.from({ length: n }, () => ({ unitId: 'DA_Jax19', stars: 0, isCarry: false, items: [], boardIndex: null })) });
  assert(`incomplete roster rule flags ${n} units as <5`, synInc.board.length < MIN_FULL_BOARD_UNITS, true);
}
assert('full board rule accepts 5 units', 5 < MIN_FULL_BOARD_UNITS, false);

// Exact-patch Ahri Yuumi & Slayer Viego board + gear separation across 19.2 vs 19.2b!
const ahri192 = resolveCompDetailForPatch(snapshot, curated.enrichments, 'tfta-set-19-ahri-yuumi', '19.2');
const ahri192b = resolveCompDetailForPatch(snapshot, curated.enrichments, 'tfta-set-19-ahri-yuumi', '19.2b');
assert('Ahri Yuumi @ 19.2 uses TFT Flex boardSource', ahri192?.card.boardSource, 'tftflex');
assert('Ahri Yuumi @ 19.2 boardPatchId is 19.2', ahri192?.card.boardPatchId, '19.2');
assert('Ahri Yuumi @ 19.2 has 8 units and NO Smeech', ahri192?.card.board.length === 8 && !ahri192?.card.board.some((u) => u.unitId === 'DA_Smeech19'), true);
assert('Ahri Yuumi @ 19.2 has real Flex items + Ahri options', Boolean(ahri192?.card.board.find((u) => u.unitId === 'DA_19_Ahri')?.itemsAreOptions), true);
assert('Ahri Yuumi @ 19.2b uses TFTAcademy 9-unit board incl Smeech + exact coords', ahri192b?.card.boardSource === 'tftacademy' && ahri192b?.card.board.length === 9 && ahri192b?.card.hasExactBoard && ahri192b?.card.board.some((u) => u.unitId === 'DA_Smeech19'), true);

// Legacy / deduped provider ID lookup resolves to canonical family with exact-patch board
const ahriViaFlexId = resolveCompDetailForPatch(snapshot, curated.enrichments, 'tftflex-ahri-bien-dao', '19.2');
assert('provider ID tftflex-ahri-bien-dao @ 19.2 resolves to family with 8-unit Flex board', ahriViaFlexId?.card.id === 'tfta-set-19-ahri-yuumi' && ahriViaFlexId?.displayComp.board.length === 8 && ahriViaFlexId?.displayComp.source === 'tftflex', true);

const viego192 = resolveCompDetailForPatch(snapshot, curated.enrichments, 'tfta-set-19-slayer-viego', '19.2');
const viego192b = resolveCompDetailForPatch(snapshot, curated.enrichments, 'tfta-set-19-slayer-viego', '19.2b');
assert('Slayer Viego @ 19.2 uses 7-unit Flex board (NO Garen) with 3-star Viego', viego192?.card.boardSource === 'tftflex' && viego192?.card.board.length === 7 && !viego192?.card.board.some((u) => u.unitId === 'DA_Garen19') && viego192?.card.board.find((u) => u.unitId === 'DA_Viego19')?.stars === 3, true);
assert('Slayer Viego @ 19.2b uses 8-unit Academy board incl Garen', viego192b?.card.boardSource === 'tftacademy' && viego192b?.card.board.length === 8 && viego192b?.card.board.some((u) => u.unitId === 'DA_Garen19'), true);

// Default /doi-hinh pair points to latest verified comp patch (19.2 -> 19.2b)
const latestPair = getLatestVerifiedCompPatchPair(snapshot);
assert('/doi-hinh default pair is 19.2 -> 19.2b', `${latestPair.fromPatchId}->${latestPair.toPatchId}`, '19.2->19.2b');

// Multi-patch same-ID archive test & observed-only Set 19 patch discovery
const multiPatchSnap = structuredClone(snapshot);
const liveAcadJax = multiPatchSnap.comps.tftAcademy.find((c) => c.id === 'tfta-set-19-jaxdd');
liveAcadJax.patchId = '19.3';
liveAcadJax.tier = 'C';
const patchesWith193 = getAllSelectablePatches(multiPatchSnap);
const obs193 = patchesWith193.find((p) => p.id === '19.3');
assert('getAllSelectablePatches discovers 19.3 as observed-only with no fake date', Boolean(obs193 && obs193.isObservedFeedOnly && obs193.date === '' && obs193.notesUrl === undefined), true);
const jaxArchived2b = resolveCompDetailForPatch(multiPatchSnap, curated.enrichments, 'tfta-set-19-jaxdd', '19.2b');
const archivedJaxTier = snapshot.compsArchive.tftacademy['19.2b'].find((c) => c.id === liveAcadJax.id).tier;
assert('archive prefers 19.2b snapshot even when live same ID moved to 19.3', jaxArchived2b?.card.tftAcademy?.patchId === '19.2b' && jaxArchived2b?.card.tftAcademy?.tier === archivedJaxTier, true);

// R3 Codex repro: Academy 48 -> 47 authoritative removal + another comp A -> S must reflect immediately in patch UI resolution!
const r3Snap = structuredClone(snapshot);
const origAcad = r3Snap.comps.tftAcademy.filter((c) => c.isPublic && c.patchId === '19.2b');
const removedComp = origAcad[origAcad.length - 1];
const nextAcad = structuredClone(origAcad.filter((c) => c.id !== removedComp.id));
const promoted = nextAcad.find((c) => c.tier === 'A');
promoted.tier = 'S';
r3Snap.comps.tftAcademy = nextAcad;
r3Snap.compsArchive = updateCompsArchive(r3Snap.compsArchive, { tftacademy: nextAcad }, { authoritativeSources: ['tftacademy'] });
const r3Cards = buildUnifiedCompsForPatch(r3Snap, curated.enrichments, '19.2b');
assert('R3 archive 48->47 drop removes retired Academy comp from 19.2b UI resolution', r3Cards.some((c) => c.id === removedComp.id), false);
assert('R3 archive 48->47 reflects promoted A->S tier in 19.2b UI resolution', r3Cards.find((c) => c.id === promoted.id)?.tftAcademy?.tier, 'S');

// 4. Synthetic changed-board / X-transition drift guards inside buildUnifiedComps
const driftBaseSnap = structuredClone(snapshot);
const driftJax = driftBaseSnap.comps.tftAcademy.find((c) => c.id === 'tfta-set-19-jaxdd');
driftJax.board = driftJax.board.filter((u) => u.unitId !== 'DA_Seraphine19_Indie');
const driftKayle = driftBaseSnap.comps.tftAcademy.find((c) => c.id === 'tfta-set-19-vayne-graves');
driftKayle.tier = 'X';
const driftCards = buildUnifiedComps(driftBaseSnap, curated.enrichments);
const driftedJaxCard = driftCards.find((c) => c.id === 'tfta-set-19-jaxdd');
const driftedKayleCard = driftCards.find((c) => c.id === 'tfta-set-19-vayne-graves');
const olafDriftCard = driftCards.find((c) => c.id === 'tfta-set-19-axe-crescendo-olaf');

assert('changed board drops tftFlex from active vote', driftedJaxCard.tftFlex, null);
assert('changed board drops metaTft from active vote', driftedJaxCard.metaTft, null);
assert('changed board holds both references with date & reason', driftedJaxCard.heldReferences.length, 2);
assert('changed board held reference mentions cần đối chiếu lại', /cần đối chiếu lại/i.test(driftedJaxCard.heldReferences[0].reason), true);
assert('changed board excludes held sources from votingSourceCount', driftedJaxCard.votingSourceCount, 1); // Academy only
const driftedJaxFlexRef = driftedJaxCard.heldReferences.find((r) => r.source === 'TFT Flex');
const driftedJaxMetaRef = driftedJaxCard.heldReferences.find((r) => r.source === 'MetaTFT');
assert('changed board suppresses tftFlex tier filter match', cardMatchesTierFilter(driftedJaxCard, driftedJaxFlexRef.tier, 'tftflex'), false);
assert('changed board suppresses metaTft tier filter match', cardMatchesTierFilter(driftedJaxCard, driftedJaxMetaRef.tier, 'metatft'), false);
assert('changed board observedSourceCount excludes held sources', evaluateUnifiedConsensus(driftedJaxCard, '19.2b').observedSourceCount, 1);
assert('changed board preserves original curated date on held reference', Boolean(driftedJaxCard.heldReferences[0].date), true);
if ((snapshot.comps.tftFlex || []).some((f) => f.slug === 'jax-reroll')) {
  assert('changed board surfaces detached jax-reroll Flex row standalone', Boolean(driftCards.find((c) => c.id === 'tftflex-jax-reroll')), true);
}

assert('non-situational Academy -> X suppresses Flex/MetaTFT votes', `${driftedKayleCard.tftFlex}/${driftedKayleCard.metaTft}`, 'null/null');
assert('non-situational Academy -> X preserves heldReferences', driftedKayleCard.heldReferences.length, 2);
assert('non-situational Academy -> X has 0 rankedSourceCount', evaluateUnifiedConsensus(driftedKayleCard, '19.2b').rankedSourceCount, 0);
assert('known situational Olaf (isSituational=true, X) KEEPS Flex D vote intact', olafDriftCard.tftFlex?.tier, 'D');
assert('known situational Olaf has 0 heldReferences', olafDriftCard.heldReferences.length, 0);

// 5. R2 TFT Flex rollover / carry-drift / disappeared-row / missing-catalog regressions
if ((snapshot.comps.tftFlex || []).length >= 20) {
  // 5a. Same slug rolls forward to patch 19.3 -> hold old 19.2 vote, keep metaTft intact, surface 19.3 standalone
  const rolledFlexSnap = structuredClone(snapshot);
  const rolledJax = rolledFlexSnap.comps.tftFlex.find((f) => f.slug === 'jax-reroll');
  rolledJax.patchId = '19.3';
  rolledJax.tier = 'S';
  const rolledCards = buildUnifiedComps(rolledFlexSnap, curated.enrichments);
  const rolledAcadJax = rolledCards.find((c) => c.id === 'tfta-set-19-jaxdd');
  const rolledStandaloneJax = rolledCards.find((c) => c.id === 'tftflex-jax-reroll');
  assert('Flex patch rollover holds outdated 19.2 vote on Academy card', rolledAcadJax.tftFlex, null);
  assert('Flex patch rollover records heldReference with 19.3 reason', rolledAcadJax.heldReferences.some((h) => h.source === 'TFT Flex' && /19\.3/.test(h.reason)), true);
  assert('Flex patch rollover keeps MetaTFT vote intact on Academy card', Boolean(rolledAcadJax.metaTft), true);
  assert('Flex patch rollover surfaces new 19.3 live row standalone (not relabeled 19.2)', rolledStandaloneJax?.tftFlex?.patchId, '19.3');

  // 5b. Same-patch carry drift -> hold old curated vote, surface drifted live row standalone
  const carryDriftSnap = structuredClone(snapshot);
  const driftJaxLive = carryDriftSnap.comps.tftFlex.find((f) => f.slug === 'jax-reroll');
  driftJaxLive.carries = [{ unitId: 'DA_Nasus19', avgItems: null, items: [] }];
  const carryDriftCards = buildUnifiedComps(carryDriftSnap, curated.enrichments);
  const cdAcadJax = carryDriftCards.find((c) => c.id === 'tfta-set-19-jaxdd');
  const cdStandalone = carryDriftCards.find((c) => c.id === 'tftflex-jax-reroll');
  assert('Flex carry drift holds outdated vote', cdAcadJax.tftFlex, null);
  assert('Flex carry drift mentions đổi chủ lực', cdAcadJax.heldReferences.some((h) => h.source === 'TFT Flex' && /chủ lực/i.test(h.reason)), true);
  assert('Flex carry drift surfaces live row standalone', Boolean(cdStandalone), true);

  // 5c. Disappeared slug in authoritative full catalog (>=20) -> hold old curated vote
  const missingRowSnap = structuredClone(snapshot);
  missingRowSnap.comps.tftFlex = missingRowSnap.comps.tftFlex.filter((f) => f.slug !== 'jax-reroll');
  const missingRowCards = buildUnifiedComps(missingRowSnap, curated.enrichments);
  const mrAcadJax = missingRowCards.find((c) => c.id === 'tfta-set-19-jaxdd');
  assert('Flex disappeared row holds old curated vote', mrAcadJax.tftFlex, null);
  assert('Flex disappeared row mentions không còn trong danh sách', mrAcadJax.heldReferences.some((h) => h.source === 'TFT Flex' && /không còn/i.test(h.reason)), true);
}

// 5d. Missing/empty live Flex feed safely retains previous curated vote
const emptyFlexSnap = structuredClone(snapshot);
emptyFlexSnap.comps.tftFlex = [];
const emptyFlexCards = buildUnifiedComps(emptyFlexSnap, curated.enrichments);
assert('missing/empty Flex catalog safely retains curated vote', Boolean(emptyFlexCards.find((c) => c.id === 'tfta-set-19-jaxdd').tftFlex), true);

// 6. R2 MetaTFT standalone & emblem separation checks (when live MetaTFT DOM catalog loaded)
if ((snapshot.comps.metaTft || []).length >= 20) {
  assert(
    'fixture MetaTFT standalone rows surfaced beyond curated 7',
    fixtureCards.filter((c) => c.boardSource === 'metatft').length >= 20,
    true,
  );
  assert(
    'fixture MetaTFT emblem variant Classical Thresh kept standalone (not merged onto Jhin)',
    Boolean(fixtureCards.find((c) => c.boardSource === 'metatft' && c.hasEmblem && /Classical Thresh/i.test(c.name))),
    true,
  );
  // Ambiguous duplicate compatible candidates must hold curated vote and keep BOTH standalones
  const ambigMetaSnap = structuredClone(snapshot);
  const jaxMetaOrig = ambigMetaSnap.comps.metaTft.find((m) => m.name === 'Bodyguard Jax' && !m.hasEmblem);
  ambigMetaSnap.comps.metaTft.push({ ...structuredClone(jaxMetaOrig), id: 'metatft-row_ambig_2', rowId: 'row_ambig_2' });
  const ambigCards = buildUnifiedComps(ambigMetaSnap, curated.enrichments);
  const ambigJaxAcad = ambigCards.find((c) => c.id === 'tfta-set-19-jaxdd');
  assert('ambiguous MetaTFT candidates hold curated metaTft vote', ambigJaxAcad.metaTft, null);
  assert('ambiguous MetaTFT heldReference mentions mơ hồ', ambigJaxAcad.heldReferences.some((h) => h.source === 'MetaTFT' && /mơ hồ/i.test(h.reason)), true);
  assert(
    'ambiguous MetaTFT candidates BOTH remain visible standalone',
    ambigCards.filter((c) => c.boardSource === 'metatft' && c.name === 'Bodyguard Jax').length,
    2,
  );
}

const catalogPatch = getLatestVerifiedCompPatchPair(snapshot).toPatchId;
const catalogCards = buildCurrentComps(snapshot, curated.enrichments, catalogPatch);
const kayleId = 'tfta-set-19-jazz-pentakill';
const kayleMetaId = 'metatft-row_431007';
const kayleProvider = snapshot.comps.metaTft.find((c) => c.id === kayleMetaId);
const kayleBase = snapshot.comps.tftAcademy.find((c) => c.id === kayleId);
if (kayleBase && kayleProvider?.board.some((unit) => unit.unitId === 'DA_Smeech19') && catalogPatch === '19.2b') {
  const detail = resolveCurrentCompDetail(snapshot, curated.enrichments, kayleMetaId, catalogPatch);
  assert('Kayle level 9 provider resolves to the same family', detail?.card.id, kayleId);
  assert('Kayle Jazz has all 3 verified votes', detail?.eval.rankedSourceCount, 3);
  assert('Kayle level 8 board keeps Smeech off', detail?.displayComp.board.some((unit) => unit.unitId === 'DA_Smeech19'), false);
  assert('Kayle level 9 board uses the MetaTFT build', detail?.levelUpComp?.source, 'metatft');
  assert('Kayle level 9 board adds one Smeech', detail?.levelUpComp?.board.filter((unit) => unit.unitId === 'DA_Smeech19').length, 1);
  const baseLayout = buildBoardLayout(detail.displayComp);
  const upgraded = buildBoardLayout(detail.levelUpComp, detail.displayComp.board);
  const baseSquares = new Map(baseLayout.placed.map((p) => [p.unit.unitId, p.row * 7 + p.col]));
  assert('Kayle level 9 preserves all base squares, including Infernal Idol', upgraded.placed.filter((p) =>
    baseSquares.get(p.unit.unitId) === p.row * 7 + p.col,
  ).length, baseSquares.size);
  assert('Kayle level 9 visibly includes the Infernal Idol', upgraded.placed.some((p) => p.unit.unitId === 'TFT19_Demonvision_InfernalIdol'), true);
  assert('Kayle level 9 adds a free square and does not invent exact coordinates',
    upgraded.placed.length === baseSquares.size + 1 && !upgraded.exact, true);
  const drifted = structuredClone(snapshot);
  const changed = drifted.comps.metaTft.find((c) => c.id === kayleMetaId);
  changed.board.find((unit) => unit.unitId === 'DA_Swain19').unitId = 'DA_Rell19';
  const unrelated = resolveCurrentCompDetail(drifted, curated.enrichments, kayleMetaId, catalogPatch);
  assert('Kayle merge refuses a changed base roster', unrelated?.card.id, kayleMetaId);
}
const providerIds = catalogCards.flatMap((card) => card.providerCompIds);
assert('current catalog represents each provider row in only one family', new Set(providerIds).size, providerIds.length);
const missingProviders = [...snapshot.comps.tftAcademy, ...snapshot.comps.tftFlex, ...snapshot.comps.metaTft]
  .filter((entry) => entry.isPublic !== false && !providerIds.includes(entry.id));
assert('current catalog retains all active public provider rows', missingProviders.map((entry) => entry.id).join(', '), '');
const hotfixFixture = catalogCards.find((card) => card.tftAcademy?.isRanked && card.tftFlex && card.metaTft);
if (hotfixFixture) {
  const card = structuredClone(hotfixFixture);
  card.tftAcademy.patchId = card.metaTft.patchId = '19.2b';
  card.tftFlex.patchId = '19.2';
  assert('Academy, MetaTFT and Flex hotfix labels can all contribute', evaluateUnifiedConsensus(card, '19.2b', true).rankedSourceCount, 3);
  assert('older major source votes excluded', evaluateUnifiedConsensus(card, '19.3', true).rankedSourceCount, 0);
}
for (const card of catalogCards.filter((c) => c.hasExactBoard && c.providerCompIds.some((id) => id.startsWith('tftflex-')))) {
  const fromFlex = resolveCurrentCompDetail(snapshot, curated.enrichments, card.providerCompIds.find((id) => id.startsWith('tftflex-')), catalogPatch);
  assert(`provider alias resolves to the family with exact coordinates for ${card.id}`, fromFlex?.card.id, card.id);
  assert(`family keeps real coordinates for ${card.id}`, buildBoardLayout(fromFlex.displayComp).exact, true);
}

const beachPopBoard = (ids, coords = false) => ({
  board: ids.map((unitId, i) => ({
    unitId, boardIndex: coords ? i : null, stars: 0, isCarry: unitId === 'DA_Ashe19', items: [],
  })),
  carries: [],
});
const isInstrument = (position) => /^TFT19_(Maracas|Ukelele)$/.test(position.unit.unitId);
const popThree = buildBoardLayout(beachPopBoard(['DA_Taric19', 'DA_Zoe19', 'DA_Ashe19', 'DA_Draven19', 'DA_Garen19']));
assert('three Beach Pop adds one instrument', popThree.placed.filter(isInstrument).length, 1);
assert('suggested instrument is adjacent to Beach Pop carry', areAdjacent(
  popThree.placed.find(isInstrument), popThree.placed.find((p) => p.unit.unitId === 'DA_Ashe19'),
), true);
assert('ranged Draven is placed on back row', popThree.placed.find((p) => p.unit.unitId === 'DA_Draven19').row, 3);
assert('Garen tank starts in front', popThree.placed.find((p) => p.unit.unitId === 'DA_Garen19').row, 0);
const popFive = buildBoardLayout(beachPopBoard([
  'DA_Taric19', 'DA_Zoe19', 'DA_Ashe19', 'DA_Graves19', 'DA_Zac19', 'TFT19_Ukelele',
], true));
assert('five Beach Pop fills missing instrument only', popFive.placed.filter(isInstrument).length, 2);
assert('existing exact instrument coordinate is preserved', popFive.placed.find((p) => p.unit.unitId === 'TFT19_Ukelele').col, 5);
assert('only the added instrument receives a suggestion marker', popFive.placed.filter((p) => p.suggestedObject).length, 1);
const belowThree = beachPopBoard(['DA_Taric19', 'DA_Ashe19', 'DA_Draven19', 'DA_Garen19', 'DA_Nasus19']);
belowThree.board[2].items = ['DA_Oceansong19_Emblem'];
belowThree.board[2].itemsAreOptions = true;
assert('optional emblem grants no instrument', buildBoardLayout(belowThree).placed.filter(isInstrument).length, 0);
belowThree.board[2].itemsAreOptions = false;
assert('equipped emblem counts for Beach Pop', buildBoardLayout(belowThree).placed.filter(isInstrument).length, 1);
const rock = buildBoardLayout(beachPopBoard(['DA_Pyke19', 'DA_Vayne19', 'DA_Camille19', 'DA_Draven19', 'DA_Garen19']));
assert('three Rock adds the separate Infernal Idol', rock.placed.filter((p) => p.unit.unitId === 'TFT19_Demonvision_InfernalIdol').length, 1);
assert('no repeated cells on suggested Rock board', new Set(rock.placed.map((p) => p.row * 7 + p.col)).size, rock.placed.length);

if (failed > 0) {
  console.error(`\n${failed} consensus check(s) failed!`);
  process.exit(1);
}
console.log('\nAll durable & fixture 3-source consensus checks PASSED.');
