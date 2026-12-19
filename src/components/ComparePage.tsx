import { useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import type { BalanceChange, ComparisonMode, PatchInfo, TftSnapshot } from '../data/types';
import {
  canCompareStats,
  computePlaceDelta,
  formatPlace,
  formatSignedDelta,
} from '../lib/compare';
import { buildHref, isPlainLeftClick, type RoutePage } from '../lib/router';
import { PatchControlBar } from './PatchControlBar';
import { BalanceChangesDrawer } from './BalanceChangesDrawer';
import { ChampionAvatar, ItemIcon } from './EntityIcons';

interface ComparePageProps {
  snapshot: TftSnapshot;
  fromPatch: PatchInfo;
  toPatch: PatchInfo;
  mode: ComparisonMode;
  coverage: Parameters<typeof PatchControlBar>[0]['coverage'];
  balanceChanges: BalanceChange[];
  onChangeFrom: (id: string) => void;
  onChangeTo: (id: string) => void;
  onSwap: () => void;
  onPreset: (fromId: string, toId: string) => void;
  onSelectChampion: (unitId: string) => void;
  onNavigate: (page: RoutePage) => void;
}

export function ComparePage({
  snapshot,
  fromPatch,
  toPatch,
  mode,
  coverage,
  balanceChanges,
  onChangeFrom,
  onChangeTo,
  onSwap,
  onPreset,
  onSelectChampion,
  onNavigate,
}: ComparePageProps) {
  const champCmp = useMemo(
    () => canCompareStats(snapshot, fromPatch, toPatch, 'champions'),
    [snapshot, fromPatch, toPatch],
  );
  const itemCmp = useMemo(
    () => canCompareStats(snapshot, fromPatch, toPatch, 'items'),
    [snapshot, fromPatch, toPatch],
  );

  const champMovers = useMemo(() => {
    if (!champCmp.comparable || !champCmp.fromBucket || !champCmp.toBucket) return null;
    const list = Object.keys(champCmp.toBucket.units)
      .map((uid) => {
        const fromU = champCmp.fromBucket?.units[uid];
        const toU = champCmp.toBucket?.units[uid];
        const delta = computePlaceDelta(fromU?.place, toU?.place);
        return {
          uid,
          meta: snapshot.dictionaries.champions[uid],
          fromPlace: fromU?.place ?? null,
          toPlace: toU?.place ?? null,
          delta,
        };
      })
      .filter((x) => x.delta !== null && x.meta);
    return {
      risers: [...list].sort((a, b) => (a.delta as number) - (b.delta as number)).slice(0, 5),
      fallers: [...list].sort((a, b) => (b.delta as number) - (a.delta as number)).slice(0, 5),
    };
  }, [champCmp, snapshot.dictionaries.champions]);

  const itemMovers = useMemo(() => {
    if (!itemCmp.comparable || !itemCmp.fromBucket || !itemCmp.toBucket) return null;
    const list = Object.keys(itemCmp.toBucket.items)
      .map((id) => {
        const fromI = itemCmp.fromBucket?.items[id];
        const toI = itemCmp.toBucket?.items[id];
        const delta = computePlaceDelta(fromI?.place, toI?.place);
        return {
          id,
          meta: snapshot.dictionaries.items[id],
          fromPlace: fromI?.place ?? null,
          toPlace: toI?.place ?? null,
          delta,
        };
      })
      .filter((x) => x.delta !== null && x.meta && (itemCmp.toBucket?.items[x.id]?.count ?? 0) >= 3000);
    return {
      risers: [...list].sort((a, b) => (a.delta as number) - (b.delta as number)).slice(0, 5),
      fallers: [...list].sort((a, b) => (b.delta as number) - (a.delta as number)).slice(0, 5),
    };
  }, [itemCmp, snapshot.dictionaries.items]);

  const defaultFrom = snapshot.meta.defaultFromPatch;
  const defaultTo = snapshot.meta.defaultToPatch;

  return (
    <div className="compare-page">
      <div className="page-intro">
        <h1 className="page-title">So sánh phiên bản</h1>
        <p className="page-desc">
          Chọn bản chính và hotfix để đối chiếu thay đổi chính thức từ Riot cùng biến động thứ hạng (Kim Cương+) khi đủ cặp dữ liệu.
        </p>
      </div>

      <PatchControlBar
        snapshot={snapshot}
        fromPatch={fromPatch}
        toPatch={toPatch}
        mode={mode}
        coverage={coverage}
        onChangeFrom={onChangeFrom}
        onChangeTo={onChangeTo}
        onSwap={onSwap}
        onPreset={onPreset}
      />

      {/* Top Stat Movers when comparable */}
      {(champMovers || itemMovers) && (
        <section className="movers-grid" aria-label="Biến động lớn nhất">
          {champMovers && (
            <div className="movers-card">
              <div className="home-section-head">
                <h2>Tướng tăng / giảm mạnh ({fromPatch.shortLabel} → {toPatch.shortLabel})</h2>
                <a
                  href={buildHref('champions', {
                    fromPatchId: fromPatch.id,
                    toPatchId: toPatch.id,
                    defaultFrom,
                    defaultTo,
                  })}
                  className="text-link-btn"
                  onClick={(e) => {
                    if (!isPlainLeftClick(e)) return;
                    e.preventDefault();
                    onNavigate('champions');
                  }}
                >
                  Tất cả <ArrowRight size={13} />
                </a>
              </div>
              <div className="movers-cols">
                <div>
                  <div className="movers-subhead chg-inline-buff">▲ Cải thiện Hạng TB (Δ âm)</div>
                  {champMovers.risers.map((x) => (
                    <button
                      key={x.uid}
                      type="button"
                      className="mover-row"
                      onClick={() => onSelectChampion(x.uid)}
                    >
                      <ChampionAvatar id={x.uid} champ={x.meta} size="sm" />
                      <span className="mover-name">{x.meta.nameVi}</span>
                      <span className="mover-vals mono">
                        {formatPlace(x.fromPlace)}→{formatPlace(x.toPlace)}
                      </span>
                      <span className="delta-good mono">{formatSignedDelta(x.delta)}</span>
                    </button>
                  ))}
                </div>
                <div>
                  <div className="movers-subhead chg-inline-nerf">▼ Giảm hiệu quả (Δ dương)</div>
                  {champMovers.fallers.map((x) => (
                    <button
                      key={x.uid}
                      type="button"
                      className="mover-row"
                      onClick={() => onSelectChampion(x.uid)}
                    >
                      <ChampionAvatar id={x.uid} champ={x.meta} size="sm" />
                      <span className="mover-name">{x.meta.nameVi}</span>
                      <span className="mover-vals mono">
                        {formatPlace(x.fromPlace)}→{formatPlace(x.toPlace)}
                      </span>
                      <span className="delta-bad mono">{formatSignedDelta(x.delta)}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {itemMovers && (
            <div className="movers-card">
              <div className="home-section-head">
                <h2>Trang bị biến động mạnh (mẫu ≥ 3.000)</h2>
                <a
                  href={buildHref('items', {
                    fromPatchId: fromPatch.id,
                    toPatchId: toPatch.id,
                    defaultFrom,
                    defaultTo,
                  })}
                  className="text-link-btn"
                  onClick={(e) => {
                    if (!isPlainLeftClick(e)) return;
                    e.preventDefault();
                    onNavigate('items');
                  }}
                >
                  Tất cả <ArrowRight size={13} />
                </a>
              </div>
              <div className="movers-cols">
                <div>
                  <div className="movers-subhead chg-inline-buff">▲ Cải thiện Hạng TB (Δ âm)</div>
                  {itemMovers.risers.map((x) => (
                    <div key={x.id} className="mover-row is-static">
                      <ItemIcon id={x.id} item={x.meta} size="sm" />
                      <span className="mover-name">{x.meta.nameVi}</span>
                      <span className="mover-vals mono">
                        {formatPlace(x.fromPlace)}→{formatPlace(x.toPlace)}
                      </span>
                      <span className="delta-good mono">{formatSignedDelta(x.delta)}</span>
                    </div>
                  ))}
                </div>
                <div>
                  <div className="movers-subhead chg-inline-nerf">▼ Giảm hiệu quả (Δ dương)</div>
                  {itemMovers.fallers.map((x) => (
                    <div key={x.id} className="mover-row is-static">
                      <ItemIcon id={x.id} item={x.meta} size="sm" />
                      <span className="mover-name">{x.meta.nameVi}</span>
                      <span className="mover-vals mono">
                        {formatPlace(x.fromPlace)}→{formatPlace(x.toPlace)}
                      </span>
                      <span className="delta-bad mono">{formatSignedDelta(x.delta)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Full Official Riot Patch Notes (expanded by default on /so-sanh!) */}
      <BalanceChangesDrawer
        snapshot={snapshot}
        changes={balanceChanges}
        fromPatch={fromPatch}
        toPatch={toPatch}
        mode={mode}
        isOpen={true}
        onToggle={() => {}}
        alwaysExpanded={true}
        highlightNotice={!toPatch.statsCoverage.items && !toPatch.statsCoverage.comps}
      />
    </div>
  );
}
