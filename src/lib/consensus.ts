import type {
  AcademyTier,
  CompEnrichment,
  MetaTftSourceEntry,
  RankScopeKind,
  RejectedVariant,
  SourceTier,
  TftFlexSourceEntry,
  WindowKind,
} from '../data/consensusSnapshot';
import type { CompBoardUnit, CompCarry, CompTraitRef, TftSnapshot } from '../data/types';

export type CompSourceKey = 'tactics_tools' | 'tftacademy' | 'tftflex' | 'metatft';

export type ConsensusStatus =
  | 'strong'
  | 'moderate'
  | 'aligned_diff_scope'
  | 'disagreement'
  | 'situational'
  | 'single_source'
  | 'reference_only';

export const TIER_VALUE: Record<SourceTier, number> = {
  S: 4,
  A: 3,
  B: 2,
  C: 1,
  D: 0,
};

export const STATUS_LABELS: Record<ConsensusStatus, string> = {
  strong: 'Đồng thuận mạnh',
  moderate: 'Đồng thuận khá',
  aligned_diff_scope: 'Cùng hướng, khác phạm vi',
  disagreement: 'Khác biệt rõ',
  situational: 'Tình huống',
  single_source: '1 nguồn',
  reference_only: 'Tham khảo 19.2/19.2b',
};

export const STATUS_ORDER: Record<ConsensusStatus, number> = {
  strong: 0,
  aligned_diff_scope: 1,
  moderate: 2,
  disagreement: 3,
  situational: 4,
  single_source: 5,
  reference_only: 6,
};

export interface TacticsToolsEvidence {
  compId: string;
  name: string;
  tier: SourceTier;
  avgPlace: number;
  top4Rate: number;
  winRate: number;
  games: number;
  patchId: string;
  dateRange: [string, string] | null;
  mayIncludeHotfix: boolean;
  updatedAt: string | null;
  rankScope: RankScopeKind;
  windowKind: WindowKind;
  sourceUrl: string;
  carries: CompCarry[];
  traits: CompTraitRef[];
}

export interface TftAcademyEvidence {
  compId: string;
  name: string;
  tier: AcademyTier;
  isRanked: boolean; // false for 'X' or 'unranked'
  patchId: string;
  playstyle: string;
  mayIncludeHotfix: boolean;
  updatedAt: string | null;
  rankScope: RankScopeKind;
  windowKind: WindowKind;
  sourceUrl: string;
}

export interface HeldSourceReference {
  source: 'TFT Flex' | 'MetaTFT';
  title: string;
  tier: SourceTier;
  patchId: string;
  date: string;
  sourceUrl: string;
  reason: string;
}

export interface UnifiedComp {
  id: string; // Canonical comp ID (active Academy comp.id when present, else unmatched TT comp.id)
  name: string;
  aliasVi: string | null;
  playstyle: string;
  boardSource: 'tftacademy' | 'tactics_tools';
  hasExactBoard: boolean;
  board: CompBoardUnit[];
  traits: CompTraitRef[];
  recommendedAugments: string[];
  carries: CompCarry[]; // Canonical carries (Academy if available, else TT)
  ttCarries: CompCarry[]; // Statistical item breakdown from TT when joined
  detailCompId: string;
  isSituational: boolean;
  conditionNote?: string;
  proRefNote?: string | null;
  rejectedVariants: RejectedVariant[];
  heldReferences: HeldSourceReference[]; // Suspect curated sources held out of votes/range/sort due to board/condition drift
  tacticsTools: TacticsToolsEvidence | null;
  tftAcademy: TftAcademyEvidence | null;
  tftFlex: TftFlexSourceEntry | null;
  metaTft: MetaTftSourceEntry | null;
  sourcesCount: number; // Total active compatible matched sources (0..4)
  searchAliases: string[];
}

export interface ConsensusEvaluation {
  status: ConsensusStatus;
  observedSourceCount: number; // All matched sources, INCLUDING non-ranked 'X'/'unranked' (0..4)
  rankedSourceCount: number; // Only ordered S/A/B/C/D votes (0..4)
  comparableSourceCount: number; // Largest homogeneous same-patch/scope clean group on targetPatchId
  spread: number;
  highestTier: SourceTier | null;
  lowestTier: SourceTier | null;
  medianValue: number;
  hasSituationalAcademy: boolean;
  reason: string;
}

