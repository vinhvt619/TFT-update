export const SET19_PATCH_RE = /^19\.\d+[a-z]?$/;

export const KNOWN_TT_PATCH_CODES = {
  16243: '19.1d',
  16250: '19.2',
};

export const UNIT_ID_ALIASES = {
  DA_KaiSa19: 'DA_Kaisa19',
};

export const VALID_TFTA_TIERS = new Set(['S', 'A', 'B', 'C', 'X']);

export class ValidationError extends Error {
  constructor(message, code = 'validation_failed') {
    super(message);
    this.name = 'ValidationError';
    this.code = code;
  }
}

export function assertValid(condition, message, code = 'validation_failed') {
  if (!condition) throw new ValidationError(message, code);
}

export function canonUnitId(uid) {
  return UNIT_ID_ALIASES[uid] || uid;
}

export function extractSvelteKitPatch(metaJson) {
  const nodes = metaJson?.nodes;
  if (!Array.isArray(nodes)) return null;
  for (const node of nodes) {
    const arr = node?.data;
    if (!Array.isArray(arr)) continue;
    for (const item of arr) {
      if (item && typeof item === 'object' && typeof item.patch === 'number') {
        const val = arr[item.patch];
        if (typeof val === 'string') return val.trim();
      }
    }
  }
  return null;
}

export function tierFromPlace(place) {
  if (place < 4.1) return 'S';
  if (place <= 4.25) return 'A';
  if (place <= 4.4) return 'B';
  return 'C';
}

const STYLE_MAP_VI = {
  '1-Cost Reroll': 'Reroll 1 vàng',
  '2-Cost Reroll': 'Reroll 2 vàng',
  '3-Cost Reroll': 'Reroll 3 vàng',
  'Fast 8': 'Lên 8 nhanh',
  'Fast 9': 'Lên 9 nhanh',
  'Fast 10': 'Lên 10 nhanh',
  'Slow Roll': 'Chậm roll',
  Standard: 'Tiêu chuẩn',
  Flex: 'Linh hoạt',
  'Level 7': 'Cấp 7',
  'Level 8': 'Cấp 8',
  'Level 9': 'Cấp 9',
  Augment: 'Theo lõi',
};

export function translateStyle(style) {
  if (!style) return 'Khác';
  if (STYLE_MAP_VI[style]) return STYLE_MAP_VI[style];
  return style
    .replace(/(\d)-Cost Reroll/i, 'Reroll $1 vàng')
    .replace(/Fast (\d+)/i, 'Lên $1 nhanh');
}

export function classifyItemCategory(id, tftaItemCatMap) {
  if (tftaItemCatMap && tftaItemCatMap.has(id)) return tftaItemCatMap.get(id);
  const low = id.toLowerCase();
  if (low.includes('emblem')) return 'emblem';
  if (low.includes('artifact') || low.includes('ornn')) return 'artifact';
  if (low.includes('radiant')) return 'radiant';
  if (low.includes('tactician') || low.includes('spatula') || low.includes('fryingpan')) return 'other';
  if (low.includes('support')) return 'other';
  return 'craftable';
}

export function discoverDdragonVersion(versions, fallbackVersion = '16.24.1') {
  assertValid(Array.isArray(versions) && versions.length > 0, 'Data Dragon versions.json is empty');
  const set19Compatible = versions.filter((v) => typeof v === 'string' && /^16\.\d+\.\d+$/.test(v));
  if (set19Compatible.length > 0) return set19Compatible[0];
  if (versions.includes(fallbackVersion)) return fallbackVersion;
  throw new ValidationError(
    `No compatible 16.x Data Dragon version found (latest=${versions[0]})`,
    'needs_review',
  );
}

export function validateDictionaries({ champions, items, traits, augments }) {
  const champCount = Object.keys(champions || {}).length;
  const set19ChampCount = Object.keys(champions || {}).filter((id) => id.includes('19')).length;
  const itemCount = Object.keys(items || {}).length;
  const traitCount = Object.keys(traits || {}).length;
  const augCount = Object.keys(augments || {}).length;
  assertValid(set19ChampCount >= 50, `Expected >= 50 Set 19 champions in Data Dragon, got ${set19ChampCount} (total ${champCount})`);
  assertValid(itemCount >= 40, `Expected >= 40 items in Data Dragon, got ${itemCount}`);
  assertValid(traitCount >= 20, `Expected >= 20 traits in Data Dragon, got ${traitCount}`);
  assertValid(augCount >= 100, `Expected >= 100 augments in Data Dragon, got ${augCount}`);
  return { champions: champCount, set19Champions: set19ChampCount, items: itemCount, traits: traitCount, augments: augCount };
}

