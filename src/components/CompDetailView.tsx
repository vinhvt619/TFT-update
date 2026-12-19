import { useMemo } from 'react';
import { ArrowLeft, ArrowRight, ExternalLink } from 'lucide-react';
import type {
  BalanceChange,
  ComparisonMode,
  PatchInfo,
  TftSnapshot,
} from '../data/types';
import { COMP_ENRICHMENTS } from '../data/consensusSnapshot';
import {
  resolveCompDetailForPatch,
  STATUS_LABELS,
} from '../lib/consensus';
import {
  canCompareStats,
  computePlaceDelta,
  formatDateVi,
  formatNumberVi,
  formatPercent,
  formatPlace,
  formatSignedDelta,
} from '../lib/compare';
import { buildHref, isPlainLeftClick, type RoutePage } from '../lib/router';
import { AugmentIcon, BoardObjectIcon, ChampionAvatar, ItemIcon, TraitIcon } from './EntityIcons';
import { HexBoard } from './HexBoard';
import { PatchChangeLine } from './PatchChangeLine';

interface CompDetailViewProps {
  compId: string;
  snapshot: TftSnapshot;
  fromPatch: PatchInfo;
  toPatch: PatchInfo;
  mode: ComparisonMode;
  activeSide: 'from' | 'to';
  onChangeSide: (side: 'from' | 'to') => void;
  balanceChanges: BalanceChange[];
  onNavigate: (page: RoutePage, compId?: string | null, side?: 'from' | 'to') => void;
  onSelectChampion: (unitId: string) => void;
}

