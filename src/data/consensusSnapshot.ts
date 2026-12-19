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
}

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
  isSituational?: boolean;
  conditionNote?: string;
  tftFlex: TftFlexSourceEntry | null;
  metaTft: MetaTftSourceEntry | null;
  proRefNote?: string | null; // Editorial Sologesang /pro-comps reference ONLY — never counts as a vote
  rejectedVariants?: RejectedVariant[];
}

export const MANUAL_SOURCES_META = {
  consensusCapturedAt: '2026-12-19T03:03:00Z',
  tftAcademy: {
    name: 'TFTAcademy',
    url: 'https://tftacademy.com/tierlist/comps',
    patch: '19.2',
    scope: 'Biên tập (gồm hạng tình huống X, không kèm số trận)',
  },
  tftFlex: {
    name: 'TFT Flex',
    url: 'https://tftflex.com/en/meta',
    patch: '19.2',
    scope: 'Biên tập / hỗn hợp (không tách riêng bậc xếp hạng)',
    updatedAt: '2026-12-19T00:29:00.125Z',
  },
  metaTft: {
    name: 'MetaTFT',
    url: 'https://www.metatft.com/comps',
    patch: '19.2b',
    scope: 'Kim Cương+ · Xếp hạng · 3 ngày gần nhất (40.392 đội hình)',
    capturedAt: '2026-12-19T03:00:00Z',
  },
};

/**
 * Curated TFT Flex & MetaTFT matches keyed by canonical compId.
 * Tactics.Tools links are joined dynamically via verified tt.equivalentCompId in buildUnifiedComps().
 * Unmatched Hitmaker Xayah & Ngộ Không (TT) is intentionally kept SEPARATE from conditional TFTAcademy BEAST Gu Feng (X).
 */