export function transformTftAcademy({
  compsRaw,
  compsPatch,
  itemsRaw,
  itemsPatch,
  augsRaw,
  augsPatch,
  expectedSet = 19,
  augmentsDict = {},
  hotfixDateCutoff = '2026-12-18',
}) {
  assertValid(
    typeof compsPatch === 'string' && SET19_PATCH_RE.test(compsPatch),
    `TFTAcademy comps patch "${compsPatch}" is outside supported Set ${expectedSet} pattern`,
    'needs_review',
  );
  assertValid(
    typeof itemsPatch === 'string' && SET19_PATCH_RE.test(itemsPatch),
    `TFTAcademy items patch "${itemsPatch}" is outside supported Set ${expectedSet} pattern`,
    'needs_review',
  );
  assertValid(
    typeof augsPatch === 'string' && SET19_PATCH_RE.test(augsPatch),
    `TFTAcademy augments patch "${augsPatch}" is outside supported Set ${expectedSet} pattern`,
    'needs_review',
  );
  assertValid(
    Array.isArray(compsRaw?.guides) &&
      compsRaw.guides.length > 0 &&
      compsRaw.guides.every((g) => g.set === expectedSet),
    `TFTAcademy comps contains guides outside Set ${expectedSet}`,
    'needs_review',
  );

  const itemCatMap = {
    craftables: 'craftable',
    ornns: 'artifact',
    radiants: 'radiant',
    emblems: 'emblem',
  };
  const tftaItemLatestByType = new Map();
  for (const row of itemsRaw?.items_tierlists || []) {
    if (!itemCatMap[row.type]) continue;
    const prev = tftaItemLatestByType.get(row.type);
    if (!prev || row.updated > prev.updated) {
      tftaItemLatestByType.set(row.type, row);
    }
  }
  const tftaItemTierMap = new Map();
  const tftaItemCatMap = new Map();
  let itemsUpdatedAt = '';
  for (const [type, row] of tftaItemLatestByType.entries()) {
    if (row.updated && row.updated > itemsUpdatedAt) itemsUpdatedAt = row.updated;
    const cat = itemCatMap[type];
    for (const [tier, ids] of Object.entries(row.tier || {})) {
      if (!['S', 'A', 'B', 'C'].includes(tier)) continue;
      for (const id of ids || []) {
        if (!id || /CHANGEME/i.test(id)) continue;
        tftaItemCatMap.set(id, cat);
        if (!tftaItemTierMap.has(id)) {
          tftaItemTierMap.set(id, tier);
        }
      }
    }
  }
  assertValid(tftaItemTierMap.size >= 20, `Expected >= 20 TFTAcademy item tiers, got ${tftaItemTierMap.size}`);

  const rarityMap = { 1: 'silver', 2: 'gold', 3: 'prismatic' };
  const tftaAugMap = new Map();
  const seenAugBuckets = new Set();
  let augmentsUpdatedAt = '';
  for (const row of augsRaw?.augments_tierlists || []) {
    assertValid(row.set === expectedSet, `TFTAcademy augment row has unexpected set: ${row.set}`, 'needs_review');
    const bucketKey = `${row.augmenttier}-${row.stage}`;
    assertValid(!seenAugBuckets.has(bucketKey), `Duplicate TFTAcademy augment tierlist bucket: ${bucketKey}`);
    seenAugBuckets.add(bucketKey);
    if (row.updated && row.updated > augmentsUpdatedAt) augmentsUpdatedAt = row.updated;
    const rarity = rarityMap[row.augmenttier];
    const stage = row.stage;
    if (!rarity || !stage) continue;
    for (const [tier, ids] of Object.entries(row.tier || {})) {
      if (!['S', 'A', 'B', 'C', 'X'].includes(tier)) continue;
      for (const id of ids || []) {
        if (!id || /CHANGEME/i.test(id)) continue;
        if (!tftaAugMap.has(id)) {
          tftaAugMap.set(id, { rarity, tiersByStage: {} });
        }
        const entry = tftaAugMap.get(id);
        entry.tiersByStage[stage] = tier;
      }
    }
  }
  assertValid(tftaAugMap.size >= 50, `Expected >= 50 TFTAcademy augment tiers, got ${tftaAugMap.size}`);

  const allGuides = compsRaw.guides;
  const activeGuides = allGuides.filter((g) => g.isPublic === true);
  const excludedInactiveCount = allGuides.length - activeGuides.length;
  const seenIds = new Set();

  const comps = activeGuides.map((g) => {
    const seenBoardIdx = new Set();
    const units = (g.finalComp || []).map((u) => {
      const bi = u.boardIndex;
      if (bi !== undefined && bi !== null) {
        assertValid(
          typeof bi === 'number' && Number.isInteger(bi) && bi >= 0 && bi <= 27,
          `Invalid boardIndex ${bi} on TFTAcademy comp "${g.title}" (${u.apiName})`,
        );
        assertValid(!seenBoardIdx.has(bi), `Duplicate boardIndex ${bi} on TFTAcademy comp "${g.title}"`);
        seenBoardIdx.add(bi);
      }
      return {
        unitId: canonUnitId(u.apiName),
        stars: u.stars ?? 2,
        isCarry: Array.isArray(u.items) && u.items.length >= 2,
        items: Array.isArray(u.items) ? u.items.slice(0, 3) : [],
        boardIndex: typeof bi === 'number' ? bi : null,
      };
    });
    const carries = units
      .filter((u) => u.items.length > 0)
      .slice(0, 3)
      .map((u) => ({
        unitId: u.unitId,
        avgItems: null,
        items: u.items.map((itemId) => ({ itemId, count: null, place: null, top4Rate: null })),
      }));
    const recAugs = (g.augments || [])
      .filter((a) => a && a.apiName && !a.disabled)
      .slice(0, 6)
      .map((a) => a.apiName);

    const slug = typeof g.compSlug === 'string' && g.compSlug.trim() ? g.compSlug.trim() : null;
    const stableKey = slug || (typeof g.id === 'string' && g.id.trim() ? g.id.trim() : null);
    assertValid(Boolean(stableKey), `Active TFTAcademy comp "${g.title}" lacks both compSlug and id`);
    const compId = `tfta-${stableKey}`;
    assertValid(!seenIds.has(compId), `Duplicate active TFTAcademy comp id: ${compId}`);
    seenIds.add(compId);

    const rawTier = typeof g.tier === 'string' ? g.tier.trim().toUpperCase() : '';
    const tier = VALID_TFTA_TIERS.has(rawTier) ? rawTier : 'unranked';
    const updatedAt = typeof g.updated === 'string' ? g.updated : null;
    const mayIncludeHotfix = Boolean(
      compsPatch.endsWith('b') || (updatedAt && updatedAt >= hotfixDateCutoff),
    );

    return {
      id: compId,
      source: 'tftacademy',
      patchId: compsPatch,
      rankScope: 'Biên tập',
      queue: null,
      name: g.title,
      tier,
      tierSource: 'editorial',
      playstyle: translateStyle(g.style),
      dateRange: null,
      mayIncludeHotfix,
      updatedAt,
      isPublic: true,
      stats: null,
      traits: [],
      board: units,
      carries,
      recommendedAugments: recAugs,
      sourceUrl: slug ? `https://tftacademy.com/tierlist/comps/${slug}` : 'https://tftacademy.com/tierlist/comps',
    };
  });
  assertValid(comps.length > 0, 'Expected at least 1 active (isPublic === true) TFTAcademy comp');

  const augmentTiers = [];
  for (const [id, data] of tftaAugMap.entries()) {
    if (!augmentsDict[id]) continue;
    augmentTiers.push({
      id,
      rarity: data.rarity,
      tiersByStage: data.tiersByStage,
      source: 'tftacademy',
      patchId: augsPatch,
      sourceUrl: 'https://tftacademy.com/tierlist/augments',
    });
  }
  const tierRank = { S: 0, A: 1, B: 2, C: 3 };
  augmentTiers.sort((a, b) => {
    const ta = tierRank[a.tiersByStage.All || a.tiersByStage['2-1'] || a.tiersByStage['3-2'] || a.tiersByStage['4-2']] ?? 9;
    const tb = tierRank[b.tiersByStage.All || b.tiersByStage['2-1'] || b.tiersByStage['3-2'] || b.tiersByStage['4-2']] ?? 9;
    if (ta !== tb) return ta - tb;
    return (augmentsDict[a.id]?.nameVi || a.id).localeCompare(augmentsDict[b.id]?.nameVi || b.id, 'vi');
  });

  return {
    compsPatch,
    itemsPatch,
    augsPatch,
    comps,
    excludedInactiveCount,
    items: Object.fromEntries(tftaItemTierMap.entries()),
    itemCategories: tftaItemCatMap,
    augments: augmentTiers,
    itemsUpdatedAt,
    augmentsUpdatedAt,
  };
}

