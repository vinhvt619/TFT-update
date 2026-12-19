import { useMemo, useState } from 'react';
import { AlertCircle, ArrowUpDown, Search } from 'lucide-react';
import type {
  BalanceChange,
  ItemCategory,
  PatchInfo,
  TftSnapshot,
  Tier,
} from '../data/types';
import {
  CHANGE_DIRECTION_LABELS,
  ITEM_CATEGORY_LABELS,
  canCompareStats,
  computePlaceDelta,
  computeRateDelta,
  formatNumberVi,
  formatPercent,
  formatPlace,
  formatSignedDelta,
  normalizeViSearch,
  summarizeDirection,
} from '../lib/compare';
import { ChampionAvatar, ItemIcon } from './EntityIcons';

interface ItemsViewProps {
  snapshot: TftSnapshot;
  fromPatch: PatchInfo;
  toPatch: PatchInfo;
  balanceChanges: BalanceChange[];
  onSelectChampion: (unitId: string) => void;
}

type SortKey = 'place' | 'delta' | 'top4' | 'won' | 'count';

export function ItemsView({
  snapshot,
  fromPatch,
  toPatch,
  balanceChanges,
  onSelectChampion,
}: ItemsViewProps) {
  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | ItemCategory>('all');
  const [tierFilter, setTierFilter] = useState<'all' | Tier>('all');
  const [trendFilter, setTrendFilter] = useState<'all' | 'better' | 'worse' | 'changed'>('all');
  const [sortKey, setSortKey] = useState<SortKey>('place');
  const [sortAsc, setSortAsc] = useState(true);

  const cmp = useMemo(() => canCompareStats(snapshot, fromPatch, toPatch, 'items'), [snapshot, fromPatch, toPatch]);
  const itemsPatch = snapshot.editorialTiers192.itemsPatch ?? '19.2';

  const changesByItemId = useMemo(() => {
    const map = new Map<string, BalanceChange[]>();
    for (const ch of balanceChanges) {
      if (ch.category !== 'item' || !ch.targetId) continue;
      const list = map.get(ch.targetId) ?? [];
      list.push(ch);
      map.set(ch.targetId, list);
    }
    return map;
  }, [balanceChanges]);

  const rows = useMemo(() => {
    const ids = new Set<string>();
    if (cmp.toBucket) Object.keys(cmp.toBucket.items).forEach((id) => ids.add(id));
    if (cmp.fromBucket) Object.keys(cmp.fromBucket.items).forEach((id) => ids.add(id));
    if (ids.size === 0) {
      // Fallback to official item dictionary so user can still browse Riot item changes cleanly
      for (const ch of balanceChanges) {
        if (ch.category === 'item' && ch.targetId) ids.add(ch.targetId);
      }
    }

    return [...ids]
      .map((itemId) => {
        const meta = snapshot.dictionaries.items[itemId] ?? {
          id: itemId,
          nameVi: itemId.replace(/^DA_/g, ''),
          nameEn: itemId.replace(/^DA_/g, ''),
          category: 'other' as ItemCategory,
          iconUrl: null,
        };
        const fromStat = cmp.fromBucket?.items[itemId] ?? null;
        const toStat = cmp.toBucket?.items[itemId] ?? null;
        const primaryStat = toStat ?? fromStat;
        const placeDelta = cmp.comparable ? computePlaceDelta(fromStat?.place, toStat?.place) : null;
        const top4Delta = cmp.comparable ? computeRateDelta(fromStat?.top4, toStat?.top4) : null;
        const editorialTier = snapshot.editorialTiers192.items[itemId] ?? null;
        const relatedChanges = changesByItemId.get(itemId) ?? [];

        return {
          itemId,
          meta,
          fromStat,
          toStat,
          primaryStat,
          placeDelta,
          top4Delta,
          editorialTier,
          relatedChanges,
        };
      })
      .filter((row) => {
        if (catFilter !== 'all' && row.meta.category !== catFilter) return false;
        if (tierFilter !== 'all' && row.editorialTier !== tierFilter) return false;
        if (trendFilter === 'better' && !(row.placeDelta !== null && row.placeDelta < -0.005)) return false;
        if (trendFilter === 'worse' && !(row.placeDelta !== null && row.placeDelta > 0.005)) return false;
        if (trendFilter === 'changed' && row.relatedChanges.length === 0) return false;
        if (query.trim()) {
          const q = normalizeViSearch(query);
          const hay = normalizeViSearch(`${row.meta.nameVi} ${row.meta.nameEn} ${ITEM_CATEGORY_LABELS[row.meta.category]}`);
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const mul = sortAsc ? 1 : -1;
        if (sortKey === 'place') {
          const av = a.primaryStat?.place ?? 99;
          const bv = b.primaryStat?.place ?? 99;
          return (av - bv) * mul;
        }
        if (sortKey === 'delta') {
          const av = a.placeDelta ?? 99;
          const bv = b.placeDelta ?? 99;
          return (av - bv) * mul;
        }
        if (sortKey === 'top4') {
          return ((a.primaryStat?.top4 ?? -1) - (b.primaryStat?.top4 ?? -1)) * mul;
        }
        if (sortKey === 'won') {
          return ((a.primaryStat?.won ?? -1) - (b.primaryStat?.won ?? -1)) * mul;
        }
        return ((a.primaryStat?.count ?? -1) - (b.primaryStat?.count ?? -1)) * mul;
      });
  }, [cmp, snapshot, balanceChanges, catFilter, tierFilter, trendFilter, query, sortKey, sortAsc, changesByItemId]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((v) => !v);
    else {
      setSortKey(key);
      setSortAsc(key === 'place' || key === 'delta');
    }
  };

  const hasAnyStats = Boolean(cmp.fromBucket || cmp.toBucket);

  return (
    <div>
      {!cmp.comparable && (
        <div className={`notice-banner ${hasAnyStats ? '' : 'is-warn'}`}>
          <div className="notice-banner-main">
            <AlertCircle size={17} color={hasAnyStats ? 'var(--info)' : 'var(--warn)'} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>{cmp.reason}</strong>
              {!hasAnyStats && ' Bảng dưới chỉ hiển thị trang bị có ghi chú chính thức từ Riot trong khoảng đã chọn.'}
            </div>
          </div>
        </div>
      )}

      <div className="section-toolbar">
        <div className="search-box">
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            className="control-input"
            placeholder="Tìm trang bị (VD: Shojin, Vuốt Rồng, Tạo Tác...)"
            aria-label="Tìm kiếm trang bị"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <select
          className="control-select toolbar-select"
          aria-label="Lọc theo loại trang bị"
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value as 'all' | ItemCategory)}
        >
          <option value="all">Tất cả loại</option>
          {(['craftable', 'artifact', 'radiant', 'emblem', 'other'] as ItemCategory[]).map((cat) => (
            <option key={cat} value={cat}>
              {ITEM_CATEGORY_LABELS[cat]}
            </option>
          ))}
        </select>
        <select
          className="control-select toolbar-select"
          aria-label={`Lọc theo hạng biên tập ${itemsPatch}`}
          value={tierFilter}
          onChange={(e) => setTierFilter(e.target.value as 'all' | Tier)}
        >
          <option value="all">Hạng {itemsPatch}: Tất cả</option>
          <option value="S">Hạng S</option>
          <option value="A">Hạng A</option>
          <option value="B">Hạng B</option>
          <option value="C">Hạng C</option>
        </select>
        <select
          className="control-select toolbar-select"
          aria-label="Lọc theo xu hướng trang bị"
          value={trendFilter}
          onChange={(e) => setTrendFilter(e.target.value as 'all' | 'better' | 'worse' | 'changed')}
        >
          <option value="all">Mọi xu hướng</option>
          <option value="better" disabled={!cmp.comparable}>
            Mạnh lên (Δ âm)
          </option>
          <option value="worse" disabled={!cmp.comparable}>
            Yếu đi (Δ dương)
          </option>
          <option value="changed">Có thay đổi Riot</option>
        </select>
        <span className="toolbar-meta">
          <strong className="mono">{rows.length}</strong> trang bị
        </span>
      </div>

      {rows.length === 0 ? (
        <div className="empty-state">
          <Search size={26} aria-hidden="true" />
          <h3>Không có trang bị khớp điều kiện</h3>
          <p>Thử đổi loại trang bị hoặc xóa bộ lọc xu hướng.</p>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="table-wrap desktop-only-table">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Trang bị</th>
                  <th>Hạng {itemsPatch}</th>
                  <th className="is-num">Từ ({fromPatch.shortLabel})</th>
                  <th className="is-num">
                    <button
                      type="button"
                      className={`sort-btn ${sortKey === 'place' ? 'is-active' : ''}`}
                      onClick={() => handleSort('place')}
                    >
                      Đến ({toPatch.shortLabel}) <ArrowUpDown size={12} aria-hidden="true" />
                    </button>
                  </th>
                  <th className="is-num">
                    <button
                      type="button"
                      className={`sort-btn ${sortKey === 'delta' ? 'is-active' : ''}`}
                      onClick={() => handleSort('delta')}
                    >
                      Biến động Δ <ArrowUpDown size={12} aria-hidden="true" />
                    </button>
                  </th>
                  <th className="is-num">
                    <button
                      type="button"
                      className={`sort-btn ${sortKey === 'top4' ? 'is-active' : ''}`}
                      onClick={() => handleSort('top4')}
                    >
                      Top 4 <ArrowUpDown size={12} aria-hidden="true" />
                    </button>
                  </th>
                  <th className="is-num">
                    <button
                      type="button"
                      className={`sort-btn ${sortKey === 'won' ? 'is-active' : ''}`}
                      onClick={() => handleSort('won')}
                    >
                      Top 1 <ArrowUpDown size={12} aria-hidden="true" />
                    </button>
                  </th>
                  <th className="is-num">
                    <button
                      type="button"
                      className={`sort-btn ${sortKey === 'count' ? 'is-active' : ''}`}
                      onClick={() => handleSort('count')}
                    >
                      Mẫu <ArrowUpDown size={12} aria-hidden="true" />
                    </button>
                  </th>
                  <th>Tướng hợp nhất</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ itemId, meta, fromStat, toStat, primaryStat, placeDelta, editorialTier, relatedChanges }) => {
                  const dir = summarizeDirection(relatedChanges);
                  const deltaClass =
                    placeDelta === null
                      ? 'delta-flat'
                      : placeDelta < -0.005
                        ? 'delta-good'
                        : placeDelta > 0.005
                          ? 'delta-bad'
                          : 'delta-flat';
                  return (
                    <tr key={itemId}>
                      <td>
                        <div className="entity-cell">
                          <ItemIcon id={itemId} item={meta} size="md" />
                          <div>
                            <div className="entity-name">{meta.nameVi}</div>
                            <div className="entity-sub">
                              <span>{ITEM_CATEGORY_LABELS[meta.category]}</span>
                              {dir && (
                                <span
                                  className={
                                    dir === 'buff'
                                      ? 'badge badge-good'
                                      : dir === 'nerf'
                                        ? 'badge badge-bad'
                                        : 'badge badge-warn'
                                  }
                                  style={{ padding: '1px 6px', fontSize: '0.66rem' }}
                                >
                                  Riot: {CHANGE_DIRECTION_LABELS[dir]}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        {editorialTier ? (
                          <span className={`tier-pill is-sm tier-${editorialTier}`} title={`Hạng biên tập TFTAcademy ${itemsPatch}`}>
                            {editorialTier}
                          </span>
                        ) : (
                          <span className="delta-flat">—</span>
                        )}
                      </td>
                      <td className="is-num mono">{formatPlace(fromStat?.place)}</td>
                      <td className="is-num mono" style={{ fontWeight: 600 }}>
                        {formatPlace(toStat?.place)}
                      </td>
                      <td className={`is-num mono ${deltaClass}`}>
                        {formatSignedDelta(placeDelta)}
                      </td>
                      <td className="is-num mono">{formatPercent(primaryStat?.top4)}</td>
                      <td className="is-num mono">{formatPercent(primaryStat?.won)}</td>
                      <td className="is-num mono" style={{ color: 'var(--text-muted)' }}>
                        {formatNumberVi(primaryStat?.count)}
                      </td>
                      <td>
                        <div className="top-users-cell">
                          {(primaryStat?.topUsers ?? []).slice(0, 2).map((u) => {
                            const champ = snapshot.dictionaries.champions[u.unitId];
                            return (
                              <button
                                key={u.unitId}
                                type="button"
                                className="user-delta-chip"
                                onClick={() => onSelectChampion(u.unitId)}
                                title={`Xem đồ cho ${champ?.nameVi || u.unitId}`}
                              >
                                <ChampionAvatar id={u.unitId} champ={champ} size="sm" />
                                <span className={`mono ${u.delta < 0 ? 'delta-good' : 'delta-bad'}`}>
                                  {formatSignedDelta(u.delta)}
                                </span>
                              </button>
                            );
                          })}
                          {(primaryStat?.topUsers ?? []).length === 0 && <span className="delta-flat">—</span>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="mobile-only-cards">
            {rows.map(({ itemId, meta, fromStat, toStat, primaryStat, placeDelta, top4Delta, editorialTier, relatedChanges }) => {
              const dir = summarizeDirection(relatedChanges);
              const deltaClass =
                placeDelta === null
                  ? 'delta-flat'
                  : placeDelta < -0.005
                    ? 'delta-good'
                    : placeDelta > 0.005
                      ? 'delta-bad'
                      : 'delta-flat';
              return (
                <article key={itemId} className="mobile-stat-card">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <ItemIcon id={itemId} item={meta} size="md" />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="entity-name">{meta.nameVi}</div>
                      <div className="entity-sub">
                        <span>{ITEM_CATEGORY_LABELS[meta.category]}</span>
                        {dir && (
                          <span className={dir === 'buff' ? 'badge badge-good' : dir === 'nerf' ? 'badge badge-bad' : 'badge badge-warn'}>
                            {CHANGE_DIRECTION_LABELS[dir]}
                          </span>
                        )}
                      </div>
                    </div>
                    {editorialTier && (
                      <span className={`tier-pill is-sm tier-${editorialTier}`}>{editorialTier}</span>
                    )}
                  </div>
                  <div className="mobile-stat-grid">
                    <div>
                      <div className="metric-label">Từ → Đến</div>
                      <div className="mono" style={{ fontSize: '0.84rem', fontWeight: 600 }}>
                        {formatPlace(fromStat?.place)} → {formatPlace(toStat?.place)}
                      </div>
                    </div>
                    <div>
                      <div className="metric-label">Biến động Δ</div>
                      <div className={`mono ${deltaClass}`} style={{ fontSize: '0.88rem' }}>
                        {formatSignedDelta(placeDelta)}
                      </div>
                    </div>
                    <div>
                      <div className="metric-label">Top 4</div>
                      <div className="mono" style={{ fontSize: '0.84rem' }}>
                        {formatPercent(primaryStat?.top4)}
                        {top4Delta !== null && (
                          <span
                            style={{ fontSize: '0.7rem', marginLeft: 4 }}
                            className={top4Delta > 0 ? 'delta-good' : top4Delta < 0 ? 'delta-bad' : 'delta-flat'}
                          >
                            ({formatSignedDelta(top4Delta, '%')})
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