function toOrderedTier(raw: string | null | undefined): SourceTier | null {
  if (raw === 'S' || raw === 'A' || raw === 'B' || raw === 'C' || raw === 'D') {
    return raw;
  }
  return null;
}

function buildTtEvidence(tt: TftSnapshot['comps']['tacticsTools'][number], snapshot: TftSnapshot): TacticsToolsEvidence | null {
  if (!tt.stats) return null;
  const tier = toOrderedTier(tt.tier) ?? 'C';
  return {
    compId: tt.id,
    name: tt.name.trim(),
    tier,
    avgPlace: tt.stats.place,
    top4Rate: tt.stats.top4Rate,
    winRate: tt.stats.winRate,
    games: tt.stats.count,
    patchId: tt.patchId,
    dateRange: tt.dateRange ?? null,
    mayIncludeHotfix: Boolean(tt.mayIncludeHotfix),
    updatedAt: tt.updatedAt ?? snapshot.statsByPatch['19.2']?.lastUpdated ?? null,
    rankScope: 'diamond_plus',
    windowKind: tt.mayIncludeHotfix ? 'mixed_hotfix' : 'exact_patch',
    sourceUrl: tt.sourceUrl,
    carries: tt.carries ?? [],
    traits: tt.traits ?? [],
  };
}

function buildAcademyEvidence(ac: TftSnapshot['comps']['tftAcademy'][number]): TftAcademyEvidence {
  const ordered = toOrderedTier(ac.tier);
  const tier: AcademyTier = ordered ?? (ac.tier === 'X' ? 'X' : 'unranked');
  return {
    compId: ac.id,
    name: ac.name.trim(),
    tier,
    isRanked: ordered !== null,
    patchId: ac.patchId,
    playstyle: ac.playstyle,
    mayIncludeHotfix: Boolean(ac.mayIncludeHotfix),
    updatedAt: ac.updatedAt ?? null,
    rankScope: 'editorial',
    windowKind: 'editorial',
    sourceUrl: ac.sourceUrl,
  };
}

function checkEnrichmentCompatibility(
  enrich: CompEnrichment | null,
  board: CompBoardUnit[],
  academyTier: AcademyTier | null,
): { compatible: boolean; reason: string | null } {
  if (!enrich) return { compatible: true, reason: null };
  if (Array.isArray(enrich.expectedCoreUnits) && enrich.expectedCoreUnits.length > 0) {
    const unitSet = new Set(board.map((u) => u.unitId));
    const missing = enrich.expectedCoreUnits.filter((uid) => !unitSet.has(uid));
    if (missing.length > 0) {
      return {
        compatible: false,
        reason: `Cần đối chiếu lại — đội hình mất tướng cốt lõi: ${missing.join(', ')}.`,
      };
    }
  }
  if (academyTier === 'X' && !enrich.isSituational) {
    return {
      compatible: false,
      reason: 'Cần đối chiếu lại — TFTAcademy chuyển sang hạng X (tình huống / điều kiện riêng).',
    };
  }
  return { compatible: true, reason: null };
}

function buildHeldReferences(enrich: CompEnrichment | null, reason: string): HeldSourceReference[] {
  if (!enrich) return [];
  const held: HeldSourceReference[] = [];
  if (enrich.tftFlex) {
    held.push({
      source: 'TFT Flex',
      title: enrich.tftFlex.title,
      tier: enrich.tftFlex.tier,
      patchId: enrich.tftFlex.patchId,
      date: enrich.tftFlex.updatedAt,
      sourceUrl: enrich.tftFlex.sourceUrl,
      reason,
    });
  }
  if (enrich.metaTft) {
    held.push({
      source: 'MetaTFT',
      title: enrich.metaTft.title,
      tier: enrich.metaTft.tier,
      patchId: enrich.metaTft.patchId,
      date: enrich.metaTft.capturedAt,
      sourceUrl: enrich.metaTft.sourceUrl,
      reason,
    });
  }
  return held;
}

/**
 * Merge all 4 approved sources into ONE deduplicated list of playable comp cards:
 * - All active public TFTAcademy comps
 * - Exact equivalent Tactics.Tools stats clusters joined via verified tt.equivalentCompId
 * - Unmatched Tactics.Tools clusters kept standalone
 * - Curated TFT Flex and MetaTFT matches attached strictly by canonicalId ONLY when
 *   compatible with expectedCoreUnits and situational status; suspect drifted sources are
 *   preserved in heldReferences ('cần đối chiếu lại') and excluded from active votes/counts/sort.
 */
