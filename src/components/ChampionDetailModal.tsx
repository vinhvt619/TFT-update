import { useEffect, useMemo, useRef } from 'react';
import { ExternalLink, X } from 'lucide-react';
import type { BalanceChange, PatchInfo, TftSnapshot } from '../data/types';
import {
  CHANGE_DIRECTION_LABELS,
  canCompareStats,
  computePlaceDelta,
  computeRateDelta,
  formatNumberVi,
  formatPercent,
  formatPlace,
  formatSignedDelta,
  getCostColor,
} from '../lib/compare';
import { ChampionAvatar, ItemIcon } from './EntityIcons';
import { PatchChangeLine } from './PatchChangeLine';

interface ChampionDetailModalProps {
  unitId: string;
  snapshot: TftSnapshot;
  fromPatch: PatchInfo;
  toPatch: PatchInfo;
  balanceChanges: BalanceChange[];
  onClose: () => void;
}

export function ChampionDetailModal({
  unitId,
  snapshot,
  fromPatch,
  toPatch,
  balanceChanges,
  onClose,
}: ChampionDetailModalProps) {
  const champ = snapshot.dictionaries.champions[unitId];
  const cmp = useMemo(
    () => canCompareStats(snapshot, fromPatch, toPatch, 'champions'),
    [snapshot, fromPatch, toPatch],
  );

  const fromStat = cmp.fromBucket?.units[unitId] ?? null;
  const toStat = cmp.toBucket?.units[unitId] ?? null;
  const placeDelta = cmp.comparable ? computePlaceDelta(fromStat?.place, toStat?.place) : null;
  const top4Delta = cmp.comparable ? computeRateDelta(fromStat?.top4, toStat?.top4) : null;
  const winDelta = cmp.comparable ? computeRateDelta(fromStat?.won, toStat?.won) : null;

  const champChanges = useMemo(
    () => balanceChanges.filter((c) => c.category === 'champion' && c.targetId === unitId),
    [balanceChanges, unitId],
  );

  const ttCompContexts = useMemo(
    () =>
      snapshot.comps.tacticsTools
        .map((comp) => {
          const carry = comp.carries.find((c) => c.unitId === unitId);
          const boardUnit = comp.board.find((u) => u.unitId === unitId);
          if (!carry && !boardUnit) return null;
          return {
            comp,
            items: carry?.items ?? (boardUnit?.items ?? []).map((itemId) => ({ itemId, count: null, place: null, top4Rate: null })),
            stars: boardUnit?.stars ?? 2,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null && x.items.length > 0),
    [snapshot.comps.tacticsTools, unitId],
  );

  const tftaCompContexts = useMemo(
    () =>
      snapshot.comps.tftAcademy
        .map((comp) => {
          const unit = comp.board.find((u) => u.unitId === unitId && u.items.length > 0);
          if (!unit) return null;
          return { comp, unit };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
        .slice(0, 6),
    [snapshot.comps.tftAcademy, unitId],
  );

  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    const prevFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    if (dialog && !dialog.open) {
      dialog.showModal();
    }
    closeBtnRef.current?.focus();

    return () => {
      if (dialog?.open) {
        dialog.close();
      }
      if (prevFocused && prevFocused.isConnected) {
        prevFocused.focus();
      }
    };
  }, []);

  const displayName = champ?.nameVi || unitId.replace(/^DA_|19$/g, '');
  const cost = champ?.cost ?? 1;

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog"
      aria-labelledby="champ-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-inner">
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <ChampionAvatar id={unitId} champ={champ} size="lg" />
            <div>
              <h2 id="champ-modal-title" style={{ margin: 0, fontSize: '1.2rem', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span>{displayName}</span>
                <span className="cost-badge" style={{ color: getCostColor(cost) }}>
                  {cost} vàng
                </span>
              </h2>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 2 }}>
                {champ?.nameEn && champ.nameEn !== displayName ? `${champ.nameEn} · ` : ''}
                So sánh: <span className="mono">{fromPatch.shortLabel}</span> → <span className="mono">{toPatch.shortLabel}</span>
              </div>
            </div>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="modal-close"
            onClick={onClose}
            aria-label="Đóng cửa sổ chi tiết tướng"
          >
            <X size={18} />
          </button>
        </div>

        {/* Stats comparison */}
        <div className="modal-section">
          <h3>Thống kê Xếp hạng (Tactics.Tools · Kim Cương+)</h3>
          {fromStat || toStat ? (
            <>
              <div className="modal-stats-grid">
                <div className="modal-stat-box">
                  <div className="metric-label">Hạng TB ({fromPatch.shortLabel} → {toPatch.shortLabel})</div>
                  <div className="mono" style={{ fontSize: '0.96rem', fontWeight: 700, marginTop: 3 }}>
                    {formatPlace(fromStat?.place)} → {formatPlace(toStat?.place)}
                  </div>
                  <div className={`mono ${placeDelta === null ? 'delta-flat' : placeDelta < -0.005 ? 'delta-good' : placeDelta > 0.005 ? 'delta-bad' : 'delta-flat'}`} style={{ fontSize: '0.78rem' }}>
                    Δ: {formatSignedDelta(placeDelta)}
                  </div>
                </div>
                <div className="modal-stat-box">
                  <div className="metric-label">
                    {fromStat && toStat
                      ? `Top 4 (${fromPatch.shortLabel} → ${toPatch.shortLabel})`
                      : toStat
                        ? `Top 4 (${toPatch.shortLabel})`
                        : `Top 4 (tham chiếu ${fromPatch.shortLabel})`}
                  </div>
                  <div className="mono" style={{ fontSize: '0.96rem', fontWeight: 700, marginTop: 3 }}>
                    {fromStat && toStat
                      ? `${formatPercent(fromStat.top4)} → ${formatPercent(toStat.top4)}`
                      : formatPercent((toStat ?? fromStat)?.top4)}
                  </div>
                  <div className={`mono ${top4Delta === null ? 'delta-flat' : top4Delta > 0.05 ? 'delta-good' : top4Delta < -0.05 ? 'delta-bad' : 'delta-flat'}`} style={{ fontSize: '0.78rem' }}>
                    Δ: {formatSignedDelta(top4Delta, '%')}
                  </div>
                </div>
                <div className="modal-stat-box">
                  <div className="metric-label">
                    {fromStat && toStat
                      ? `Top 1 (${fromPatch.shortLabel} → ${toPatch.shortLabel})`
                      : toStat
                        ? `Top 1 (${toPatch.shortLabel})`
                        : `Top 1 (tham chiếu ${fromPatch.shortLabel})`}
                  </div>
                  <div className="mono" style={{ fontSize: '0.96rem', fontWeight: 700, marginTop: 3 }}>
                    {fromStat && toStat
                      ? `${formatPercent(fromStat.won)} → ${formatPercent(toStat.won)}`
                      : formatPercent((toStat ?? fromStat)?.won)}
                  </div>
                  <div className={`mono ${winDelta === null ? 'delta-flat' : winDelta > 0.05 ? 'delta-good' : winDelta < -0.05 ? 'delta-bad' : 'delta-flat'}`} style={{ fontSize: '0.78rem' }}>
                    Δ: {formatSignedDelta(winDelta, '%')}
                  </div>
                </div>
                <div className="modal-stat-box">
                  <div className="metric-label">
                    {toStat ? `3★ Hạng TB (${toPatch.shortLabel})` : `3★ Hạng TB (tham chiếu ${fromPatch.shortLabel})`}
                  </div>
                  <div className="mono" style={{ fontSize: '0.96rem', fontWeight: 700, marginTop: 3 }}>
                    {formatPlace((toStat ?? fromStat)?.starPlace)}
                  </div>
                  <div className="mono" style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                    Mẫu 3★: {formatNumberVi((toStat ?? fromStat)?.starCount)}
                  </div>
                  <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>
                    Tổng tướng: {formatNumberVi((toStat ?? fromStat)?.count)}
                  </div>
                </div>
              </div>
              {(fromPatch.mayIncludeHotfix || toPatch.mayIncludeHotfix) && (
                <div style={{ fontSize: '0.74rem', color: 'var(--text-dim)', marginTop: 6 }}>
                  Lưu ý: Mã số liệu <span className="mono">16250</span> (19.2) tổng hợp 15–18/12/2026 nên có thể bao gồm trận sau hotfix 19.2b (18/12).
                </div>
              )}
            </>
          ) : (
            <div className="comp-editorial-note">
              Không có số liệu tách riêng cho {fromPatch.shortLabel} hoặc {toPatch.shortLabel}.
            </div>
          )}
        </div>

        {/* Top 5 items comparison */}
        {(fromStat?.topItems.length || toStat?.topItems.length) && (
          <div className="modal-section">
            <h3>So sánh Top 5 trang bị phổ biến</h3>
            <div className="build-compare-grid">
              <div className="build-box">
                <div className="build-box-title">Bản {fromPatch.label}</div>
                {fromStat && fromStat.topItems.length > 0 ? (
                  fromStat.topItems.map((itemId, i) => {
                    const it = snapshot.dictionaries.items[itemId];
                    const dropped = toStat && !toStat.topItems.includes(itemId);
                    return (
                      <div key={itemId} className="build-item-line">
                        <span className="mono" style={{ color: 'var(--text-dim)', width: 16 }}>#{i + 1}</span>
                        <ItemIcon id={itemId} item={it} size="sm" />
                        <span style={{ flex: 1 }}>{it?.nameVi || itemId}</span>
                        {dropped && <span className="badge badge-bad" style={{ fontSize: '0.64rem', padding: '1px 5px' }}>Rời top</span>}
                      </div>
                    );
                  })
                ) : (
                  <div className="delta-flat" style={{ fontSize: '0.8rem' }}>Chưa có dữ liệu</div>
                )}
              </div>
              <div className="build-box" style={{ borderColor: 'rgba(217, 164, 65, 0.3)' }}>
                <div className="build-box-title" style={{ color: 'var(--gold-bright)' }}>Bản {toPatch.label}</div>
                {toStat && toStat.topItems.length > 0 ? (
                  toStat.topItems.map((itemId, i) => {
                    const it = snapshot.dictionaries.items[itemId];
                    const isNew = fromStat && !fromStat.topItems.includes(itemId);
                    return (
                      <div key={itemId} className="build-item-line">
                        <span className="mono" style={{ color: 'var(--text-dim)', width: 16 }}>#{i + 1}</span>
                        <ItemIcon id={itemId} item={it} size="sm" />
                        <span style={{ flex: 1 }}>{it?.nameVi || itemId}</span>
                        {isNew && <span className="badge badge-good" style={{ fontSize: '0.64rem', padding: '1px 5px' }}>Mới vào top</span>}
                      </div>
                    );
                  })
                ) : (
                  <div className="delta-flat" style={{ fontSize: '0.8rem' }}>Chưa có dữ liệu</div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Contextual builds in verified comps */}
        <div className="modal-section">
          <h3>Bộ trang bị theo bối cảnh đội hình (Bản 19.2)</h3>
          {ttCompContexts.length === 0 && tftaCompContexts.length === 0 ? (
            <div className="comp-editorial-note">
              Tướng này chưa xuất hiện làm chủ lực/cầm đồ trong các cụm đội hình 19.2 đã thu thập.
            </div>
          ) : (
            <>
              {ttCompContexts.map(({ comp, items, stars }) => (
                <div key={comp.id} className="context-comp-card" style={{ borderLeft: '3px solid var(--gold)' }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginBottom: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className={`tier-pill is-sm tier-${comp.tier}`}>{comp.tier}</span>
                      <strong style={{ fontSize: '0.88rem' }}>{comp.name}</strong>
                      <span className="badge badge-gold">Số liệu Tactics.Tools</span>
                      {stars >= 3 && <span className="badge badge-warn">Ưu tiên ★3</span>}
                    </div>
                    {comp.stats && (
                      <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        Hạng TB {formatPlace(comp.stats.place)} · Top 4 {formatPercent(comp.stats.top4Rate)}
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                    {items.map((it) => {
                      const d = snapshot.dictionaries.items[it.itemId];
                      return (
                        <div key={it.itemId} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.78rem' }}>
                          <ItemIcon id={it.itemId} item={d} size="sm" />
                          <span>{d?.nameVi || it.itemId}</span>
                          {it.place !== null && (
                            <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-dim)' }}>
                              ({formatPlace(it.place)})
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}

              {tftaCompContexts.map(({ comp, unit }) => (
                <div key={comp.id} className="context-comp-card">
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginBottom: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className={`tier-pill is-sm tier-${comp.tier}`}>{comp.tier}</span>
                      <strong style={{ fontSize: '0.86rem' }}>{comp.name}</strong>
                      <span className="badge badge-info">Biên tập TFTAcademy</span>
                      {unit.stars >= 3 && <span className="badge badge-warn">★3</span>}
                    </div>
                    <a href={comp.sourceUrl} target="_blank" rel="noreferrer" className="header-link-btn">
                      Nguồn <ExternalLink size={11} aria-hidden="true" />
                    </a>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                    {unit.items.map((itemId, i) => {
                      const d = snapshot.dictionaries.items[itemId];
                      return (
                        <div key={`${itemId}-${i}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.78rem' }}>
                          <ItemIcon id={itemId} item={d} size="sm" />
                          <span>{d?.nameVi || itemId}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </>
          )}
        </div>

        {/* Official Riot Balance Changes for this champion */}
        <div className="modal-section">
          <h3>Thay đổi chính thức từ Riot ({fromPatch.shortLabel} ↔ {toPatch.shortLabel})</h3>
          {champChanges.length === 0 ? (
            <div className="comp-editorial-note">
              Không có chỉnh sửa cân bằng riêng cho {displayName} trong khoảng phiên bản này.
            </div>
          ) : (
            champChanges.map((ch) => (
              <div key={ch.id} className="context-comp-card">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 6 }}>
                  <span className="mono" style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--gold-bright)' }}>
                    Bản {ch.patchId}
                  </span>
                  <span
                    className={
                      ch.direction === 'buff'
                        ? 'badge badge-good'
                        : ch.direction === 'nerf'
                          ? 'badge badge-bad'
                          : ch.direction === 'bugfix'
                            ? 'badge'
                            : 'badge badge-warn'
                    }
                  >
                    {CHANGE_DIRECTION_LABELS[ch.direction]}
                  </span>
                </div>
                <ul className="chg-list">
                  {ch.lines.map((l, i) => (
                    <PatchChangeLine key={i} line={l} fallbackDirection={ch.direction} />
                  ))}
                </ul>
              </div>
            ))
          )}
        </div>
      </div>
    </dialog>
  );
}