export function buildCompNameVi(traits, carryUnits, championsById, traitsById) {
  const topTraitId = traits?.[0]?.[0];
  const topTrait = topTraitId ? traitsById.get(topTraitId)?.nameVi : '';
  const carryNames = carryUnits
    .slice(0, 2)
    .map(([uid]) => championsById.get(uid)?.nameVi || uid.replace(/^DA_|19$/g, ''));
  const bodyguard = traits?.find((t) => t[0] === 'DA_Bodyguard19');
  const headlineTrait =
    bodyguard && carryUnits.some((c) => c[0] === 'DA_Jax19')
      ? traitsById.get('DA_Bodyguard19')?.nameVi || topTrait
      : topTrait;
  return [headlineTrait, carryNames.join(' & ')].filter(Boolean).join(' ');
}

export function normalizeTtStatsBucket(statsObj, patchCode, sourceUrl, rankScope = 'Kim Cương+', queue = 1100) {
  assertValid(statsObj && typeof statsObj.totalEntries === 'number' && statsObj.totalEntries >= 1000, `Tactics.Tools bucket ${patchCode} has invalid totalEntries: ${statsObj?.totalEntries}`);
  const unitStats = {};
  for (const [rawUid, u] of Object.entries(statsObj.units || {})) {
    if (!u || typeof u.count !== 'number') continue;
    const uid = canonUnitId(rawUid);
    unitStats[uid] = {
      unitId: uid,
      count: u.count,
      place: Number(u.place.toFixed(2)),
      top4: Number(u.top4.toFixed(2)),
      won: Number(u.won.toFixed(2)),
      topItems: Array.isArray(u.topItems) ? u.topItems.slice(0, 5) : [],
      starCount: u.starCount ?? null,
      starPlace: typeof u.starPlace === 'number' ? Number(u.starPlace.toFixed(2)) : null,
      starTop4: typeof u.starTop4 === 'number' ? Number(u.starTop4.toFixed(2)) : null,
      starWon: typeof u.starWon === 'number' ? Number(u.starWon.toFixed(2)) : null,
    };
  }
  const itemStats = {};
  const rawItems = Array.isArray(statsObj.items) ? statsObj.items : Object.values(statsObj.items || {});
  for (const it of rawItems) {
    if (!it || !it.itemId || typeof it.count !== 'number') continue;
    itemStats[it.itemId] = {
      itemId: it.itemId,
      count: it.count,
      place: Number(it.place.toFixed(2)),
      top4: Number(it.top4.toFixed(2)),
      won: Number(it.won.toFixed(2)),
      topUsers: Array.isArray(it.topUsers)
        ? it.topUsers
            .filter((pair) => Array.isArray(pair) && pair.length >= 2)
            .slice(0, 3)
            .map(([uid, delta]) => ({ unitId: canonUnitId(uid), delta: Number(delta.toFixed(2)) }))
        : [],
    };
  }
  assertValid(Object.keys(unitStats).length >= 50, `Tactics.Tools bucket ${patchCode} has too few units: ${Object.keys(unitStats).length}`);
  return {
    provider: 'Tactics.Tools',
    providerPatchCode: patchCode,
    rankScope,
    queue,
    totalEntries: statsObj.totalEntries,
    lastUpdated: new Date(statsObj.lastUpdated * 1000).toISOString(),
    sourceUrl,
    units: unitStats,
    items: itemStats,
  };
}

