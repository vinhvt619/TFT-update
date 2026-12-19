import { readFileSync } from 'node:fs';
import { COMP_ENRICHMENTS } from '../src/data/consensusSnapshot.ts';
import {
  buildUnifiedComps,
  cardHasSource,
  cardMatchesTierFilter,
  compareCardsDefault,
  evaluateUnifiedConsensus,
  getCardTierEvidence,
} from '../src/lib/consensus.ts';

const snapshot = JSON.parse(readFileSync(new URL('../src/data/snapshot.json', import.meta.url), 'utf8'));

let failed = 0;
function assert(label, actual, expected) {
  const ok = actual === expected;
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}: ${actual} (expected ${expected})`);
}

// 1. Unified 4-source union & deduplication
const cards = buildUnifiedComps(snapshot, COMP_ENRICHMENTS);
const ids = cards.map((c) => c.id);
const uniqueIds = new Set(ids);

assert('total unified cards === 48 (47 active Academy + 1 unmatched TT)', cards.length, 48);
assert('zero duplicate canonical IDs', uniqueIds.size, cards.length);

const activeAcad = snapshot.comps.tftAcademy.filter((c) => c.isPublic === true);
assert('all 47 active Academy boards present', activeAcad.every((a) => cards.some((c) => c.tftAcademy?.compId === a.id)), true);

for (const tt of snapshot.comps.tacticsTools) {
  const matches = cards.filter((c) => c.tacticsTools?.compId === tt.id);
  assert(`TT cluster ${tt.id} appears exactly once`, matches.length, 1);
}

const ttCount = cards.filter((c) => cardHasSource(c, 'tactics_tools')).length;
const acCount = cards.filter((c) => cardHasSource(c, 'tftacademy')).length;
const fxCount = cards.filter((c) => cardHasSource(c, 'tftflex')).length;
const mtCount = cards.filter((c) => cardHasSource(c, 'metatft')).length;
const multiCount = cards.filter((c) => c.sourcesCount >= 2).length;

assert('TT source count === 5', ttCount, 5);
assert('TFTAcademy source count === 47', acCount, 47);
assert('TFT Flex source count === 9', fxCount, 9);
assert('MetaTFT source count === 7', mtCount, 7);
assert('multi-source (>= 2) count === 11', multiCount, 11);

// 2. Exact 4-source badge evidence (all matched ranked sources, NOT Academy-first)
const byId = new Map(cards.map((c) => [c.id, c]));
const jax = byId.get('tfta-set-19-jaxdd');
const vayne = byId.get('tfta-set-19-vayne-graves');
const qiyana = byId.get('tfta-set-19-samira-qiyana');
const draven = byId.get('tfta-set-19-draven-kaisa');
const kayle = byId.get('tfta-set-19-jazz-pentakill');
const aurora = byId.get('tfta-set-19-backstage-access');
const hitmaker = byId.get('tt-024054154004113ee43b43c43e441406TFTSet19');
const beast = byId.get('tfta-set-19-gu-feng');
const morde = byId.get('tfta-set-19-chordekaiser');
const jhin = byId.get('tfta-set-19-jhin-flex');
const ashe = byId.get('tfta-set-19-ashe-lulu');
const olaf = byId.get('tfta-set-19-axe-crescendo-olaf');

const jaxEv = getCardTierEvidence(jax, 'all', '19.2');
assert('Jax all-source badge label === A–S', jaxEv.label, 'A–S');
assert('Jax all-source subLabel === 4 nguồn', jaxEv.subLabel, '4 nguồn');
assert('Jax all-source isRange === true', jaxEv.isRange, true);
assert('Jax all-source lowTier === A (conservative floor)', jaxEv.lowTier, 'A');
assert('Jax TT filter badge === A', getCardTierEvidence(jax, 'tactics_tools', '19.2').label, 'A');
assert('Jax Academy filter badge === S', getCardTierEvidence(jax, 'tftacademy', '19.2').label, 'S');
assert('Jax Flex filter badge === S', getCardTierEvidence(jax, 'tftflex', '19.2').label, 'S');
assert('Jax MetaTFT filter badge === A', getCardTierEvidence(jax, 'metatft', '19.2').label, 'A');

const vayneEv = getCardTierEvidence(vayne, 'all', '19.2');
assert('Vayne all-source badge label === B–A (TT B, Ac A, Fx A, Mt A)', vayneEv.label, 'B–A');
assert('Vayne all-source subLabel === 4 nguồn', vayneEv.subLabel, '4 nguồn');
assert('Vayne all-source isRange === true', vayneEv.isRange, true);
assert('Vayne TT filter badge === B', getCardTierEvidence(vayne, 'tactics_tools', '19.2').label, 'B');
assert('Vayne Academy filter badge === A', getCardTierEvidence(vayne, 'tftacademy', '19.2').label, 'A');

assert('Qiyana all-source badge label === A–S', getCardTierEvidence(qiyana, 'all', '19.2').label, 'A–S');
assert('Draven all-source badge label === A (3 nguồn)', `${getCardTierEvidence(draven, 'all', '19.2').label}/${getCardTierEvidence(draven, 'all', '19.2').subLabel}`, 'A/3 nguồn');
assert('Kayle all-source badge label === A–S', getCardTierEvidence(kayle, 'all', '19.2').label, 'A–S');
assert('Aurora all-source badge label === A (3 nguồn)', `${getCardTierEvidence(aurora, 'all', '19.2').label}/${getCardTierEvidence(aurora, 'all', '19.2').subLabel}`, 'A/3 nguồn');
assert('Hitmaker Xayah all-source badge label === B–A', getCardTierEvidence(hitmaker, 'all', '19.2').label, 'B–A');
assert('Hitmaker Xayah remains separate from BEAST Gu Feng X', hitmaker.tftAcademy, null);
assert('BEAST Gu Feng X badge label === X', getCardTierEvidence(beast, 'all', '19.2').label, 'X');
assert('BEAST Gu Feng X isSituational === true', getCardTierEvidence(beast, 'all', '19.2').isSituational, true);
assert('Chordekaiser all-source badge label === B (2 nguồn)', `${getCardTierEvidence(morde, 'all', '19.2').label}/${getCardTierEvidence(morde, 'all', '19.2').subLabel}`, 'B/2 nguồn');
assert('Jazz Jhin all-source badge label === C–B', getCardTierEvidence(jhin, 'all', '19.2').label, 'C–B');
assert('Ashe Lulu all-source badge label === B–A', getCardTierEvidence(ashe, 'all', '19.2').label, 'B–A');

const olafEv = getCardTierEvidence(olaf, 'all', '19.2');
assert('Olaf all-source badge label === D (only ordered vote Flex D)', olafEv.label, 'D');
assert('Olaf keeps isSituational === true (Academy X)', olafEv.isSituational, true);
assert('Olaf Academy filter badge === X', getCardTierEvidence(olaf, 'tftacademy', '19.2').label, 'X');

// 3. Default ordering reflects ALL 4 sources conservatively (no TT avgPlace fallback, no Academy priority)
const ordered192 = cards
  .map((card) => ({ card, eval: evaluateUnifiedConsensus(card, '19.2') }))
  .sort((a, b) => compareCardsDefault(a, b, 'all'));
assert('default #1 is JAXDD (A–S, 4 nguồn)', ordered192[0].card.id, 'tfta-set-19-jaxdd');
assert('Qiyana (A–S, floor A) ranks above Vayne (B–A, floor B)', ordered192.findIndex((x) => x.card.id === 'tfta-set-19-samira-qiyana') < ordered192.findIndex((x) => x.card.id === 'tfta-set-19-vayne-graves'), true);
assert('Aurora (A, floor A) ranks above Vayne (B–A, floor B)', ordered192.findIndex((x) => x.card.id === 'tfta-set-19-backstage-access') < ordered192.findIndex((x) => x.card.id === 'tfta-set-19-vayne-graves'), true);
assert('Vayne (B–A, 4 nguồn) ranks above Hitmaker (B–A, 3 nguồn)', ordered192.findIndex((x) => x.card.id === 'tfta-set-19-vayne-graves') < ordered192.findIndex((x) => x.card.id === 'tt-024054154004113ee43b43c43e441406TFTSet19'), true);
assert('Chordekaiser (B, floor B) ranks above Jazz Jhin (C–B, floor C)', ordered192.findIndex((x) => x.card.id === 'tfta-set-19-chordekaiser') < ordered192.findIndex((x) => x.card.id === 'tfta-set-19-jhin-flex'), true);

// 4. Tier filter semantics ('all' = ANY source has tier; single source = exact provider tier)
assert('unfiltered tier S matches JAXDD (A–S)', cardMatchesTierFilter(jax, 'S', 'all'), true);
assert('unfiltered tier A matches JAXDD (A–S)', cardMatchesTierFilter(jax, 'A', 'all'), true);
assert('unfiltered tier B matches Vayne (B–A)', cardMatchesTierFilter(vayne, 'B', 'all'), true);
assert('unfiltered tier A matches Vayne (B–A)', cardMatchesTierFilter(vayne, 'A', 'all'), true);
assert('unfiltered tier X matches BEAST Gu Feng', cardMatchesTierFilter(beast, 'X', 'all'), true);
assert('unfiltered tier X matches Olaf (Academy X)', cardMatchesTierFilter(olaf, 'X', 'all'), true);
assert('TT filter tier S does NOT match JAXDD (TT=A)', cardMatchesTierFilter(jax, 'S', 'tactics_tools'), false);
assert('TT filter tier S matches Qiyana (TT=S)', cardMatchesTierFilter(qiyana, 'S', 'tactics_tools'), true);
assert('Academy filter tier A does NOT match JAXDD (Ac=S)', cardMatchesTierFilter(jax, 'A', 'tftacademy'), false);

// 5. Prove changing ONLY TFT Flex or MetaTFT alters badge range & default order (Academy untouched)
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
  tacticsTools: null,
  tftAcademy: { compId: 'x', name: 'Mock', tier: 'A', isRanked: true, patchId: '19.2', playstyle: '', mayIncludeHotfix: false, updatedAt: null, rankScope: 'editorial', windowKind: 'editorial', sourceUrl: '' },
  tftFlex: { slug: 'x', title: 'x', tier: 'A', patchId: '19.2', rankScope: 'editorial', windowKind: 'editorial', methodologyNote: '', updatedAt: '', sourceUrl: '', matchNote: '' },
  metaTft: { title: 'x', tier: 'A', avgPlace: 4.3, pickRate: 0.4, winRate: 12, playstyleLabel: '', patchId: '19.2b', rankScope: 'diamond_plus', windowKind: 'last_3_days', windowLabel: '', capturedAt: '', sourceUrl: '', matchNote: '' },
  sourcesCount: 3,
  searchAliases: [],
  ...overrides,
});

const alphaBase = makeSyn({ id: 'a', name: 'Alpha' }); // Ac A, Fx A, Mt A -> A
const betaBase = makeSyn({ id: 'b', name: 'Beta' }); // Ac A, Fx A, Mt A -> A
const betaWithMetaS = makeSyn({
  id: 'b',
  name: 'Beta',
  metaTft: { ...betaBase.metaTft, tier: 'S' },
});
assert('MetaTFT change alone flips Beta badge A -> A–S', getCardTierEvidence(betaWithMetaS, 'all', '19.2').label, 'A–S');
const sortMetaTest = [
  { card: alphaBase, eval: evaluateUnifiedConsensus(alphaBase, '19.2') },
  { card: betaWithMetaS, eval: evaluateUnifiedConsensus(betaWithMetaS, '19.2') },
].sort((x, y) => compareCardsDefault(x, y, 'all'));
assert('MetaTFT S alone moves Beta ahead of Alpha in default order', sortMetaTest[0].card.id, 'b');

const alphaWithFlexB = makeSyn({
  id: 'a',
  name: 'Alpha',
  tftFlex: { ...alphaBase.tftFlex, tier: 'B' },
});
assert('TFT Flex change alone flips Alpha badge A -> B–A', getCardTierEvidence(alphaWithFlexB, 'all', '19.2').label, 'B–A');
const sortFlexTest = [
  { card: alphaWithFlexB, eval: evaluateUnifiedConsensus(alphaWithFlexB, '19.2') },
  { card: betaBase, eval: evaluateUnifiedConsensus(betaBase, '19.2') },
].sort((x, y) => compareCardsDefault(x, y, 'all'));
assert('TFT Flex B alone drops Alpha below Beta in default order', sortFlexTest[0].card.id, 'b');

// Changing MetaTFT/Flex MUST NOT change ordering when filtering strictly to TFTAcademy
const academyOnlySort = [
  { card: alphaWithFlexB, eval: evaluateUnifiedConsensus(alphaWithFlexB, '19.2') },
  { card: betaWithMetaS, eval: evaluateUnifiedConsensus(betaWithMetaS, '19.2') },
].sort((x, y) => compareCardsDefault(x, y, 'tftacademy'));
assert('Academy filter sort ignores Flex/MetaTFT (Alpha stays before Beta by name)', academyOnlySort[0].card.id, 'a');

// No cross-provider avgPlace fallback when floor/ceil/counts tie
const tieMetaLow = makeSyn({ id: 't1', name: 'Zeta', metaTft: { ...alphaBase.metaTft, avgPlace: 3.9 } });
const tieMetaHigh = makeSyn({ id: 't2', name: 'Alpha', metaTft: { ...alphaBase.metaTft, avgPlace: 4.9 } });
const noAvgPlaceFallback = [
  { card: tieMetaLow, eval: evaluateUnifiedConsensus(tieMetaLow, '19.2') },
  { card: tieMetaHigh, eval: evaluateUnifiedConsensus(tieMetaHigh, '19.2') },
].sort((x, y) => compareCardsDefault(x, y, 'all'));
assert('default sort breaks ties by name, not raw avgPlace', noAvgPlaceFallback[0].card.id, 't2');

// 6. Legacy patch 19.1d -> ALL 48 reference_only & tooltip notes historical scope
const legacyEvals = cards.map((c) => evaluateUnifiedConsensus(c, '19.1d'));
assert('legacy 19.1d all 48 reference_only', legacyEvals.every((ev) => ev.status === 'reference_only'), true);
assert('legacy 19.1d tooltip marks reference only', /Chỉ tham khảo 19\.2\/19\.2b/.test(getCardTierEvidence(jax, 'all', '19.1d').tooltip), true);

// 7. Synthetic strong & weak & X guards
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

if (failed > 0) {
  console.error(`\n${failed} unified 4-source check(s) failed!`);
  process.exit(1);
}
console.log('\nAll unified 4-source range/order checks PASSED.');