export function buildUnifiedComps(snapshot: TftSnapshot, enrichments: CompEnrichment[]): UnifiedComp[] {
  const enrichById = new Map(enrichments.map((e) => [e.canonicalId, e]));
  const activeAcademy = snapshot.comps.tftAcademy.filter((c) => c.isPublic === true);
  const activeAcademyIds = new Set(activeAcademy.map((c) => c.id));

  // Map verified Tactics.Tools clusters strictly by equivalentCompId -> active Academy comp.id
  const ttByAcademyId = new Map<string, TacticsToolsEvidence>();
  const unmatchedTt: TftSnapshot['comps']['tacticsTools'] = [];

  for (const tt of snapshot.comps.tacticsTools) {
    if (tt.equivalentCompId && activeAcademyIds.has(tt.equivalentCompId) && !ttByAcademyId.has(tt.equivalentCompId)) {
      const ev = buildTtEvidence(tt, snapshot);
      if (ev) {
        ttByAcademyId.set(tt.equivalentCompId, ev);
        continue;
      }
    }
    unmatchedTt.push(tt);
  }

  const out: UnifiedComp[] = [];

  for (const ac of activeAcademy) {
    const tt = ttByAcademyId.get(ac.id) ?? null;
    const enrich = enrichById.get(ac.id) ?? null;
    const academyEv = buildAcademyEvidence(ac);
    const compat = checkEnrichmentCompatibility(enrich, ac.board, academyEv.tier);
    const flex = compat.compatible ? (enrich?.tftFlex ?? null) : null;
    const meta = compat.compatible ? (enrich?.metaTft ?? null) : null;
    const heldReferences = compat.compatible ? [] : buildHeldReferences(enrich, compat.reason!);

    // Preserve TT traits on merged cards when Academy snapshot lacks traits so Riot trait changes never vanish
    const traits = ac.traits.length > 0 ? ac.traits : (tt?.traits ?? []);
    const sourcesCount =
      1 + (tt ? 1 : 0) + (flex ? 1 : 0) + (meta ? 1 : 0);

    const aliases = [
      enrich?.nameVi,
      tt?.name,
      flex?.title,
      meta?.title,
    ].filter((x): x is string => Boolean(x && x.trim()));

    out.push({
      id: ac.id,
      name: academyEv.name,
      aliasVi: enrich?.nameVi && enrich.nameVi !== academyEv.name ? enrich.nameVi : null,
      playstyle: ac.playstyle,
      boardSource: 'tftacademy',
      hasExactBoard: ac.board.every((u) => typeof u.boardIndex === 'number'),
      board: ac.board,
      traits,
      recommendedAugments: ac.recommendedAugments ?? [],
      carries: ac.carries ?? [],
      ttCarries: tt?.carries ?? [],
      detailCompId: ac.id,
      isSituational: Boolean(enrich?.isSituational),
      conditionNote: enrich?.conditionNote,
      proRefNote: enrich?.proRefNote ?? null,
      rejectedVariants: enrich?.rejectedVariants ?? [],
      heldReferences,
      tacticsTools: tt,
      tftAcademy: academyEv,
      tftFlex: flex,
      metaTft: meta,
      sourcesCount,
      searchAliases: aliases,
    });
  }

  for (const tt of unmatchedTt) {
    const ttEv = buildTtEvidence(tt, snapshot);
    if (!ttEv) continue;
    const enrich = enrichById.get(tt.id) ?? null;
    const compat = checkEnrichmentCompatibility(enrich, tt.board, null);
    const flex = compat.compatible ? (enrich?.tftFlex ?? null) : null;
    const meta = compat.compatible ? (enrich?.metaTft ?? null) : null;
    const heldReferences = compat.compatible ? [] : buildHeldReferences(enrich, compat.reason!);
    const sourcesCount = 1 + (flex ? 1 : 0) + (meta ? 1 : 0);

    const aliases = [
      enrich?.nameVi,
      flex?.title,
      meta?.title,
    ].filter((x): x is string => Boolean(x && x.trim()));

    out.push({
      id: tt.id,
      name: ttEv.name,
      aliasVi: enrich?.nameVi && enrich.nameVi !== ttEv.name ? enrich.nameVi : null,
      playstyle: tt.playstyle,
      boardSource: 'tactics_tools',
      hasExactBoard: tt.board.every((u) => typeof u.boardIndex === 'number'),
      board: tt.board,
      traits: tt.traits ?? [],
      recommendedAugments: tt.recommendedAugments ?? [],
      carries: tt.carries ?? [],
      ttCarries: tt.carries ?? [],
      detailCompId: tt.id,
      isSituational: Boolean(enrich?.isSituational),
      conditionNote: enrich?.conditionNote,
      proRefNote: enrich?.proRefNote ?? null,
      rejectedVariants: enrich?.rejectedVariants ?? [],
      heldReferences,
      tacticsTools: ttEv,
      tftAcademy: null,
      tftFlex: flex,
      metaTft: meta,
      sourcesCount,
      searchAliases: aliases,
    });
  }

  return out;
}

