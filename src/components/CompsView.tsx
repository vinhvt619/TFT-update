import { useMemo, useState } from 'react';
import { ArrowRight, ExternalLink, Layers, LayoutGrid, Search } from 'lucide-react';
import type {
  BalanceChange,
  ComparisonMode,
  PatchInfo,
  TftSnapshot,
} from '../data/types';
import { COMP_ENRICHMENTS, MANUAL_SOURCES_META, type AcademyTier } from '../data/consensusSnapshot';
import {
  buildCurrentComps,
  cardHasSource,
  cardMatchesTierFilter,
  compareCardsDefault,
  evaluateUnifiedConsensus,
  getCardTierEvidence,
  matchesCompPatch,
  STATUS_LABELS,
  TIER_VALUE,
  type CompSourceKey,
  type ConsensusStatus,
  type UnifiedComp,
} from '../lib/consensus';
import {
  canCompareStats,
  computePlaceDelta,
  formatDateVi,
  formatNumberVi,
  formatPercent,
  formatPlace,
  formatSignedDelta,
  normalizeViSearch,
} from '../lib/compare';
import { buildHref, isPlainLeftClick } from '../lib/router';
import { AugmentIcon, BoardObjectIcon, ChampionAvatar, ItemIcon, TraitIcon } from './EntityIcons';
import { PatchChangeLine } from './PatchChangeLine';

interface CompsViewProps {
  snapshot: TftSnapshot;
  fromPatch: PatchInfo;
  toPatch: PatchInfo;
  activePatch: PatchInfo;
  mode: ComparisonMode;
  balanceChanges: BalanceChange[];
  onSelectChampion: (unitId: string) => void;
  onOpenCompDetail: (compId: string) => void;
}

type SourceFilter = 'all' | 'multi' | CompSourceKey;
type SortKey = 'default' | 'tt_place' | 'meta_place' | 'academy_tier' | 'flex_tier' | 'name';

function tierClass(tier: AcademyTier): string {
  if (tier === 'D') return 'tier-C';
  if (tier === 'X') return 'tier-X';
  if (tier === 'unranked') return 'tier-unranked';
  return `tier-${tier}`;
}

function tierDisplayLabel(tier: AcademyTier): string {
  return tier === 'unranked' ? '—' : tier;
}

function isCombinedMode(sourceFilter: SourceFilter): boolean {
  return sourceFilter === 'all' || sourceFilter === 'multi';
}

function tierSortValue(tier: AcademyTier | undefined): number {
  if (!tier) return -2;
  if (tier === 'X' || tier === 'unranked') return -1;
  return TIER_VALUE[tier];
}

function statusBadgeClass(status: ConsensusStatus): string {
  switch (status) {
    case 'strong':
      return 'badge badge-good';
    case 'aligned_diff_scope':
      return 'badge badge-aligned';
    case 'moderate':
      return 'badge badge-info';
    case 'disagreement':
      return 'badge badge-bad';
    case 'situational':
      return 'badge badge-purple';
    case 'reference_only':
      return 'badge badge-warn';
    default:
      return 'badge';
  }
}

