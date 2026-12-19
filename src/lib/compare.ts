import type {
  BalanceChange,
  ChangeCategory,
  ChangeDirection,
  ComparisonMode,
  ItemCategory,
  PatchInfo,
  PatchStatsBucket,
  TftSnapshot,
  Tier,
  AugmentRarity,
} from '../data/types';

const SET19_PATCH_RE = /^19\.(\d+)([a-z])?$/i;

export function parseSet19PatchOrder(patchId: string): number {
  const m = String(patchId || '').trim().match(SET19_PATCH_RE);
  if (!m) return 0;
  const minor = Number(m[1]);
  const suffix = m[2] ? m[2].toLowerCase().charCodeAt(0) - 96 : 0; // a=1, b=2, c=3, d=4...
  return minor * 100 + suffix;
}

/**
 * Returns all selectable Set 19 patches, combining curated `snapshot.patches` with any valid
 * Set 19 patch ID discovered in live comp feeds or `compsArchive` (honest observed-only metadata:
 * NO fake dates, NO fake Riot notes, NO fabricated statsCoverage).
 */
export function getAllSelectablePatches(snapshot: TftSnapshot): PatchInfo[] {
  const byId = new Map<string, PatchInfo>();
  for (const p of snapshot.patches) {
    byId.set(p.id, p);
  }

  const discovered = new Set<string>();
  const recordPatch = (pid: string | undefined | null) => {
    const clean = String(pid || '').trim();
    if (clean && SET19_PATCH_RE.test(clean) && !byId.has(clean)) {
      discovered.add(clean);
    }
  };

  for (const c of snapshot.comps.tftAcademy || []) if (c.isPublic !== false) recordPatch(c.patchId);
  for (const c of snapshot.comps.tftFlex || []) if (c.isPublic !== false) recordPatch(c.patchId);
  for (const c of snapshot.comps.metaTft || []) if (c.isPublic !== false) recordPatch(c.patchId);
  for (const c of snapshot.comps.tacticsTools || []) recordPatch(c.patchId);

  const arch = snapshot.compsArchive;
  if (arch) {
    for (const map of Object.values(arch)) {
      if (!map) continue;
      for (const [pid, arr] of Object.entries(map)) {
        if (Array.isArray(arr) && arr.length > 0) recordPatch(pid);
      }
    }
  }

  for (const pid of discovered) {
    const m = pid.match(SET19_PATCH_RE);
    const major = m ? `19.${m[1]}` : pid;
    const minor = m && m[2] ? m[2].toLowerCase() : 'base';
    const order = parseSet19PatchOrder(pid);
    byId.set(pid, {
      id: pid,
      major,
      minor,
      order,
      label: `${pid} (Nguồn meta công khai)`,
      shortLabel: pid,
      date: '',
      note: 'Phát hiện từ nguồn meta công khai — chưa có ghi chú Riot chính thức.',
      sourceUrl: '',
      statsCoverage: {
        comps: false,
        items: false,
        champions: false,
        augments: false,
      },
      isObservedFeedOnly: true,
      providerNotes: 'Phát hiện từ nguồn meta công khai — chưa có ghi chú Riot chính thức hoặc số liệu Tactics.Tools tách riêng.',
    });
  }

  return [...byId.values()].sort((a, b) => a.order - b.order);
}

/**
 * Picks the latest patch with verified ranked comp evidence (today: 19.2b) and its preceding patch (today: 19.2)
 * for `/doi-hinh` default display without changing global stats defaults elsewhere.
 */