export function cardHasSource(card: UnifiedComp, source: CompSourceKey): boolean {
  switch (source) {
    case 'tactics_tools':
      return card.tacticsTools !== null;
    case 'tftacademy':
      return card.tftAcademy !== null;
    case 'tftflex':
      return card.tftFlex !== null;
    case 'metatft':
      return card.metaTft !== null;
  }
}

export interface CardTierEvidence {
  label: string; // e.g. 'A–S', 'A', 'X', '—'
  subLabel: string | null; // e.g. '4 nguồn', '3 nguồn' when multi-source ranked
  lowTier: AcademyTier; // Lowest ordered tier (floor) or 'X' / 'unranked'
  highTier: AcademyTier; // Highest ordered tier (ceil) or 'X' / 'unranked'
  isRange: boolean; // true when rankedSourceCount >= 2 and low !== high
  isSituational: boolean;
  rankedCount: number;
  observedCount: number;
  sourceLabel: string;
  tooltip: string;
}

function getSingleRankedSourceName(card: UnifiedComp): string {
  if (card.tacticsTools) return `Tactics.Tools (${card.tacticsTools.patchId})`;
  if (card.tftAcademy && card.tftAcademy.isRanked) return `TFTAcademy (${card.tftAcademy.patchId})`;
  if (card.tftFlex) return `TFT Flex (${card.tftFlex.patchId})`;
  if (card.metaTft) return `MetaTFT (${card.metaTft.patchId})`;
  return '1 nguồn';
}

function orderedTierValue(tier: AcademyTier): number {
  if (tier === 'X' || tier === 'unranked') return -1;
  return TIER_VALUE[tier];
}

/**
 * Shared badge & filter helper reusing evaluateUnifiedConsensus():
 * - Single provider filter -> exact tier of that provider only.
 * - 'all' / 'multi' -> conservative ordered range across ALL matched ranked votes (X/unranked excluded from S–D).
 * - Never prioritizes TFTAcademy or Tactics.Tools over other matched sources.
 */