export function isOlderThanExisting(incomingIso, existingIso) {
  if (!incomingIso || !existingIso) return false;
  const inc = Date.parse(String(incomingIso).replace(' ', 'T'));
  const ext = Date.parse(String(existingIso).replace(' ', 'T'));
  if (Number.isNaN(inc) || Number.isNaN(ext)) return false;
  return inc < ext;
}

function champSetEqual(aIds, bIds) {
  const aSet = new Set(aIds);
  const bSet = new Set(bIds);
  if (aSet.size === 0 || aSet.size !== bSet.size) return false;
  for (const id of aSet) {
    if (!bSet.has(id)) return false;
  }
  return true;
}

/**
 * Safe variant-preserving TT -> TFTAcademy link check:
 * - Preserves an existing verified equivalentCompId ONLY while:
 *   1. Target Academy comp is active public and NOT conditional tier 'X'.
 *   2. Previous TT cluster champion set === current TT cluster champion set.
 *   3. Current TT cluster champion set === target Academy champion set.
 * - Never auto-merges a brand-new TT cluster by champion set alone (emits unverifiedLinks for manual review).
 */
export function preserveVerifiedTtLinks(ttComps, prevTtComps, tftaComps, championsDict) {
  const prevById = new Map((prevTtComps || []).map((c) => [c.id, c]));
  const acadById = new Map((tftaComps || []).filter((c) => c.isPublic === true).map((c) => [c.id, c]));
  const detached = [];
  const newCandidates = [];

  const linked = ttComps.map((tt) => {
    const ttChamps = (tt.board || []).map((u) => u.unitId).filter((id) => Boolean(championsDict[id]));
    const prev = prevById.get(tt.id);

    if (prev && prev.equivalentCompId) {
      const target = acadById.get(prev.equivalentCompId);
      const prevChamps = (prev.board || []).map((u) => u.unitId).filter((id) => Boolean(championsDict[id]));
      const targetChamps = target ? (target.board || []).map((u) => u.unitId).filter((id) => Boolean(championsDict[id])) : [];
      if (
        target &&
        target.tier !== 'X' &&
        champSetEqual(prevChamps, ttChamps) &&
        champSetEqual(ttChamps, targetChamps)
      ) {
        return { ...tt, equivalentCompId: target.id };
      }
      detached.push({ ttId: tt.id, prevEquivalentCompId: prev.equivalentCompId, reason: target?.tier === 'X' ? 'target turned situational X' : 'board units changed or target removed' });
      return { ...tt, equivalentCompId: null };
    }

    // Never auto-merge newly appearing TT clusters by champion set alone; surface as review candidate
    const candidate = (tftaComps || []).find((tf) => {
      if (tf.isPublic !== true || tf.tier === 'X') return false;
      const tfChamps = (tf.board || []).map((u) => u.unitId).filter((id) => Boolean(championsDict[id]));
      return champSetEqual(ttChamps, tfChamps);
    });
    if (candidate && (!prev || prev.equivalentCompId !== null)) {
      newCandidates.push({ ttId: tt.id, candidateAcademyId: candidate.id });
    }
    return { ...tt, equivalentCompId: null };
  });

  return { comps: linked, detached, newCandidates };
}