export function getLatestVerifiedCompPatchPair(snapshot: TftSnapshot): { fromPatchId: string; toPatchId: string } {
  const patches = getAllSelectablePatches(snapshot);
  const compPatches = new Set<string>();
  const addIfValid = (pid: string | undefined | null) => {
    const clean = String(pid || '').trim();
    if (clean && SET19_PATCH_RE.test(clean)) compPatches.add(clean);
  };
  for (const c of snapshot.comps.tftAcademy || []) if (c.isPublic !== false) addIfValid(c.patchId);
  for (const c of snapshot.comps.tftFlex || []) if (c.isPublic !== false) addIfValid(c.patchId);
  for (const c of snapshot.comps.metaTft || []) if (c.isPublic !== false) addIfValid(c.patchId);
  const arch = snapshot.compsArchive;
  if (arch) {
    for (const src of ['tftacademy', 'tftflex', 'metatft'] as const) {
      for (const [pid, arr] of Object.entries(arch[src] || {})) {
        if (Array.isArray(arr) && arr.length > 0) addIfValid(pid);
      }
    }
  }
  const rankedPatches = patches.filter((p) => compPatches.has(p.id)).sort((a, b) => a.order - b.order);
  if (rankedPatches.length === 0) {
    return { fromPatchId: snapshot.meta.defaultFromPatch, toPatchId: snapshot.meta.defaultToPatch };
  }
  const latest = rankedPatches[rankedPatches.length - 1];
  const prev = rankedPatches.length >= 2 ? rankedPatches[rankedPatches.length - 2] : latest;
  return { fromPatchId: prev.id, toPatchId: latest.id };
}

export function getPatchById(snapshot: TftSnapshot, patchId: string): PatchInfo {
  const all = getAllSelectablePatches(snapshot);
  return all.find((p) => p.id === patchId) ?? all[all.length - 1];
}

export function getMajors(snapshot: TftSnapshot): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const p of getAllSelectablePatches(snapshot)) {
    if (!seen.has(p.major)) {
      seen.add(p.major);
      out.push(p.major);
    }
  }
  return out.reverse(); // Latest major first
}

export function getMinorsForMajor(snapshot: TftSnapshot, major: string): PatchInfo[] {
  return getAllSelectablePatches(snapshot)
    .filter((p) => p.major === major)
    .sort((a, b) => b.order - a.order);
}

export function getComparisonMode(fromPatch: PatchInfo, toPatch: PatchInfo): ComparisonMode {
  if (fromPatch.order === toPatch.order) return 'same';
  return fromPatch.order < toPatch.order ? 'forward' : 'reverse';
}

export function getStatsBucket(snapshot: TftSnapshot, patchId: string): PatchStatsBucket | null {
  return snapshot.statsByPatch[patchId] ?? null;
}

export function canCompareStats(
  snapshot: TftSnapshot,
  fromPatch: PatchInfo,
  toPatch: PatchInfo,
  category: 'items' | 'champions',
): {
  comparable: boolean;
  sameScope: boolean;
  fromBucket: PatchStatsBucket | null;
  toBucket: PatchStatsBucket | null;
  reason: string | null;
} {
  const fromBucket = fromPatch.statsCoverage[category] ? getStatsBucket(snapshot, fromPatch.id) : null;
  const toBucket = toPatch.statsCoverage[category] ? getStatsBucket(snapshot, toPatch.id) : null;

  if (fromPatch.id === toPatch.id) {
    return {
      comparable: false,
      sameScope: Boolean(toBucket),
      fromBucket,
      toBucket,
      reason: toBucket
        ? `Đang xem ảnh chụp đơn bản ${toPatch.shortLabel} — không có chênh lệch Δ.`
        : `Phiên bản ${toPatch.shortLabel} chưa có số liệu tách riêng từ Tactics.Tools.`,
    };
  }

  if (!fromBucket && !toBucket) {
    return {
      comparable: false,
      sameScope: false,
      fromBucket,
      toBucket,
      reason: `Cả ${fromPatch.shortLabel} và ${toPatch.shortLabel} đều chưa có số liệu tách riêng — chỉ hiển thị ghi chú cân bằng từ Riot.`,
    };
  }

  if (!fromBucket) {
    return {
      comparable: false,
      sameScope: false,
      fromBucket,
      toBucket,
      reason: `Bản ${fromPatch.shortLabel} chưa có số liệu tách riêng — hiển thị số liệu bản ${toPatch.shortLabel}, không tính Δ.`,
    };
  }

  if (!toBucket) {
    return {
      comparable: false,
      sameScope: false,
      fromBucket,
      toBucket,
      reason: `Bản ${toPatch.shortLabel} chưa có số liệu tách riêng${fromPatch.mayIncludeHotfix ? ` (mã 16250 của ${fromPatch.shortLabel} là số liệu tổng hợp 15–18/12, có thể đã gồm hotfix 18/12)` : ''} — chỉ hiển thị số liệu tham chiếu bản ${fromPatch.shortLabel} và ghi chú Riot, không tính Δ.`,
    };
  }

  const sameScope = fromBucket.rankScope === toBucket.rankScope && fromBucket.queue === toBucket.queue;
  if (!sameScope) {
    return {
      comparable: false,
      sameScope: false,
      fromBucket,
      toBucket,
      reason: `Khác phạm vi dữ liệu (${fromBucket.rankScope} vs ${toBucket.rankScope}) — tạm ẩn Δ để tránh sai lệch.`,
    };
  }

  return {
    comparable: true,
    sameScope: true,
    fromBucket,
    toBucket,
    reason: null,
  };
}