export function getCardTierEvidence(
  card: UnifiedComp,
  sourceFilter: 'all' | 'multi' | CompSourceKey = 'all',
  targetPatchId = '19.2',
  precomputedEval?: ConsensusEvaluation,
): CardTierEvidence {
  if (sourceFilter === 'tactics_tools' && card.tacticsTools) {
    const t = card.tacticsTools.tier;
    return {
      label: t,
      subLabel: null,
      lowTier: t,
      highTier: t,
      isRange: false,
      isSituational: false,
      rankedCount: 1,
      observedCount: 1,
      sourceLabel: 'Tactics.Tools (16250)',
      tooltip: `Hạng số liệu Tactics.Tools (${card.tacticsTools.patchId} · mã 16250): ${t}`,
    };
  }
  if (sourceFilter === 'tftacademy' && card.tftAcademy) {
    const t = card.tftAcademy.tier;
    const isSit = t === 'X';
    return {
      label: t === 'unranked' ? '—' : t,
      subLabel: null,
      lowTier: t,
      highTier: t,
      isRange: false,
      isSituational: isSit,
      rankedCount: card.tftAcademy.isRanked ? 1 : 0,
      observedCount: 1,
      sourceLabel: `TFTAcademy (${card.tftAcademy.patchId})`,
      tooltip: isSit
        ? `TFTAcademy (${card.tftAcademy.patchId}): X — Tình huống / Điều kiện riêng`
        : `Hạng biên tập TFTAcademy (${card.tftAcademy.patchId}): ${t === 'unranked' ? 'Chưa xếp hạng' : t}`,
    };
  }
  if (sourceFilter === 'tftflex' && card.tftFlex) {
    const t = card.tftFlex.tier;
    return {
      label: t,
      subLabel: null,
      lowTier: t,
      highTier: t,
      isRange: false,
      isSituational: false,
      rankedCount: 1,
      observedCount: 1,
      sourceLabel: `TFT Flex (${card.tftFlex.patchId})`,
      tooltip: `Hạng biên tập TFT Flex (${card.tftFlex.patchId}): ${t}`,
    };
  }
  if (sourceFilter === 'metatft' && card.metaTft) {
    const t = card.metaTft.tier;
    return {
      label: t,
      subLabel: null,
      lowTier: t,
      highTier: t,
      isRange: false,
      isSituational: false,
      rankedCount: 1,
      observedCount: 1,
      sourceLabel: `MetaTFT (${card.metaTft.patchId})`,
      tooltip: `Hạng số liệu MetaTFT (${card.metaTft.patchId} · KC+ 3 ngày): ${t}`,
    };
  }

  // Combined view ('all' / 'multi'): strictly derive from ALL matched ranked evidence via evaluateUnifiedConsensus
  const ev = precomputedEval ?? evaluateUnifiedConsensus(card, targetPatchId);
  const isLegacyRef = ev.status === 'reference_only';
  const refSuffix = isLegacyRef ? ` · Chỉ tham khảo 19.2/19.2b (không phải hạng của ${targetPatchId})` : '';
  const sitFlag = Boolean(card.isSituational || ev.hasSituationalAcademy);
  const xSuffix = ev.hasSituationalAcademy ? ' · TFTAcademy xếp X (tình huống, không tính phiếu)' : '';

  if (ev.rankedSourceCount === 0 || !ev.lowestTier || !ev.highestTier) {
    const hasX = card.tftAcademy?.tier === 'X';
    return {
      label: hasX ? 'X' : '—',
      subLabel: null,
      lowTier: hasX ? 'X' : 'unranked',
      highTier: hasX ? 'X' : 'unranked',
      isRange: false,
      isSituational: hasX || Boolean(card.isSituational),
      rankedCount: 0,
      observedCount: ev.observedSourceCount,
      sourceLabel: hasX ? 'TFTAcademy (19.2 · Tình huống)' : 'Chưa xếp hạng',
      tooltip: hasX
        ? `TFTAcademy xếp X (tình huống / điều kiện riêng) — không quy đổi sang thang S–D${refSuffix}`
        : `Chưa có hạng xếp hạng${refSuffix}`,
    };
  }

  if (ev.rankedSourceCount === 1) {
    const singleTier = ev.lowestTier;
    const singleName = getSingleRankedSourceName(card);
    return {
      label: singleTier,
      subLabel: null,
      lowTier: singleTier,
      highTier: singleTier,
      isRange: false,
      isSituational: sitFlag,
      rankedCount: 1,
      observedCount: ev.observedSourceCount,
      sourceLabel: singleName,
      tooltip: `1 nguồn xếp hạng (${singleName}): ${singleTier}${xSuffix}${refSuffix}`,
    };
  }

  const isRange = ev.lowestTier !== ev.highestTier;
  const label = isRange ? `${ev.lowestTier}–${ev.highestTier}` : ev.lowestTier;
  const sourceWord = `${ev.rankedSourceCount} nguồn`;
  const tooltip = isRange
    ? `Khoảng hạng tham khảo từ ${ev.rankedSourceCount} nguồn xếp hạng: ${label} (khác bản vá / phương pháp)${xSuffix}${refSuffix}`
    : `${ev.rankedSourceCount} nguồn xếp hạng cùng mức ${ev.lowestTier} (tham khảo)${xSuffix}${refSuffix}`;

  return {
    label,
    subLabel: sourceWord,
    lowTier: ev.lowestTier,
    highTier: ev.highestTier,
    isRange,
    isSituational: sitFlag,
    rankedCount: ev.rankedSourceCount,
    observedCount: ev.observedSourceCount,
    sourceLabel: `Khoảng hạng từ ${sourceWord}`,
    tooltip,
  };
}

/**
 * Checks whether a card matches the tier filter:
 * - Specific source selected -> exact tier of that provider.
 * - 'all' / 'multi' -> true if ANY matched ranked source votes that tier (or Academy X for 'X').
 */