export function CompDetailView({
  compId,
  snapshot,
  fromPatch,
  toPatch,
  mode,
  activeSide,
  onChangeSide,
  balanceChanges,
  onNavigate,
  onSelectChampion,
}: CompDetailViewProps) {
  const defaultFrom = snapshot.meta.defaultFromPatch;
  const defaultTo = snapshot.meta.defaultToPatch;
  const activePatch = mode !== 'same' && activeSide === 'from' ? fromPatch : toPatch;

  const unifiedInfo = useMemo(
    () => resolveCompDetailForPatch(snapshot, COMP_ENRICHMENTS, compId, activePatch.id),
    [snapshot, compId, activePatch.id],
  );

  const comp = useMemo(() => {
    if (unifiedInfo) return unifiedInfo.displayComp;
    // Fallback for any raw archived comp outside unified families
    const arch = snapshot.compsArchive;
    if (arch) {
      for (const srcKey of ['tftacademy', 'tftflex', 'metatft', 'tactics_tools'] as const) {
        const hit = arch[srcKey]?.[activePatch.id]?.find((c) => c.id === compId);
        if (hit) return hit;
      }
    }
    return (
      snapshot.comps.tacticsTools.find((c) => c.id === compId) ??
      snapshot.comps.tftAcademy.find((c) => c.id === compId) ??
      (snapshot.comps.tftFlex ?? []).find((c) => c.id === compId) ??
      (snapshot.comps.metaTft ?? []).find((c) => c.id === compId) ??
      null
    );
  }, [unifiedInfo, snapshot, compId, activePatch.id]);

  const boardItemOptionsByUnit = useMemo(() => {
    const map = new Map<string, boolean>();
    if (!comp) return map;
    for (const u of comp.board) {
      if (u.itemsAreOptions) map.set(u.unitId, true);
    }
    return map;
  }, [comp]);

  const champCmp = useMemo(
    () => canCompareStats(snapshot, fromPatch, toPatch, 'champions'),
    [snapshot, fromPatch, toPatch],
  );

  const backHref = buildHref('comps', {
    fromPatchId: fromPatch.id,
    toPatchId: toPatch.id,
    side: mode !== 'same' ? activeSide : null,
    defaultFrom,
    defaultTo,
  });

  if (!comp) {
    return (
      <div className="empty-state">
        <h3>Không tìm thấy đội hình</h3>
        <p>Mã đội hình “{compId}” không tồn tại hoặc đã bị loại khỏi danh sách hiện hành.</p>
        <a
          href={backHref}
          className="btn-secondary"
          style={{ marginTop: 14, display: 'inline-flex' }}
          onClick={(e) => {
            if (!isPlainLeftClick(e)) return;
            e.preventDefault();
            onNavigate('comps', null, activeSide);
          }}
        >
          <ArrowLeft size={15} /> Quay lại danh sách đội hình
        </a>
      </div>
    );
  }

  const isStats = comp.source === 'tactics_tools' && comp.stats !== null;
  const isMatchingPatch = comp.patchId === activePatch.id;
  const equivalentComp = comp.equivalentCompId
    ? snapshot.comps.tftAcademy.find((c) => c.id === comp.equivalentCompId) ?? null
    : null;

  // Match official Riot changes strictly by canonical ID
  const compChanges: BalanceChange[] = [];
  const seenChg = new Set<string>();
  for (const u of comp.board) {
    for (const ch of balanceChanges) {
      if (ch.category === 'champion' && ch.targetId === u.unitId && !seenChg.has(ch.id)) {
        seenChg.add(ch.id);
        compChanges.push(ch);
      }
    }
  }
  for (const tr of comp.traits) {
    for (const ch of balanceChanges) {
      if (ch.category === 'trait' && ch.targetId === tr.traitId && !seenChg.has(ch.id)) {
        seenChg.add(ch.id);
        compChanges.push(ch);
      }
    }
  }

  const coreCarryIds =
    comp.carries.length > 0
      ? comp.carries.slice(0, 3).map((c) => c.unitId)
      : comp.board.filter((u) => Boolean(snapshot.dictionaries.champions[u.unitId])).slice(0, 3).map((u) => u.unitId);

  return (
    <div className="comp-detail-page">
      <div className="detail-breadcrumb">
        <a
          href={backHref}
          className="text-link-btn"
          onClick={(e) => {
            if (!isPlainLeftClick(e)) return;
            e.preventDefault();
            onNavigate('comps', null, activeSide);
          }}
        >
          <ArrowLeft size={15} aria-hidden="true" /> Đội hình ({activePatch.shortLabel})
        </a>
        <span aria-hidden="true" style={{ color: 'var(--text-dim)' }}>/</span>
        <span style={{ color: 'var(--text-secondary)' }}>{comp.name}</span>
      </div>

      {mode !== 'same' && (
        <div className="patch-side-tabs" role="tablist" aria-label="Chọn bản Trước hoặc Sau cho chi tiết đội hình" style={{ marginBottom: 14 }}>
          <button
            type="button"
            role="tab"
            aria-selected={activeSide === 'from'}
            className={`patch-side-tab ${activeSide === 'from' ? 'is-active' : ''}`}
            onClick={() => onChangeSide('from')}
          >
            <span className="patch-side-kicker">Trước</span>
            <strong className="mono">{fromPatch.shortLabel}</strong>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSide === 'to'}
            className={`patch-side-tab ${activeSide === 'to' ? 'is-active' : ''}`}
            onClick={() => onChangeSide('to')}
          >
            <span className="patch-side-kicker">Sau</span>
            <strong className="mono">{toPatch.shortLabel}</strong>
          </button>
        </div>
      )}

      {/* Header */}
      <header className="detail-header">
        <div className="detail-title-row">
          <span
            className={`tier-pill ${unifiedInfo?.tierEv.subLabel ? 'is-range' : ''} tier-${(unifiedInfo?.tierEv.aggregateTier ?? unifiedInfo?.tierEv.lowTier ?? comp.tier) === 'D' ? 'C' : (unifiedInfo?.tierEv.aggregateTier ?? unifiedInfo?.tierEv.lowTier ?? comp.tier)}`}
            title={unifiedInfo ? unifiedInfo.tierEv.tooltip : 'Chi tiết đội hình'}
            aria-label={unifiedInfo ? unifiedInfo.tierEv.tooltip : 'Chi tiết đội hình'}
          >
            <span className="tier-pill-main">{unifiedInfo ? unifiedInfo.tierEv.label : '—'}</span>
            {unifiedInfo?.tierEv.subLabel && (
              <span className="tier-pill-sub">{unifiedInfo.tierEv.subLabel}</span>
            )}
          </span>
          <div>
            <h1 className="page-title" style={{ margin: 0 }}>{comp.name}</h1>
            <div className="detail-sub-meta">
              <span>
                {unifiedInfo && unifiedInfo.eval.rankedSourceCount >= 2
                  ? `${STATUS_LABELS[unifiedInfo.eval.status]} · ${unifiedInfo.eval.rankedSourceCount}/3 phiếu (${activePatch.shortLabel}${unifiedInfo.tierEv.rangeLabel ? ` · khoảng ${unifiedInfo.tierEv.rangeLabel}` : ''})`
                  : unifiedInfo && unifiedInfo.eval.rankedSourceCount === 1
                    ? `${unifiedInfo.tierEv.sourceLabel} · 1/3 phiếu (${activePatch.shortLabel})`
                    : isStats
                      ? `Số liệu · Tactics.Tools (${comp.rankScope}) — chưa xếp hạng ${activePatch.shortLabel}`
                      : comp.source === 'tftflex'
                        ? `Biên tập · TFT Flex (${comp.patchId})`
                        : comp.source === 'metatft'
                          ? `Số liệu & Hạng · MetaTFT (${comp.rankScope} · 3 ngày · ${comp.patchId})`
                          : comp.tier === 'X'
                            ? `Biên tập · TFTAcademy (X · Tình huống · ${comp.patchId})`
                            : `Biên tập · TFTAcademy (${comp.patchId})`}
              </span>
              <span>·</span>
              <span>{comp.playstyle}</span>
              {comp.tier === 'X' && (
                <>
                  <span>·</span>
                  <span>Tình huống / Theo lõi</span>
                </>
              )}
              {!isMatchingPatch && (
                <>
                  <span>·</span>
                  <span style={{ color: 'var(--adjust)' }}>Tham khảo {comp.patchId} (không phải hạng {activePatch.shortLabel})</span>
                </>
              )}
              <span>·</span>
              <a href={comp.sourceUrl} target="_blank" rel="noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                Nguồn gốc <ExternalLink size={12} aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>

        {isStats && comp.stats ? (
          <div className="detail-metrics">
            <div className="metric-box">
              <span className="metric-label">Hạng TB (16250)</span>
              <span className="metric-value is-gold">{formatPlace(comp.stats.place)}</span>
            </div>
            <div className="metric-box">
              <span className="metric-label">Top 4</span>
              <span className="metric-value">{formatPercent(comp.stats.top4Rate)}</span>
            </div>
            <div className="metric-box">
              <span className="metric-label">Top 1</span>
              <span className="metric-value">{formatPercent(comp.stats.winRate)}</span>
            </div>
            <div className="metric-box">
              <span className="metric-label">Số trận</span>
              <span className="metric-value">{formatNumberVi(comp.stats.count)}</span>
            </div>
          </div>
        ) : comp.source === 'metatft' && comp.metaStats ? (
          <div className="detail-metrics" aria-label={`Số liệu MetaTFT ${comp.patchId} Kim Cương+ 3 ngày`}>
            <div className="metric-box">
              <span className="metric-label">Hạng TB ({comp.patchId})</span>
              <span className="metric-value is-gold">{formatPlace(comp.metaStats.avgPlace)}</span>
            </div>
            <div className="metric-box">
              <span className="metric-label">Pick Rate</span>
              <span className="metric-value">{comp.metaStats.pickRate.toFixed(2)}</span>
            </div>
            {comp.metaStats.top4Rate > 0 && (
              <div className="metric-box">
                <span className="metric-label">Top 4</span>
                <span className="metric-value">{formatPercent(comp.metaStats.top4Rate)}</span>
              </div>
            )}
            <div className="metric-box">
              <span className="metric-label">Top 1</span>
              <span className="metric-value">{formatPercent(comp.metaStats.winRate)}</span>
            </div>
          </div>
        ) : comp.source === 'metatft' ? (
          <div className="comp-editorial-note">
            MetaTFT ({comp.rankScope} · {comp.patchId}) — không có số liệu đi kèm ở bản này
          </div>
        ) : (
          <div className="comp-editorial-note">
            Hạng biên tập — không kèm số liệu trận đấu
          </div>
        )}
      </header>

      {/* Verified equivalent TFTAcademy link for Tactics.Tools clusters */}
      {equivalentComp && (
        <div className="notice-banner">
          <div className="notice-banner-main">
            <div>
              <strong>Khớp 8/8 tướng với đội hình biên tập {equivalentComp.name} trên TFTAcademy.</strong>{' '}
              Xem trực tiếp bàn cờ 4×7 có tọa độ xác thực từ TFTAcademy thay cho gợi ý xếp cờ.
            </div>
          </div>
          <a
            href={buildHref('compDetail', {
              compId: equivalentComp.id,
              fromPatchId: fromPatch.id,
              toPatchId: toPatch.id,
              defaultFrom,
              defaultTo,
            })}
            className="action-btn"
            onClick={(e) => {
              if (!isPlainLeftClick(e)) return;
              e.preventDefault();
              onNavigate('compDetail', equivalentComp.id);
            }}
          >
            Xem tọa độ TFTAcademy ({equivalentComp.name}) <ArrowRight size={14} aria-hidden="true" />
          </a>
        </div>
      )}

      {/* Cross-patch voting & reference provenance */}
      {unifiedInfo && (unifiedInfo.eval.rankedSourceCount >= 1 || unifiedInfo.eval.otherPatchRefs.length > 0) && (
        <div className="comp-sources-strip" style={{ marginBottom: 16 }} aria-label="Nguồn phiếu bản đang xét và tham khảo bản khác">
          <div className="comp-sources-chips">
            {unifiedInfo.card.tftAcademy && unifiedInfo.card.tftAcademy.patchId === activePatch.id && (
              <a href={unifiedInfo.card.tftAcademy.sourceUrl} target="_blank" rel="noreferrer" className="comp-src-chip">
                <span className={`tier-pill is-xs tier-${unifiedInfo.card.tftAcademy.tier === 'D' ? 'C' : unifiedInfo.card.tftAcademy.tier}`}>
                  {unifiedInfo.card.tftAcademy.tier === 'unranked' ? '—' : unifiedInfo.card.tftAcademy.tier}
                </span>
                <span className="comp-src-name">TFTAcademy</span>
                <span className="mono comp-src-meta">{unifiedInfo.card.tftAcademy.patchId}</span>
                <ExternalLink size={10} aria-hidden="true" />
              </a>
            )}
            {unifiedInfo.card.tftFlex && unifiedInfo.card.tftFlex.patchId === activePatch.id && (
              <a href={unifiedInfo.card.tftFlex.sourceUrl} target="_blank" rel="noreferrer" className="comp-src-chip">
                <span className={`tier-pill is-xs tier-${unifiedInfo.card.tftFlex.tier === 'D' ? 'C' : unifiedInfo.card.tftFlex.tier}`}>
                  {unifiedInfo.card.tftFlex.tier}
                </span>
                <span className="comp-src-name">TFT Flex</span>
                <span className="mono comp-src-meta">{unifiedInfo.card.tftFlex.patchId}</span>
                <ExternalLink size={10} aria-hidden="true" />
              </a>
            )}
            {unifiedInfo.card.metaTft && unifiedInfo.card.metaTft.patchId === activePatch.id && (
              <a href={unifiedInfo.card.metaTft.sourceUrl} target="_blank" rel="noreferrer" className="comp-src-chip">
                <span className={`tier-pill is-xs tier-${unifiedInfo.card.metaTft.tier === 'D' ? 'C' : unifiedInfo.card.metaTft.tier}`}>
                  {unifiedInfo.card.metaTft.tier}
                </span>
                <span className="comp-src-name">MetaTFT</span>
                <span className="mono comp-src-meta">{formatPlace(unifiedInfo.card.metaTft.avgPlace)} · {unifiedInfo.card.metaTft.patchId}</span>
                <ExternalLink size={10} aria-hidden="true" />
              </a>
            )}
            {unifiedInfo.eval.otherPatchRefs.map((ref) => (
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
                {ref.tier && <span className="mono comp-src-meta">({ref.tier === 'unranked' ? '—' : ref.tier})</span>}
                {typeof ref.avgPlace === 'number' && <span className="mono comp-src-meta">{formatPlace(ref.avgPlace)}</span>}
                {ref.date && <span className="mono comp-src-meta">{formatDateVi(ref.date)}</span>}
                <ExternalLink size={10} aria-hidden="true" />
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Source-listed alternate variants (e.g., Draven Kaisa Reroll A vs incomplete Draven Viego Reroll B) */}
      {(unifiedInfo?.card.variants?.length ?? 0) > 1 && (
        <div className="notice-banner" style={{ marginBottom: 16 }}>
          <div className="notice-banner-main">
            <div>
              <strong>Biến thể liệt kê trên trang nguồn:</strong>
              <ul className="comp-variants-list">
                {unifiedInfo!.card.variants.map((v) => (
                  <li key={v.anchor}>
                    <a
                      href={`${(unifiedInfo?.card.tftFlex?.sourceUrl || comp.sourceUrl)}${v.anchor}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <strong>{v.title}</strong> ({v.tier}) <ExternalLink size={11} aria-hidden="true" />
                    </a>
                    {' — '}
                    <span>{v.incomplete ? 'Chưa có bảng tướng công khai đầy đủ (không mượn bàn cờ của biến thể chính).' : 'Bản công khai chính hiển thị bên dưới.'}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* 4x7 Hex Board (verified TFTAcademy, role-based suggestion for full rosters >= 5, else honest incomplete unit list) */}
      {comp.board.length < 5 ? (
        <section
          className="hex-board-section"
          aria-label="Chưa đủ dữ liệu xếp cờ"
        >
          <div className="hex-board-head">
            <div>
              <h3 className="hex-board-title">
                Chưa đủ dữ liệu xếp cờ ({comp.board.length} tướng công khai)
              </h3>
              <p className="hex-board-reason">
                Nguồn {comp.source === 'tftflex' ? 'TFT Flex' : comp.source === 'metatft' ? 'MetaTFT' : comp.source} chỉ công khai {comp.board.length} đơn vị ở trang tổng hợp — không dựng bàn cờ 4×7 giả.
              </p>
            </div>
            <span className="source-label is-suggested">
              {comp.hasEmblem ? 'Biến thể có Ấn · Chưa đủ tướng' : 'Chưa đủ dữ liệu xếp cờ'}
            </span>
          </div>
          {comp.board.length > 0 && (
            <div className="board-row" style={{ marginTop: 12 }}>
              {comp.board.map((u, idx) => {
                const obj = snapshot.dictionaries.boardObjects?.[u.unitId];
                if (obj) {
                  return (
                    <div key={`${u.unitId}-${idx}`} className="unit-chip is-object" title={`${obj.nameVi} — ${obj.kind}`}>
                      <BoardObjectIcon obj={obj} id={u.unitId} />
                      <span className="unit-name">{obj.nameVi}</span>
                    </div>
                  );
                }
                const champ = snapshot.dictionaries.champions[u.unitId];
                const label = champ?.nameVi || u.unitId.replace(/^DA_|19$/g, '');
                return (
                  <button
                    key={`${u.unitId}-${idx}`}
                    type="button"
                    className="unit-chip"
                    onClick={() => champ && onSelectChampion(u.unitId)}
                  >
                    <ChampionAvatar id={u.unitId} champ={champ} stars={u.stars >= 3 ? u.stars : undefined} />
                    <span className="unit-name">
                      {label}
                      {u.isCarry && comp.source === 'tftflex' ? ' (Chủ lực)' : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          <div style={{ marginTop: 14 }}>
            <a href={comp.sourceUrl} target="_blank" rel="noreferrer" className="action-btn">
              {comp.source === 'tftflex' ? 'Mở trang đội hình gốc trên TFT Flex' : 'Mở trang nguồn gốc'} <ExternalLink size={13} aria-hidden="true" />
            </a>
          </div>
        </section>
      ) : (
        <HexBoard comp={comp} snapshot={snapshot} onSelectChampion={onSelectChampion} />
      )}

      {/* Traits */}
      {comp.traits.length > 0 && (
        <div className="detail-section">
          <h3>Tộc/Hệ kích hoạt</h3>
          <div className="trait-pills">
            {comp.traits.map((t) => {
              const tr = snapshot.dictionaries.traits[t.traitId];
              return (
                <span key={t.traitId} className="trait-pill">
                  <TraitIcon id={t.traitId} trait={tr} />
                  <span>{tr?.nameVi || t.traitId.replace(/^DA_|19$/g, '')}</span>
                </span>
              );
            })}
          </div>
        </div>
      )}

      {/* Recommended Builds */}
      {comp.carries.length > 0 && (
        <div className="detail-section">
          <h3>
            {comp.itemBasis === 'popular_build'
              ? `Bộ trang bị phổ biến · MetaTFT (${comp.patchId})`
              : comp.itemBasis === 'stats'
                ? `Trang bị theo số liệu · Tactics.Tools (${comp.patchId})`
                : `Trang bị cho chủ lực & chống chịu (${comp.patchId})`}
          </h3>
          <div className="comp-carries" style={{ borderTop: 0, paddingTop: 0 }}>
            {comp.carries.map((carry, cIdx) => {
              const champ = snapshot.dictionaries.champions[carry.unitId];
              const roleLabel = cIdx === 0 ? 'Chủ lực chính' : cIdx === 1 ? 'Chủ lực / Chống chịu' : 'Tướng ưu tiên';
              return (
                <div key={carry.unitId} className="carry-box">
                  <div className="carry-box-head">
                    <button
                      type="button"
                      onClick={() => champ && onSelectChampion(carry.unitId)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 8,
                        background: 'transparent',
                        border: 0,
                        padding: 0,
                        cursor: champ ? 'pointer' : 'default',
                        fontWeight: 600,
                      }}
                    >
                      <ChampionAvatar id={carry.unitId} champ={champ} size="sm" />
                      <span>{champ?.nameVi || carry.unitId}</span>
                    </button>
                    <span className="carry-role-label">
                      {boardItemOptionsByUnit.get(carry.unitId)
                        ? `Tùy chọn trang bị (${carry.items.length})`
                        : roleLabel}
                    </span>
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

      {/* Recommended Augments */}
      {comp.recommendedAugments.length > 0 && (
        <div className="detail-section">
          <h3>Lõi nâng cấp phù hợp</h3>
          <div className="comp-aug-row" style={{ borderTop: 0, paddingTop: 0 }}>
            {comp.recommendedAugments.map((augId) => {
              const aug = snapshot.dictionaries.augments[augId];
              return (
                <span key={augId} className="aug-chip" title={aug?.descriptionVi || aug?.nameVi}>
                  <AugmentIcon id={augId} augment={aug} size="sm" />
                  <span>{aug?.nameVi || augId.replace(/^DA_/g, '')}</span>
                </span>
              );
            })}
          </div>
        </div>
      )}

      {/* Official Riot Balance Changes & Core Carry Deltas */}
      <div className="detail-section">
        <h3>
          Đối chiếu {mode === 'same' ? `bản ${toPatch.shortLabel}` : `${fromPatch.shortLabel} → ${toPatch.shortLabel}`}
          {mode === 'reverse' ? ' (chiều ngược)' : ''}
        </h3>

        {champCmp.comparable && (
          <div className="comp-compare-chips" style={{ marginBottom: 12 }}>
            <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
              Δ cá nhân tướng nòng cốt (Kim Cương+, không phải Δ cả cụm đội hình):
            </span>
            {coreCarryIds.map((uid) => {
              const fromU = champCmp.fromBucket?.units[uid] ?? null;
              const toU = champCmp.toBucket?.units[uid] ?? null;
              const delta = computePlaceDelta(fromU?.place, toU?.place);
              const name = snapshot.dictionaries.champions[uid]?.nameVi || uid;
              const cls = delta === null ? 'delta-flat' : delta < -0.005 ? 'delta-good' : delta > 0.005 ? 'delta-bad' : 'delta-flat';
              return (
                <button
                  key={uid}
                  type="button"
                  className="comp-delta-chip"
                  style={{ cursor: 'pointer' }}
                  onClick={() => onSelectChampion(uid)}
                >
                  <span>{name}:</span>
                  <span className="mono">{formatPlace(fromU?.place)}→{formatPlace(toU?.place)}</span>
                  <span className={`mono ${cls}`}>{formatSignedDelta(delta)}</span>
                </button>
              );
            })}
          </div>
        )}

        {compChanges.length === 0 ? (
          <p className="muted-note">Không có chỉnh sửa chính thức từ Riot cho tướng/tộc trong bàn ở khoảng phiên bản này.</p>
        ) : (
          <ul className="chg-list">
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
        )}
      </div>
    </div>
  );
}