/**
 * Negative placement delta means better average placement (favorable).
 */
export function computePlaceDelta(fromPlace: number | null | undefined, toPlace: number | null | undefined): number | null {
  if (typeof fromPlace !== 'number' || typeof toPlace !== 'number') return null;
  return Number((toPlace - fromPlace).toFixed(2));
}

/**
 * Positive rate delta means higher Top 4% / Win% (favorable).
 */
export function computeRateDelta(fromRate: number | null | undefined, toRate: number | null | undefined): number | null {
  if (typeof fromRate !== 'number' || typeof toRate !== 'number') return null;
  return Number((toRate - fromRate).toFixed(2));
}

export function getRelevantBalanceChanges(
  snapshot: TftSnapshot,
  fromPatch: PatchInfo,
  toPatch: PatchInfo,
  category?: ChangeCategory,
): BalanceChange[] {
  const mode = getComparisonMode(fromPatch, toPatch);
  const lowOrder = Math.min(fromPatch.order, toPatch.order);
  const highOrder = Math.max(fromPatch.order, toPatch.order);

  const patchOrders = new Map(getAllSelectablePatches(snapshot).map((p) => [p.id, p.order]));

  return snapshot.balanceChanges
    .filter((ch) => {
      if (category && ch.category !== category) return false;
      const ord = patchOrders.get(ch.patchId) ?? 0;
      if (mode === 'same') return ch.patchId === toPatch.id;
      return ord > lowOrder && ord <= highOrder;
    })
    .sort((a, b) => (patchOrders.get(b.patchId) ?? 0) - (patchOrders.get(a.patchId) ?? 0));
}

export function getCoverageSummary(snapshot: TftSnapshot, fromPatch: PatchInfo, toPatch: PatchInfo) {
  const itemsCmp = canCompareStats(snapshot, fromPatch, toPatch, 'items');
  const champsCmp = canCompareStats(snapshot, fromPatch, toPatch, 'champions');
  const changes = getRelevantBalanceChanges(snapshot, fromPatch, toPatch);
  const augsPatch = snapshot.editorialTiers192.augmentsPatch ?? snapshot.editorialTiers192.augments[0]?.patchId ?? '19.2';

  return {
    compsStatsCount: snapshot.comps.tacticsTools.filter((c) => c.patchId === toPatch.id).length,
    compsEditorialCount: snapshot.comps.tftAcademy.filter((c) => c.patchId === toPatch.id).length,
    augmentsEditorialCount: augsPatch === toPatch.id ? snapshot.editorialTiers192.augments.length : 0,
    itemsPairedCount:
      itemsCmp.comparable && itemsCmp.fromBucket && itemsCmp.toBucket
        ? Object.keys(itemsCmp.toBucket.items).filter((id) => Boolean(itemsCmp.fromBucket?.items[id])).length
        : 0,
    itemsSingleCount: itemsCmp.toBucket
      ? Object.keys(itemsCmp.toBucket.items).length
      : itemsCmp.fromBucket
        ? Object.keys(itemsCmp.fromBucket.items).length
        : 0,
    champsPairedCount:
      champsCmp.comparable && champsCmp.fromBucket && champsCmp.toBucket
        ? Object.keys(champsCmp.toBucket.units).filter((id) => Boolean(champsCmp.fromBucket?.units[id])).length
        : 0,
    champsTotal: Object.keys(snapshot.dictionaries.champions).length,
    balanceChangesCount: changes.length,
    itemsCmp,
    champsCmp,
  };
}

