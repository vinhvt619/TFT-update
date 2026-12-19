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
}

export interface UnifiedComp {
  id: string; // Canonical comp ID (active Academy comp.id, unmatched TT comp.id, tftflex-<slug>, or metatft-<rowId>)
  name: string;
  aliasVi: string | null;
  playstyle: string;
  boardSource: 'tftacademy' | 'tactics_tools' | 'tftflex' | 'metatft';
  hasExactBoard: boolean;
  hasEmblem?: boolean;
  board: CompBoardUnit[];
  traits: CompTraitRef[];
  recommendedAugments: string[];
  carries: CompCarry[];
  ttCarries: CompCarry[]; // Statistical item breakdown from Tactics.Tools (supplementary only)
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
  observedSourceCount: number; // Voting sources present (0..3, incl. non-ranked Academy 'X'/'unranked')
  rankedSourceCount: number; // Ordered S/A/B/C/D votes from the 3 voting sources (0..3)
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

function reconcileFlexAgainstLive(
  fx: TftFlexSourceEntry | null,
  hasAuthoritativeFlex: boolean,
  liveFlexBySlug: Map<string, NonNullable<TftSnapshot['comps']['tftFlex']>[number]>,
): { active: TftFlexSourceEntry | null; held: HeldSourceReference | null; matchedSlug: string | null } {
  if (!fx) return { active: null, held: null, matchedSlug: null };
  if (!hasAuthoritativeFlex) return { active: fx, held: null, matchedSlug: fx.slug };

  const live = liveFlexBySlug.get(fx.slug);
  if (!live) {
    return {
      active: null,
      matchedSlug: null,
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
      held: {
        source: 'TFT Flex',
        title: fx.title,
        tier: fx.tier,
        patchId: fx.patchId,
        date: fx.updatedAt,
        sourceUrl: fx.sourceUrl,
        reason: `Cần đối chiếu lại — TFT Flex đã chuyển từ bản ${fx.patchId} sang ${live.patchId}.`,
      },
    };
  }
  const liveCarry = live.carries?.[0]?.unitId ?? null;
  if (fx.expectedCarry && liveCarry && liveCarry !== fx.expectedCarry) {
    return {
      active: null,
      matchedSlug: null,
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
    active: { ...fx, tier: liveTier, patchId: live.patchId, updatedAt: live.updatedAt || fx.updatedAt },
    held: null,
    matchedSlug: fx.slug,
  };
}

function reconcileMetaTftAgainstLive(
  mt: MetaTftSourceEntry | null,
  expectedCoreUnits: string[] | undefined,
  hasAuthoritativeMeta: boolean,
  liveMetaByNormTitle: Map<string, NonNullable<TftSnapshot['comps']['metaTft']>>,
): { active: MetaTftSourceEntry | null; held: HeldSourceReference | null; matchedLiveId: string | null } {
  if (!mt) return { active: null, held: null, matchedLiveId: null };
  if (!hasAuthoritativeMeta) return { active: mt, held: null, matchedLiveId: null };

  const candidates = liveMetaByNormTitle.get(normKey(mt.title)) ?? [];
  const exactMatches = candidates.filter((c) => {
    if (c.patchId !== mt.patchId) return false;
    if (c.hasEmblem) return false;
    if (!expectedCoreUnits || expectedCoreUnits.length === 0) return true;
    const unitSet = new Set(c.board.map((u) => u.unitId));
    return expectedCoreUnits.every((uid) => unitSet.has(uid));
  });

  if (exactMatches.length > 1) {
    return {
      active: null,
      matchedLiveId: null,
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
        ? 'Cần đối chiếu lại — MetaTFT hiện gắn Ấn trên dòng cùng tên.'
        : 'Cần đối chiếu lại — không còn khớp chính xác dòng MetaTFT (tên/tướng cốt lõi/điều kiện Ấn).';
    return {
      active: null,
      matchedLiveId: null,
      held: {
        source: 'MetaTFT',
        title: mt.title,
        tier: mt.tier,
        patchId: mt.patchId,
        date: mt.capturedAt,
        sourceUrl: mt.sourceUrl,
        reason,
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

  // Track ONLY actively verified merged Flex slugs & MetaTFT live row IDs
  const activelyMatchedFlexSlugs = new Set<string>();
  const activelyMatchedMetaIds = new Set<string>();
  const out: UnifiedComp[] = [];

  for (const ac of activeAcademy) {
    const tt = ttByAcademyId.get(ac.id) ?? null;
    const enrich = enrichById.get(ac.id) ?? null;
    const academyEv = buildAcademyEvidence(ac);
    const compat = checkEnrichmentCompatibility(enrich, ac.board, academyEv.tier);

    let flex: TftFlexSourceEntry | null = null;
    let meta: MetaTftSourceEntry | null = null;
    const heldReferences: HeldSourceReference[] = [];

    if (!compat.compatible) {
      heldReferences.push(...buildHeldReferences(enrich, compat.reason!));
    } else {
      const fxRec = reconcileFlexAgainstLive(enrich?.tftFlex ?? null, hasAuthoritativeFlex, liveFlexBySlug);
      flex = fxRec.active;
      if (fxRec.held) heldReferences.push(fxRec.held);
      if (fxRec.matchedSlug) activelyMatchedFlexSlugs.add(fxRec.matchedSlug);

      const mtRec = reconcileMetaTftAgainstLive(enrich?.metaTft ?? null, enrich?.expectedCoreUnits, hasAuthoritativeMeta, liveMetaByNormTitle);
      meta = mtRec.active;
      if (mtRec.held) heldReferences.push(mtRec.held);
      if (mtRec.matchedLiveId) activelyMatchedMetaIds.add(mtRec.matchedLiveId);
    }

    const traits = ac.traits.length > 0 ? ac.traits : (tt?.traits ?? []);
    const votingSourceCount = 1 + (flex ? 1 : 0) + (meta ? 1 : 0);
    const totalSourceCount = votingSourceCount + (tt ? 1 : 0);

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
    const heldReferences: HeldSourceReference[] = [];

    if (!compat.compatible) {
      heldReferences.push(...buildHeldReferences(enrich, compat.reason!));
    } else {
      const fxRec = reconcileFlexAgainstLive(enrich?.tftFlex ?? null, hasAuthoritativeFlex, liveFlexBySlug);
      flex = fxRec.active;
      if (fxRec.held) heldReferences.push(fxRec.held);
      if (fxRec.matchedSlug) activelyMatchedFlexSlugs.add(fxRec.matchedSlug);

      const mtRec = reconcileMetaTftAgainstLive(enrich?.metaTft ?? null, enrich?.expectedCoreUnits, hasAuthoritativeMeta, liveMetaByNormTitle);
      meta = mtRec.active;
      if (mtRec.held) heldReferences.push(mtRec.held);
      if (mtRec.matchedLiveId) activelyMatchedMetaIds.add(mtRec.matchedLiveId);
    }

    const votingSourceCount = (flex ? 1 : 0) + (meta ? 1 : 0);
    const totalSourceCount = votingSourceCount + 1;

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

    out.push({
      id: fx.id,
      name: fxEv.title,
      aliasVi: null,
      playstyle: fx.playstyle || 'Biên tập',
      boardSource: 'tftflex',
      hasExactBoard: false,
      board: fx.board ?? [],
      traits: fx.traits ?? [],
      recommendedAugments: fx.recommendedAugments ?? [],
      carries: fx.carries ?? [],
      ttCarries: [],
      detailCompId: fx.id,
      isSituational: false,
      conditionNote:
        fx.board.length <= 2
          ? 'TFT Flex chỉ hiển thị tướng đại diện trong bảng tổng hợp — mở nguồn gốc để xem đủ đội hình và điều kiện.'
          : 'TFT Flex không kèm tọa độ bàn cờ 4×7 trong bảng tổng hợp — mở nguồn gốc để xem chi tiết xếp cờ.',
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
      searchAliases: [slug.replace(/-/g, ' ')],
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

    out.push({
      id: mt.id,
      name: mtEv.title,
      aliasVi: null,
      playstyle: mt.playstyle || 'Biên tập',
      boardSource: 'metatft',
      hasExactBoard: false,
      hasEmblem: Boolean(mt.hasEmblem),
      board: mt.board ?? [],
      traits: mt.traits ?? [],
      recommendedAugments: [],
      carries: mt.carries ?? [],
      ttCarries: [],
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

function getVoteBreakdownText(card: UnifiedComp): string {
  const parts: string[] = [];
  if (card.tftAcademy) {
    parts.push(`TFTAcademy ${card.tftAcademy.tier === 'unranked' ? '—' : card.tftAcademy.tier} (${card.tftAcademy.patchId})`);
  }
  if (card.tftFlex) {
    parts.push(`TFT Flex ${card.tftFlex.tier} (${card.tftFlex.patchId})`);
  }
  if (card.metaTft) {
    parts.push(`MetaTFT ${card.metaTft.tier} (${card.metaTft.patchId})`);
  }
  return parts.join(' · ');
}

function orderedTierValue(tier: AcademyTier): number {
  if (tier === 'X' || tier === 'unranked') return -1;
  return TIER_VALUE[tier];
}

/**
 * Shared badge helper for unified 3-source voting and single-source views:
 * - Combined ('all' / 'multi'): single transparent aggregate letter (median of 3, lower of 2, exact of 1) + 'k/3'.
 * - Single voting provider ('tftacademy' / 'tftflex' / 'metatft'): exact published letter of that provider.
 * - 'tactics_tools': NEVER shows a fake S–D tier — shows '—' ('Số liệu TT').
 */
export function getCardTierEvidence(
  card: UnifiedComp,
  sourceFilter: 'all' | 'multi' | CompSourceKey = 'all',
  targetPatchId = '19.2b',
  precomputedEval?: ConsensusEvaluation,
): CardTierEvidence {
  if (sourceFilter === 'tactics_tools') {
    return {
      label: '—',
      subLabel: 'Số liệu',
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
        ? `Số liệu Tactics.Tools (${card.tacticsTools.patchId} · Hạng TB ${card.tacticsTools.avgPlace.toFixed(2)}) — không tính phiếu xếp hạng S–D`
        : 'Không có số liệu Tactics.Tools',
    };
  }
  if (sourceFilter === 'tftacademy' && card.tftAcademy) {
    const t = card.tftAcademy.tier;
    const isSit = t === 'X';
    const ordered = toOrderedTier(t);
    return {
      label: t === 'unranked' ? '—' : t,
      subLabel: null,
      aggregateTier: ordered,
      lowTier: t,
      highTier: t,
      rangeLabel: null,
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
      aggregateTier: t,
      lowTier: t,
      highTier: t,
      rangeLabel: null,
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
      aggregateTier: t,
      lowTier: t,
      highTier: t,
      rangeLabel: null,
      isRange: false,
      isSituational: false,
      rankedCount: 1,
      observedCount: 1,
      sourceLabel: `MetaTFT (${card.metaTft.patchId})`,
      tooltip: `Hạng MetaTFT thủ công (${card.metaTft.patchId} · KC+ 3 ngày): ${t}`,
    };
  }

  // Combined view ('all' / 'multi'): strictly derived from the 3 voting sources only
  const ev = precomputedEval ?? evaluateUnifiedConsensus(card, targetPatchId);
  const isLegacyRef = ev.status === 'reference_only';
  const refSuffix = isLegacyRef ? ` · Chỉ tham khảo 19.2/19.2b (không phải hạng của ${targetPatchId})` : '';
  const sitFlag = Boolean(card.isSituational || ev.hasSituationalAcademy);
  const xSuffix = ev.hasSituationalAcademy ? ' · TFTAcademy xếp X (tình huống, không tính phiếu)' : '';
  const breakdown = getVoteBreakdownText(card);

  if (ev.rankedSourceCount === 0 || !ev.aggregateTier || !ev.lowestTier || !ev.highestTier) {
    const hasX = card.tftAcademy?.tier === 'X';
    const hasTt = card.tacticsTools !== null;
    return {
      label: hasX ? 'X' : '—',
      subLabel: null,
      aggregateTier: null,
      lowTier: hasX ? 'X' : 'unranked',
      highTier: hasX ? 'X' : 'unranked',
      rangeLabel: null,
      isRange: false,
      isSituational: hasX || Boolean(card.isSituational),
      rankedCount: 0,
      observedCount: ev.observedSourceCount,
      sourceLabel: hasX
        ? 'TFTAcademy (Tình huống)'
        : hasTt
          ? 'Chưa xếp hạng · Số liệu Tactics.Tools'
          : 'Chưa xếp hạng',
      tooltip: hasX
        ? `TFTAcademy xếp X (tình huống / điều kiện riêng) — không quy đổi sang thang S–D${refSuffix}`
        : hasTt
          ? `Chưa có phiếu xếp hạng từ TFTAcademy / TFT Flex / MetaTFT — chỉ có số liệu Tactics.Tools (${card.tacticsTools?.avgPlace.toFixed(2)})${refSuffix}`
          : `Chưa có phiếu xếp hạng từ 3 nguồn${refSuffix}`,
    };
  }

  const ruleText =
    ev.aggregateRule === 'median_3'
      ? 'trung vị 3/3 nguồn'
      : ev.aggregateRule === 'lower_2'
        ? 'mức thấp hơn trong 2/3 nguồn'
        : '1/3 nguồn';
  const isRange = ev.lowestTier !== ev.highestTier;
  const rangeLabel = isRange ? `${ev.lowestTier}–${ev.highestTier}` : null;
  const tooltip = `Hạng tổng hợp: ${ev.aggregateTier} (${ruleText}${rangeLabel ? ` · khoảng ${rangeLabel}` : ''}) — ${breakdown}${xSuffix}${refSuffix}`;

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
    sourceLabel: `3 nguồn (${ev.rankedSourceCount}/3)`,
    tooltip,
  };
}

/**
 * Checks whether a card matches the tier filter:
 * - Combined ('all' / 'multi'): strictly matches the 3-source aggregateTier (or 'X' / 'unranked').
 *   Tactics.Tools stats NEVER affect the combined tier filter!
 * - Single voting source ('tftacademy' / 'tftflex' / 'metatft'): exact provider tier.
 * - 'tactics_tools': no S–D voting tiers (returns true only for 'all' or 'unranked').
 */
export function cardMatchesTierFilter(
  card: UnifiedComp,
  tierFilter: 'all' | AcademyTier,
  sourceFilter: 'all' | 'multi' | CompSourceKey,
  targetPatchId = '19.2b',
  precomputedEval?: ConsensusEvaluation,
): boolean {
  if (tierFilter === 'all') return true;
  if (sourceFilter === 'tactics_tools') return tierFilter === 'unranked';
  if (sourceFilter === 'tftacademy') return card.tftAcademy?.tier === tierFilter;
  if (sourceFilter === 'tftflex') return card.tftFlex?.tier === tierFilter;
  if (sourceFilter === 'metatft') return card.metaTft?.tier === tierFilter;

  const ev = precomputedEval ?? evaluateUnifiedConsensus(card, targetPatchId);
  if (tierFilter === 'X') {
    return card.tftAcademy?.tier === 'X';
  }
  if (tierFilter === 'unranked') {
    return ev.rankedSourceCount === 0 && card.tftAcademy?.tier !== 'X';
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
export function evaluateUnifiedConsensus(card: UnifiedComp, targetPatchId: string): ConsensusEvaluation {
  let observedSourceCount = 0;
  const votes: SourceVote[] = [];

  const hasSituationalAcademy = Boolean(card.tftAcademy && !card.tftAcademy.isRanked);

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
      ? `TFTAcademy xếp ${card.tftAcademy.tier === 'X' ? 'X (tình huống)' : 'chưa xếp hạng'} — không tính phiếu hạng. `
      : '';

  if (isLegacyPatchId(targetPatchId)) {
    return {
      status: 'reference_only',
      aggregateTier,
      aggregateRule,
      observedSourceCount,
      rankedSourceCount,
      comparableSourceCount: 0,
      spread,
      highestTier,
      lowestTier,
      medianValue,
      hasSituationalAcademy,
      reason: `Chỉ tham khảo 19.2/19.2b — không phải xếp hạng của bản ${targetPatchId}.`,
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
      spread: 0,
      highestTier: null,
      lowestTier: null,
      medianValue: -1,
      hasSituationalAcademy: false,
      reason: card.tacticsTools
        ? 'Chưa có phiếu hạng từ 3 nguồn (TFTAcademy / TFT Flex / MetaTFT) — chỉ hiển thị số liệu Tactics.Tools.'
        : 'Chưa có phiếu hạng từ 3 nguồn.',
    };
  }

  if (card.isSituational || (hasSituationalAcademy && rankedSourceCount === 0)) {
    return {
      status: 'situational',
      aggregateTier,
      aggregateRule,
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

  if (rankedSourceCount === 1) {
    return {
      status: 'single_source',
      aggregateTier,
      aggregateRule,
      observedSourceCount,
      rankedSourceCount,
      comparableSourceCount,
      spread,
      highestTier,
      lowestTier,
      medianValue,
      hasSituationalAcademy,
      reason: `${academyNote}Chỉ ghi nhận 1/3 phiếu hạng (thiếu nguồn không đồng nghĩa đội hình yếu).`,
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
      spread,
      highestTier,
      lowestTier,
      medianValue,
      hasSituationalAcademy,
      reason: `Đủ ${comparableSourceCount}/3 nguồn ${scopeGroupLabel(bestGroup)} cùng bản ${targetPatchId} (${tierRangeText(lowestTier, highestTier)}).`,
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
      spread,
      highestTier,
      lowestTier,
      medianValue,
      hasSituationalAcademy,
      reason: `${academyNote}Chênh lệch ${spread} bậc (${highestTier} vs ${lowestTier}) giữa ${rankedSourceCount}/3 phiếu hạng.`,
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
      spread,
      highestTier,
      lowestTier,
      medianValue,
      hasSituationalAcademy,
      reason: `${comparableSourceCount}/3 nguồn ${scopeGroupLabel(bestGroup)} cùng bản ${targetPatchId} nhưng ở hạng thấp (${tierRangeText(lowestTier, highestTier)}).`,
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
      spread,
      highestTier,
      lowestTier,
      medianValue,
      hasSituationalAcademy,
      reason: `${academyNote}${comparableSourceCount}/3 nguồn ${scopeGroupLabel(bestGroup)} cùng bản ${targetPatchId} (${tierRangeText(lowestTier, highestTier)}).`,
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
      spread,
      highestTier,
      lowestTier,
      medianValue,
      hasSituationalAcademy,
      reason: `${academyNote}${groupDetail}${rankedSourceCount}/3 phiếu hạng cùng hướng ${tierRangeText(lowestTier, highestTier)}, khác bản vá / cửa sổ / phương pháp.`,
    };
  }

  return {
    status: 'moderate',
    aggregateTier,
    aggregateRule,
    observedSourceCount,
    rankedSourceCount,
    comparableSourceCount,
    spread,
    highestTier,
    lowestTier,
    medianValue,
    hasSituationalAcademy,
    reason: `${academyNote}Khớp ${rankedSourceCount}/3 phiếu hạng (${tierRangeText(lowestTier, highestTier)}, cùng phạm vi: ${comparableSourceCount}).`,
  };
}
