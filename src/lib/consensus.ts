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
import type { CompBoardUnit, CompCarry, CompEntry, CompItemBasis, CompSourceVariant, CompTraitRef, TftSnapshot } from '../data/types';

export const MIN_FULL_BOARD_UNITS = 5;

export type VotingSourceKey = 'tftacademy' | 'tftflex' | 'metatft';
export type CompSourceKey = VotingSourceKey | 'tactics_tools';

export type ConsensusStatus =
  | 'strong'
  | 'moderate'
  | 'aligned_diff_scope'
  | 'disagreement'
  | 'situational'
  | 'single_source'
  | 'unranked'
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
  single_source: '1/3 nguồn',
  unranked: 'Chưa xếp hạng',
  reference_only: 'Tham khảo 19.2/19.2b',
};

export const STATUS_ORDER: Record<ConsensusStatus, number> = {
  strong: 0,
  aligned_diff_scope: 1,
  moderate: 2,
  disagreement: 3,
  situational: 4,
  single_source: 5,
  unranked: 6,
  reference_only: 7,
};

export interface TacticsToolsEvidence {
  compId: string;
  name: string;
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
  patchChanged?: boolean;
}

export interface OtherPatchSourceRef {
  source: CompSourceKey;
  label: string;
  title: string;
  tier: AcademyTier | null;
  patchId: string;
  avgPlace?: number;
  date?: string | null;
  sourceUrl: string;
}

export interface SourceBoardSnapshot {
  metaStats?: CompEntry['metaStats'];
  source: CompSourceKey;
  compId: string;
  patchId: string;
  name: string;
  playstyle: string;
  board: CompBoardUnit[];
  traits: CompTraitRef[];
  carries: CompCarry[];
  recommendedAugments: string[];
  variants: CompSourceVariant[];
  hasExactBoard: boolean;
  hasEmblem?: boolean;
  itemBasis: CompItemBasis;
  sourceUrl: string;
  updatedAt: string | null;
}

export interface UnifiedComp {
  id: string; // Stable canonical family ID (active Academy comp.id, unmatched TT comp.id, tftflex-<slug>, or metatft-<rowId>)
  name: string;
  aliasVi: string | null;
  playstyle: string;
  boardSource: 'tftacademy' | 'tactics_tools' | 'tftflex' | 'metatft';
  boardPatchId: string; // Exact patch ID of the currently displayed board/traits/carries/items
  itemBasis: CompItemBasis;
  hasExactBoard: boolean;
  hasEmblem?: boolean;
  isIncompleteRoster: boolean; // true when board.length < MIN_FULL_BOARD_UNITS (5)
  board: CompBoardUnit[];
  traits: CompTraitRef[];
  recommendedAugments: string[];
  carries: CompCarry[];
  ttCarries: CompCarry[]; // Statistical item breakdown from Tactics.Tools (exact patch only)
  variants: CompSourceVariant[];
  providerCompIds: string[]; // All merged provider comp IDs for route/permalink compatibility
  sourceBoards: Partial<Record<CompSourceKey, SourceBoardSnapshot>>;
  detailCompId: string;
  isSituational: boolean;
  conditionNote?: string;
  proRefNote?: string | null;
  rejectedVariants: RejectedVariant[];
  heldReferences: HeldSourceReference[];
  tacticsTools: TacticsToolsEvidence | null; // Supplementary stats ONLY — NEVER votes on tier!
  tftAcademy: TftAcademyEvidence | null; // Voting source 1/3
  tftFlex: TftFlexSourceEntry | null; // Voting source 2/3
  metaTft: MetaTftSourceEntry | null; // Voting source 3/3
  votingSourceCount: number; // Active matched voting sources (0..3, incl. Academy X/unranked)
  sourcesCount: number; // Alias for votingSourceCount (0..3) — TT never inflates vote count
  totalSourceCount: number; // Informational total including TT stats (0..4)
  searchAliases: string[];
}