export function tierFromPlace(place: number): Tier {
  if (place < 4.10) return 'S';
  if (place <= 4.25) return 'A';
  if (place <= 4.40) return 'B';
  return 'C';
}

export function normalizeViSearch(value: string): string {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[’'`]/g, '')
    .trim();
}

export function formatNumberVi(value: number | null | undefined): string {
  if (typeof value !== 'number' || Number.isNaN(value)) return '—';
  return value.toLocaleString('vi-VN');
}

export function formatPlace(value: number | null | undefined): string {
  if (typeof value !== 'number' || Number.isNaN(value)) return '—';
  return value.toFixed(2);
}

export function formatPercent(value: number | null | undefined, digits = 1): string {
  if (typeof value !== 'number' || Number.isNaN(value)) return '—';
  return `${value.toFixed(digits)}%`;
}

export function formatSignedDelta(value: number | null | undefined, suffix = ''): string {
  if (typeof value !== 'number' || Number.isNaN(value)) return '—';
  if (Math.abs(value) < 0.005) return `0.00${suffix}`;
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(2)}${suffix}`;
}

export function formatDateVi(isoOrDate: string): string {
  if (!isoOrDate) return '—';
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return isoOrDate;
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function getCostColor(cost: number): string {
  switch (cost) {
    case 1:
      return '#94a3b8';
    case 2:
      return '#34d399';
    case 3:
      return '#38bdf8';
    case 4:
      return '#c084fc';
    case 5:
      return '#f0b44c';
    case 7:
      return '#fb7185';
    default:
      return '#f59e0b';
  }
}

export const TIER_SHORT_LABELS: Record<Tier, string> = {
  S: 'S',
  A: 'A',
  B: 'B',
  C: 'C',
  D: 'D',
  X: 'X',
  unranked: '—',
};

export const TIER_FULL_LABELS: Record<Tier, string> = {
  S: 'Hạng S',
  A: 'Hạng A',
  B: 'Hạng B',
  C: 'Hạng C',
  D: 'Hạng D',
  X: 'X (Tình huống)',
  unranked: 'Chưa xếp hạng',
};

export const ITEM_CATEGORY_LABELS: Record<ItemCategory, string> = {
  craftable: 'Trang bị ghép',
  artifact: 'Tạo Tác',
  radiant: 'Ánh Sáng',
  emblem: 'Ấn Tộc/Hệ',
  other: 'Khác',
};

export const AUGMENT_RARITY_LABELS: Record<AugmentRarity, string> = {
  silver: 'Bạc',
  gold: 'Vàng',
  prismatic: 'Kim Cương',
};

export const CHANGE_CATEGORY_LABELS: Record<ChangeCategory, string> = {
  champion: 'Tướng',
  trait: 'Tộc/Hệ',
  item: 'Trang bị',
  augment: 'Lõi nâng cấp',
  system: 'Hệ thống',
};

export const CHANGE_DIRECTION_LABELS: Record<ChangeDirection, string> = {
  buff: 'Tăng',
  nerf: 'Giảm',
  adjust: 'Chỉnh sửa',
  new: 'Mới',
  bugfix: 'Sửa lỗi',
};

export function summarizeDirection(changes: BalanceChange[]): ChangeDirection | null {
  if (changes.length === 0) return null;
  const nonBug = changes.filter((c) => c.direction !== 'bugfix');
  if (nonBug.length === 0) return 'bugfix';
  const dirs = new Set(nonBug.map((c) => c.direction));
  if (dirs.has('new') && dirs.size === 1) return 'new';
  if (dirs.has('buff') && !dirs.has('nerf')) return 'buff';
  if (dirs.has('nerf') && !dirs.has('buff')) return 'nerf';
  return 'adjust';
}