/**
 * Backward-compatible alias used in strict unit-set tests when comparing verified sets directly.
 */
export function attachTtEquivalentLinks(ttComps, tftaComps, championsDict, prevTtComps = null) {
  if (prevTtComps) {
    return preserveVerifiedTtLinks(ttComps, prevTtComps, tftaComps, championsDict).comps;
  }
  return ttComps.map((tt) => ({ ...tt, equivalentCompId: null }));
}

/**
 * Audit curated enrichments against live canonical boards to detect silent board drift
 * (missing canonical comp or missing expectedCoreUnits) before trusting carried votes.
 */
export function auditCuratedEnrichments(curated, tftaComps, ttComps) {
  const acadById = new Map((tftaComps || []).filter((c) => c.isPublic === true).map((c) => [c.id, c]));
  const ttById = new Map((ttComps || []).map((c) => [c.id, c]));
  const warnings = [];

  for (const enrich of curated.enrichments || []) {
    const live = acadById.get(enrich.canonicalId) || ttById.get(enrich.canonicalId);
    if (!live) {
      warnings.push(`Curated canonicalId "${enrich.canonicalId}" not found in active live boards (needs_review).`);
      continue;
    }
    if (Array.isArray(enrich.expectedCoreUnits) && enrich.expectedCoreUnits.length > 0) {
      const boardSet = new Set((live.board || []).map((u) => u.unitId));
      const missing = enrich.expectedCoreUnits.filter((uid) => !boardSet.has(uid));
      if (missing.length > 0) {
        warnings.push(`Curated "${enrich.canonicalId}" drifted — missing core units: ${missing.join(', ')} (needs_review).`);
      }
    }
    if (live.source === 'tftacademy' && live.tier === 'X' && !enrich.isSituational) {
      warnings.push(`Curated "${enrich.canonicalId}" moved to situational tier X on TFTAcademy (needs_review).`);
    }
  }
  return warnings;
}

