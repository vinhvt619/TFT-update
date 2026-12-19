export type Tier = 'S' | 'A' | 'B' | 'C' | 'D' | 'X' | 'unranked';
export type ItemCategory = 'craftable' | 'artifact' | 'radiant' | 'emblem' | 'other';
export type AugmentRarity = 'silver' | 'gold' | 'prismatic';
export type AugmentStage = 'All' | '2-1' | '3-2' | '4-2';
export type ChangeCategory = 'champion' | 'trait' | 'item' | 'augment' | 'system';
export type ChangeDirection = 'buff' | 'nerf' | 'adjust' | 'new' | 'bugfix';
export type ComparisonMode = 'forward' | 'reverse' | 'same';
export type MainTab = 'comps' | 'augments' | 'items' | 'champions';

export interface ChampionDictEntry {
  id: string;
  nameVi: string;
  nameEn: string;
  cost: number;
  iconUrl: string | null;
  splashUrl: string | null;
}

export interface ItemDictEntry {
  id: string;
  nameVi: string;
  nameEn: string;
  category: ItemCategory;
  iconUrl: string | null;
}

export interface TraitDictEntry {
  id: string;
  nameVi: string;
  nameEn: string;
  iconUrl: string | null;
}

export interface AugmentDictEntry {
  id: string;
  nameVi: string;
  nameEn: string;
  descriptionVi: string;
  iconUrl: string | null;
}

export interface PatchInfo {
  id: string;
  major: string;
  minor: string;
  order: number;
  label: string;
  shortLabel: string;
  date: string;
  note: string;
  sourceUrl: string;
  statsCoverage: {
    comps: boolean;
    items: boolean;
    champions: boolean;
    augments: boolean;
  };
  mayIncludeHotfix?: boolean;
  isObservedFeedOnly?: boolean;
  providerNotes: string;
}

export interface UnitStats {
  unitId: string;
  count: number;
  place: number;
  top4: number;
  won: number;
  topItems: string[];
  starCount: number | null;
  starPlace: number | null;
  starTop4: number | null;
  starWon: number | null;
}

export interface ItemTopUser {
  unitId: string;
  delta: number;
}

export interface ItemStats {
  itemId: string;
  count: number;
  place: number;
  top4: number;
  won: number;
  topUsers: ItemTopUser[];
}

export interface PatchStatsBucket {
  provider: string;
  providerPatchCode: number;
  rankScope: string;
  queue: number;
  totalEntries: number;
  lastUpdated: string;
  sourceUrl: string;
  units: Record<string, UnitStats>;
  items: Record<string, ItemStats>;
}

export interface CompTraitRef {
  traitId: string;
  level: number;
  count: number;
  place: number;
}

export interface BoardObjectDictEntry {
  id: string;
  nameVi: string;
  nameEn: string;
  kind: string;
  iconUrl?: string | null;
}

export interface CompBoardUnit {
  unitId: string;
  stars: number;
  isCarry: boolean;
  items: string[];
  /** True when source lists >3 alternative item options for this unit (do not claim all fit in 3 slots). */
  itemsAreOptions?: boolean;
  boardIndex?: number | null;
}

export interface CompSourceVariant {
  title: string;
  tier: Tier;
  anchor?: string;
  incomplete?: boolean;
  note?: string;
}

export interface CompCarryItemStat {
  itemId: string;
  count: number | null;
  place: number | null;
  top4Rate: number | null;
}

export interface CompCarry {
  unitId: string;
  avgItems: number | null;
  items: CompCarryItemStat[];
}

export type CompItemBasis = 'editorial' | 'popular_build' | 'stats';

export interface CompEntry {
  id: string;
  source: 'tactics_tools' | 'tftacademy' | 'tftflex' | 'metatft';
  slug?: string;
  rowId?: string;
  hasEmblem?: boolean;
  emblemHints?: string[];
  itemBasis?: CompItemBasis;
  patchId: string;
  rankScope: string;
  queue: number | null;
  name: string;
  tier: Tier;
  tierSource: 'derived_stats' | 'editorial';
  playstyle: string;
  dateRange?: [string, string] | null;
  mayIncludeHotfix?: boolean;
  updatedAt?: string | null;
  isPublic?: boolean;
  stats: {
    count: number;
    place: number;
    top4Rate: number;
    winRate: number;
  } | null;
  metaStats?: {
    avgPlace: number;
    pickRate: number;
    winRate: number;
    top4Rate: number;
  } | null;
  traits: CompTraitRef[];
  board: CompBoardUnit[];
  carries: CompCarry[];
  recommendedAugments: string[];
  variants?: CompSourceVariant[];
  equivalentCompId?: string | null;
  sourceUrl: string;
}

export interface AugmentTierEntry {
  id: string;
  rarity: AugmentRarity;
  tiersByStage: Partial<Record<AugmentStage, Tier>>;
  source: 'tftacademy';
  patchId: string;
  sourceUrl: string;
}

export interface BalanceChange {
  id: string;
  patchId: string;
  category: ChangeCategory;
  targetId: string | null;
  targetName: string;
  direction: ChangeDirection;
  lines: string[];
  sourceUrl: string;
}

export interface SnapshotSource {
  id: string;
  name: string;
  url: string;
  scope: string;
  updatedAt: string;
}

export interface TftSnapshot {
  meta: {
    capturedAt: string;
    setNumber: number;
    setNameVi: string;
    setNameEn: string;
    ddragonVersion: string;
    defaultFromPatch: string;
    defaultToPatch: string;
    sources: SnapshotSource[];
    notes: string[];
  };
  patches: PatchInfo[];
  dictionaries: {
    champions: Record<string, ChampionDictEntry>;
    items: Record<string, ItemDictEntry>;
    traits: Record<string, TraitDictEntry>;
    augments: Record<string, AugmentDictEntry>;
    boardObjects?: Record<string, BoardObjectDictEntry>;
  };
  statsByPatch: Record<string, PatchStatsBucket>;
  comps: {
    tacticsTools: CompEntry[];
    tftAcademy: CompEntry[];
    tftFlex?: CompEntry[];
    metaTft?: CompEntry[];
    totalGames192: number;
  };
  /** Latest verified snapshot archived per source + exact patchId (one latest entry per pair). */
  compsArchive?: Partial<Record<'tftacademy' | 'tftflex' | 'metatft' | 'tactics_tools', Record<string, CompEntry[]>>>;
  editorialTiers192: {
    items: Record<string, Tier>;
    augments: AugmentTierEntry[];
    itemsUpdatedAt: string;
    augmentsUpdatedAt: string;
    compsPatch?: string;
    itemsPatch?: string;
    augmentsPatch?: string;
  };
  balanceChanges: BalanceChange[];
}
