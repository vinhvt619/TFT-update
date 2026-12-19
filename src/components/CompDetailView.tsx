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
  buildUnifiedComps,
  evaluateUnifiedConsensus,
  getCardTierEvidence,
  STATUS_LABELS,
} from '../lib/consensus';
import {
  canCompareStats,
  computePlaceDelta,
  formatNumberVi,
  formatPercent,
  formatPlace,
  formatSignedDelta,
} from '../lib/compare';
import { buildHref, isPlainLeftClick, type RoutePage } from '../lib/router';
import { AugmentIcon, ChampionAvatar, ItemIcon, TraitIcon } from './EntityIcons';
import { HexBoard } from './HexBoard';
import { PatchChangeLine } from './PatchChangeLine';

interface CompDetailViewProps {
  compId: string;
  snapshot: TftSnapshot;
  fromPatch: PatchInfo;
  toPatch: PatchInfo;
  mode: ComparisonMode;
  balanceChanges: BalanceChange[];
  onNavigate: (page: RoutePage, compId?: string | null) => void;
  onSelectChampion: (unitId: string) => void;
}

export function CompDetailView({
  compId,
  snapshot,
  fromPatch,
  toPatch,
  mode,
  balanceChanges,
  onNavigate,
  onSelectChampion,
}: CompDetailViewProps) {
  const defaultFrom = snapshot.meta.defaultFromPatch;
  const defaultTo = snapshot.meta.defaultToPatch;

  const comp = useMemo(
    () =>
      snapshot.comps.tacticsTools.find((c) => c.id === compId) ??
      snapshot.comps.tftAcademy.find((c) => c.id === compId) ??
      (snapshot.comps.tftFlex ?? []).find((c) => c.id === compId) ??
      (snapshot.comps.metaTft ?? []).find((c) => c.id === compId) ??
      null,
    [snapshot, compId],
  );

  const unifiedInfo = useMemo(() => {
    const card = buildUnifiedComps(snapshot, COMP_ENRICHMENTS).find((c) => c.detailCompId === compId) ?? null;
    if (!card) return null;
    const ev = evaluateUnifiedConsensus(card, toPatch.id);
    const tierEv = getCardTierEvidence(card, 'all', toPatch.id, ev);
    return { card, ev, tierEv };
  }, [snapshot, compId, toPatch.id]);

  const champCmp = useMemo(
    () => canCompareStats(snapshot, fromPatch, toPatch, 'champions'),
    [snapshot, fromPatch, toPatch],
  );

  const backHref = buildHref('comps', {
    fromPatchId: fromPatch.id,
    toPatchId: toPatch.id,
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
            onNavigate('comps');
          }}
        >
          <ArrowLeft size={15} /> Quay lại danh sách đội hình
        </a>
      </div>
    );
  }

  const isStats = comp.source === 'tactics_tools' && comp.stats !== null;
  const isMatchingPatch = comp.patchId === toPatch.id;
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
            onNavigate('comps');
          }}
        >
          <ArrowLeft size={15} aria-hidden="true" /> Đội hình
        </a>
        <span aria-hidden="true" style={{ color: 'var(--text-dim)' }}>/</span>
        <span style={{ color: 'var(--text-secondary)' }}>{comp.name}</span>
      </div>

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
                {unifiedInfo && unifiedInfo.ev.rankedSourceCount >= 2
                  ? `${STATUS_LABELS[unifiedInfo.ev.status]} · ${unifiedInfo.ev.rankedSourceCount}/3 phiếu (${unifiedInfo.tierEv.rangeLabel ? `khoảng ${unifiedInfo.tierEv.rangeLabel}` : unifiedInfo.tierEv.label})`
                  : isStats
                    ? unifiedInfo && unifiedInfo.ev.rankedSourceCount >= 1
                      ? `Số liệu · Tactics.Tools (${comp.rankScope} · ${unifiedInfo.ev.rankedSourceCount}/3 phiếu)`
                      : `Số liệu · Tactics.Tools (${comp.rankScope}) — chưa xếp hạng 3 nguồn`
                    : comp.source === 'tftflex'
                      ? 'Biên tập · TFT Flex (1/3 nguồn)'
                      : comp.source === 'metatft'
                        ? `Số liệu & Hạng · MetaTFT (${comp.rankScope} · 3 ngày gần nhất · 1/3 nguồn)`
                        : comp.tier === 'X'
                          ? 'Biên tập · TFTAcademy (X · Tình huống)'
                          : 'Biên tập · TFTAcademy (1/3 nguồn)'}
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
                  <span style={{ color: 'var(--adjust)' }}>Tham khảo {comp.patchId} (không phải hạng {toPatch.shortLabel})</span>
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
            <div className="metric-box">
              <span className="metric-label">Top 4</span>
              <span className="metric-value">{formatPercent(comp.metaStats.top4Rate)}</span>
            </div>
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

      {/* 4x7 Hex Board (verified TFTAcademy, suggested TT, or honest unit-list for TFT Flex / MetaTFT) */}
      {comp.source === 'tftflex' || comp.source === 'metatft' ? (
        <section
          className="hex-board-section"
          aria-label={comp.source === 'tftflex' ? 'Tướng công khai từ TFT Flex' : 'Tướng công khai từ MetaTFT'}
        >
          <div className="hex-board-head">
            <div>
              <h3 className="hex-board-title">
                {comp.source === 'tftflex' ? 'Tướng công khai từ TFT Flex' : 'Tướng công khai từ MetaTFT'}
              </h3>
              <p className="hex-board-reason">
                {comp.source === 'metatft'
                  ? comp.hasEmblem
                    ? 'Biến thể có Ấn trên MetaTFT — giữ tách riêng khỏi đội hình không Ấn và không kèm tọa độ bàn cờ 4×7.'
                    : 'Bảng công khai MetaTFT (Kim Cương+ 3 ngày) không kèm tọa độ ô 4×7. Mở trang gốc để xem cách xếp cờ đầy đủ.'
                  : comp.board.length <= 2
                    ? 'Trang tổng hợp công khai của TFT Flex chỉ hiển thị tướng đại diện, không kèm tọa độ bàn cờ 4×7. Mở trang gốc để xem đủ đội hình và vị trí.'
                    : 'TFT Flex không kèm tọa độ ô 4×7 trong bảng tổng hợp. Dưới đây là các tướng đã xác thực từ nguồn; mở trang gốc để xem hướng dẫn xếp cờ.'}
              </p>
            </div>
            <span className="source-label is-suggested">
              {comp.hasEmblem ? 'Biến thể có Ấn · Không có tọa độ 4×7' : 'Không có tọa độ 4×7'}
            </span>
          </div>
          {comp.board.length > 0 && (
            <div className="board-row" style={{ marginTop: 12 }}>
              {comp.board.map((u, idx) => {
                const champ = snapshot.dictionaries.champions[u.unitId];
                const label = champ?.nameVi || u.unitId.replace(/^DA_|19$/g, '');
                return (
                  <button
                    key={`${u.unitId}-${idx}`}
                    type="button"
                    className="unit-chip"
                    onClick={() => champ && onSelectChampion(u.unitId)}
                  >
                    <ChampionAvatar id={u.unitId} champ={champ} />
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
              {comp.source === 'tftflex' ? 'Mở trang đội hình gốc trên TFT Flex' : 'Mở trang MetaTFT gốc'} <ExternalLink size={13} aria-hidden="true" />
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
          <h3>Trang bị cho chủ lực &amp; chống chịu</h3>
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