export function transformTacticsTools({
  trendsPP,
  compsPP,
  trendsUrl = 'https://tactics.tools/trends/latest',
  compsUrl = 'https://tactics.tools/team-compositions',
  championsDict,
  traitsDict,
  knownPatchCodes = KNOWN_TT_PATCH_CODES,
  expectedRankGroup = 1,
  expectedQueue = 1100,
  hotfix192bDateIso = '2026-12-18T00:00:00.000Z',
}) {
  assertValid(trendsPP?.prevPatch && trendsPP?.currPatch, 'Missing prevPatch/currPatch on Tactics.Tools trends');
  assertValid(
    compsPP?.aperture?.rankGroup === expectedRankGroup,
    `Tactics.Tools rankGroup is ${compsPP?.aperture?.rankGroup} (expected ${expectedRankGroup} Diamond+)`,
    'needs_review',
  );
  assertValid(
    compsPP?.aperture?.queue === expectedQueue,
    `Tactics.Tools queue is ${compsPP?.aperture?.queue} (expected ${expectedQueue} Ranked)`,
    'needs_review',
  );

  const prevLabel = knownPatchCodes[trendsPP.prevPatch];
  const currLabel = knownPatchCodes[trendsPP.currPatch];
  const compsPatchCode = compsPP.aperture?.patch?._0;
  const compsLabel = knownPatchCodes[compsPatchCode];

  assertValid(
    Boolean(prevLabel),
    `Unknown Tactics.Tools prevPatch code ${trendsPP.prevPatch} — add mapping to KNOWN_TT_PATCH_CODES after reviewing patch notes`,
    'needs_review',
  );
  assertValid(
    Boolean(currLabel),
    `Unknown Tactics.Tools currPatch code ${trendsPP.currPatch} — add mapping to KNOWN_TT_PATCH_CODES after reviewing patch notes`,
    'needs_review',
  );
  assertValid(
    Boolean(compsLabel) && compsPatchCode === trendsPP.currPatch,
    `Tactics.Tools comps patch code ${compsPatchCode} unknown or mismatched with trends currPatch ${trendsPP.currPatch}`,
    'needs_review',
  );

  const groups = compsPP.initialData?.groups || [];
  assertValid(groups.length >= 1, 'Tactics.Tools initialData.groups is empty');

  const prevBucket = normalizeTtStatsBucket(trendsPP.pastStats, trendsPP.prevPatch, trendsUrl);
  const currBucket = normalizeTtStatsBucket(trendsPP.currStats, trendsPP.currPatch, trendsUrl);

  const championsById = new Map(Object.entries(championsDict));
  const traitsById = new Map(Object.entries(traitsDict));

  const ttComps = groups.map((g, idx) => {
    const full = g.full;
    const total = full.count || 1;
    const top4Rate = Number(((full.top4 / total) * 100).toFixed(1));
    const winRate = Number(((full.win / total) * 100).toFixed(1));
    const avgPlace = Number(full.place.toFixed(2));
    const boardUnitIds = (full.comps?.[0]?.units || []).map(canonUnitId);
    const starMap = Object.fromEntries(Object.entries(full.starUnits || {}).map(([k, v]) => [canonUnitId(k), v]));
    const carryList = (full.carryUnits || []).slice(0, 3).map(([uid, avg]) => [canonUnitId(uid), avg]);

    const rawUnitItems = Array.isArray(full.unitItems) ? full.unitItems : Object.values(full.unitItems || {});
    const unitItemsGrouped = {};
    for (const ui of rawUnitItems) {
      if (!ui || !ui.unitId || !ui.itemId || !ui.count) continue;
      const uid = canonUnitId(ui.unitId);
      if (!unitItemsGrouped[uid]) unitItemsGrouped[uid] = [];
      unitItemsGrouped[uid].push({
        itemId: ui.itemId,
        count: ui.count,
        place: Number(ui.place.toFixed(2)),
        top4Rate: Number(((ui.top4 / ui.count) * 100).toFixed(1)),
      });
    }
    for (const uid of Object.keys(unitItemsGrouped)) {
      unitItemsGrouped[uid].sort((a, b) => b.count - a.count);
      unitItemsGrouped[uid] = unitItemsGrouped[uid].slice(0, 5);
    }

    const activeTraits = (full.traits || [])
      .slice(0, 5)
      .map(([traitId, level, count, place]) => ({
        traitId,
        level,
        count,
        place: Number(place.toFixed(2)),
      }));

    const board = boardUnitIds.map((uid) => {
      const starInfo = starMap[uid];
      const threeStarRate = Array.isArray(starInfo) ? starInfo[0] : 0;
      const carryRank = carryList.findIndex((c) => c[0] === uid);
      return {
        unitId: uid,
        stars: threeStarRate >= 0.45 ? 3 : 2,
        isCarry: carryRank >= 0,
        items: (unitItemsGrouped[uid] || []).slice(0, 3).map((x) => x.itemId),
        boardIndex: null,
      };
    });

    const carries = carryList.map(([uid, avgItems]) => ({
      unitId: uid,
      avgItems: Number(avgItems.toFixed(2)),
      items: (unitItemsGrouped[uid] || []).slice(0, 3),
    }));

    const compDates = (full.dateStats || []).map((d) => d[0]).sort();
    const mayIncludeHotfix =
      compDates.some((d) => d >= '2026-12-18') ||
      currBucket.lastUpdated >= hotfix192bDateIso;

    return {
      id: `tt-${full.code || idx}`,
      source: 'tactics_tools',
      patchId: compsLabel,
      rankScope: 'Kim Cương+',
      queue: expectedQueue,
      name: buildCompNameVi(full.traits || [], carryList, championsById, traitsById),
      tier: tierFromPlace(avgPlace),
      tierSource: 'derived_stats',
      playstyle: board.filter((u) => u.stars === 3).length >= 2 ? 'Reroll' : 'Tiêu chuẩn',
      dateRange: compDates.length > 0 ? [compDates[0], compDates[compDates.length - 1]] : null,
      mayIncludeHotfix,
      updatedAt: currBucket.lastUpdated,
      isPublic: true,
      stats: {
        count: total,
        place: avgPlace,
        top4Rate,
        winRate,
      },
      traits: activeTraits,
      board,
      carries,
      recommendedAugments: [],
      sourceUrl: compsUrl,
      equivalentCompId: null,
    };
  });

  return {
    prevLabel,
    currLabel,
    prevBucket,
    currBucket,
    comps: ttComps,
    totalGames: compsPP.initialData?.count || 0,
  };
}