export function cardMatchesTierFilter(
  card: UnifiedComp,
  tierFilter: 'all' | AcademyTier,
  sourceFilter: 'all' | 'multi' | CompSourceKey,
): boolean {
  if (tierFilter === 'all') return true;
  if (sourceFilter === 'tactics_tools') return card.tacticsTools?.tier === tierFilter;
  if (sourceFilter === 'tftacademy') return card.tftAcademy?.tier === tierFilter;
  if (sourceFilter === 'tftflex') return card.tftFlex?.tier === tierFilter;
  if (sourceFilter === 'metatft') return card.metaTft?.tier === tierFilter;

  if (tierFilter === 'X') {
    return card.tftAcademy?.tier === 'X';
  }
  if (tierFilter === 'unranked') {
    return (
      !card.tacticsTools &&
      (!card.tftAcademy || card.tftAcademy.tier === 'unranked') &&
      !card.tftFlex &&
      !card.metaTft
    );
  }
  return Boolean(
    card.tacticsTools?.tier === tierFilter ||
      card.tftAcademy?.tier === tierFilter ||
      card.tftFlex?.tier === tierFilter ||
      card.metaTft?.tier === tierFilter,
  );
}

/**
 * Conservative, deterministic default comparator (NO Academy/TT preference, NO cross-provider avgPlace fallback):
 * - Single source selected -> THAT provider's tier desc -> name asc.
 * - 'all' / 'multi' -> multi-source ranked (>=2) first -> lowest reported tier desc -> highest tier desc
 *   -> rankedSourceCount desc -> observedSourceCount desc -> name asc.
 */
export function compareCardsDefault(
  a: { card: UnifiedComp; eval: ConsensusEvaluation },
  b: { card: UnifiedComp; eval: ConsensusEvaluation },
  sourceFilter: 'all' | 'multi' | CompSourceKey,
): number {
  if (sourceFilter !== 'all' && sourceFilter !== 'multi') {
    const at = getCardTierEvidence(a.card, sourceFilter).lowTier;
    const bt = getCardTierEvidence(b.card, sourceFilter).lowTier;
    const diff = orderedTierValue(bt) - orderedTierValue(at);
    if (diff !== 0) return diff;
    return a.card.name.localeCompare(b.card.name, 'vi');
  }

  const aMulti = a.eval.rankedSourceCount >= 2 ? 1 : 0;
  const bMulti = b.eval.rankedSourceCount >= 2 ? 1 : 0;
  if (bMulti !== aMulti) return bMulti - aMulti;

  const aLow = a.eval.lowestTier ? TIER_VALUE[a.eval.lowestTier] : -1;
  const bLow = b.eval.lowestTier ? TIER_VALUE[b.eval.lowestTier] : -1;
  if (bLow !== aLow) return bLow - aLow;

  const aHigh = a.eval.highestTier ? TIER_VALUE[a.eval.highestTier] : -1;
  const bHigh = b.eval.highestTier ? TIER_VALUE[b.eval.highestTier] : -1;
  if (bHigh !== aHigh) return bHigh - aHigh;

  if (b.eval.rankedSourceCount !== a.eval.rankedSourceCount) {
    return b.eval.rankedSourceCount - a.eval.rankedSourceCount;
  }

  if (b.eval.observedSourceCount !== a.eval.observedSourceCount) {
    return b.eval.observedSourceCount - a.eval.observedSourceCount;
  }

  return a.card.name.localeCompare(b.card.name, 'vi');
}

interface SourceVote {
  source: CompSourceKey;
  tier: SourceTier;
  patchId: string;
  rankScope: RankScopeKind;
  windowKind: WindowKind;
}

function isCleanWindowForScope(vote: SourceVote): boolean {
  if (vote.rankScope === 'diamond_plus') {
    return vote.windowKind === 'exact_patch';
  }
  if (vote.rankScope === 'editorial') {
    return vote.windowKind === 'editorial';
  }
  return false;
}

function largestSameScopeGroup(votes: SourceVote[], targetPatchId: string): SourceVote[] {
  const groups = new Map<string, SourceVote[]>();
  for (const v of votes) {
    if (v.patchId !== targetPatchId) continue;
    if (!isCleanWindowForScope(v)) continue;
    const key = `${v.patchId}|${v.rankScope}|${v.windowKind}`;
    const arr = groups.get(key) ?? [];
    arr.push(v);
    groups.set(key, arr);
  }
  let best: SourceVote[] = [];
  for (const arr of groups.values()) {
    if (arr.length > best.length) best = arr;
  }
  return best;
}

function scopeGroupLabel(group: SourceVote[]): string {
  if (group.length === 0) return 'cùng phạm vi';
  return group[0].rankScope === 'diamond_plus' ? 'Kim Cương+' : 'biên tập';
}