export const COMP_ENRICHMENTS: CompEnrichment[] = [
  {
    canonicalId: 'tfta-set-19-jaxdd',
    nameVi: 'Vệ Sĩ Jax & Seraphine',
    tftFlex: {
      slug: 'jax-reroll',
      title: 'Jax Reroll',
      tier: 'S',
      patchId: '19.2',
      rankScope: 'editorial',
      windowKind: 'editorial',
      methodologyNote: 'Biên tập',
      updatedAt: '2026-12-19T00:29:00.125Z',
      sourceUrl: 'https://tftflex.com/en/meta/set-19/jax-reroll',
      matchNote: 'Khớp đúng 8/8 tướng',
    },
    metaTft: {
      title: 'Bodyguard Jax',
      tier: 'A',
      avgPlace: 4.35,
      pickRate: 0.5,
      winRate: 18.5,
      playstyleLabel: 'lvl 6',
      patchId: '19.2b',
      rankScope: 'diamond_plus',
      windowKind: 'last_3_days',
      windowLabel: '3 ngày gần nhất',
      capturedAt: '2026-12-19T03:00:00Z',
      sourceUrl: 'https://www.metatft.com/comps',
      matchNote: 'Khớp đúng 8/8 tướng (Jax bị giảm ở hotfix 19.2b)',
    },
    proRefNote: 'Sologesang (/pro-comps, 19.2b): A — tham khảo biên tập, không tính phiếu.',
  },
  {
    canonicalId: 'tfta-set-19-vayne-graves',
    nameVi: 'Dũng Sĩ Vayne & Zac (Beach Pop)',
    tftFlex: {
      slug: 'graves-beach-pop-20261124',
      title: 'Graves Beach Pop',
      tier: 'A',
      patchId: '19.2',
      rankScope: 'editorial',
      windowKind: 'editorial',
      methodologyNote: 'Biên tập',
      updatedAt: '2026-12-19T00:29:00.125Z',
      sourceUrl: 'https://tftflex.com/en/meta/set-19/graves-beach-pop-20261124',
      matchNote: 'Khớp đúng 8/8 tướng',
    },
    metaTft: {
      title: 'Juggernaut Vayne',
      tier: 'A',
      avgPlace: 4.36,
      pickRate: 0.65,
      winRate: 10.1,
      playstyleLabel: 'Fast 8',
      patchId: '19.2b',
      rankScope: 'diamond_plus',
      windowKind: 'last_3_days',
      windowLabel: '3 ngày gần nhất',
      capturedAt: '2026-12-19T03:00:00Z',
      sourceUrl: 'https://www.metatft.com/comps',
      matchNote: '8/8 tướng cốt lõi + Twisted Fate ở cấp 9',
    },
    proRefNote: 'Sologesang (/pro-comps, 19.2b): S — tham khảo biên tập, không tính phiếu.',
    rejectedVariants: [
      { source: 'TFTAcademy', name: 'Trickshot Juggs', tier: 'A', reason: 'Dùng Braum/Draven/Twisted Fate thay Graves/Taric — biến thể Xạ Thủ khác khung Beach Pop.' },
      { source: 'TFT Flex', name: 'vayne-rock', tier: 'A', reason: 'Dùng Braum/Draven/TF thay Graves/Pyke/Taric — biến thể khác.' },
      { source: 'MetaTFT', name: 'Trickshot Vayne', tier: 'A', reason: 'Dùng Braum/Draven — biến thể Xạ Thủ khác khung Beach Pop.' },
    ],
  },
  {
    canonicalId: 'tfta-set-19-samira-qiyana',
    nameVi: 'Đồ Tể Qiyana & Evelynn',
    tftFlex: null,
    metaTft: {
      title: 'Renegade Qiyana',
      tier: 'S',
      avgPlace: 4.11,
      pickRate: 0.43,
      winRate: 14.9,
      playstyleLabel: 'lvl 6',
      patchId: '19.2b',
      rankScope: 'diamond_plus',
      windowKind: 'last_3_days',
      windowLabel: '3 ngày gần nhất',
      capturedAt: '2026-12-19T03:00:00Z',
      sourceUrl: 'https://www.metatft.com/comps',
      matchNote: 'Không Ấn (7 tướng cốt lõi, không có Aurora)',
    },
    proRefNote: 'Sologesang (/pro-comps, 19.2b): A — tham khảo biên tập, không tính phiếu.',
    rejectedVariants: [
      {
        source: 'TFT Flex',
        name: 'qiyana-evelynn-reroll',
        tier: 'A',
        reason: 'Cần K/DA Emblem trên Qiyana và dùng Lillia 3★ thay K’Sante — giữ tách riêng.',
      },
      {
        source: 'TFTAcademy',
        name: 'FIRE/STARTER',
        tier: 'C',
        reason: 'Cần K/DA Emblem trên Garen và xoay sang Kai’Sa 3★ — biến thể khác.',
      },
      {
        source: 'TFTAcademy',
        name: '100% Chance of Slay',
        tier: 'X',
        reason: 'Biến thể tình huống Evelynn/Kai’Sa/Samira reroll 3 vàng — tách riêng.',
      },
    ],
  },
  {
    canonicalId: 'tfta-set-19-draven-kaisa',
    nameVi: 'Trickshot Draven & Kai’Sa',
    tftFlex: null,
    metaTft: {
      title: 'Trickshot Draven',
      tier: 'A',
      avgPlace: 4.35,
      pickRate: 0.4,
      winRate: 15.3,
      playstyleLabel: 'lvl 7',
      patchId: '19.2b',
      rankScope: 'diamond_plus',
      windowKind: 'last_3_days',
      windowLabel: '3 ngày gần nhất',
      capturedAt: '2026-12-19T03:00:00Z',
      sourceUrl: 'https://www.metatft.com/comps',
      matchNote: '7 tướng cốt lõi khớp (không có Twisted Fate)',
    },
    rejectedVariants: [
      {
        source: 'TFT Flex',
        name: 'draven-viego-kaisa-reroll',
        tier: 'A',
        reason: 'Chơi K/DA 4 với Lillia/Gragas/Leona thay dàn Illaoi/Swain/Olaf — khác khung đội hình.',
      },
      {
        source: 'TFTAcademy',
        name: 'DIEGO',
        tier: 'B',
        reason: 'Dùng Viego 3★ / Yone / Yorick thay Illaoi/Swain/Olaf — biến thể khác khung Trickshot.',
      },
    ],
  },
  {
    canonicalId: 'tfta-set-19-jazz-pentakill',
    nameVi: 'Swiftstriker Kayle',
    tftFlex: {
      slug: 'kayle-pentakill-20261124',
      title: 'Kayle Pentakill',
      tier: 'A',
      patchId: '19.2',
      rankScope: 'editorial',
      windowKind: 'editorial',
      methodologyNote: 'Biên tập',
      updatedAt: '2026-12-19T00:29:00.125Z',
      sourceUrl: 'https://tftflex.com/en/meta/set-19/kayle-pentakill-20261124',
      matchNote: 'Không Ấn (8/9 tướng cốt lõi khớp với bản MetaTFT)',
    },
    metaTft: {
      title: 'Swiftstriker Kayle',
      tier: 'S',
      avgPlace: 4.22,
      pickRate: 0.55,
      winRate: 9.4,
      playstyleLabel: 'Fast 8',
      patchId: '19.2b',
      rankScope: 'diamond_plus',
      windowKind: 'last_3_days',
      windowLabel: '3 ngày gần nhất',
      capturedAt: '2026-12-19T03:00:00Z',
      sourceUrl: 'https://www.metatft.com/comps',
      matchNote: 'Không Ấn (8/8 tướng cốt lõi khớp TFTAcademy)',
    },
    proRefNote: 'Sologesang (/pro-comps, 19.2b): S — tham khảo biên tập, không tính phiếu.',
    rejectedVariants: [
      { source: 'TFTAcademy', name: 'PentaKayle', tier: 'B', reason: 'Cần Pentakill Emblem trên Locke — biến thể có Ấn, tách riêng.' },
      { source: 'TFTAcademy', name: 'Swiftstriker Graves', tier: 'B', reason: 'Cần Swiftstriker Emblem trên Graves — biến thể có Ấn, tách riêng.' },
    ],
  },
  {
    canonicalId: 'tfta-set-19-backstage-access',
    nameVi: 'Renegade Aurora',
    tftFlex: {
      slug: 'aurora-ionic-spark',
      title: 'Aurora Ionic Spark',
      tier: 'A',
      patchId: '19.2',
      rankScope: 'editorial',
      windowKind: 'editorial',
      methodologyNote: 'Biên tập',
      updatedAt: '2026-12-19T00:29:00.125Z',
      sourceUrl: 'https://tftflex.com/en/meta/set-19/aurora-ionic-spark',
      matchNote: 'Không Ấn (khớp Alistar / Locke / Pyke / Bard / Galio / Swain / Mel)',
    },
    metaTft: {
      title: 'Renegade Aurora',
      tier: 'A',
      avgPlace: 4.37,
      pickRate: 0.33,
      winRate: 11.1,
      playstyleLabel: 'Fast 8',
      patchId: '19.2b',
      rankScope: 'diamond_plus',
      windowKind: 'last_3_days',
      windowLabel: '3 ngày gần nhất',
      capturedAt: '2026-12-19T03:00:00Z',
      sourceUrl: 'https://www.metatft.com/comps',
      matchNote: 'Không Ấn (7/8 tướng cốt lõi khớp TFT Flex)',
    },
    proRefNote: 'Sologesang (/pro-comps, 19.2b): A — tham khảo biên tập, không tính phiếu.',
  },
  {
    canonicalId: 'tt-024054154004113ee43b43c43e441406TFTSet19',
    nameVi: 'Gu Feng Xayah & Ngộ Không',
    tftFlex: {
      slug: 'xayah-co-phong',
      title: 'Xayah Gu Feng',
      tier: 'A',
      patchId: '19.2',
      rankScope: 'editorial',
      windowKind: 'editorial',
      methodologyNote: 'Biên tập',
      updatedAt: '2026-12-19T00:29:00.125Z',
      sourceUrl: 'https://tftflex.com/en/meta/set-19/xayah-co-phong',
      matchNote: '8/8 tướng cốt lõi + Dr. Mundo ở cấp 9',
    },
    metaTft: {
      title: 'Gu Feng Xayah',
      tier: 'A',
      avgPlace: 4.27,
      pickRate: 0.17,
      winRate: 18.5,
      playstyleLabel: 'Fast 9',
      patchId: '19.2b',
      rankScope: 'diamond_plus',
      windowKind: 'last_3_days',
      windowLabel: '3 ngày gần nhất',
      capturedAt: '2026-12-19T03:00:00Z',
      sourceUrl: 'https://www.metatft.com/comps',
      matchNote: '8/8 tướng cốt lõi + Dr. Mundo ở cấp 9',
    },
    proRefNote: 'Sologesang (/pro-comps, 19.2b): A — tham khảo biên tập, không tính phiếu.',
    rejectedVariants: [
      {
        source: 'TFTAcademy',
        name: 'BEAST Gu Feng',
        tier: 'X',
        reason: 'Biến thể điều kiện Fast 9 (ghép Scroll of The Beast trên Lee Sin) — giữ thành thẻ riêng, không gộp chung với cụm Hitmaker Xayah không điều kiện.',
      },
      {
        source: 'TFTAcademy',
        name: 'Xayah Flex',
        tier: 'B',
        reason: 'Dùng Lucian/Rell/Yone/Smeech/Yuumi thay khung Gu Feng (Lee Sin/Janna/Alune) — tách riêng.',
      },
    ],
  },
  {
    canonicalId: 'tfta-set-19-gu-feng',
    nameVi: 'Gu Feng Quái Thú (Scroll of The Beast)',
    isSituational: true,
    conditionNote: 'TFTAcademy xếp X (tình huống — Fast 9, cần ghép Scroll of The Beast trên Lee Sin). Giữ tách riêng khỏi thẻ Hitmaker Xayah & Ngộ Không (Tactics.Tools).',
    tftFlex: null,
    metaTft: null,
  },
  {
    canonicalId: 'tfta-set-19-chordekaiser',
    nameVi: 'Pentakill Mordekaiser (không Ấn)',
    tftFlex: {
      slug: 'mordekaiser-pentakill',
      title: 'Mordekaiser Choreographer',
      tier: 'B',
      patchId: '19.2',
      rankScope: 'editorial',
      windowKind: 'editorial',
      methodologyNote: 'Biên tập',
      updatedAt: '2026-12-19T00:29:00.125Z',
      sourceUrl: 'https://tftflex.com/en/meta/set-19/mordekaiser-pentakill',
      matchNote: 'Bản không Ấn',
    },
    metaTft: null,
    rejectedVariants: [
      {
        source: 'MetaTFT',
        name: 'Pentakill Mordekaiser (Slayer Emblem)',
        tier: 'A',
        reason: 'Biến thể cần Ấn Đồ Tể (Slayer Emblem, Hạng TB 4.42, 19.2b KC+) — tách riêng, không tính chung phiếu với bản không Ấn.',
      },
    ],
  },
  {
    canonicalId: 'tfta-set-19-jhin-flex',
    nameVi: 'Cổ Điển Thresh & Jhin (không Ấn)',
    tftFlex: {
      slug: 'jhin-co-dien',
      title: 'Classical Jhin',
      tier: 'C',
      patchId: '19.2',
      rankScope: 'editorial',
      windowKind: 'editorial',
      methodologyNote: 'Biên tập',
      updatedAt: '2026-12-19T00:29:00.125Z',
      sourceUrl: 'https://tftflex.com/en/meta/set-19/jhin-co-dien',
      matchNote: 'Bản không Ấn',
    },
    metaTft: null,
    proRefNote: 'Sologesang (/pro-comps, 19.2b): B — JHIN > Classical (tham khảo biên tập).',
    rejectedVariants: [
      {
        source: 'MetaTFT',
        name: 'Classical Thresh (Slayer Emblem)',
        tier: 'A',
        reason: 'Biến thể có Slayer Emblem trên Jhin (Hạng TB 4.34, 19.2b KC+) — tách riêng, không tính là bất đồng với bản không Ấn.',
      },
    ],
  },
  {
    canonicalId: 'tfta-set-19-ashe-lulu',
    nameVi: 'Beach Pop Ashe & Annie',
    tftFlex: {
      slug: 'ashe-reroll-20261124',
      title: 'Ashe Beach Pop',
      tier: 'B',
      patchId: '19.2',
      rankScope: 'editorial',
      windowKind: 'editorial',
      methodologyNote: 'Biên tập',
      updatedAt: '2026-12-19T00:29:00.125Z',
      sourceUrl: 'https://tftflex.com/en/meta/set-19/ashe-reroll-20261124',
      matchNote: 'Annie 3★ / Ashe 3★ / Lulu 3★',
    },
    metaTft: null,
    proRefNote: 'Sologesang (/pro-comps, 19.2b): A. MetaTFT Platinum+ xếp #1 S nhưng ngoài Top 15 Kim Cương+ sau hotfix giảm Annie — không trộn bậc rank.',
    rejectedVariants: [
      {
        source: 'TFTAcademy',
        name: 'Ashe Strikers',
        tier: 'C',
        reason: 'Khung Jax 3★ / Renekton 3★ thay Annie 3★ / Lulu 3★ — biến thể khác.',
      },
    ],
  },
  {
    canonicalId: 'tfta-set-19-axe-crescendo-olaf',
    nameVi: 'Olaf Anh Hùng (Axe Crescendo)',
    isSituational: true,
    conditionNote: 'Cần Lõi anh hùng Axe Crescendo (Khúc Ca Của Rìu).',
    tftFlex: {
      slug: 'olaf-riu-khuc-tot-dinh-20261201',
      title: 'Axe Crescendo Olaf',
      tier: 'D',
      patchId: '19.2',
      rankScope: 'editorial',
      windowKind: 'editorial',
      methodologyNote: 'Biên tập (Lõi anh hùng)',
      updatedAt: '2026-12-19T00:29:00.125Z',
      sourceUrl: 'https://tftflex.com/en/meta/set-19/olaf-riu-khuc-tot-dinh-20261201',
      matchNote: 'Điều kiện Lõi anh hùng Olaf',
    },
    metaTft: null,
    proRefNote: 'Sologesang (/pro-comps, 19.2b): B — tham khảo biên tập theo Lõi anh hùng.',
  },
];