export function CompsView({
  snapshot,
  fromPatch,
  toPatch,
  activePatch,
  mode,
  balanceChanges,
  onSelectChampion,
  onOpenCompDetail,
}: CompsViewProps) {
  const [query, setQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [tierFilter, setTierFilter] = useState<'all' | AcademyTier>('all');
  const [styleFilter, setStyleFilter] = useState<string>('all');
  const [sortKey, setSortKey] = useState<SortKey>('default');
  const [onlyAffected, setOnlyAffected] = useState(false);

  const champCmp = useMemo(
    () => canCompareStats(snapshot, fromPatch, toPatch, 'champions'),
    [snapshot, fromPatch, toPatch],
  );

  const unifiedComps = useMemo(() => buildCurrentComps(snapshot, COMP_ENRICHMENTS, activePatch.id), [snapshot, activePatch.id]);

  const evaluatedCards = useMemo(
    () =>
      unifiedComps.map((card) => ({
        card,
        eval: evaluateUnifiedConsensus(card, activePatch.id, true),
      })),
    [unifiedComps, activePatch.id],
  );

  // Strict ID-based lookup maps for official Riot balance changes in the selected range
  const changesByUnitId = useMemo(() => {
    const map = new Map<string, BalanceChange[]>();
    for (const ch of balanceChanges) {
      if (ch.category !== 'champion' || !ch.targetId) continue;
      const list = map.get(ch.targetId) ?? [];
      list.push(ch);
      map.set(ch.targetId, list);
    }
    return map;
  }, [balanceChanges]);

  const changesByTraitId = useMemo(() => {
    const map = new Map<string, BalanceChange[]>();
    for (const ch of balanceChanges) {
      if (ch.category !== 'trait' || !ch.targetId) continue;
      const list = map.get(ch.targetId) ?? [];
      list.push(ch);
      map.set(ch.targetId, list);
    }
    return map;
  }, [balanceChanges]);

  const getCompChanges = (card: UnifiedComp): BalanceChange[] => {
    const seen = new Set<string>();
    const out: BalanceChange[] = [];
    for (const u of card.board) {
      for (const ch of changesByUnitId.get(u.unitId) ?? []) {
        if (!seen.has(ch.id)) {
          seen.add(ch.id);
          out.push(ch);
        }
      }
    }
    for (const tr of card.traits) {
      for (const ch of changesByTraitId.get(tr.traitId) ?? []) {
        if (!seen.has(ch.id)) {
          seen.add(ch.id);
          out.push(ch);
        }
      }
    }
    return out;
  };

  const sourceCounts = useMemo(() => {
    let multi = 0;
    let tt = 0;
    let ac = 0;
    let fx = 0;
    let mt = 0;
    for (const { card: c, eval: ev } of evaluatedCards) {
      if (ev.rankedSourceCount >= 2) multi++;
      if (c.tacticsTools) tt++;
      if (c.tftAcademy) ac++;
      if (c.tftFlex) fx++;
      if (c.metaTft) mt++;
    }
    return { multi, tt, ac, fx, mt };
  }, [evaluatedCards]);

  const allStyles = useMemo(() => {
    const s = new Set<string>();
    for (const c of unifiedComps) {
      if (c.playstyle) s.add(c.playstyle);
    }
    return [...s].sort((a, b) => a.localeCompare(b, 'vi'));
  }, [unifiedComps]);

  const filtered = useMemo(() => {
    return evaluatedCards
      .filter(({ card, eval: ev }) => {
        if (sourceFilter === 'multi' && ev.rankedSourceCount < 2) return false;
        if (
          sourceFilter !== 'all' &&
          sourceFilter !== 'multi' &&
          !cardHasSource(card, sourceFilter)
        ) {
          return false;
        }
        if (tierFilter !== 'all' && !cardMatchesTierFilter(card, tierFilter, sourceFilter, activePatch.id, ev, true)) {
          return false;
        }
        if (styleFilter !== 'all' && card.playstyle !== styleFilter) return false;
        if (onlyAffected && getCompChanges(card).length === 0) return false;
        if (query.trim()) {
          const q = normalizeViSearch(query);
          const hayParts = [
            card.name,
            card.aliasVi ?? '',
            card.playstyle,
            ...card.searchAliases,
            ...card.board.map((u) => {
              const d = snapshot.dictionaries.champions[u.unitId];
              const o = snapshot.dictionaries.boardObjects?.[u.unitId];
              return `${d?.nameVi ?? ''} ${d?.nameEn ?? ''} ${o?.nameVi ?? ''} ${o?.nameEn ?? ''}`;
            }),
            ...card.traits.map((t) => {
              const d = snapshot.dictionaries.traits[t.traitId];
              return `${d?.nameVi ?? ''} ${d?.nameEn ?? ''}`;
            }),
          ];
          if (!normalizeViSearch(hayParts.join(' ')).includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortKey === 'tt_place') {
          return (a.card.tacticsTools?.avgPlace ?? 99) - (b.card.tacticsTools?.avgPlace ?? 99);
        }
        if (sortKey === 'meta_place') {
          return (a.card.metaTft?.avgPlace ?? 99) - (b.card.metaTft?.avgPlace ?? 99);
        }
        if (sortKey === 'academy_tier') {
          const diff = tierSortValue(b.card.tftAcademy?.tier) - tierSortValue(a.card.tftAcademy?.tier);
          if (diff !== 0) return diff;
          return a.card.name.localeCompare(b.card.name, 'vi');
        }
        if (sortKey === 'flex_tier') {
          const diff = tierSortValue(b.card.tftFlex?.tier) - tierSortValue(a.card.tftFlex?.tier);
          if (diff !== 0) return diff;
          return a.card.name.localeCompare(b.card.name, 'vi');
        }
        if (sortKey === 'name') {
          return a.card.name.localeCompare(b.card.name, 'vi');
        }
        // Default: strict exact-patch 3-source aggregate tier (Tactics.Tools stats never affect combined order)
        return compareCardsDefault(a, b, sourceFilter);
      });
  }, [evaluatedCards, sourceFilter, tierFilter, styleFilter, onlyAffected, query, sortKey, activePatch.id, changesByUnitId, changesByTraitId, snapshot.dictionaries]);

  const mainFiltered = useMemo(
    () => filtered.filter((item) => !item.card.isIncompleteRoster),
    [filtered],
  );
  const incompleteFiltered = useMemo(
    () => filtered.filter((item) => item.card.isIncompleteRoster),
    [filtered],
  );

  const isCombinedSourceMode = sourceFilter === 'all' || sourceFilter === 'multi';
  const tierOptionLabel = (t: 'S' | 'A' | 'B' | 'C' | 'D') => `Hạng ${t}`;

  const tierFilterLabel =
    sourceFilter === 'tactics_tools'
      ? 'Không xếp phiếu S–D (TT)'
      : sourceFilter === 'tftacademy'
        ? 'Hạng (Academy)'
        : sourceFilter === 'tftflex'
          ? 'Hạng (Flex)'
          : sourceFilter === 'metatft'
            ? 'Hạng (MetaTFT)'
            : 'Tất cả hạng (3 nguồn)';

  const acPatch = snapshot.editorialTiers192.compsPatch ?? MANUAL_SOURCES_META.tftAcademy.patch;
  const flexPatch = snapshot.comps.tftFlex?.[0]?.patchId ?? MANUAL_SOURCES_META.tftFlex.patch;
  const metaPatch = snapshot.comps.metaTft?.[0]?.patchId ?? MANUAL_SOURCES_META.metaTft.patch;

  return (
    <div>
      {/* Single compact toolbar */}
      <div className="section-toolbar">
        <div className="search-box">
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            className="control-input"
            placeholder="Tìm đội hình, tên nguồn, tướng, tộc/hệ..."
            aria-label="Tìm kiếm đội hình"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <select
          className="control-select toolbar-select"
          aria-label="Lọc theo nguồn dữ liệu"
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value as SourceFilter)}
        >
          <option value="all">Tất cả đội hình ({unifiedComps.length})</option>
          <option value="multi">Đa nguồn xếp hạng ≥ 2 ({sourceCounts.multi})</option>
          <option value="tftacademy">TFTAcademy ({sourceCounts.ac})</option>
          <option value="tftflex">TFT Flex ({sourceCounts.fx})</option>
          <option value="metatft">MetaTFT ({sourceCounts.mt})</option>
          <option value="tactics_tools">Có số liệu Tactics.Tools ({sourceCounts.tt})</option>
        </select>
        <select
          className="control-select toolbar-select"
          aria-label="Lọc theo hạng đội hình"
          title={
            sourceFilter === 'tactics_tools'
              ? 'Tactics.Tools chỉ là số liệu tham khảo — không xếp phiếu hạng S–D'
              : isCombinedSourceMode
                ? 'Lọc theo hạng tổng hợp 3 nguồn (TFTAcademy · TFT Flex · MetaTFT)'
                : 'Lọc theo đúng hạng của nguồn đang chọn'
          }
          value={tierFilter}
          onChange={(e) => setTierFilter(e.target.value as 'all' | AcademyTier)}
        >
          <option value="all">{tierFilterLabel}</option>
          {sourceFilter !== 'tactics_tools' && (
            <>
              <option value="S">{tierOptionLabel('S')}</option>
              <option value="A">{tierOptionLabel('A')}</option>
              <option value="B">{tierOptionLabel('B')}</option>
              <option value="C">{tierOptionLabel('C')}</option>
              <option value="D">{tierOptionLabel('D')}</option>
              <option value="X">X (Tình huống)</option>
            </>
          )}
          <option value="unranked">Chưa xếp hạng</option>
        </select>
        <select
          className="control-select toolbar-select"
          aria-label="Lọc theo lối chơi"
          value={styleFilter}
          onChange={(e) => setStyleFilter(e.target.value)}
        >
          <option value="all">Tất cả lối chơi</option>
          {allStyles.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
        <select
          className="control-select toolbar-select"
          aria-label="Sắp xếp đội hình"
          value={sortKey}
          onChange={(e) => setSortKey(e.target.value as SortKey)}
        >
          <option value="default">Sắp xếp: Hạng 3 nguồn</option>
          <option value="academy_tier">Sắp xếp: TFTAcademy hạng</option>
          <option value="flex_tier">Sắp xếp: TFT Flex hạng</option>
          <option value="tt_place">Sắp xếp: TT Hạng TB (số liệu)</option>
          <option value="meta_place">Sắp xếp: MetaTFT Hạng TB</option>
          <option value="name">Sắp xếp: Tên A–Z</option>
        </select>
        <button
          type="button"
          className={`chip-btn ${onlyAffected ? 'is-active' : ''}`}
          onClick={() => setOnlyAffected((v) => !v)}
        >
          Có thay đổi Riot
        </button>
        <span className="toolbar-meta">
          <strong className="mono">{mainFiltered.length}</strong> đội hình
        </span>
      </div>

      {/* Neutral shared heading + concise collapsible provenance help */}
      <div className="section-subhead unified-subhead">
        <h2>
          <Layers size={18} color="var(--gold-bright)" aria-hidden="true" />
          Danh sách đội hình tổng hợp
        </h2>
        <span className="badge badge-gold">
          {sourceCounts.multi} đội hình có ít nhất 2 phiếu
        </span>
      </div>

      <details className="unified-help-details">
        <summary>Cách tính hạng và phạm vi dữ liệu</summary>
        <ul>
          <li>TFTAcademy {acPatch} ({sourceCounts.ac}) · TFT Flex {flexPatch} ({sourceCounts.fx}) · MetaTFT {metaPatch} ({sourceCounts.mt}). Mỗi nguồn giữ nhãn phiên bản riêng.</li>
          <li>Ba nguồn lấy hạng ở giữa. Hai nguồn lấy hạng thấp hơn. Một nguồn giữ nguyên hạng công bố. Bản chính cũ chỉ dùng để tham khảo.</li>
          <li>Tactics.Tools cung cấp số liệu bổ sung cho {sourceCounts.tt} đội hình.</li>
        </ul>
      </details>

      {mainFiltered.length === 0 && incompleteFiltered.length === 0 ? (
        <div className="empty-state">
          <Search size={26} aria-hidden="true" />
          <h3>Không tìm thấy đội hình phù hợp</h3>
          <p>Hãy thử xóa bớt bộ lọc hoặc tìm bằng tên tướng, tộc/hệ khác (có dấu hoặc không dấu).</p>
        </div>
      ) : (
        <>
          {mainFiltered.length > 0 && (
            <div className="comp-list">
              {mainFiltered.map(({ card, eval: ev }) => (
                <CompCard
                  key={card.id}
                  card={card}
                  ev={ev}
                  sourceFilter={sourceFilter}
                  snapshot={snapshot}
                  fromPatch={fromPatch}
                  toPatch={toPatch}
                  activePatch={activePatch}
                  mode={mode}
                  isReference={!ev.hasExactPatchEvidence}
                  champCmp={champCmp}
                  compChanges={getCompChanges(card)}
                  onSelectChampion={onSelectChampion}
                  onOpenCompDetail={onOpenCompDetail}
                />
              ))}
            </div>
          )}

          {incompleteFiltered.length > 0 && (
            <section className="incomplete-roster-box" aria-label="Chưa đủ dữ liệu xếp cờ">
              <div className="incomplete-roster-head">
                <h3>Chưa đủ dữ liệu xếp cờ ({incompleteFiltered.length})</h3>
                <span>Các đội hình công khai dưới 5 tướng (1–4 tướng) trên nguồn — không dựng bàn cờ 4×7 giả</span>
              </div>
              <div className="incomplete-roster-list">
                {incompleteFiltered.map(({ card, eval: ev }) => {
                  const tierEv = getCardTierEvidence(card, sourceFilter, activePatch.id, ev, true);
                  const srcUrl = card.tftFlex?.sourceUrl || card.metaTft?.sourceUrl || card.tftAcademy?.sourceUrl || '';
                  return (
                    <div key={card.id} className="incomplete-roster-row">
                      <span className={`tier-pill is-xs ${tierClass(tierEv.aggregateTier ?? tierEv.lowTier)}`}>
                        {tierEv.label}
                      </span>
                      <strong>{card.name}</strong>
                      <span className="badge">{tierEv.sourceLabel}</span>
                      <span className="badge">{card.board.length} tướng</span>
                      {srcUrl && (
                        <a href={srcUrl} target="_blank" rel="noreferrer" className="action-btn" style={{ marginLeft: 'auto' }}>
                          Mở nguồn <ExternalLink size={12} aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}


        </>
      )}
    </div>
  );
}

function CompCard({
  card,
  ev,
  sourceFilter,
  snapshot,
  fromPatch,
  toPatch,
  activePatch,
  mode,
  isReference,
  champCmp,
  compChanges,
  onSelectChampion,
  onOpenCompDetail,
}: {
  card: UnifiedComp;
  ev: ReturnType<typeof evaluateUnifiedConsensus>;
  sourceFilter: SourceFilter;
  snapshot: TftSnapshot;
  fromPatch: PatchInfo;
  toPatch: PatchInfo;
  activePatch: PatchInfo;
  mode: ComparisonMode;
  isReference: boolean;
  champCmp: ReturnType<typeof canCompareStats>;
  compChanges: BalanceChange[];
  onSelectChampion: (unitId: string) => void;
  onOpenCompDetail: (compId: string) => void;
}) {
  const hasQuantitative = card.tacticsTools !== null || card.metaTft !== null;
  const tierEv = getCardTierEvidence(card, sourceFilter, activePatch.id, ev, true);
  const voteSource = isCombinedMode(sourceFilter) ? tierEv : getCardTierEvidence(card, 'all', activePatch.id, ev, true);

  const detailHref = buildHref('compDetail', {
    compId: card.detailCompId,
    fromPatchId: fromPatch.id,
    toPatchId: toPatch.id,
    defaultFrom: snapshot.meta.defaultFromPatch,
    defaultTo: snapshot.meta.defaultToPatch,
  });

  const carryDeltas = useMemo(() => {
    const coreIds =
      card.carries.length > 0
        ? card.carries.slice(0, 3).map((c) => c.unitId)
        : card.board.slice(0, 3).map((u) => u.unitId);

    return coreIds
      .map((uid) => {
        const fromU = champCmp.fromBucket?.units[uid] ?? null;
        const toU = champCmp.toBucket?.units[uid] ?? null;
        const delta = champCmp.comparable ? computePlaceDelta(fromU?.place, toU?.place) : null;
        return {
          uid,
          name: snapshot.dictionaries.champions[uid]?.nameVi || uid.replace(/^DA_|19$/g, ''),
          fromPlace: fromU?.place ?? null,
          toPlace: toU?.place ?? null,
          delta,
        };
      })
      .filter((x) => x.fromPlace !== null || x.toPlace !== null);
  }, [card, champCmp, snapshot.dictionaries.champions]);

  const buffsCount = compChanges.filter((c) => c.direction === 'buff').length;
  const nerfsCount = compChanges.filter((c) => c.direction === 'nerf').length;
  const adjustCount = compChanges.filter((c) => c.direction === 'adjust').length;
  const bugfixCount = compChanges.filter((c) => c.direction === 'bugfix').length;

  const incompleteVariants = (card.variants ?? []).filter((v) => v.incomplete);
  const hasNotes = Boolean(
    card.conditionNote || card.proRefNote || card.rejectedVariants.length > 0 || card.heldReferences.length > 0 || incompleteVariants.length > 0,
  );
  const showSourcesStrip =
    ev.rankedSourceCount >= 1 || ev.otherPatchRefs.length > 0 || card.tacticsTools !== null || hasNotes || ev.status === 'reference_only';

  return (
    <article className={`comp-card ${hasQuantitative ? 'is-stats' : ''}`}>
      <div className="comp-head">
        <div className="comp-title-block">
          <span
            className={`tier-pill ${tierEv.subLabel ? 'is-range' : ''} ${tierClass(tierEv.aggregateTier ?? tierEv.lowTier)}`}
            title={tierEv.tooltip}
            aria-label={tierEv.tooltip}
          >
            <span className="tier-pill-main">{tierEv.label}</span>
            {tierEv.subLabel && <span className="tier-pill-sub">{tierEv.subLabel}</span>}
          </span>
          <div>
            <h3 className="comp-name">
              {card.name}
              {card.aliasVi && <span className="comp-alias"> · {card.aliasVi}</span>}
            </h3>
            <div className="comp-tags">
              {ev.rankedSourceCount >= 2 && (
                <span className={statusBadgeClass(ev.status)}>
                  {STATUS_LABELS[ev.status]} · {ev.rankedSourceCount}/3 phiếu
                </span>
              )}
              {ev.rankedSourceCount === 1 && !isReference && (
                <span className="badge badge-info" title={tierEv.tooltip}>
                  1/3 · {voteSource.sourceLabel}
                </span>
              )}
              {isCombinedMode(sourceFilter) && tierEv.rangeLabel && (
                <span className="badge" title={tierEv.tooltip}>
                  Khoảng: {tierEv.rangeLabel}
                </span>
              )}
              {card.heldReferences.length > 0 && (
                <span className="badge badge-warn" title={card.heldReferences[0].reason}>
                  Cần đối chiếu lại
                </span>
              )}
              {card.hasEmblem && <span className="badge badge-purple">Biến thể có Ấn</span>}
              {incompleteVariants.map((v) => (
                <span
                  key={v.anchor}
                  className="badge badge-purple"
                  title="Biến thể phụ liệt kê trên trang nguồn nhưng chưa có bảng tướng công khai đầy đủ"
                >
                  Biến thể khác: {v.title} ({v.tier})
                </span>
              ))}
              {isReference && (
                <span className="badge badge-warn">
                  Tham khảo {ev.otherPatchRefs.map((r) => r.patchId).filter((v, i, a) => a.indexOf(v) === i).join('/')}
                </span>
              )}
              {tierEv.isSituational && <span className="badge badge-purple">Tình huống / Điều kiện riêng</span>}
              {card.metaTft?.levelUpUnitId && card.sourceBoards.metatft && matchesCompPatch(card.metaTft.patchId, activePatch.id, true) && (
                <span className="badge badge-info">Cấp 9 thêm {snapshot.dictionaries.champions[card.metaTft.levelUpUnitId]?.nameVi ?? card.metaTft.levelUpUnitId}</span>
              )}
              {!isReference && ev.rankedSourceCount === 0 && !ev.hasSituationalAcademy && (
                <span className="badge">
                  {matchesCompPatch(card.tacticsTools?.patchId, activePatch.id, true) ? 'Chưa xếp hạng · Số liệu Tactics.Tools' : 'Chưa xếp hạng'}
                </span>
              )}
              <span className="badge">{card.playstyle}</span>
              <span className="badge">
                {card.boardSource === 'tftacademy'
                  ? `Bàn cờ: TFTAcademy (${card.boardPatchId})`
                  : card.boardSource === 'tftflex'
                    ? `Nguồn: TFT Flex ${card.boardPatchId} (${card.board.length} tướng)`
                    : card.boardSource === 'metatft'
                      ? `Nguồn: MetaTFT ${card.boardPatchId} (${card.board.length} tướng · đồ phổ biến)`
                      : `Gợi ý xếp cờ: Tactics.Tools (${card.boardPatchId})`}
              </span>
              <a
                href={detailHref}
                className="comp-board-cta"
                onClick={(e) => {
                  if (!isPlainLeftClick(e)) return;
                  e.preventDefault();
                  onOpenCompDetail(card.detailCompId);
                }}
              >
                <LayoutGrid size={12} aria-hidden="true" />
                {card.hasExactBoard
                  ? 'Cách xếp đội hình'
                  : card.board.length >= 5
                    ? 'Gợi ý xếp cờ & trang bị'
                    : 'Xem chi tiết nguồn'}
                <ArrowRight size={12} aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>

        {card.tacticsTools ? (
          <div className="comp-metrics" aria-label={`Chỉ số Tactics.Tools bản ${card.tacticsTools.patchId}`}>
            <div className="metric-box">
              <span className="metric-label">Hạng TB ({card.tacticsTools.patchId})</span>
              <span className="metric-value is-gold">{formatPlace(card.tacticsTools.avgPlace)}</span>
            </div>
            <div className="metric-box">
              <span className="metric-label">Top 4</span>
              <span className="metric-value">{formatPercent(card.tacticsTools.top4Rate)}</span>
            </div>
            <div className="metric-box">
              <span className="metric-label">Top 1</span>
              <span className="metric-value">{formatPercent(card.tacticsTools.winRate)}</span>
            </div>
            <div className="metric-box">
              <span className="metric-label">Số trận</span>
              <span className="metric-value">{formatNumberVi(card.tacticsTools.games)}</span>
            </div>
          </div>
        ) : card.metaTft ? (
          <div className="comp-metrics" aria-label="Chỉ số MetaTFT 19.2b Kim Cương+">
            <div className="metric-box">
              <span className="metric-label">MetaTFT (19.2b)</span>
              <span className="metric-value is-gold">{formatPlace(card.metaTft.avgPlace)}</span>
            </div>
            <div className="metric-box">
              <span className="metric-label">Pick</span>
              <span className="metric-value">{card.metaTft.pickRate.toFixed(2)}</span>
            </div>
            <div className="metric-box">
              <span className="metric-label">Top 1</span>
              <span className="metric-value">{formatPercent(card.metaTft.winRate)}</span>
            </div>
            <div className="metric-box">
              <span className="metric-label">Phạm vi</span>
              <span className="metric-value" style={{ fontSize: '0.74rem' }}>KC+ 3d</span>
            </div>
          </div>
        ) : (
          <div className="comp-editorial-note">
            Hạng biên tập — không kèm số liệu trận đấu
          </div>
        )}
      </div>

      {/* Compact 3-source voting evidence + Tactics.Tools supplementary stats bar */}
      {showSourcesStrip && (
        <div className="comp-sources-strip" aria-label="Đối chiếu 3 nguồn xếp hạng và số liệu">
          <div className="comp-sources-chips">
            {card.tftAcademy && matchesCompPatch(card.tftAcademy.patchId, activePatch.id, true) && (
              <a
                href={card.tftAcademy.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="comp-src-chip"
                title={`TFTAcademy ${card.tftAcademy.patchId} (Biên tập): ${card.tftAcademy.name}`}
              >
                <span className={`tier-pill is-xs ${tierClass(card.tftAcademy.tier)}`}>
                  {tierDisplayLabel(card.tftAcademy.tier)}
                </span>
                <span className="comp-src-name">TFTAcademy</span>
                <span className="mono comp-src-meta">
                  {card.tftAcademy.tier === 'X' ? 'Tình huống' : card.tftAcademy.patchId}
                </span>
                <ExternalLink size={10} aria-hidden="true" />
              </a>
            )}
            {card.tftFlex && matchesCompPatch(card.tftFlex.patchId, activePatch.id, true) && (
              <a
                href={card.tftFlex.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="comp-src-chip"
                title={`TFT Flex ${card.tftFlex.patchId} (Biên tập): ${card.tftFlex.title}`}
              >
                <span className={`tier-pill is-xs ${tierClass(card.tftFlex.tier)}`}>
                  {card.tftFlex.tier}
                </span>
                <span className="comp-src-name">TFT Flex</span>
                <span className="mono comp-src-meta">{card.tftFlex.patchId}</span>
                <ExternalLink size={10} aria-hidden="true" />
              </a>
            )}
            {card.metaTft && matchesCompPatch(card.metaTft.patchId, activePatch.id, true) && (
              <a
                href={card.metaTft.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="comp-src-chip"
                title={`MetaTFT ${card.metaTft.patchId} (Kim Cương+ · 3 ngày · ${formatDateVi(card.metaTft.capturedAt)}): ${card.metaTft.title}`}
              >
                <span className={`tier-pill is-xs ${tierClass(card.metaTft.tier)}`}>
                  {card.metaTft.tier}
                </span>
                <span className="comp-src-name">MetaTFT</span>
                <span className="mono comp-src-meta">{formatPlace(card.metaTft.avgPlace)} · {card.metaTft.patchId}</span>
                <ExternalLink size={10} aria-hidden="true" />
              </a>
            )}
            {card.tacticsTools && matchesCompPatch(card.tacticsTools.patchId, activePatch.id, true) && (
              <a
                href={card.tacticsTools.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="comp-src-chip"
                title={`Số liệu bổ sung Tactics.Tools ${card.tacticsTools.patchId} (Kim Cương+ · ${formatNumberVi(card.tacticsTools.games)} trận) — không tính phiếu hạng`}
              >
                <span className="comp-src-name">Tactics.Tools (số liệu)</span>
                <span className="mono comp-src-meta">{formatPlace(card.tacticsTools.avgPlace)} · {card.tacticsTools.patchId}</span>
                <ExternalLink size={10} aria-hidden="true" />
              </a>
            )}
            {ev.otherPatchRefs.map((ref) => (
              <a
                key={`ref-${ref.source}-${ref.patchId}`}
                href={ref.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="comp-src-chip is-ref"
                title={`Tham khảo ${ref.label} (${ref.patchId}${ref.date ? ` · ${formatDateVi(ref.date)}` : ''}) — KHÔNG tính phiếu cho bản ${activePatch.shortLabel}`}
              >
                <span className="comp-src-ref-tag">Tham khảo {ref.patchId}</span>
                <span className="comp-src-name">{ref.label}</span>
                {ref.tier && <span className="mono comp-src-meta">({tierDisplayLabel(ref.tier)})</span>}
                {typeof ref.avgPlace === 'number' && <span className="mono comp-src-meta">{formatPlace(ref.avgPlace)}</span>}
                {ref.date && <span className="mono comp-src-meta">{formatDateVi(ref.date)}</span>}
                <ExternalLink size={10} aria-hidden="true" />
              </a>
            ))}
            {ev.rankedSourceCount >= 2 && (
              <span className="comp-sources-reason">{ev.reason}</span>
            )}
          </div>

          {hasNotes && (
            <details className="comp-notes-details">
              <summary>Ghi chú khớp &amp; biến thể tách riêng</summary>
              <ul>
                {card.heldReferences.map((hr, i) => (
                  <li key={`held-${i}`}>
                    <strong>
                      Tạm giữ ({hr.source} — {hr.title}
                      <span className="consensus-rv-tier">{hr.tier}</span> · {hr.patchId}, {formatDateVi(hr.date)}):
                    </strong>{' '}
                    {hr.reason}
                  </li>
                ))}
                {incompleteVariants.map((v) => (
                  <li key={v.anchor}>
                    <strong>Biến thể phụ ({v.title} · {v.tier}):</strong>{' '}
                    {v.note || 'Chưa có bảng tướng công khai đầy đủ trên trang nguồn (không mượn bàn cờ của biến thể chính).'}
                  </li>
                ))}
                {card.conditionNote && <li><strong>Điều kiện:</strong> {card.conditionNote}</li>}
                {card.proRefNote && <li>{card.proRefNote}</li>}
                {card.rejectedVariants.map((rv, i) => (
                  <li key={i}>
                    <strong>
                      Tách riêng ({rv.source} — {rv.name}
                      {rv.tier && <span className="consensus-rv-tier">{tierDisplayLabel(rv.tier)}</span>}):
                    </strong>{' '}
                    {rv.reason}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}

      {/* Real Two-Patch Comparison Strip */}
      <div className="comp-compare-box" aria-label="So sánh phiên bản của đội hình">
        <div className="comp-compare-head">
          <span>
            Đối chiếu {mode === 'same' ? `bản ${toPatch.shortLabel}` : `${fromPatch.shortLabel} → ${toPatch.shortLabel}`}
            {mode === 'reverse' ? ' (chiều ngược)' : ''}
          </span>
          <span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
            {compChanges.length === 0 ? (
              <span className="delta-flat" style={{ fontWeight: 500 }}>Không có chỉnh sửa Riot cho tướng/tộc trong bàn</span>
            ) : (
              <>
                {buffsCount > 0 && <span className="badge badge-good">Riot: +{buffsCount} Tăng</span>}
                {nerfsCount > 0 && <span className="badge badge-bad">Riot: -{nerfsCount} Giảm</span>}
                {adjustCount > 0 && <span className="badge badge-warn">Riot: {adjustCount} Chỉnh sửa</span>}
                {bugfixCount > 0 && <span className="badge">Riot: {bugfixCount} Sửa lỗi</span>}
              </>
            )}
          </span>
        </div>

        {champCmp.comparable && carryDeltas.length > 0 ? (
          <div className="comp-compare-chips">
            <span style={{ fontSize: '0.7rem', color: 'var(--text-dim)' }}>
              Δ cá nhân tướng nòng cốt (không phải Δ cụm đội hình):
            </span>
            {carryDeltas.map((cd) => {
              const cls =
                cd.delta === null
                  ? 'delta-flat'
                  : cd.delta < -0.005
                    ? 'delta-good'
                    : cd.delta > 0.005
                      ? 'delta-bad'
                      : 'delta-flat';
              return (
                <button
                  key={cd.uid}
                  type="button"
                  className="comp-delta-chip"
                  style={{ cursor: 'pointer' }}
                  onClick={() => onSelectChampion(cd.uid)}
                  title={`Xem chi tiết ${cd.name}`}
                >
                  <span>{cd.name}:</span>
                  <span className="mono">{formatPlace(cd.fromPlace)}→{formatPlace(cd.toPlace)}</span>
                  <span className={`mono ${cls}`}>{formatSignedDelta(cd.delta)}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>
            {mode === 'same'
              ? 'Cùng phiên bản — không tính Δ hiệu năng cá nhân tướng (—).'
              : `Không có cặp số liệu Kim Cương+ đủ hai đầu cho ${fromPatch.shortLabel} → ${toPatch.shortLabel} — chỉ hiển thị thay đổi chính thức từ Riot bên dưới.`}
          </div>
        )}

        {compChanges.length > 0 && (
          <details className="comp-compare-details">
            <summary>
              Xem {compChanges.length} thay đổi Riot chính thức (trước → sau)
            </summary>
            <ul className="chg-list" style={{ marginTop: 6 }}>
              {compChanges.flatMap((ch) =>
                ch.lines.map((line, i) => (
                  <PatchChangeLine
                    key={`${ch.id}-${i}`}
                    line={line}
                    fallbackDirection={ch.direction}
                    prefix={<span className="chg-prefix mono">[{ch.patchId}] {ch.targetName} — </span>}
                  />
                )),
              )}
            </ul>
          </details>
        )}
      </div>

      {card.traits.length > 0 && (
        <div className="trait-pills" style={{ marginTop: 10 }}>
          {card.traits.map((t) => {
            const tr = snapshot.dictionaries.traits[t.traitId];
            return (
              <span key={t.traitId} className="trait-pill">
                <TraitIcon id={t.traitId} trait={tr} />
                <span>{tr?.nameVi || t.traitId.replace(/^DA_|19$/g, '')}</span>
              </span>
            );
          })}
        </div>
      )}

      <div className="board-row" aria-label="Đội hình đề xuất">
        {card.board.map((u, idx) => {
          const champ = snapshot.dictionaries.champions[u.unitId];
          const obj = snapshot.dictionaries.boardObjects?.[u.unitId];
          if (obj) {
            return (
              <div key={`${u.unitId}-${idx}`} className="unit-chip is-object" title={`${obj.nameVi} — ${obj.kind} (không phải tướng)`}>
                <BoardObjectIcon obj={obj} id={u.unitId} size="md" />
                <span className="unit-name">{obj.nameVi}</span>
              </div>
            );
          }
          const label = champ?.nameVi || u.unitId.replace(/^DA_|19$/g, '');
          const extraItems = u.items.length > 3 ? u.items.length - 3 : 0;
          return (
            <button
              key={`${u.unitId}-${idx}`}
              type="button"
              className="unit-chip"
              onClick={() => onSelectChampion(u.unitId)}
              aria-label={`Xem trang bị cho ${label}`}
            >
              <ChampionAvatar id={u.unitId} champ={champ} stars={u.stars >= 3 ? u.stars : undefined} />
              <span className="unit-name">{label}</span>
              {u.items.length > 0 && (
                <span className="unit-mini-items" title={u.itemsAreOptions ? 'Tùy chọn trang bị' : undefined}>
                  {u.items.slice(0, 3).map((itemId, iIdx) => (
                    <ItemIcon
                      key={`${itemId}-${iIdx}`}
                      id={itemId}
                      item={snapshot.dictionaries.items[itemId]}
                      size="xs"
                    />
                  ))}
                  {extraItems > 0 && <span className="unit-items-more">+{extraItems}</span>}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {card.tacticsTools && card.ttCarries.length > 0 && (
        <div className="comp-carries-wrap">
          <div className="comp-carries-caption">Số liệu trang bị chủ lực · Tactics.Tools ({card.tacticsTools.patchId})</div>
          <div className="comp-carries">
            {card.ttCarries.map((carry, cIdx) => {
              const champ = snapshot.dictionaries.champions[carry.unitId];
              const roleLabel =
                cIdx === 0 ? 'Chủ lực chính' : cIdx === 1 ? 'Chủ lực / Chống chịu' : 'Tướng ưu tiên';
              return (
                <div key={carry.unitId} className="carry-box">
                  <div className="carry-box-head">
                    <button
                      type="button"
                      onClick={() => onSelectChampion(carry.unitId)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 7,
                        background: 'transparent',
                        border: 0,
                        padding: 0,
                        cursor: 'pointer',
                        fontWeight: 600,
                      }}
                    >
                      <ChampionAvatar id={carry.unitId} champ={champ} size="sm" />
                      <span>{champ?.nameVi || carry.unitId}</span>
                    </button>
                    <span className="carry-role-label">{roleLabel}</span>
                  </div>
                  <div className="carry-items-list">
                    {carry.items.map((it) => {
                      const itemDict = snapshot.dictionaries.items[it.itemId];
                      return (
                        <div key={it.itemId} className="carry-item-row">
                          <ItemIcon id={it.itemId} item={itemDict} size="sm" />
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {itemDict?.nameVi || it.itemId}
                          </span>
                          {it.count !== null && it.place !== null && (
                            <span className="carry-item-stat">
                              {formatPlace(it.place)} · {formatNumberVi(it.count)}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {card.recommendedAugments.length > 0 && (
        <div className="comp-aug-row">
          <span>Lõi phù hợp:</span>
          {card.recommendedAugments.map((augId) => {
            const aug = snapshot.dictionaries.augments[augId];
            return (
              <span key={augId} className="aug-chip" title={aug?.descriptionVi || aug?.nameVi}>
                <AugmentIcon id={augId} augment={aug} size="sm" />
                <span>{aug?.nameVi || augId.replace(/^DA_/g, '')}</span>
              </span>
            );
          })}
        </div>
      )}
    </article>
  );
}
