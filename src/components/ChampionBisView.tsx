import { useMemo, useState } from 'react';
import { AlertCircle, ChevronRight, Search } from 'lucide-react';
import type { BalanceChange, PatchInfo, TftSnapshot, Tier } from '../data/types';
import {
  CHANGE_DIRECTION_LABELS,
  canCompareStats,
  computePlaceDelta,
  formatPercent,
  formatPlace,
  formatSignedDelta,
  getCostColor,
  normalizeViSearch,
  summarizeDirection,
  tierFromPlace,
} from '../lib/compare';
import { ChampionAvatar, ItemIcon } from './EntityIcons';

interface ChampionBisViewProps {
  snapshot: TftSnapshot;
  fromPatch: PatchInfo;
  toPatch: PatchInfo;
  balanceChanges: BalanceChange[];
  onSelectChampion: (unitId: string) => void;
}

type ChampSortKey = 'place' | 'delta' | 'top4' | 'cost' | 'name';

export function ChampionBisView({
  snapshot,
  fromPatch,
  toPatch,
  balanceChanges,
  onSelectChampion,
}: ChampionBisViewProps) {
  const [query, setQuery] = useState('');
  const [costFilter, setCostFilter] = useState<'all' | number>('all');
  const [tierFilter, setTierFilter] = useState<'all' | Tier>('all');
  const [trendFilter, setTrendFilter] = useState<'all' | 'better' | 'worse' | 'changed'>('all');
  const [sortKey, setSortKey] = useState<ChampSortKey>('place');

  const cmp = useMemo(
    () => canCompareStats(snapshot, fromPatch, toPatch, 'champions'),
    [snapshot, fromPatch, toPatch],
  );

  const changesByChampId = useMemo(() => {
    const map = new Map<string, BalanceChange[]>();
    for (const ch of balanceChanges) {
      if (ch.category !== 'champion' || !ch.targetId) continue;
      const list = map.get(ch.targetId) ?? [];
      list.push(ch);
      map.set(ch.targetId, list);
    }
    return map;
  }, [balanceChanges]);

  const rows = useMemo(() => {
    return Object.values(snapshot.dictionaries.champions)
      .map((meta) => {
        const fromStat = cmp.fromBucket?.units[meta.id] ?? null;
        const toStat = cmp.toBucket?.units[meta.id] ?? null;
        const primaryStat = toStat ?? fromStat;
        const placeDelta = cmp.comparable ? computePlaceDelta(fromStat?.place, toStat?.place) : null;
        const statTier = primaryStat ? tierFromPlace(primaryStat.place) : null;
        const relatedChanges = changesByChampId.get(meta.id) ?? [];
        const topItems = primaryStat?.topItems ?? [];
        return {
          meta,
          fromStat,
          toStat,
          primaryStat,
          placeDelta,
          statTier,
          relatedChanges,
          topItems,
        };
      })
      .filter((row) => {
        if (costFilter !== 'all' && row.meta.cost !== costFilter) return false;
        if (tierFilter !== 'all' && row.statTier !== tierFilter) return false;
        if (trendFilter === 'better' && !(row.placeDelta !== null && row.placeDelta < -0.005)) return false;
        if (trendFilter === 'worse' && !(row.placeDelta !== null && row.placeDelta > 0.005)) return false;
        if (trendFilter === 'changed' && row.relatedChanges.length === 0) return false;
        if (query.trim()) {
          const q = normalizeViSearch(query);
          const itemNames = row.topItems
            .map((id) => `${snapshot.dictionaries.items[id]?.nameVi ?? ''} ${snapshot.dictionaries.items[id]?.nameEn ?? ''}`)
            .join(' ');
          const hay = normalizeViSearch(`${row.meta.nameVi} ${row.meta.nameEn} ${itemNames}`);
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortKey === 'place') return (a.primaryStat?.place ?? 99) - (b.primaryStat?.place ?? 99);
        if (sortKey === 'delta') return (a.placeDelta ?? 99) - (b.placeDelta ?? 99);
        if (sortKey === 'top4') return (b.primaryStat?.top4 ?? -1) - (a.primaryStat?.top4 ?? -1);
        if (sortKey === 'cost') return a.meta.cost - b.meta.cost || a.meta.nameVi.localeCompare(b.meta.nameVi, 'vi');
        return a.meta.nameVi.localeCompare(b.meta.nameVi, 'vi');
      });
  }, [snapshot, cmp, changesByChampId, costFilter, tierFilter, trendFilter, query, sortKey]);

  const availableCosts = useMemo(() => {
    const s = new Set<number>();
    Object.values(snapshot.dictionaries.champions).forEach((c) => s.add(c.cost));
    return [...s].sort((a, b) => a - b);
  }, [snapshot]);

  return (
    <div>
      {!cmp.comparable && (
        <div className={`notice-banner ${cmp.fromBucket || cmp.toBucket ? '' : 'is-warn'}`}>
          <div className="notice-banner-main">
            <AlertCircle
              size={17}
              color={cmp.fromBucket || cmp.toBucket ? 'var(--info)' : 'var(--warn)'}
              aria-hidden="true"
              style={{ flexShrink: 0, marginTop: 2 }}
            />
            <div>
              <strong>{cmp.reason}</strong> Nhấp vào bất kỳ tướng nào để xem bộ đồ theo bối cảnh đội hình 19.2 và ghi chú cân bằng từ Riot.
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
            placeholder="Tìm tướng hoặc trang bị chuẩn (VD: Jax, Annie, Shojin...)"
            aria-label="Tìm kiếm tướng hoặc đồ chuẩn"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <select
          className="control-select toolbar-select"
          aria-label="Lọc theo giá vàng"
          value={String(costFilter)}
          onChange={(e) => setCostFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
        >
          <option value="all">Tất cả giá vàng</option>
          {availableCosts.map((c) => (
            <option key={c} value={String(c)}>
              {c} vàng
            </option>
          ))}
        </select>
        <select
          className="control-select toolbar-select"
          aria-label="Lọc theo hạng số liệu tướng"
          value={tierFilter}
          onChange={(e) => setTierFilter(e.target.value as 'all' | Tier)}
        >
          <option value="all">Hạng số liệu: Tất cả</option>
          <option value="S">Hạng S (&lt;4.10)</option>
          <option value="A">Hạng A (4.10–4.25)</option>
          <option value="B">Hạng B (4.26–4.40)</option>
          <option value="C">Hạng C (&gt;4.40)</option>
        </select>
        <select
          className="control-select toolbar-select"
          aria-label="Lọc theo xu hướng tướng"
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
          <option value="changed">Có chỉnh sửa Riot</option>
        </select>
        <select
          className="control-select toolbar-select"
          aria-label="Sắp xếp danh sách tướng"
          value={sortKey}
          onChange={(e) => setSortKey(e.target.value as ChampSortKey)}
        >
          <option value="place">Sắp xếp: Hạng TB</option>
          <option value="delta" disabled={!cmp.comparable}>
            Sắp xếp: Biến động Δ
          </option>
          <option value="top4">Sắp xếp: Top 4%</option>
          <option value="cost">Sắp xếp: Giá vàng</option>
          <option value="name">Sắp xếp: Tên A–Z</option>
        </select>
        <span className="toolbar-meta">
          <strong className="mono">{rows.length}</strong> / {Object.keys(snapshot.dictionaries.champions).length} tướng
        </span>
      </div>

      {rows.length === 0 ? (
        <div className="empty-state">
          <Search size={26} aria-hidden="true" />
          <h3>Không tìm thấy tướng khớp bộ lọc</h3>
          <p>Thử bỏ lọc giá vàng hoặc xu hướng để xem đầy đủ 94 tướng Mùa 19.</p>
        </div>
      ) : (
        <div className="champs-grid">
          {rows.map(({ meta, fromStat, toStat, primaryStat, placeDelta, statTier, relatedChanges, topItems }) => {
            const dir = summarizeDirection(relatedChanges);
            const deltaClass =
              placeDelta === null
                ? 'delta-flat'
                : placeDelta < -0.005
                  ? 'delta-good'
                  : placeDelta > 0.005
                    ? 'delta-bad'
                    : 'delta-flat';
            const costColor = getCostColor(meta.cost);
            return (
              <button
                key={meta.id}
                type="button"
                className="champ-card"
                onClick={() => onSelectChampion(meta.id)}
                aria-label={`Xem chi tiết trang bị và thay đổi cho ${meta.nameVi}`}
              >
                <div className="champ-card-head">
                  <ChampionAvatar id={meta.id} champ={meta} />
                  <div className="champ-card-title">
                    <div className="champ-card-name">
                      <span>{meta.nameVi}</span>
                      <span className="cost-badge" style={{ color: costColor }}>
                        {meta.cost}g
                      </span>
                      {dir && (
                        <span
                          className={
                            dir === 'buff'
                              ? 'badge badge-good'
                              : dir === 'nerf'
                                ? 'badge badge-bad'
                                : dir === 'bugfix'
                                  ? 'badge'
                                  : 'badge badge-warn'
                          }
                          style={{ padding: '1px 6px', fontSize: '0.66rem' }}
                        >
                          {CHANGE_DIRECTION_LABELS[dir]}
                        </span>
                      )}
                    </div>
                    {meta.nameEn !== meta.nameVi && (
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>{meta.nameEn}</div>
                    )}
                  </div>
                  {statTier && (
                    <span className={`tier-pill is-sm tier-${statTier}`} title="Hạng số liệu Tactics.Tools">
                      {statTier}
                    </span>
                  )}
                </div>

                {primaryStat ? (
                  <div className="champ-stat-row">
                    <div>
                      <div className="metric-label">Từ</div>
                      <div className="mono" style={{ fontSize: '0.82rem' }}>{formatPlace(fromStat?.place)}</div>
                    </div>
                    <div>
                      <div className="metric-label">Đến</div>
                      <div className="mono" style={{ fontSize: '0.82rem', fontWeight: 700 }}>{formatPlace(toStat?.place)}</div>
                    </div>
                    <div>
                      <div className="metric-label">Δ TB</div>
                      <div className={`mono ${deltaClass}`} style={{ fontSize: '0.82rem' }}>
                        {formatSignedDelta(placeDelta)}
                      </div>
                    </div>
                    <div>
                      <div className="metric-label">Top 4</div>
                      <div className="mono" style={{ fontSize: '0.82rem' }}>{formatPercent(primaryStat.top4, 0)}</div>
                    </div>
                  </div>
                ) : (
                  <div className="comp-editorial-note" style={{ fontSize: '0.74rem' }}>
                    Chưa có số liệu riêng cho {toPatch.shortLabel}
                  </div>
                )}

                <div className="champ-items-strip">
                  <div className="champ-items-icons">
                    {topItems.length > 0 ? (
                      topItems.slice(0, 5).map((itemId) => (
                        <ItemIcon
                          key={itemId}
                          id={itemId}
                          item={snapshot.dictionaries.items[itemId]}
                          size="sm"
                        />
                      ))
                    ) : (
                      <span style={{ fontSize: '0.74rem', color: 'var(--text-dim)' }}>Xem bộ đồ đội hình</span>
                    )}
                  </div>
                  <span style={{ fontSize: '0.74rem', color: 'var(--gold-bright)', display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                    Chi tiết <ChevronRight size={14} aria-hidden="true" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