export interface ConsensusEvaluation {
  status: ConsensusStatus;
  aggregateTier: SourceTier | null; // Single transparent letter (median of 3, lower of 2, exact of 1, else null)
  aggregateRule: 'median_3' | 'lower_2' | 'single_1' | 'none';
  observedSourceCount: number; // Voting sources ON targetPatchId (0..3, incl. non-ranked Academy 'X'/'unranked')
  rankedSourceCount: number; // Ordered S/A/B/C/D votes ON targetPatchId (0..3)
  comparableSourceCount: number; // Largest homogeneous same-patch/scope clean group on targetPatchId
  hasExactPatchEvidence: boolean; // true if >=1 voting source OR TT stats matches targetPatchId
  otherPatchRefs: OtherPatchSourceRef[]; // Cross-patch sources shown as "Tham khảo [patch]" (NEVER vote on targetPatchId)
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

function valToTier(v: number): SourceTier | null {
  const found = (Object.entries(TIER_VALUE) as Array<[SourceTier, number]>).find(([, n]) => n === v);
  return found ? found[0] : null;
}

function buildTtEvidence(tt: TftSnapshot['comps']['tacticsTools'][number], snapshot: TftSnapshot): TacticsToolsEvidence | null {
  if (!tt.stats) return null;
  return {
    compId: tt.id,
    name: tt.name.trim(),
    avgPlace: tt.stats.place,
    top4Rate: tt.stats.top4Rate,
    winRate: tt.stats.winRate,
    games: tt.stats.count,
    patchId: tt.patchId,
    dateRange: tt.dateRange ?? null,
    mayIncludeHotfix: Boolean(tt.mayIncludeHotfix),
    updatedAt: tt.updatedAt ?? snapshot.statsByPatch[tt.patchId]?.lastUpdated ?? null,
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

function buildFlexEvidenceFromLive(fx: NonNullable<TftSnapshot['comps']['tftFlex']>[number]): TftFlexSourceEntry | null {
  const tier = toOrderedTier(fx.tier);
  if (!tier) return null;
  return {
    slug: fx.slug || fx.id.replace(/^tftflex-/, ''),
    title: fx.name.trim(),
    tier,
    patchId: fx.patchId,
    rankScope: 'editorial',
    windowKind: 'editorial',
    methodologyNote: 'Biên tập (khám phá tự động SSR)',
    updatedAt: fx.updatedAt ?? '',
    sourceUrl: fx.sourceUrl,
    matchNote:
      fx.board.length > 0
        ? `Thẻ độc lập TFT Flex (${fx.board.length} tướng công khai, không kèm tọa độ 4×7)`
        : 'Thẻ độc lập TFT Flex (không kèm danh sách tướng công khai)',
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

function normKey(s: string | null | undefined): string {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]/g, '');
}

function isLegacyPatchId(patchId: string): boolean {
  return /^19\.1[a-z]?$/i.test(String(patchId || '').trim());
}

function buildMetaEvidenceFromLive(mt: NonNullable<TftSnapshot['comps']['metaTft']>[number]): MetaTftSourceEntry | null {
  const tier = toOrderedTier(mt.tier);
  if (!tier) return null;
  return {
    title: mt.name.trim(),
    tier,
    avgPlace: mt.metaStats?.avgPlace ?? 0,
    pickRate: mt.metaStats?.pickRate ?? 0,
    winRate: mt.metaStats?.winRate ?? 0,
    playstyleLabel: mt.playstyle || 'Biên tập',
    patchId: mt.patchId,
    rankScope: 'diamond_plus',
    windowKind: 'last_3_days',
    windowLabel: '3 ngày gần nhất',
    capturedAt: mt.updatedAt ?? '',
    sourceUrl: mt.sourceUrl,
    matchNote: mt.hasEmblem
      ? 'Thẻ độc lập MetaTFT (biến thể có Ấn, không kèm tọa độ 4×7)'
      : 'Thẻ độc lập MetaTFT (Kim Cương+ 3 ngày, không kèm tọa độ 4×7)',
  };
}

function getBoardEmblemIds(board: CompBoardUnit[]): string[] {
  const out: string[] = [];
  for (const u of board) {
    for (const iid of u.items) {
      if (/emblem/i.test(iid)) out.push(iid);
    }
  }
  return out;
}

function isMetaCandidateEmblemCompatible(
  candidate: NonNullable<TftSnapshot['comps']['metaTft']>[number],
  mt: MetaTftSourceEntry,
): boolean {
  const policy = mt.emblemPolicy ?? 'forbid';
  const hasEmblem = Boolean(candidate.hasEmblem);
  if (policy === 'forbid') return !hasEmblem;

  const allowed = new Set(mt.allowedEmblemIds ?? []);
  const boardEmblems = getBoardEmblemIds(candidate.board);
  if (policy === 'optional_emblem') {
    if (!hasEmblem && boardEmblems.length === 0) return true;
    if (allowed.size === 0 || boardEmblems.length === 0) return false;
    return boardEmblems.every((id) => allowed.has(id));
  }
  if (policy === 'required_emblem') {
    if (!hasEmblem || boardEmblems.length === 0 || allowed.size === 0) return false;
    return boardEmblems.every((id) => allowed.has(id));
  }
  return !hasEmblem;
}

function reconcileFlexAgainstLive(
  fx: TftFlexSourceEntry | null,
  hasAuthoritativeFlex: boolean,
  liveFlexBySlug: Map<string, NonNullable<TftSnapshot['comps']['tftFlex']>[number]>,
): {
  active: TftFlexSourceEntry | null;
  held: HeldSourceReference | null;
  matchedSlug: string | null;
  liveEntry: NonNullable<TftSnapshot['comps']['tftFlex']>[number] | null;
  liveVariants: CompSourceVariant[];
} {
  if (!fx) return { active: null, held: null, matchedSlug: null, liveEntry: null, liveVariants: [] };
  if (!hasAuthoritativeFlex) return { active: fx, held: null, matchedSlug: fx.slug, liveEntry: null, liveVariants: [] };

  const live = liveFlexBySlug.get(fx.slug);
  if (!live) {
    return {
      active: null,
      matchedSlug: null,
      liveEntry: null,
      liveVariants: [],
      held: {
        source: 'TFT Flex',
        title: fx.title,
        tier: fx.tier,
        patchId: fx.patchId,
        date: fx.updatedAt,
        sourceUrl: fx.sourceUrl,
        reason: 'Cần đối chiếu lại — slug TFT Flex không còn trong danh sách công khai hiện tại.',
      },
    };
  }
  if (live.patchId !== fx.patchId) {
    return {
      active: null,
      matchedSlug: null,
      liveEntry: null,
      liveVariants: [],
      held: {
        source: 'TFT Flex',
        title: fx.title,
        tier: fx.tier,
        patchId: fx.patchId,
        date: fx.updatedAt,
        sourceUrl: fx.sourceUrl,
        reason: `Cần đối chiếu lại — TFT Flex đã chuyển từ bản ${fx.patchId} sang ${live.patchId}.`,
        patchChanged: true,
      },
    };
  }
  const liveCarry = live.carries?.[0]?.unitId ?? null;
  if (fx.expectedCarry && liveCarry && liveCarry !== fx.expectedCarry) {
    return {
      active: null,
      matchedSlug: null,
      liveEntry: null,
      liveVariants: [],
      held: {
        source: 'TFT Flex',
        title: fx.title,
        tier: fx.tier,
        patchId: fx.patchId,
        date: fx.updatedAt,
        sourceUrl: fx.sourceUrl,
        reason: `Cần đối chiếu lại — chủ lực TFT Flex đổi (${fx.expectedCarry} → ${liveCarry}).`,
      },
    };
  }
  const liveTier = toOrderedTier(live.tier) ?? fx.tier;
  return {
    active: {
      ...fx,
      title: live.name?.trim() || fx.title,
      tier: liveTier,
      patchId: live.patchId,
      updatedAt: live.updatedAt || fx.updatedAt,
      sourceUrl: live.sourceUrl || fx.sourceUrl,
    },
    held: null,
    matchedSlug: fx.slug,
    liveEntry: live,
    liveVariants: live.variants ?? [],
  };
}

function reconcileMetaTftAgainstLive(
  mt: MetaTftSourceEntry | null,
  expectedCoreUnits: string[] | undefined,
  hasAuthoritativeMeta: boolean,
  liveMetaByNormTitle: Map<string, NonNullable<TftSnapshot['comps']['metaTft']>>,
  baseBoard: CompBoardUnit[],
): {
  active: MetaTftSourceEntry | null;
  held: HeldSourceReference | null;
  matchedLiveId: string | null;
  liveEntry: NonNullable<TftSnapshot['comps']['metaTft']>[number] | null;
} {
  if (!mt) return { active: null, held: null, matchedLiveId: null, liveEntry: null };
  if (!hasAuthoritativeMeta) return { active: mt, held: null, matchedLiveId: null, liveEntry: null };

  const candidates = liveMetaByNormTitle.get(normKey(mt.title)) ?? [];
  const exactMatches = candidates.filter((c) => {
    if (c.patchId !== mt.patchId) return false;
    if (!isMetaCandidateEmblemCompatible(c, mt)) return false;
    if (mt.levelUpUnitId) {
      const baseUnits = baseBoard.filter((unit) => !unit.unitId.startsWith('TFT19_')).map((unit) => unit.unitId);
      const liveUnits = c.board.filter((unit) => !unit.unitId.startsWith('TFT19_')).map((unit) => unit.unitId);
      if (baseUnits.length !== 8 || baseUnits.includes(mt.levelUpUnitId) || liveUnits.length !== baseUnits.length + 1 ||
          !liveUnits.includes(mt.levelUpUnitId) || !baseUnits.every((id) => liveUnits.includes(id))) return false;
    }
    if (!expectedCoreUnits || expectedCoreUnits.length === 0) return true;
    const unitSet = new Set(c.board.map((u) => u.unitId));
    return expectedCoreUnits.every((uid) => unitSet.has(uid));
  });

  if (exactMatches.length > 1) {
    return {
      active: null,
      matchedLiveId: null,
      liveEntry: null,
      held: {
        source: 'MetaTFT',
        title: mt.title,
        tier: mt.tier,
        patchId: mt.patchId,
        date: mt.capturedAt,
        sourceUrl: mt.sourceUrl,
        reason: `Cần đối chiếu lại — khớp mơ hồ (${exactMatches.length} dòng MetaTFT cùng tên và điều kiện).`,
      },
    };
  }

  const exact = exactMatches[0];
  if (!exact) {
    const anySameTitle = candidates[0];
    const reason = anySameTitle && anySameTitle.patchId !== mt.patchId
      ? `Cần đối chiếu lại — MetaTFT đã chuyển từ bản ${mt.patchId} sang ${anySameTitle.patchId}.`
      : anySameTitle && anySameTitle.hasEmblem
        ? 'Cần đối chiếu lại — MetaTFT hiện gắn Ấn không khớp chính sách của gia đình này.'
        : 'Cần đối chiếu lại — không còn khớp chính xác dòng MetaTFT (tên/tướng cốt lõi/điều kiện Ấn).';
    return {
      active: null,
      matchedLiveId: null,
      liveEntry: null,
      held: {
        source: 'MetaTFT',
        title: mt.title,
        tier: mt.tier,
        patchId: mt.patchId,
        date: mt.capturedAt,
        sourceUrl: mt.sourceUrl,
        reason,
        patchChanged: Boolean(anySameTitle && anySameTitle.patchId !== mt.patchId),
      },
    };
  }
  const liveTier = toOrderedTier(exact.tier) ?? mt.tier;
  return {
    active: {
      ...mt,
      tier: liveTier,
      avgPlace: exact.metaStats?.avgPlace ?? mt.avgPlace,
      pickRate: exact.metaStats?.pickRate ?? mt.pickRate,
      winRate: exact.metaStats?.winRate ?? mt.winRate,
      capturedAt: exact.updatedAt || mt.capturedAt,
      sourceUrl: exact.sourceUrl || mt.sourceUrl,
    },
    held: null,
    matchedLiveId: exact.id,
    liveEntry: exact,
  };
}

function makeSourceBoardSnapshot(
  entry: TftSnapshot['comps']['tftAcademy'][number],
  fallbackBasis: CompItemBasis,
): SourceBoardSnapshot {
  const board = entry.board ?? [];
  const hasExactBoard =
    entry.source === 'tftacademy' &&
    board.length > 0 &&
    board.every((u) => typeof u.boardIndex === 'number' && Number.isInteger(u.boardIndex) && u.boardIndex >= 0 && u.boardIndex <= 27);
  return {
    source: entry.source,
    compId: entry.id,
    patchId: entry.patchId,
    name: entry.name.trim(),
    playstyle: entry.playstyle || 'Biên tập',
    board,
    traits: entry.traits ?? [],
    carries: entry.carries ?? [],
    recommendedAugments: entry.recommendedAugments ?? [],
    variants: entry.variants ?? [],
    hasExactBoard,
    hasEmblem: Boolean(entry.hasEmblem),
    itemBasis: entry.itemBasis ?? fallbackBasis,
    sourceUrl: entry.sourceUrl,
    updatedAt: entry.updatedAt ?? null,
    metaStats: entry.metaStats,
  };
}

/**
 * Merge 3 tier-voting sources (TFTAcademy · TFT Flex · MetaTFT) + Tactics.Tools supplementary stats:
 * - All active public TFTAcademy comps
 * - Verified Tactics.Tools stats clusters joined strictly via tt.equivalentCompId (stats only — no tier vote!)
 * - Unmatched Tactics.Tools clusters kept standalone as "Chưa xếp hạng · Số liệu Tactics.Tools"
 * - Curated TFT Flex and MetaTFT matches reconciled strictly against authoritative live snapshots:
 *   patch rollover, carry drift, emblem change, or disappearance holds ONLY the stale vote in heldReferences
 *   and allows the new live row to render standalone with its honest patch!
 * - ALL remaining live TFT Flex SSR rows and live MetaTFT DOM rows appear standalone (no cap, no fuzzy merges).
 */
export function buildUnifiedComps(snapshot: TftSnapshot, enrichments: CompEnrichment[]): UnifiedComp[] {
  const enrichById = new Map(enrichments.map((e) => [e.canonicalId, e]));
  const activeAcademy = snapshot.comps.tftAcademy.filter((c) => c.isPublic === true);
  const activeAcademyIds = new Set(activeAcademy.map((c) => c.id));

  const liveFlexList = snapshot.comps.tftFlex ?? [];
  const hasAuthoritativeFlex = liveFlexList.length >= 20;
  const liveFlexBySlug = new Map<string, NonNullable<TftSnapshot['comps']['tftFlex']>[number]>();
  for (const fx of liveFlexList) {
    const slug = fx.slug || fx.id.replace(/^tftflex-/, '');
    if (slug && !liveFlexBySlug.has(slug)) liveFlexBySlug.set(slug, fx);
  }

  const liveMetaList = snapshot.comps.metaTft ?? [];
  const hasAuthoritativeMeta = liveMetaList.length >= 20;
  const liveMetaByNormTitle = new Map<string, NonNullable<TftSnapshot['comps']['metaTft']>>();
  for (const mt of liveMetaList) {
    const k = normKey(mt.name);
    const arr = liveMetaByNormTitle.get(k) ?? [];
    arr.push(mt);
    liveMetaByNormTitle.set(k, arr);
  }

  // Map verified Tactics.Tools clusters strictly by equivalentCompId -> active Academy comp.id
  const ttByAcademyId = new Map<string, TacticsToolsEvidence>();
  const ttRawByAcademyId = new Map<string, TftSnapshot['comps']['tacticsTools'][number]>();
  const unmatchedTt: TftSnapshot['comps']['tacticsTools'] = [];

  for (const tt of snapshot.comps.tacticsTools) {
    if (tt.equivalentCompId && activeAcademyIds.has(tt.equivalentCompId) && !ttByAcademyId.has(tt.equivalentCompId)) {
      const ev = buildTtEvidence(tt, snapshot);
      if (ev) {
        ttByAcademyId.set(tt.equivalentCompId, ev);
        ttRawByAcademyId.set(tt.equivalentCompId, tt);
        continue;
      }
    }
    unmatchedTt.push(tt);
  }

  // Track ONLY actively verified merged Flex slugs & MetaTFT live row IDs
  const activelyMatchedFlexSlugs = new Set<string>();
  const activelyMatchedMetaIds = new Set<string>();
  const out: UnifiedComp[] = [];

  for (const ac of activeAcademy) {
    const tt = ttByAcademyId.get(ac.id) ?? null;
    const ttRaw = ttRawByAcademyId.get(ac.id) ?? null;
    const enrich = enrichById.get(ac.id) ?? null;
    const academyEv = buildAcademyEvidence(ac);
    const compat = checkEnrichmentCompatibility(enrich, ac.board, academyEv.tier);

    let flex: TftFlexSourceEntry | null = null;
    let meta: MetaTftSourceEntry | null = null;
    let variants: CompSourceVariant[] = [];
    let flexLive: NonNullable<TftSnapshot['comps']['tftFlex']>[number] | null = null;
    let metaLive: NonNullable<TftSnapshot['comps']['metaTft']>[number] | null = null;
    const heldReferences: HeldSourceReference[] = [];

    if (!compat.compatible) {
      heldReferences.push(...buildHeldReferences(enrich, compat.reason!));
    } else {
      const fxRec = reconcileFlexAgainstLive(enrich?.tftFlex ?? null, hasAuthoritativeFlex, liveFlexBySlug);
      flex = fxRec.active;
      flexLive = fxRec.liveEntry;
      variants = fxRec.liveVariants;
      if (fxRec.held) heldReferences.push(fxRec.held);
      if (fxRec.matchedSlug) activelyMatchedFlexSlugs.add(fxRec.matchedSlug);

      const mtRec = reconcileMetaTftAgainstLive(enrich?.metaTft ?? null, enrich?.expectedCoreUnits, hasAuthoritativeMeta, liveMetaByNormTitle, ac.board);
      meta = mtRec.active;
      metaLive = mtRec.liveEntry;
      if (mtRec.held) heldReferences.push(mtRec.held);
      if (mtRec.matchedLiveId) activelyMatchedMetaIds.add(mtRec.matchedLiveId);
    }

    const sourceBoards: Partial<Record<CompSourceKey, SourceBoardSnapshot>> = {
      tftacademy: makeSourceBoardSnapshot(ac, 'editorial'),
    };
    if (flexLive) sourceBoards.tftflex = makeSourceBoardSnapshot(flexLive, 'editorial');
    if (metaLive) sourceBoards.metatft = makeSourceBoardSnapshot(metaLive, 'popular_build');
    if (ttRaw) sourceBoards.tactics_tools = makeSourceBoardSnapshot(ttRaw, 'stats');

    const providerCompIds = [ac.id, ttRaw?.id, flexLive?.id, metaLive?.id].filter(
      (x): x is string => Boolean(x),
    );

    const traits = ac.traits.length > 0 ? ac.traits : (tt?.traits ?? []);
    const votingSourceCount = 1 + (flex ? 1 : 0) + (meta ? 1 : 0);
    const totalSourceCount = votingSourceCount + (tt ? 1 : 0);

    const aliases = [
      enrich?.nameVi,
      tt?.name,
      flex?.title,
      meta?.title,
      ...variants.map((v) => v.title),
    ].filter((x): x is string => Boolean(x && x.trim()));

    const hasExactAc =
      ac.board.length > 0 &&
      ac.board.every((u) => typeof u.boardIndex === 'number' && Number.isInteger(u.boardIndex) && u.boardIndex >= 0 && u.boardIndex <= 27);

    out.push({
      id: ac.id,
      name: academyEv.name,
      aliasVi: enrich?.nameVi && enrich.nameVi !== academyEv.name ? enrich.nameVi : null,
      playstyle: ac.playstyle,
      boardSource: 'tftacademy',
      boardPatchId: ac.patchId,
      itemBasis: ac.itemBasis ?? 'editorial',
      hasExactBoard: hasExactAc,
      isIncompleteRoster: ac.board.length < MIN_FULL_BOARD_UNITS,
      board: ac.board,
      traits,
      recommendedAugments: ac.recommendedAugments ?? [],
      carries: ac.carries ?? [],
      ttCarries: tt?.carries ?? [],
      variants,
      providerCompIds,
      sourceBoards,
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
      votingSourceCount,
      sourcesCount: votingSourceCount,
      totalSourceCount,
      searchAliases: aliases,
    });
  }

  for (const tt of unmatchedTt) {
    const ttEv = buildTtEvidence(tt, snapshot);
    if (!ttEv) continue;
    const enrich = enrichById.get(tt.id) ?? null;
    const compat = checkEnrichmentCompatibility(enrich, tt.board, null);

    let flex: TftFlexSourceEntry | null = null;
    let meta: MetaTftSourceEntry | null = null;
    let variants: CompSourceVariant[] = [];
    let flexLive: NonNullable<TftSnapshot['comps']['tftFlex']>[number] | null = null;
    let metaLive: NonNullable<TftSnapshot['comps']['metaTft']>[number] | null = null;
    const heldReferences: HeldSourceReference[] = [];

    if (!compat.compatible) {
      heldReferences.push(...buildHeldReferences(enrich, compat.reason!));
    } else {
      const fxRec = reconcileFlexAgainstLive(enrich?.tftFlex ?? null, hasAuthoritativeFlex, liveFlexBySlug);
      flex = fxRec.active;
      flexLive = fxRec.liveEntry;
      variants = fxRec.liveVariants;
      if (fxRec.held) heldReferences.push(fxRec.held);
      if (fxRec.matchedSlug) activelyMatchedFlexSlugs.add(fxRec.matchedSlug);

      const mtRec = reconcileMetaTftAgainstLive(enrich?.metaTft ?? null, enrich?.expectedCoreUnits, hasAuthoritativeMeta, liveMetaByNormTitle, tt.board);
      meta = mtRec.active;
      metaLive = mtRec.liveEntry;
      if (mtRec.held) heldReferences.push(mtRec.held);
      if (mtRec.matchedLiveId) activelyMatchedMetaIds.add(mtRec.matchedLiveId);
    }

    const sourceBoards: Partial<Record<CompSourceKey, SourceBoardSnapshot>> = {
      tactics_tools: makeSourceBoardSnapshot(tt, 'stats'),
    };
    if (flexLive) sourceBoards.tftflex = makeSourceBoardSnapshot(flexLive, 'editorial');
    if (metaLive) sourceBoards.metatft = makeSourceBoardSnapshot(metaLive, 'popular_build');

    const providerCompIds = [tt.id, flexLive?.id, metaLive?.id].filter(
      (x): x is string => Boolean(x),
    );

    const votingSourceCount = (flex ? 1 : 0) + (meta ? 1 : 0);
    const totalSourceCount = votingSourceCount + 1;

    const aliases = [
      enrich?.nameVi,
      flex?.title,
      meta?.title,
      ...variants.map((v) => v.title),
    ].filter((x): x is string => Boolean(x && x.trim()));

    out.push({
      id: tt.id,
      name: ttEv.name,
      aliasVi: enrich?.nameVi && enrich.nameVi !== ttEv.name ? enrich.nameVi : null,
      playstyle: tt.playstyle,
      boardSource: 'tactics_tools',
      boardPatchId: tt.patchId,
      itemBasis: tt.itemBasis ?? 'stats',
      hasExactBoard: tt.board.every((u) => typeof u.boardIndex === 'number'),
      isIncompleteRoster: tt.board.length < MIN_FULL_BOARD_UNITS,
      board: tt.board,
      traits: tt.traits ?? [],
      recommendedAugments: tt.recommendedAugments ?? [],
      carries: tt.carries ?? [],
      ttCarries: tt.carries ?? [],
      variants,
      providerCompIds,
      sourceBoards,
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
      votingSourceCount,
      sourcesCount: votingSourceCount,
      totalSourceCount,
      searchAliases: aliases,
    });
  }

  // Open discovery: surface ALL remaining live TFT Flex SSR rows standalone (deduped strictly by verified active match)
  const seenStandaloneSlugs = new Set<string>();
  for (const fx of liveFlexList) {
    if (fx.isPublic === false) continue;
    const slug = fx.slug || fx.id.replace(/^tftflex-/, '');
    if (!slug || activelyMatchedFlexSlugs.has(slug) || seenStandaloneSlugs.has(slug)) continue;
    const fxEv = buildFlexEvidenceFromLive(fx);
    if (!fxEv) continue;
    seenStandaloneSlugs.add(slug);

    const fxVariants = fx.variants ?? [];
    const fxBoard = fx.board ?? [];
    out.push({
      id: fx.id,
      name: fxEv.title,
      aliasVi: null,
      playstyle: fx.playstyle || 'Biên tập',
      boardSource: 'tftflex',
      boardPatchId: fx.patchId,
      itemBasis: fx.itemBasis ?? 'editorial',
      hasExactBoard: false,
      isIncompleteRoster: fxBoard.length < MIN_FULL_BOARD_UNITS,
      board: fxBoard,
      traits: fx.traits ?? [],
      recommendedAugments: fx.recommendedAugments ?? [],
      carries: fx.carries ?? [],
      ttCarries: [],
      variants: fxVariants,
      providerCompIds: [fx.id],
      sourceBoards: { tftflex: makeSourceBoardSnapshot(fx, 'editorial') },
      detailCompId: fx.id,
      isSituational: false,
      conditionNote:
        fxBoard.length < MIN_FULL_BOARD_UNITS
          ? 'TFT Flex chưa công khai đủ tối thiểu 5 tướng để gợi ý bàn cờ 4×7 — mở nguồn gốc để xem đủ đội hình và điều kiện.'
          : 'TFT Flex không kèm tọa độ bàn cờ 4×7 trong bảng công khai — mở chi tiết để xem gợi ý xếp cờ và trang bị.',
      proRefNote: null,
      rejectedVariants: [],
      heldReferences: [],
      tacticsTools: null,
      tftAcademy: null,
      tftFlex: fxEv,
      metaTft: null,
      votingSourceCount: 1,
      sourcesCount: 1,
      totalSourceCount: 1,
      searchAliases: [slug.replace(/-/g, ' '), ...fxVariants.map((v) => v.title)],
    });
  }

  // Open discovery: surface ALL remaining live MetaTFT Diamond+ DOM rows standalone (deduped strictly by verified exact match)
  const seenStandaloneMetaIds = new Set<string>();
  for (const mt of liveMetaList) {
    if (mt.isPublic === false) continue;
    if (activelyMatchedMetaIds.has(mt.id) || seenStandaloneMetaIds.has(mt.id)) continue;
    const mtEv = buildMetaEvidenceFromLive(mt);
    if (!mtEv) continue;
    seenStandaloneMetaIds.add(mt.id);

    const mtBoard = mt.board ?? [];
    out.push({
      id: mt.id,
      name: mtEv.title,
      aliasVi: null,
      playstyle: mt.playstyle || 'Biên tập',
      boardSource: 'metatft',
      boardPatchId: mt.patchId,
      itemBasis: mt.itemBasis ?? 'popular_build',
      hasExactBoard: false,
      hasEmblem: Boolean(mt.hasEmblem),
      isIncompleteRoster: mtBoard.length < MIN_FULL_BOARD_UNITS,
      board: mtBoard,
      traits: mt.traits ?? [],
      recommendedAugments: mt.recommendedAugments ?? [],
      carries: mt.carries ?? [],
      ttCarries: [],
      variants: mt.variants ?? [],
      providerCompIds: [mt.id],
      sourceBoards: { metatft: makeSourceBoardSnapshot(mt, 'popular_build') },
      detailCompId: mt.id,
      isSituational: false,
      conditionNote: mt.hasEmblem
        ? 'Biến thể có Ấn trên MetaTFT — giữ tách riêng khỏi đội hình không Ấn và không kèm tọa độ 4×7.'
        : 'MetaTFT Kim Cương+ 3 ngày gần nhất — không kèm tọa độ bàn cờ 4×7 trong danh sách tổng hợp.',
      proRefNote: null,
      rejectedVariants: [],
      heldReferences: [],
      tacticsTools: null,
      tftAcademy: null,
      tftFlex: null,
      metaTft: mtEv,
      votingSourceCount: 1,
      sourcesCount: 1,
      totalSourceCount: 1,
      searchAliases: mt.slug ? [mt.slug.replace(/DA_|19|-/g, ' ')] : [],
    });
  }

  return out;
}

function chooseBestBoardSnapshot(
  candidates: SourceBoardSnapshot[],
): SourceBoardSnapshot | null {
  if (candidates.length === 0) return null;
  const full = candidates.filter((c) => c.board.length >= MIN_FULL_BOARD_UNITS);
  const pool = full.length > 0 ? full : candidates;
  const score = (sb: SourceBoardSnapshot) => {
    if (sb.hasExactBoard && sb.board.length >= MIN_FULL_BOARD_UNITS) return 4;
    if (sb.source === 'tftflex' && sb.board.length >= MIN_FULL_BOARD_UNITS) return 3;
    if (sb.source === 'metatft' && sb.board.length >= MIN_FULL_BOARD_UNITS) return 2;
    if (sb.source === 'tactics_tools' && sb.board.length >= MIN_FULL_BOARD_UNITS) return 1;
    return 0;
  };
  return [...pool].sort((a, b) => score(b) - score(a) || b.board.length - a.board.length)[0] ?? null;
}

// Catalogue-wide matching supplements the verified links. An exact, unconditional
// roster and a shared itemized core are required, and every source must be unique.
function currentMatchKey(card: UnifiedComp, targetPatchId: string): string | null {
  if (card.isSituational || card.tftAcademy?.tier === 'X' || card.hasEmblem || card.heldReferences.some((ref) => !ref.patchChanged)) return null;
  const boards = Object.values(card.sourceBoards).filter((b) => b.source !== 'tactics_tools');
  const signatures = boards.map((entry) => {
    if (!matchesCompPatch(entry.patchId, targetPatchId, true) || entry.hasEmblem ||
        entry.board.some((u) => u.items.some((id) => /emblem/i.test(id))) ||
        /\b(hero|anh hung|emblem|circlet|scroll)\b/i.test(entry.name.normalize('NFD').replace(/\p{M}/gu, ''))) return null;
    const units = [...new Set(entry.board.map((u) => u.unitId).filter((id) => !id.startsWith('TFT19_')))];
    return units.length >= 6 ? units.sort().join('|') : null;
  });
  return signatures[0] && signatures.every((signature) => signature === signatures[0]) ? signatures[0] : null;
}

function sharesItemizedCore(a: UnifiedComp, b: UnifiedComp): boolean {
  const core = (card: UnifiedComp) => card.board.filter((u) => u.isCarry || u.items.length >= 2).map((u) => u.unitId);
  const other = new Set(core(b));
  return core(a).some((id) => other.has(id));
}

function rejectsMatch(card: UnifiedComp, other: UnifiedComp): boolean {
  const names = Object.values(other.sourceBoards).map((board) => normKey(board.name));
  return card.rejectedVariants.some((variant) => names.includes(normKey(variant.name)));
}

function joinCurrentCards(cards: UnifiedComp[], targetPatchId: string): UnifiedComp[] {
  const groups = new Map<string, UnifiedComp[]>();
  for (const card of cards) {
    const key = currentMatchKey(card, targetPatchId);
    if (key) groups.set(key, [...(groups.get(key) ?? []), card]);
  }
  const merged = new Map<string, UnifiedComp>();
  const consumed = new Set<string>();
  for (const group of groups.values()) {
    if (group.length < 2 || !group.every((card, i) => group.slice(i + 1).every((other) =>
      sharesItemizedCore(card, other) && !rejectsMatch(card, other) && !rejectsMatch(other, card),
    ))) continue;
    const providers = group.flatMap((card) => Object.keys(card.sourceBoards));
    if (new Set(providers).size !== providers.length) continue;
    const [base, ...rest] = group;
    const count = group.reduce((sum, card) => sum + card.votingSourceCount, 0);
    merged.set(base.id, {
      ...base,
      tftAcademy: group.find((card) => card.tftAcademy)?.tftAcademy ?? null,
      tftFlex: group.find((card) => card.tftFlex)?.tftFlex ?? null,
      metaTft: group.find((card) => card.metaTft)?.metaTft ?? null,
      tacticsTools: group.find((card) => card.tacticsTools)?.tacticsTools ?? null,
      sourceBoards: Object.assign({}, ...group.map((card) => card.sourceBoards)),
      providerCompIds: group.flatMap((card) => card.providerCompIds),
      searchAliases: [...base.searchAliases, ...rest.flatMap((card) => [card.name, ...card.searchAliases])],
      rejectedVariants: group.flatMap((card) => card.rejectedVariants),
      heldReferences: group.flatMap((card) => card.heldReferences).filter((ref) =>
        !ref.patchChanged || !providers.includes(ref.source === 'TFT Flex' ? 'tftflex' : 'metatft'),
      ),
      votingSourceCount: count,
      sourcesCount: count,
      totalSourceCount: providers.length,
    });
    for (const card of rest) consumed.add(card.id);
  }
  return cards.filter((card) => !consumed.has(card.id)).map((card) => merged.get(card.id) ?? card);
}

export function buildCurrentComps(snapshot: TftSnapshot, enrichments: CompEnrichment[], targetPatchId: string): UnifiedComp[] {
  return joinCurrentCards(buildUnifiedComps(snapshot, enrichments), targetPatchId)
    .map((card) => resolveCardForPatch(card, targetPatchId, true));
}

/**
 * Shared patch-scoped board/gear resolver used identically by BOTH CompsView list and CompDetailView detail.
 * Guarantees that when viewing e.g. 19.2, Ahri Yuumi displays the REAL 8-unit TFT Flex 19.2 board (no Smeech)
 * and real Flex items, whereas 19.2b displays the 9-unit TFTAcademy 19.2b board with Smeech & exact coords.
 */
export function matchesCompPatch(sourcePatch: string | undefined, targetPatch: string, includeHotfixes = false): boolean {
  if (!sourcePatch) return false;
  return includeHotfixes
    ? sourcePatch.replace(/[a-z]$/i, '') === targetPatch.replace(/[a-z]$/i, '')
    : sourcePatch === targetPatch;
}

export function resolveCardForPatch(card: UnifiedComp, targetPatchId: string, includeHotfixes = false): UnifiedComp {
  const allBoards = Object.values(card.sourceBoards ?? {}).filter((x): x is SourceBoardSnapshot => Boolean(x));
  if (allBoards.length === 0) return card;

  const exactBoards = allBoards.filter((sb) => matchesCompPatch(sb.patchId, targetPatchId, includeHotfixes));
  const chosen = chooseBestBoardSnapshot(exactBoards) ?? chooseBestBoardSnapshot(allBoards);
  if (!chosen) return card;

  const ttExact = card.tacticsTools && matchesCompPatch(card.tacticsTools.patchId, targetPatchId, includeHotfixes) ? card.tacticsTools.carries : [];
  const nextVariants = exactBoards.some((sb) => sb.source === 'tftflex')
    ? (exactBoards.find((sb) => sb.source === 'tftflex')?.variants ?? [])
    : chosen.variants;

  return {
    ...card,
    boardSource: chosen.source,
    boardPatchId: chosen.patchId,
    itemBasis: chosen.itemBasis,
    hasExactBoard: chosen.hasExactBoard,
    hasEmblem: chosen.hasEmblem ?? card.hasEmblem,
    isIncompleteRoster: chosen.board.length < MIN_FULL_BOARD_UNITS,
    playstyle: chosen.playstyle || card.playstyle,
    board: chosen.board,
    traits: chosen.traits.length > 0 ? chosen.traits : (exactBoards.find((sb) => sb.traits.length > 0)?.traits ?? []),
    carries: chosen.carries,
    ttCarries: ttExact,
    recommendedAugments: chosen.recommendedAugments,
    variants: nextVariants,
  };
}

/**
 * Returns true if the snapshot holds at least one verified live or archived source snapshot for `patchId`.
 * Never fabricates historical boards for unarchived patches (e.g., 19.1 / 19.1d).
 */
export function hasExactPatchSnapshot(snapshot: TftSnapshot, patchId: string): boolean {
  const arch = snapshot.compsArchive;
  if (
    (arch?.tftacademy?.[patchId]?.length ?? 0) > 0 ||
    (arch?.tftflex?.[patchId]?.length ?? 0) > 0 ||
    (arch?.metatft?.[patchId]?.length ?? 0) > 0 ||
    (arch?.tactics_tools?.[patchId]?.length ?? 0) > 0
  ) {
    return true;
  }
  return (
    snapshot.comps.tftAcademy.some((c) => c.isPublic && c.patchId === patchId) ||
    (snapshot.comps.tftFlex ?? []).some((c) => c.isPublic !== false && c.patchId === patchId) ||
    (snapshot.comps.metaTft ?? []).some((c) => c.isPublic !== false && c.patchId === patchId) ||
    snapshot.comps.tacticsTools.some((c) => c.patchId === patchId)
  );
}

/**
 * Build unified comps scoped strictly to `patchId`, preferring archived exact-patch snapshots
 * for every source before falling back to live arrays, then resolving EACH card's display board
 * strictly from the active exact patch!
 */
export function buildUnifiedCompsForPatch(
  snapshot: TftSnapshot,
  enrichments: CompEnrichment[],
  patchId: string,
): UnifiedComp[] {
  const arch = snapshot.compsArchive;
  const pickSource = <T extends { patchId: string }>(
    archMap: Record<string, T[]> | undefined,
    liveArr: T[],
  ): T[] => {
    const exactArch = archMap?.[patchId];
    if (exactArch && exactArch.length > 0) return exactArch;
    return liveArr;
  };

  const scopedSnapshot: TftSnapshot = arch
    ? {
        ...snapshot,
        comps: {
          ...snapshot.comps,
          tftAcademy: pickSource(arch.tftacademy, snapshot.comps.tftAcademy),
          tftFlex: pickSource(arch.tftflex, snapshot.comps.tftFlex ?? []),
          metaTft: pickSource(arch.metatft, snapshot.comps.metaTft ?? []),
          tacticsTools: pickSource(arch.tactics_tools, snapshot.comps.tacticsTools),
        },
      }
    : snapshot;

  return buildUnifiedComps(scopedSnapshot, enrichments).map((card) => resolveCardForPatch(card, patchId));
}

export interface ResolvedCompDetail {
  card: UnifiedComp;
  eval: ConsensusEvaluation;
  tierEv: CardTierEvidence;
  displayComp: CompEntry;
  levelUpComp: CompEntry | null;
}

/**
 * Single source of truth for CompDetailView: matches canonical family ID OR any merged provider comp ID
 * (e.g. `tftflex-ahri-bien-dao` -> `tfta-set-19-ahri-yuumi`), then returns ONE unified resolved
 * `displayComp` matching `targetPatchId` so header, tier, board, traits, carries, and variants all agree.
 */
export function resolveCompDetailForPatch(
  snapshot: TftSnapshot,
  enrichments: CompEnrichment[],
  compId: string,
  targetPatchId: string,
): ResolvedCompDetail | null {
  const cards = buildUnifiedCompsForPatch(snapshot, enrichments, targetPatchId);
  return resolveCompDetail(cards, compId, targetPatchId, false);
}

export function resolveCurrentCompDetail(
  snapshot: TftSnapshot,
  enrichments: CompEnrichment[],
  compId: string,
  targetPatchId: string,
): ResolvedCompDetail | null {
  return resolveCompDetail(buildCurrentComps(snapshot, enrichments, targetPatchId), compId, targetPatchId, true);
}

function resolveCompDetail(cards: UnifiedComp[], compId: string, targetPatchId: string, includeHotfixes: boolean): ResolvedCompDetail | null {
  const card =
    cards.find((c) => c.id === compId || c.detailCompId === compId) ??
    cards.find((c) => c.providerCompIds.includes(compId)) ??
    null;
  if (!card) return null;

  const ev = evaluateUnifiedConsensus(card, targetPatchId, includeHotfixes);
  const tierEv = getCardTierEvidence(card, 'all', targetPatchId, ev, includeHotfixes);
  const activeBoardMeta = card.sourceBoards[card.boardSource];

  const displayComp: CompEntry = {
    id: card.id,
    source: card.boardSource,
    hasEmblem: card.hasEmblem,
    itemBasis: card.itemBasis,
    patchId: card.boardPatchId,
    rankScope:
      card.boardSource === 'metatft' || card.boardSource === 'tactics_tools' ? 'Kim Cương+' : 'Biên tập',
    queue: card.boardSource === 'metatft' || card.boardSource === 'tactics_tools' ? 1100 : null,
    name: card.name,
    tier: (tierEv.aggregateTier ?? tierEv.lowTier ?? 'unranked') as CompEntry['tier'],
    tierSource: card.boardSource === 'tactics_tools' ? 'derived_stats' : 'editorial',
    playstyle: card.playstyle,
    updatedAt: activeBoardMeta?.updatedAt ?? null,
    isPublic: true,
    stats: card.tacticsTools && card.tacticsTools.patchId === card.boardPatchId
      ? {
          count: card.tacticsTools.games,
          place: card.tacticsTools.avgPlace,
          top4Rate: card.tacticsTools.top4Rate,
          winRate: card.tacticsTools.winRate,
        }
      : null,
    metaStats: card.sourceBoards.metatft?.metaStats ?? null,
    traits: card.traits,
    board: card.board,
    carries: card.carries,
    recommendedAugments: card.recommendedAugments,
    variants: card.variants,
    equivalentCompId: null,
    sourceUrl: activeBoardMeta?.sourceUrl || card.tftAcademy?.sourceUrl || card.tftFlex?.sourceUrl || card.metaTft?.sourceUrl || card.tacticsTools?.sourceUrl || '',
  };

  const advanced = card.metaTft?.levelUpUnitId && card.sourceBoards.metatft;
  const levelUpComp: CompEntry | null = advanced && card.boardSource === 'tftacademy' && card.hasExactBoard &&
    matchesCompPatch(advanced.patchId, targetPatchId, includeHotfixes)
    ? {
        ...displayComp,
        source: advanced.source,
        patchId: advanced.patchId,
        rankScope: 'Kim Cương+',
        queue: 1100,
        hasEmblem: advanced.hasEmblem,
        itemBasis: advanced.itemBasis,
        updatedAt: advanced.updatedAt,
        playstyle: advanced.playstyle,
        board: advanced.board,
        traits: advanced.traits,
        carries: advanced.carries,
        recommendedAugments: advanced.recommendedAugments,
        sourceUrl: advanced.sourceUrl,
        stats: null,
      }
    : null;

  return { card, eval: ev, tierEv, displayComp, levelUpComp };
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
  label: string; // Single transparent letter: 'S' | 'A' | 'B' | 'C' | 'D' | 'X' | '—'
  subLabel: string | null; // e.g. '3/3', '2/3', '1/3' in combined view, null in single-source view
  aggregateTier: SourceTier | null;
  lowTier: AcademyTier; // Lowest reported vote (floor) or 'X' / 'unranked'
  highTier: AcademyTier; // Highest reported vote (ceil) or 'X' / 'unranked'
  rangeLabel: string | null; // e.g. 'A–S' when rankedSourceCount >= 2 and low !== high
  isRange: boolean;
  isSituational: boolean;
  rankedCount: number;
  observedCount: number;
  sourceLabel: string;
  tooltip: string;
}

function getVoteBreakdownText(card: UnifiedComp, targetPatchId?: string, includeHotfixes = false): string {
  const parts: string[] = [];
  if (card.tftAcademy && (!targetPatchId || matchesCompPatch(card.tftAcademy.patchId, targetPatchId, includeHotfixes))) {
    parts.push(`TFTAcademy ${card.tftAcademy.tier === 'unranked' ? '—' : card.tftAcademy.tier} (${card.tftAcademy.patchId})`);
  }
  if (card.tftFlex && (!targetPatchId || matchesCompPatch(card.tftFlex.patchId, targetPatchId, includeHotfixes))) {
    parts.push(`TFT Flex ${card.tftFlex.tier} (${card.tftFlex.patchId})`);
  }
  if (card.metaTft && (!targetPatchId || matchesCompPatch(card.metaTft.patchId, targetPatchId, includeHotfixes))) {
    parts.push(`MetaTFT ${card.metaTft.tier} (${card.metaTft.patchId})`);
  }
  return parts.join(' · ');
}

function getExactSingleVoteSourceLabel(card: UnifiedComp, targetPatchId: string, includeHotfixes = false): string | null {
  if (card.tftAcademy && matchesCompPatch(card.tftAcademy.patchId, targetPatchId, includeHotfixes) && card.tftAcademy.isRanked) {
    return `TFTAcademy (${card.tftAcademy.patchId})`;
  }
  if (card.tftFlex && matchesCompPatch(card.tftFlex.patchId, targetPatchId, includeHotfixes)) {
    return `TFT Flex (${card.tftFlex.patchId})`;
  }
  if (card.metaTft && matchesCompPatch(card.metaTft.patchId, targetPatchId, includeHotfixes)) {
    return `MetaTFT (${card.metaTft.patchId})`;
  }
  return null;
}

function orderedTierValue(tier: AcademyTier): number {
  if (tier === 'X' || tier === 'unranked') return -1;
  return TIER_VALUE[tier];
}

/**
 * Shared badge helper for unified 3-source voting and single-source views:
 * - Combined ('all' / 'multi'): strictly counts votes matching `targetPatchId`; never mixes older/other patches!
 * - Single voting provider ('tftacademy' / 'tftflex' / 'metatft'): exact published letter of that provider (tags patch).
 * - 'tactics_tools': NEVER shows a fake S–D tier — shows '—' ('Số liệu TT').
 */
export function getCardTierEvidence(
  card: UnifiedComp,
  sourceFilter: 'all' | 'multi' | CompSourceKey = 'all',
  targetPatchId = '19.2b',
  precomputedEval?: ConsensusEvaluation,
  includeHotfixes = false,
): CardTierEvidence {
  if (sourceFilter === 'tactics_tools') {
    const isRef = Boolean(card.tacticsTools && !matchesCompPatch(card.tacticsTools.patchId, targetPatchId, includeHotfixes));
    return {
      label: '—',
      subLabel: isRef ? `TK ${card.tacticsTools?.patchId}` : 'Số liệu',
      aggregateTier: null,
      lowTier: 'unranked',
      highTier: 'unranked',
      rangeLabel: null,
      isRange: false,
      isSituational: false,
      rankedCount: 0,
      observedCount: card.tacticsTools ? 1 : 0,
      sourceLabel: card.tacticsTools ? `Tactics.Tools (${card.tacticsTools.patchId})` : 'Không có số liệu TT',
      tooltip: card.tacticsTools
        ? `Số liệu Tactics.Tools (${card.tacticsTools.patchId} · Hạng TB ${card.tacticsTools.avgPlace.toFixed(2)}) — không tính phiếu xếp hạng S–D${isRef ? ` · Tham khảo bản khác (đang xem ${targetPatchId})` : ''}`
        : 'Không có số liệu Tactics.Tools',
    };
  }
  if (sourceFilter === 'tftacademy' && card.tftAcademy) {
    const t = card.tftAcademy.tier;
    const isSit = t === 'X';
    const ordered = toOrderedTier(t);
    const isRef = !matchesCompPatch(card.tftAcademy.patchId, targetPatchId, includeHotfixes);
    return {
      label: t === 'unranked' ? '—' : t,
      subLabel: isRef ? `TK ${card.tftAcademy.patchId}` : null,
      aggregateTier: ordered,
      lowTier: t,
      highTier: t,
      rangeLabel: null,
      isRange: false,
      isSituational: isSit,
      rankedCount: !isRef && card.tftAcademy.isRanked ? 1 : 0,
      observedCount: isRef ? 0 : 1,
      sourceLabel: `TFTAcademy (${card.tftAcademy.patchId})`,
      tooltip: isSit
        ? `TFTAcademy (${card.tftAcademy.patchId}): X — Tình huống / Điều kiện riêng${isRef ? ` · Tham khảo bản khác (đang xem ${targetPatchId})` : ''}`
        : `Hạng biên tập TFTAcademy (${card.tftAcademy.patchId}): ${t === 'unranked' ? 'Chưa xếp hạng' : t}${isRef ? ` · Tham khảo bản khác (đang xem ${targetPatchId})` : ''}`,
    };
  }
  if (sourceFilter === 'tftflex' && card.tftFlex) {
    const t = card.tftFlex.tier;
    const isRef = !matchesCompPatch(card.tftFlex.patchId, targetPatchId, includeHotfixes);
    return {
      label: t,
      subLabel: isRef ? `TK ${card.tftFlex.patchId}` : null,
      aggregateTier: t,
      lowTier: t,
      highTier: t,
      rangeLabel: null,
      isRange: false,
      isSituational: false,
      rankedCount: isRef ? 0 : 1,
      observedCount: isRef ? 0 : 1,
      sourceLabel: `TFT Flex (${card.tftFlex.patchId})`,
      tooltip: `Hạng biên tập TFT Flex (${card.tftFlex.patchId}): ${t}${isRef ? ` · Tham khảo bản khác (đang xem ${targetPatchId})` : ''}`,
    };
  }
  if (sourceFilter === 'metatft' && card.metaTft) {
    const t = card.metaTft.tier;
    const isRef = !matchesCompPatch(card.metaTft.patchId, targetPatchId, includeHotfixes);
    return {
      label: t,
      subLabel: isRef ? `TK ${card.metaTft.patchId}` : null,
      aggregateTier: t,
      lowTier: t,
      highTier: t,
      rangeLabel: null,
      isRange: false,
      isSituational: false,
      rankedCount: isRef ? 0 : 1,
      observedCount: isRef ? 0 : 1,
      sourceLabel: `MetaTFT (${card.metaTft.patchId})`,
      tooltip: `Hạng MetaTFT Kim Cương+ 3 ngày (${card.metaTft.patchId}): ${t}${isRef ? ` · Tham khảo bản khác (đang xem ${targetPatchId})` : ''}`,
    };
  }

  // Combined view ('all' / 'multi'): strictly derived from EXACT-PATCH voting sources only
  const ev = precomputedEval ?? evaluateUnifiedConsensus(card, targetPatchId, includeHotfixes);
  const isRefOnly = ev.status === 'reference_only';
  const refPatchList = [...new Set(ev.otherPatchRefs.map((r) => r.patchId))].join('/');
  const refSuffix = isRefOnly
    ? ` · Chỉ tham khảo ${refPatchList || 'bản khác'} (không phải hạng của ${targetPatchId})`
    : ev.otherPatchRefs.length > 0
      ? ` · Ngoài phiếu: tham khảo ${ev.otherPatchRefs.map((r) => `${r.label} ${r.patchId}`).join(', ')}`
      : '';
  const sitFlag = Boolean(ev.hasSituationalAcademy || (card.isSituational && ev.hasExactPatchEvidence));
  const xSuffix = ev.hasSituationalAcademy ? ` · TFTAcademy (${targetPatchId}) xếp X (tình huống, không tính phiếu)` : '';
  const breakdown = getVoteBreakdownText(card, targetPatchId, includeHotfixes);

  if (ev.rankedSourceCount === 0 || !ev.aggregateTier || !ev.lowestTier || !ev.highestTier) {
    const hasExactX = ev.hasSituationalAcademy;
    const hasExactTt = matchesCompPatch(card.tacticsTools?.patchId, targetPatchId, includeHotfixes);
    return {
      label: hasExactX ? 'X' : '—',
      subLabel: isRefOnly && refPatchList ? `TK ${refPatchList}` : null,
      aggregateTier: null,
      lowTier: hasExactX ? 'X' : 'unranked',
      highTier: hasExactX ? 'X' : 'unranked',
      rangeLabel: null,
      isRange: false,
      isSituational: hasExactX || Boolean(card.isSituational && ev.hasExactPatchEvidence),
      rankedCount: 0,
      observedCount: ev.observedSourceCount,
      sourceLabel: isRefOnly
        ? `Tham khảo ${refPatchList || 'bản khác'}`
        : hasExactX
          ? `TFTAcademy (${targetPatchId} · Tình huống)`
          : hasExactTt
            ? `Chưa xếp hạng · Số liệu Tactics.Tools (${targetPatchId})`
            : 'Chưa xếp hạng',
      tooltip: isRefOnly
        ? `Chưa có phiếu ở bản ${targetPatchId}${refSuffix}`
        : hasExactX
          ? `TFTAcademy (${targetPatchId}) xếp X (tình huống / điều kiện riêng) — không quy đổi sang thang S–D${refSuffix}`
          : hasExactTt
            ? `Chưa có phiếu xếp hạng ở bản ${targetPatchId} — chỉ có số liệu Tactics.Tools (${card.tacticsTools?.avgPlace.toFixed(2)})${refSuffix}`
            : `Chưa có phiếu xếp hạng ở bản ${targetPatchId}${refSuffix}`,
    };
  }

  const ruleText =
    ev.aggregateRule === 'median_3'
      ? `trung vị 3/3 nguồn${includeHotfixes ? "" : " bản " + targetPatchId}`
      : ev.aggregateRule === 'lower_2'
        ? `mức thấp hơn trong 2/3 nguồn${includeHotfixes ? "" : " bản " + targetPatchId}`
        : getExactSingleVoteSourceLabel(card, targetPatchId, includeHotfixes) ?? `1/3 nguồn${includeHotfixes ? "" : " bản " + targetPatchId}`;
  const singleSourceName = ev.rankedSourceCount === 1 ? getExactSingleVoteSourceLabel(card, targetPatchId, includeHotfixes) : null;
  const isRange = ev.lowestTier !== ev.highestTier;
  const rangeLabel = isRange ? `${ev.lowestTier}–${ev.highestTier}` : null;
  const tooltip = `${includeHotfixes ? 'Hạng tổng hợp' : 'Hạng bản ' + targetPatchId}: ${ev.aggregateTier} (${ruleText}${rangeLabel ? ` · khoảng ${rangeLabel}` : ''}) — ${breakdown}${xSuffix}${refSuffix}`;

  return {
    label: ev.aggregateTier,
    subLabel: `${ev.rankedSourceCount}/3`,
    aggregateTier: ev.aggregateTier,
    lowTier: ev.lowestTier,
    highTier: ev.highestTier,
    rangeLabel,
    isRange,
    isSituational: sitFlag,
    rankedCount: ev.rankedSourceCount,
    observedCount: ev.observedSourceCount,
    sourceLabel: singleSourceName ?? `3 nguồn ${targetPatchId} (${ev.rankedSourceCount}/3)`,
    tooltip,
  };
}

/**
 * Checks whether a card matches the tier filter:
 * - Combined ('all' / 'multi'): strictly matches the exact-patch aggregateTier (or exact-patch 'X' / 'unranked').
 *   Tactics.Tools stats and other-patch votes NEVER affect the combined tier filter!
 * - Single voting source ('tftacademy' / 'tftflex' / 'metatft'): exact provider tier.
 * - 'tactics_tools': no S–D voting tiers (returns true only for 'all' or 'unranked').
 */
export function cardMatchesTierFilter(
  card: UnifiedComp,
  tierFilter: 'all' | AcademyTier,
  sourceFilter: 'all' | 'multi' | CompSourceKey,
  targetPatchId = '19.2b',
  precomputedEval?: ConsensusEvaluation,
  includeHotfixes = false,
): boolean {
  if (tierFilter === 'all') return true;
  if (sourceFilter === 'tactics_tools') return tierFilter === 'unranked';
  if (sourceFilter === 'tftacademy') return card.tftAcademy?.tier === tierFilter;
  if (sourceFilter === 'tftflex') return card.tftFlex?.tier === tierFilter;
  if (sourceFilter === 'metatft') return card.metaTft?.tier === tierFilter;

  const ev = precomputedEval ?? evaluateUnifiedConsensus(card, targetPatchId, includeHotfixes);
  if (tierFilter === 'X') {
    return matchesCompPatch(card.tftAcademy?.patchId, targetPatchId, includeHotfixes) && card.tftAcademy?.tier === 'X';
  }
  if (tierFilter === 'unranked') {
    return ev.rankedSourceCount === 0 && !(matchesCompPatch(card.tftAcademy?.patchId, targetPatchId, includeHotfixes) && card.tftAcademy?.tier === 'X');
  }
  return ev.aggregateTier === tierFilter;
}

/**
 * Deterministic 3-source default comparator (Tactics.Tools NEVER influences combined rank or tiebreak):
 * - 'tactics_tools': statistical Avg Place asc -> name asc.
 * - Single voting source: that provider's exact tier desc -> name asc.
 * - Combined ('all' / 'multi'):
 *   ranked (>=1 vote) before unranked -> aggregateTier desc -> rankedSourceCount desc
 *   -> highestTier desc -> lowestTier desc -> observedSourceCount desc -> Vietnamese name asc.
 */
export function compareCardsDefault(
  a: { card: UnifiedComp; eval: ConsensusEvaluation },
  b: { card: UnifiedComp; eval: ConsensusEvaluation },
  sourceFilter: 'all' | 'multi' | CompSourceKey,
): number {
  if (sourceFilter === 'tactics_tools') {
    const diff = (a.card.tacticsTools?.avgPlace ?? 99) - (b.card.tacticsTools?.avgPlace ?? 99);
    if (diff !== 0) return diff;
    return a.card.name.localeCompare(b.card.name, 'vi');
  }
  if (sourceFilter !== 'all' && sourceFilter !== 'multi') {
    const at = getCardTierEvidence(a.card, sourceFilter).lowTier;
    const bt = getCardTierEvidence(b.card, sourceFilter).lowTier;
    const diff = orderedTierValue(bt) - orderedTierValue(at);
    if (diff !== 0) return diff;
    return a.card.name.localeCompare(b.card.name, 'vi');
  }

  const aRanked = a.eval.rankedSourceCount >= 1 ? 1 : 0;
  const bRanked = b.eval.rankedSourceCount >= 1 ? 1 : 0;
  if (bRanked !== aRanked) return bRanked - aRanked;

  const aAgg = a.eval.aggregateTier ? TIER_VALUE[a.eval.aggregateTier] : (a.eval.hasSituationalAcademy ? -1 : -2);
  const bAgg = b.eval.aggregateTier ? TIER_VALUE[b.eval.aggregateTier] : (b.eval.hasSituationalAcademy ? -1 : -2);
  if (bAgg !== aAgg) return bAgg - aAgg;

  if (b.eval.rankedSourceCount !== a.eval.rankedSourceCount) {
    return b.eval.rankedSourceCount - a.eval.rankedSourceCount;
  }

  const aHigh = a.eval.highestTier ? TIER_VALUE[a.eval.highestTier] : -1;
  const bHigh = b.eval.highestTier ? TIER_VALUE[b.eval.highestTier] : -1;
  if (bHigh !== aHigh) return bHigh - aHigh;

  const aLow = a.eval.lowestTier ? TIER_VALUE[a.eval.lowestTier] : -1;
  const bLow = b.eval.lowestTier ? TIER_VALUE[b.eval.lowestTier] : -1;
  if (bLow !== aLow) return bLow - aLow;

  if (b.eval.observedSourceCount !== a.eval.observedSourceCount) {
    return b.eval.observedSourceCount - a.eval.observedSourceCount;
  }

  return a.card.name.localeCompare(b.card.name, 'vi');
}

interface SourceVote {
  source: VotingSourceKey;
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
 * Scope-aware 3-source consensus & tier aggregator (TFTAcademy · TFT Flex · MetaTFT):
 * - Tactics.Tools stats are NEVER included as a vote.
 * - Single aggregate letter:
 *     3 votes -> median ordinal grade (e.g. S/A/B -> A)
 *     2 votes -> conservative lower grade (e.g. A/B -> B)
 *     1 vote  -> exact published letter (e.g. A -> A, 1/3)
 *     0 votes -> null (unranked / situational X)
 * - TFTAcademy 'X' / 'unranked' count as observed voting-source presence, NEVER as ranked votes.
 * - 'strong' requires 3/3 matching targetPatchId, identical rankScope, clean window, spread <= 1, lowest >= B.
 * - Legacy target patches (outside 19.2 / 19.2b) return 'reference_only' with 0 comparable.
 */
export function evaluateUnifiedConsensus(card: UnifiedComp, targetPatchId: string, includeHotfixes = false): ConsensusEvaluation {
  let observedSourceCount = 0;
  const votes: SourceVote[] = [];
  const otherPatchRefs: OtherPatchSourceRef[] = [];

  let hasSituationalAcademy = false;

  if (card.tftAcademy) {
    if (matchesCompPatch(card.tftAcademy.patchId, targetPatchId, includeHotfixes)) {
      observedSourceCount++;
      if (!card.tftAcademy.isRanked) {
        hasSituationalAcademy = true;
      } else {
        const ordered = toOrderedTier(card.tftAcademy.tier);
        if (ordered) {
          votes.push({
            source: 'tftacademy',
            tier: ordered,
            patchId: card.tftAcademy.patchId,
            rankScope: card.tftAcademy.rankScope,
            windowKind: card.tftAcademy.windowKind,
          });
        }
      }
    } else {
      otherPatchRefs.push({
        source: 'tftacademy',
        label: 'TFTAcademy',
        title: card.tftAcademy.name,
        tier: card.tftAcademy.tier,
        patchId: card.tftAcademy.patchId,
        date: card.tftAcademy.updatedAt,
        sourceUrl: card.tftAcademy.sourceUrl,
      });
    }
  }
  if (card.tftFlex) {
    if (matchesCompPatch(card.tftFlex.patchId, targetPatchId, includeHotfixes)) {
      observedSourceCount++;
      votes.push({
        source: 'tftflex',
        tier: card.tftFlex.tier,
        patchId: card.tftFlex.patchId,
        rankScope: card.tftFlex.rankScope,
        windowKind: card.tftFlex.windowKind,
      });
    } else {
      otherPatchRefs.push({
        source: 'tftflex',
        label: 'TFT Flex',
        title: card.tftFlex.title,
        tier: card.tftFlex.tier,
        patchId: card.tftFlex.patchId,
        date: card.tftFlex.updatedAt,
        sourceUrl: card.tftFlex.sourceUrl,
      });
    }
  }
  if (card.metaTft) {
    if (matchesCompPatch(card.metaTft.patchId, targetPatchId, includeHotfixes)) {
      observedSourceCount++;
      votes.push({
        source: 'metatft',
        tier: card.metaTft.tier,
        patchId: card.metaTft.patchId,
        rankScope: card.metaTft.rankScope,
        windowKind: card.metaTft.windowKind,
      });
    } else {
      otherPatchRefs.push({
        source: 'metatft',
        label: 'MetaTFT',
        title: card.metaTft.title,
        tier: card.metaTft.tier,
        patchId: card.metaTft.patchId,
        avgPlace: card.metaTft.avgPlace,
        date: card.metaTft.capturedAt,
        sourceUrl: card.metaTft.sourceUrl,
      });
    }
  }
  if (card.tacticsTools && !matchesCompPatch(card.tacticsTools.patchId, targetPatchId, includeHotfixes)) {
    otherPatchRefs.push({
      source: 'tactics_tools',
      label: 'Tactics.Tools (số liệu)',
      title: card.tacticsTools.name,
      tier: null,
      patchId: card.tacticsTools.patchId,
      avgPlace: card.tacticsTools.avgPlace,
      date: card.tacticsTools.updatedAt,
      sourceUrl: card.tacticsTools.sourceUrl,
    });
  }

  const hasExactPatchEvidence = observedSourceCount > 0 || matchesCompPatch(card.tacticsTools?.patchId, targetPatchId, includeHotfixes);
  const rankedSourceCount = votes.length;
  const bestGroup = largestSameScopeGroup(votes, targetPatchId);
  const comparableSourceCount = bestGroup.length;

  const vals = votes.map((v) => TIER_VALUE[v.tier]).sort((a, b) => a - b);
  const minVal = vals.length > 0 ? vals[0] : -1;
  const maxVal = vals.length > 0 ? vals[vals.length - 1] : -1;
  const spread = vals.length >= 2 ? maxVal - minVal : 0;

  const highestTier = maxVal >= 0 ? valToTier(maxVal) : null;
  const lowestTier = minVal >= 0 ? valToTier(minVal) : null;

  let aggregateTier: SourceTier | null = null;
  let aggregateRule: ConsensusEvaluation['aggregateRule'] = 'none';
  if (vals.length === 1) {
    aggregateTier = valToTier(vals[0]);
    aggregateRule = 'single_1';
  } else if (vals.length === 2) {
    aggregateTier = valToTier(vals[0]); // Conservative lower of two
    aggregateRule = 'lower_2';
  } else if (vals.length >= 3) {
    aggregateTier = valToTier(vals[Math.floor(vals.length / 2)]); // Median of three
    aggregateRule = 'median_3';
  }

  const medianValue =
    vals.length === 0
      ? -1
      : vals.length % 2 === 1
        ? vals[Math.floor(vals.length / 2)]
        : (vals[vals.length / 2 - 1] + vals[vals.length / 2]) / 2;

  const academyNote =
    hasSituationalAcademy && card.tftAcademy
      ? `TFTAcademy (${targetPatchId}) xếp ${card.tftAcademy.tier === 'X' ? 'X (tình huống)' : 'chưa xếp hạng'} — không tính phiếu hạng. `
      : '';
  const refNote =
    otherPatchRefs.length > 0
      ? ` Tham khảo bản khác (không tính phiếu): ${otherPatchRefs.map((r) => `${r.label} ${r.patchId}`).join(', ')}.`
      : '';
  const voteContext = includeHotfixes ? '' : ` bản ${targetPatchId}`;

  if (isLegacyPatchId(targetPatchId) || (!hasExactPatchEvidence && otherPatchRefs.length > 0)) {
    const patches = [...new Set(otherPatchRefs.map((r) => r.patchId))].join('/');
    return {
      status: 'reference_only',
      aggregateTier: null,
      aggregateRule: 'none',
      observedSourceCount: 0,
      rankedSourceCount: 0,
      comparableSourceCount: 0,
      hasExactPatchEvidence: false,
      otherPatchRefs,
      spread: 0,
      highestTier: null,
      lowestTier: null,
      medianValue: -1,
      hasSituationalAcademy: false,
      reason: `Chỉ tham khảo ${patches || 'bản khác'} — không phải xếp hạng của bản ${targetPatchId}.`,
    };
  }

  if (rankedSourceCount === 0 && !hasSituationalAcademy) {
    return {
      status: 'unranked',
      aggregateTier: null,
      aggregateRule: 'none',
      observedSourceCount,
      rankedSourceCount: 0,
      comparableSourceCount: 0,
      hasExactPatchEvidence,
      otherPatchRefs,
      spread: 0,
      highestTier: null,
      lowestTier: null,
      medianValue: -1,
      hasSituationalAcademy: false,
      reason: (matchesCompPatch(card.tacticsTools?.patchId, targetPatchId, includeHotfixes)
        ? `Chưa có phiếu hạng ở bản ${targetPatchId} — chỉ hiển thị số liệu Tactics.Tools.`
        : `Chưa có phiếu hạng ở bản ${targetPatchId}.`) + refNote,
    };
  }

  if (hasSituationalAcademy && rankedSourceCount === 0) {
    return {
      status: 'situational',
      aggregateTier: null,
      aggregateRule: 'none',
      observedSourceCount,
      rankedSourceCount: 0,
      comparableSourceCount: 0,
      hasExactPatchEvidence,
      otherPatchRefs,
      spread: 0,
      highestTier: null,
      lowestTier: null,
      medianValue: -1,
      hasSituationalAcademy,
      reason: (card.conditionNote || 'Hạng X (Tình huống / điều kiện riêng) — không tính phiếu hạng.') + refNote,
    };
  }

  if (rankedSourceCount === 1) {
    const exactSingle = getExactSingleVoteSourceLabel(card, targetPatchId) ?? `1/3 nguồn (${targetPatchId})`;
    return {
      status: 'single_source',
      aggregateTier,
      aggregateRule,
      observedSourceCount,
      rankedSourceCount,
      comparableSourceCount,
      hasExactPatchEvidence,
      otherPatchRefs,
      spread,
      highestTier,
      lowestTier,
      medianValue,
      hasSituationalAcademy,
      reason: `${academyNote}Chỉ ghi nhận 1/3 phiếu ở bản ${targetPatchId}: ${exactSingle}.${refNote}`,
    };
  }

  if (comparableSourceCount >= 3 && comparableSourceCount === rankedSourceCount && spread <= 1 && minVal >= TIER_VALUE.B) {
    return {
      status: 'strong',
      aggregateTier,
      aggregateRule,
      observedSourceCount,
      rankedSourceCount,
      comparableSourceCount,
      hasExactPatchEvidence,
      otherPatchRefs,
      spread,
      highestTier,
      lowestTier,
      medianValue,
      hasSituationalAcademy,
      reason: `Đủ ${comparableSourceCount}/3 nguồn ${scopeGroupLabel(bestGroup)} cùng bản ${targetPatchId} (${tierRangeText(lowestTier, highestTier)}).${refNote}`,
    };
  }

  if (spread >= 2) {
    return {
      status: 'disagreement',
      aggregateTier,
      aggregateRule,
      observedSourceCount,
      rankedSourceCount,
      comparableSourceCount,
      hasExactPatchEvidence,
      otherPatchRefs,
      spread,
      highestTier,
      lowestTier,
      medianValue,
      hasSituationalAcademy,
      reason: `${academyNote}Chênh lệch ${spread} bậc (${highestTier} vs ${lowestTier}) giữa ${rankedSourceCount}/3 phiếu ở bản ${targetPatchId}.${refNote}`,
    };
  }

  if (comparableSourceCount >= 3 && comparableSourceCount === rankedSourceCount && minVal < TIER_VALUE.B) {
    return {
      status: 'moderate',
      aggregateTier,
      aggregateRule,
      observedSourceCount,
      rankedSourceCount,
      comparableSourceCount,
      hasExactPatchEvidence,
      otherPatchRefs,
      spread,
      highestTier,
      lowestTier,
      medianValue,
      hasSituationalAcademy,
      reason: `${comparableSourceCount}/3 nguồn ${scopeGroupLabel(bestGroup)} cùng bản ${targetPatchId} nhưng ở hạng thấp (${tierRangeText(lowestTier, highestTier)}).${refNote}`,
    };
  }

  if (comparableSourceCount >= 2 && comparableSourceCount === rankedSourceCount) {
    return {
      status: 'moderate',
      aggregateTier,
      aggregateRule,
      observedSourceCount,
      rankedSourceCount,
      comparableSourceCount,
      hasExactPatchEvidence,
      otherPatchRefs,
      spread,
      highestTier,
      lowestTier,
      medianValue,
      hasSituationalAcademy,
      reason: `${academyNote}${comparableSourceCount}/3 nguồn ${scopeGroupLabel(bestGroup)} cùng bản ${targetPatchId} (${tierRangeText(lowestTier, highestTier)}).${refNote}`,
    };
  }

  if (comparableSourceCount < rankedSourceCount && minVal >= TIER_VALUE.B) {
    const groupDetail =
      comparableSourceCount >= 2
        ? `${comparableSourceCount} nguồn ${scopeGroupLabel(bestGroup)} cùng bản ${targetPatchId}; `
        : '';
    return {
      status: 'aligned_diff_scope',
      aggregateTier,
      aggregateRule,
      observedSourceCount,
      rankedSourceCount,
      comparableSourceCount,
      hasExactPatchEvidence,
      otherPatchRefs,
      spread,
      highestTier,
      lowestTier,
      medianValue,
      hasSituationalAcademy,
      reason: `${academyNote}${groupDetail}${rankedSourceCount}/3 phiếu${voteContext} cùng hướng ${tierRangeText(lowestTier, highestTier)}, khác cửa sổ / phương pháp.${refNote}`,
    };
  }

  return {
    status: 'moderate',
    aggregateTier,
    aggregateRule,
    observedSourceCount,
    rankedSourceCount,
    comparableSourceCount,
    hasExactPatchEvidence,
    otherPatchRefs,
    spread,
    highestTier,
    lowestTier,
    medianValue,
    hasSituationalAcademy,
    reason: `${academyNote}Khớp ${rankedSourceCount}/3 phiếu${voteContext} (${tierRangeText(lowestTier, highestTier)}, cùng phạm vi: ${comparableSourceCount}).${refNote}`,
  };
}