/**
 * Parse TFT Flex SSR HTML tier lists (strict Set 19 slugs only).
 */
export function parseTftFlexHtml(html) {
  assertValid(typeof html === 'string' && html.length > 5000, 'TFT Flex HTML payload too short or empty');
  const titleMatch = html.match(/<title>(.*?)<\/title>/i);
  const title = titleMatch ? titleMatch[1] : '';
  const patchMatch = title.match(/Patch\s+(19\.\d+[a-z]?)/i) || html.match(/"patch"\s*:\s*"(19\.\d+[a-z]?)"/i);
  const patchId = patchMatch ? patchMatch[1] : null;
  assertValid(
    Boolean(patchId && SET19_PATCH_RE.test(patchId)),
    `TFT Flex patch "${patchId}" missing or outside Set 19`,
    'needs_review',
  );

  const tierBySlug = new Map();
  const tierSections = [...html.matchAll(/<h3[^>]*>Tier ([SABCD])<\/h3><ul[^>]*>([\s\S]*?)<\/ul>/g)];
  for (const m of tierSections) {
    const tier = m[1];
    const body = m[2];
    const links = [...body.matchAll(/\/en\/meta\/set-19\/([a-z0-9-]+)"/g)];
    for (const lnk of links) {
      const slug = lnk[1];
      if (!tierBySlug.has(slug)) {
        tierBySlug.set(slug, tier);
      }
    }
  }
  assertValid(
    tierBySlug.size >= 20,
    `TFT Flex parsed only ${tierBySlug.size} Set 19 slugs (expected >= 20); SSR markup may have changed`,
    'needs_review',
  );

  const carryBySlug = new Map();
  const carryMatches = [...html.matchAll(/slug:"([a-z0-9-]+)",externalUrl:[^,]*,champions:\$R\[\d+\]=\[[^\]]*\],carry:"([^"]+)"/g)];
  for (const m of carryMatches) {
    carryBySlug.set(m[1], m[2]);
  }

  const timestamps = [...new Set(html.match(/202\d-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z/g) || [])].sort();
  const latestUpdatedAt = timestamps.length > 0 ? timestamps[timestamps.length - 1] : null;

  return {
    patchId,
    tierBySlug,
    carryBySlug,
    latestUpdatedAt,
    totalSlugs: tierBySlug.size,
  };
}

/**
 * Update ONLY existing hand-reviewed curated TFT Flex slugs on the SAME verified patch
 * with matching expectedCarry fingerprint (when present). Never imports non-curated or
 * rejected emblem slugs, and flags needsReview if patch moves or carry changes.
 */
export function applyTftFlexUpdate(prevCurated, parsed) {
  const next = structuredClone(prevCurated);
  const expectedPatch = prevCurated.meta?.tftFlex?.patch;

  // Fail closed on patch rollover so emblem/variant conditions are reviewed before advancing votes
  if (expectedPatch && parsed.patchId !== expectedPatch) {
    return {
      curated: next,
      semanticChanged: false,
      needsReview: true,
      reviewReasons: [`TFT Flex moved from patch "${expectedPatch}" to "${parsed.patchId}" — review variants before advancing tiers.`],
      updatedCount: 0,
      missingSlugs: [],
      changes: [],
    };
  }

  let updatedCount = 0;
  let semanticChanged = false;
  let needsReview = false;
  const reviewReasons = [];
  const changes = [];
  const missingSlugs = [];

  for (const enrich of next.enrichments) {
    const fx = enrich.tftFlex;
    if (!fx || !fx.slug) continue;
    const liveTier = parsed.tierBySlug.get(fx.slug);
    if (!liveTier) {
      missingSlugs.push(fx.slug);
      needsReview = true;
      reviewReasons.push(`Curated TFT Flex slug "${fx.slug}" missing from live tier list.`);
      continue;
    }
    const liveCarry = parsed.carryBySlug?.get(fx.slug);
    if (fx.expectedCarry && liveCarry && liveCarry !== fx.expectedCarry) {
      needsReview = true;
      reviewReasons.push(`TFT Flex slug "${fx.slug}" carry changed (${fx.expectedCarry} -> ${liveCarry}); skipped update.`);
      continue;
    }
    updatedCount++;
    if (fx.tier !== liveTier || fx.patchId !== parsed.patchId) {
      changes.push({
        canonicalId: enrich.canonicalId,
        slug: fx.slug,
        fromTier: fx.tier,
        toTier: liveTier,
        fromPatch: fx.patchId,
        toPatch: parsed.patchId,
      });
      fx.tier = liveTier;
      fx.patchId = parsed.patchId;
      if (parsed.latestUpdatedAt) fx.updatedAt = parsed.latestUpdatedAt;
      semanticChanged = true;
    }
  }

  if (semanticChanged && next.meta?.tftFlex && parsed.latestUpdatedAt) {
    next.meta.tftFlex.updatedAt = parsed.latestUpdatedAt;
  }

  return {
    curated: next,
    semanticChanged,
    needsReview,
    reviewReasons,
    updatedCount,
    missingSlugs,
    changes,
  };
}

/**
 * Validate MetaTFT public JSON feed.
 * NOTE: MetaTFT's public API provides clusters & placements, NOT its client-side S/A/B/C/D tier letters.
 * Therefore we validate & record live probe metadata while preserving verified curated MetaTFT entries.
 */
export function validateMetaTftProbe(compsDataJson, compsStatsJson) {
  assertValid(compsDataJson && compsDataJson.tft_set === 'TFTSet19', `MetaTFT comps_data unexpected set: ${compsDataJson?.tft_set}`, 'needs_review');
  assertValid(compsDataJson.queue_id === 1100, `MetaTFT comps_data unexpected queue: ${compsDataJson?.queue_id}`, 'needs_review');
  const details = compsDataJson.results?.data?.cluster_details;
  assertValid(details && typeof details === 'object' && Object.keys(details).length >= 20, 'MetaTFT cluster_details missing or too small', 'needs_review');

  const resolvedPatchObj = compsStatsJson?.resolved_patch;
  const resolvedPatch =
    resolvedPatchObj && resolvedPatchObj.patch
      ? `${resolvedPatchObj.patch}${resolvedPatchObj.b_patch_version || ''}`
      : null;
  assertValid(
    Boolean(resolvedPatch && SET19_PATCH_RE.test(resolvedPatch)),
    `MetaTFT resolved_patch "${resolvedPatch}" invalid or outside Set 19`,
    'needs_review',
  );
  assertValid(
    compsStatsJson?.filter_adjustment?.override_applied !== true,
    'MetaTFT Diamond+ filter was silently overridden by server',
    'needs_review',
  );

  const rootRow = (compsStatsJson?.results || []).find((r) => r.cluster === '');
  const sampleSize = rootRow?.places?.[0] ?? null;
  const updatedAt = compsStatsJson?.updated
    ? new Date(compsStatsJson.updated).toISOString()
    : compsDataJson?.updated
      ? new Date(compsDataJson.updated).toISOString()
      : null;

  return {
    resolvedPatch,
    clusterId: compsDataJson.cluster_id,
    clusterCount: Object.keys(details).length,
    sampleSize,
    updatedAt,
    reason: 'MetaTFT public JSON omits client-computed S/A/B/C/D tier letters; curated MetaTFT entries preserved pending manual review.',
  };
}

function stableSortValue(val) {
  if (Array.isArray(val)) return val.map(stableSortValue);
  if (val && typeof val === 'object') {
    const out = {};
    for (const k of Object.keys(val).sort()) {
      out[k] = stableSortValue(val[k]);
    }
    return out;
  }
  return val;
}

export function stripVolatileSnapshotFields(snapshot) {
  if (!snapshot) return null;
  const copy = structuredClone(snapshot);
  if (copy.meta) {
    delete copy.meta.capturedAt;
  }
  return copy;
}

export function stripVolatileCuratedFields(curated) {
  if (!curated) return null;
  const copy = structuredClone(curated);
  if (copy.meta) {
    delete copy.meta.consensusCapturedAt;
  }
  return copy;
}

export function stableStringify(obj) {
  return JSON.stringify(stableSortValue(obj));
}

export function hasSemanticChange(prev, next, stripper = (x) => x) {
  return stableStringify(stripper(prev)) !== stableStringify(stripper(next));
}

export function formatMarkdownSummary(report) {
  const lines = [
    `## TFT Data Refresh Summary (${report.runAt})`,
    '',
    `- **Snapshot changed:** \`${report.snapshotChanged}\``,
    `- **Curated sources changed:** \`${report.curatedChanged}\``,
    `- **Any automated source succeeded:** \`${report.anyAutomatedSucceeded}\``,
    '',
    '| Source | Status | Detail |',
    '| --- | --- | --- |',
  ];
  for (const s of report.sources) {
    lines.push(`| ${s.name} | \`${s.status}\` | ${String(s.detail || '').replace(/\|/g, '/')} |`);
  }
  if (report.discoveryNotes?.length) {
    lines.push('', '### Discovery Notes');
    for (const n of report.discoveryNotes) lines.push(`- ${n}`);
  }
  return lines.join('\n') + '\n';
}
