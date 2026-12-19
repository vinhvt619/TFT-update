import curatedData from './curatedSources.json';

export type SourceTier = 'S' | 'A' | 'B' | 'C' | 'D';
export type AcademyTier = SourceTier | 'X' | 'unranked';
export type RankScopeKind = 'diamond_plus' | 'editorial';
export type WindowKind = 'exact_patch' | 'mixed_hotfix' | 'last_3_days' | 'editorial';

export interface TftFlexSourceEntry {
  slug: string;
  title: string;
  tier: SourceTier;
  patchId: string;
  rankScope: RankScopeKind;
  windowKind: WindowKind;
  methodologyNote: string;
  updatedAt: string;
  sourceUrl: string;
  matchNote: string;
  expectedCarry?: string;
}

export type EmblemPolicy = 'forbid' | 'optional_emblem' | 'required_emblem';

export interface MetaTftSourceEntry {
  title: string;
  tier: SourceTier;
  avgPlace: number;
  pickRate: number;
  winRate: number;
  playstyleLabel: string;
  patchId: string;
  rankScope: RankScopeKind;
  windowKind: WindowKind;
  windowLabel: string;
  capturedAt: string;
  sourceUrl: string;
  matchNote: string;
  emblemPolicy?: EmblemPolicy;
  allowedEmblemIds?: string[];
  levelUpUnitId?: string;
}

export interface RejectedVariant {
  source: string;
  name: string;
  tier?: AcademyTier;
  reason: string;
}

export interface CompEnrichment {
  canonicalId: string; // Matches active public TFTAcademy comp.id OR unmatched Tactics.Tools comp.id
  nameVi?: string; // Optional Vietnamese alias shown alongside canonical name & indexed in search
  expectedCoreUnits?: string[]; // Canonical core unit IDs verified against live board to catch silent board drift
  isSituational?: boolean;
  conditionNote?: string;
  tftFlex: TftFlexSourceEntry | null;
  metaTft: MetaTftSourceEntry | null;
  proRefNote?: string | null; // Editorial Sologesang /pro-comps reference ONLY — never counts as a vote
  rejectedVariants?: RejectedVariant[];
}

export interface ManualSourcesMeta {
  consensusCapturedAt: string;
  tftAcademy: {
    name: string;
    url: string;
    patch: string;
    scope: string;
  };
  tftFlex: {
    name: string;
    url: string;
    patch: string;
    scope: string;
    updatedAt: string;
  };
  metaTft: {
    name: string;
    url: string;
    patch: string;
    scope: string;
    capturedAt: string;
  };
}

export const MANUAL_SOURCES_META = curatedData.meta as ManualSourcesMeta;

/**
 * Curated TFT Flex & MetaTFT matches keyed by canonical compId.
 * Tactics.Tools links are joined dynamically via verified tt.equivalentCompId in buildUnifiedComps().
 * Unmatched Hitmaker Xayah & Ngộ Không (TT) is intentionally kept SEPARATE from conditional TFTAcademy BEAST Gu Feng (X).
 */
export const COMP_ENRICHMENTS = curatedData.enrichments as CompEnrichment[];