function tierRangeText(low: SourceTier | null, high: SourceTier | null): string {
  if (!low || !high) return '—';
  return low === high ? low : `${low}–${high}`;
}

/**
 * Scope-aware 4-source consensus evaluator (Tactics.Tools · TFTAcademy · TFT Flex · MetaTFT):
 * - TFTAcademy 'X' / 'unranked' count as observed evidence, NEVER as ranked votes.
 * - 'strong' requires >= 3 ranked votes all matching targetPatchId, identical rankScope,
 *   clean compatible window, spread <= 1, and lowest tier >= B.
 *   Cross-patch (19.2 vs 19.2b), mixed_hotfix (TT 16250), or editorial+statistical never yields 'strong'.
 * - Same-patch homogeneous 2/2 editorial agreement (e.g. Academy + Flex on 19.2) yields 'moderate'.
 * - Cross-patch/method ranked agreement (spread <= 1, min >= B) yields 'aligned_diff_scope'.
 * - Legacy target patches (outside 19.2 / 19.2b) return 'reference_only' with 0 comparable.
 */
export function evaluateUnifiedConsensus(card: UnifiedComp, targetPatchId: string): ConsensusEvaluation {
  let observedSourceCount = 0;
  const votes: SourceVote[] = [];

  const hasSituationalAcademy = Boolean(card.tftAcademy && !card.tftAcademy.isRanked);

  if (card.tacticsTools) {
    observedSourceCount++;
    votes.push({
      source: 'tactics_tools',
      tier: card.tacticsTools.tier,
      patchId: card.tacticsTools.patchId,
      rankScope: card.tacticsTools.rankScope,
      windowKind: card.tacticsTools.windowKind,
    });
  }
  if (card.tftAcademy) {
    observedSourceCount++;
    const ordered = toOrderedTier(card.tftAcademy.tier);
    if (card.tftAcademy.isRanked && ordered) {
      votes.push({
        source: 'tftacademy',
        tier: ordered,
        patchId: card.tftAcademy.patchId,
        rankScope: card.tftAcademy.rankScope,
        windowKind: card.tftAcademy.windowKind,
      });
    }
  }
  if (card.tftFlex) {
    observedSourceCount++;
    votes.push({
      source: 'tftflex',
      tier: card.tftFlex.tier,
      patchId: card.tftFlex.patchId,
      rankScope: card.tftFlex.rankScope,
      windowKind: card.tftFlex.windowKind,
    });
  }
  if (card.metaTft) {
    observedSourceCount++;
    votes.push({
      source: 'metatft',
      tier: card.metaTft.tier,
      patchId: card.metaTft.patchId,
      rankScope: card.metaTft.rankScope,
      windowKind: card.metaTft.windowKind,
    });
  }

  const rankedSourceCount = votes.length;
  const bestGroup = largestSameScopeGroup(votes, targetPatchId);
  const comparableSourceCount = bestGroup.length;

  const vals = votes.map((v) => TIER_VALUE[v.tier]).sort((a, b) => a - b);
  const minVal = vals.length > 0 ? vals[0] : -1;
  const maxVal = vals.length > 0 ? vals[vals.length - 1] : -1;
  const spread = vals.length >= 2 ? maxVal - minVal : 0;

  const valToTier = (v: number): SourceTier | null => {
    const found = (Object.entries(TIER_VALUE) as Array<[SourceTier, number]>).find(([, n]) => n === v);
    return found ? found[0] : null;
  };

  const highestTier = maxVal >= 0 ? valToTier(maxVal) : null;
  const lowestTier = minVal >= 0 ? valToTier(minVal) : null;
  const medianValue =
    vals.length === 0
      ? -1
      : vals.length % 2 === 1
        ? vals[Math.floor(vals.length / 2)]
        : (vals[vals.length / 2 - 1] + vals[vals.length / 2]) / 2;

  const academyNote =
    hasSituationalAcademy && card.tftAcademy
      ? `TFTAcademy xếp ${card.tftAcademy.tier === 'X' ? 'X (tình huống)' : 'chưa xếp hạng'} — không tính phiếu hạng. `
      : '';

  if (targetPatchId !== '19.2' && targetPatchId !== '19.2b') {
    return {
      status: 'reference_only',
      observedSourceCount,
      rankedSourceCount,
      comparableSourceCount: 0,
      spread,
      highestTier,
      lowestTier,
      medianValue,
      hasSituationalAcademy,
      reason: `Chỉ tham khảo cụm 19.2/19.2b — không phải xếp hạng của bản ${targetPatchId}.`,
    };
  }

  if (card.isSituational || (hasSituationalAcademy && rankedSourceCount <= 1)) {
    return {
      status: 'situational',
      observedSourceCount,
      rankedSourceCount,
      comparableSourceCount,
      spread,
      highestTier,
      lowestTier,
      medianValue,
      hasSituationalAcademy,
      reason: card.conditionNote || 'Hạng X (Tình huống / điều kiện riêng) — không tính phiếu hạng.',
    };
  }

  if (rankedSourceCount <= 1) {
    return {
      status: 'single_source',
      observedSourceCount,
      rankedSourceCount,
      comparableSourceCount,
      spread,
      highestTier,
      lowestTier,
      medianValue,
      hasSituationalAcademy,
      reason: `${academyNote}Chỉ ghi nhận 1 nguồn (${observedSourceCount}/4) — thiếu nguồn không đồng nghĩa đội hình yếu.`,
    };
  }

  if (comparableSourceCount >= 3 && comparableSourceCount === rankedSourceCount && spread <= 1 && minVal >= TIER_VALUE.B) {
    return {
      status: 'strong',
      observedSourceCount,
      rankedSourceCount,
      comparableSourceCount,
      spread,
      highestTier,
      lowestTier,
      medianValue,
      hasSituationalAcademy,
      reason: `Đủ ${comparableSourceCount}/${rankedSourceCount} nguồn ${scopeGroupLabel(bestGroup)} cùng bản ${targetPatchId} (${tierRangeText(lowestTier, highestTier)}).`,
    };
  }

  if (spread >= 2) {
    return {
      status: 'disagreement',
      observedSourceCount,
      rankedSourceCount,
      comparableSourceCount,
      spread,
      highestTier,
      lowestTier,
      medianValue,
      hasSituationalAcademy,
      reason: `${academyNote}Chênh lệch ${spread} bậc (${highestTier} vs ${lowestTier}) giữa ${rankedSourceCount} phiếu xếp hạng.`,
    };
  }

  if (comparableSourceCount >= 3 && comparableSourceCount === rankedSourceCount && minVal < TIER_VALUE.B) {
    return {
      status: 'moderate',
      observedSourceCount,
      rankedSourceCount,
      comparableSourceCount,
      spread,
      highestTier,
      lowestTier,
      medianValue,
      hasSituationalAcademy,
      reason: `${comparableSourceCount}/${rankedSourceCount} nguồn ${scopeGroupLabel(bestGroup)} cùng bản ${targetPatchId} nhưng đều ở hạng thấp (${tierRangeText(lowestTier, highestTier)}).`,
    };
  }

  if (comparableSourceCount >= 2 && comparableSourceCount === rankedSourceCount) {
    return {
      status: 'moderate',
      observedSourceCount,
      rankedSourceCount,
      comparableSourceCount,
      spread,
      highestTier,
      lowestTier,
      medianValue,
      hasSituationalAcademy,
      reason: `${academyNote}${comparableSourceCount}/${rankedSourceCount} nguồn ${scopeGroupLabel(bestGroup)} cùng bản ${targetPatchId} (${tierRangeText(lowestTier, highestTier)}).`,
    };
  }

  if (comparableSourceCount < rankedSourceCount && minVal >= TIER_VALUE.B) {
    const groupDetail =
      comparableSourceCount >= 2
        ? `${comparableSourceCount} nguồn ${scopeGroupLabel(bestGroup)} cùng bản ${targetPatchId}; `
        : '';
    return {
      status: 'aligned_diff_scope',
      observedSourceCount,
      rankedSourceCount,
      comparableSourceCount,
      spread,
      highestTier,
      lowestTier,
      medianValue,
      hasSituationalAcademy,
      reason: `${academyNote}${groupDetail}${rankedSourceCount} phiếu hạng cùng hướng ${tierRangeText(lowestTier, highestTier)}, khác bản vá / cửa sổ / phương pháp.`,
    };
  }

  return {
    status: 'moderate',
    observedSourceCount,
    rankedSourceCount,
    comparableSourceCount,
    spread,
    highestTier,
    lowestTier,
    medianValue,
    hasSituationalAcademy,
    reason: `${academyNote}Khớp ${rankedSourceCount} phiếu hạng (${tierRangeText(lowestTier, highestTier)}, cùng phạm vi: ${comparableSourceCount}).`,
  };
}
