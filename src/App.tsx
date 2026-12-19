import { useEffect, useMemo, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import rawSnapshot from './data/snapshot.json';
import type { TftSnapshot } from './data/types';
import {
  getAllSelectablePatches,
  getComparisonMode,
  getCoverageSummary,
  getLatestVerifiedCompPatchPair,
  getPatchById,
  getRelevantBalanceChanges,
} from './lib/compare';
import { COMP_ENRICHMENTS } from './data/consensusSnapshot';
import { resolveCompDetailForPatch } from './lib/consensus';
import { buildHref, isPlainLeftClick, parseLocation, type RoutePage } from './lib/router';
import { SiteNav } from './components/SiteNav';
import { HomePage } from './components/HomePage';
import { ComparePage } from './components/ComparePage';
import { CompsView } from './components/CompsView';
import { CompDetailView } from './components/CompDetailView';
import { AugmentsView } from './components/AugmentsView';
import { ItemsView } from './components/ItemsView';
import { ChampionBisView } from './components/ChampionBisView';
import { ChampionDetailModal } from './components/ChampionDetailModal';

const snapshot = rawSnapshot as unknown as TftSnapshot;
const DEFAULT_FROM = snapshot.meta.defaultFromPatch;
const DEFAULT_TO = snapshot.meta.defaultToPatch;

function validatePatchId(id: string | null | undefined, fallback: string): string {
  if (!id) return fallback;
  return getAllSelectablePatches(snapshot).some((p) => p.id === id) ? id : fallback;
}

const COMPS_DEFAULT_PAIR = getLatestVerifiedCompPatchPair(snapshot);

function resolveInitialSide(parsed: ReturnType<typeof parseLocation>, fromId: string, toId: string): 'from' | 'to' {
  if (parsed.side === 'from' || parsed.side === 'to') return parsed.side;
  if (parsed.viewPatchId) {
    if (parsed.viewPatchId === fromId) return 'from';
    if (parsed.viewPatchId === toId) return 'to';
  }
  return 'to';
}

export function App() {
  const initialRoute = useMemo(() => parseLocation(window.location.pathname, window.location.search), []);
  const initialHasExplicitPatches = Boolean(initialRoute.fromPatchId || initialRoute.toPatchId);
  const initialIsComps = initialRoute.page === 'comps' || initialRoute.page === 'compDetail';
  const initialFrom = validatePatchId(
    initialRoute.fromPatchId,
    initialIsComps && !initialHasExplicitPatches ? COMPS_DEFAULT_PAIR.fromPatchId : DEFAULT_FROM,
  );
  const initialTo = validatePatchId(
    initialRoute.toPatchId,
    initialIsComps && !initialHasExplicitPatches ? COMPS_DEFAULT_PAIR.toPatchId : DEFAULT_TO,
  );

  const [activePage, setActivePage] = useState<RoutePage>(initialRoute.page);
  const [activeCompId, setActiveCompId] = useState<string | null>(initialRoute.compId);
  const [fromPatchId, setFromPatchId] = useState(() => initialFrom);
  const [toPatchId, setToPatchId] = useState(() => initialTo);
  const [compSide, setCompSide] = useState<'from' | 'to'>(() =>
    resolveInitialSide(initialRoute, initialFrom, initialTo),
  );
  const [userSelectedPatches, setUserSelectedPatches] = useState<boolean>(initialHasExplicitPatches);
  const [selectedChampId, setSelectedChampId] = useState<string | null>(null);

  const pushRoute = (
    page: RoutePage,
    compId: string | null,
    nextFrom: string,
    nextTo: string,
    nextSide: 'from' | 'to' = 'to',
    replace = false,
  ) => {
    const href = buildHref(page, {
      compId,
      fromPatchId: nextFrom,
      toPatchId: nextTo,
      side: page === 'comps' || page === 'compDetail' ? nextSide : null,
      defaultFrom: DEFAULT_FROM,
      defaultTo: DEFAULT_TO,
    });
    if (replace) {
      window.history.replaceState(null, '', href);
    } else if (window.location.pathname + window.location.search !== href) {
      window.history.pushState(null, '', href);
    }
  };

  useEffect(() => {
    const onPop = () => {
      const parsed = parseLocation(window.location.pathname, window.location.search);
      const hasExplicit = Boolean(parsed.fromPatchId || parsed.toPatchId);
      const isCompsRoute = parsed.page === 'comps' || parsed.page === 'compDetail';
      const nextFrom = validatePatchId(
        parsed.fromPatchId,
        isCompsRoute && !hasExplicit ? COMPS_DEFAULT_PAIR.fromPatchId : DEFAULT_FROM,
      );
      const nextTo = validatePatchId(
        parsed.toPatchId,
        isCompsRoute && !hasExplicit ? COMPS_DEFAULT_PAIR.toPatchId : DEFAULT_TO,
      );
      setActivePage(parsed.page);
      setActiveCompId(parsed.compId);
      setFromPatchId(nextFrom);
      setToPatchId(nextTo);
      setUserSelectedPatches(hasExplicit);
      setCompSide(resolveInitialSide(parsed, nextFrom, nextTo));
      setSelectedChampId(null);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = (page: RoutePage, compId: string | null = null, nextSide?: 'from' | 'to') => {
    const isTargetComps = page === 'comps' || page === 'compDetail';
    let targetFrom = fromPatchId;
    let targetTo = toPatchId;
    if (isTargetComps && !userSelectedPatches && activePage !== 'comps' && activePage !== 'compDetail') {
      targetFrom = COMPS_DEFAULT_PAIR.fromPatchId;
      targetTo = COMPS_DEFAULT_PAIR.toPatchId;
      setFromPatchId(targetFrom);
      setToPatchId(targetTo);
    } else if (!isTargetComps && !userSelectedPatches && (activePage === 'comps' || activePage === 'compDetail')) {
      targetFrom = DEFAULT_FROM;
      targetTo = DEFAULT_TO;
      setFromPatchId(targetFrom);
      setToPatchId(targetTo);
    }
    const targetSide: 'from' | 'to' = nextSide ?? (isTargetComps ? compSide : 'to');
    setActivePage(page);
    setActiveCompId(compId);
    setCompSide(targetSide);
    setSelectedChampId(null);
    pushRoute(page, compId, targetFrom, targetTo, targetSide, false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const updatePatches = (nextFrom: string, nextTo: string) => {
    setUserSelectedPatches(true);
    setFromPatchId(nextFrom);
    setToPatchId(nextTo);
    setCompSide('to');
    pushRoute(activePage, activeCompId, nextFrom, nextTo, 'to', true);
  };

  const handleChangeSide = (nextSide: 'from' | 'to') => {
    setCompSide(nextSide);
    pushRoute(activePage, activeCompId, fromPatchId, toPatchId, nextSide, true);
  };

  const presetAndGo = (nextFrom: string, nextTo: string, page: RoutePage) => {
    setUserSelectedPatches(true);
    setFromPatchId(nextFrom);
    setToPatchId(nextTo);
    setCompSide('to');
    setActivePage(page);
    setActiveCompId(null);
    pushRoute(page, null, nextFrom, nextTo, 'to', false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const fromPatch = useMemo(() => getPatchById(snapshot, fromPatchId), [fromPatchId]);
  const toPatch = useMemo(() => getPatchById(snapshot, toPatchId), [toPatchId]);
  const mode = useMemo(() => getComparisonMode(fromPatch, toPatch), [fromPatch, toPatch]);
  const coverage = useMemo(() => getCoverageSummary(snapshot, fromPatch, toPatch), [fromPatch, toPatch]);
  const balanceChanges = useMemo(
    () => getRelevantBalanceChanges(snapshot, fromPatch, toPatch),
    [fromPatch, toPatch],
  );

  // Page document title sync for crisp browser tabs & history
  useEffect(() => {
    const activeDetailPatch = mode !== 'same' && compSide === 'from' ? fromPatch.id : toPatch.id;
    const compTitle =
      activePage === 'compDetail' && activeCompId
        ? (resolveCompDetailForPatch(snapshot, COMP_ENRICHMENTS, activeCompId, activeDetailPatch)?.card.name ?? 'Chi tiết đội hình')
        : 'Chi tiết đội hình';
    const titles: Record<RoutePage, string> = {
      home: 'ĐTCL Meta · Mùa 19 Nhạc Hội Muôn Màu',
      compare: `So sánh ${fromPatch.shortLabel} → ${toPatch.shortLabel} · ĐTCL Meta 19`,
      comps: `Đội hình & Xếp cờ (${activeDetailPatch}) · ĐTCL Meta 19`,
      compDetail: `${compTitle} (${activeDetailPatch}) · ĐTCL Meta 19`,
      augments: 'Lõi nâng cấp · ĐTCL Meta 19',
      items: 'Trang bị · ĐTCL Meta 19',
      champions: 'Đồ theo tướng · ĐTCL Meta 19',
    };
    document.title = titles[activePage];
  }, [activePage, activeCompId, compSide, mode, fromPatch.id, fromPatch.shortLabel, toPatch.id, toPatch.shortLabel]);

  const SubpageContextBar = ({ title, desc }: { title: string; desc: string }) => (
    <div className="subpage-head">
      <div>
        <h1 className="page-title">{title}</h1>
        <p className="page-desc">{desc}</p>
      </div>
      <div className="context-patch-box">
        <span className="context-patch-label">Phiên bản đang xét</span>
        <span className="context-patch-val mono">
          {fromPatch.id === toPatch.id ? `${toPatch.shortLabel} (Đơn)` : `${fromPatch.shortLabel} → ${toPatch.shortLabel}`}
        </span>
        <a
          href={buildHref('compare', {
            fromPatchId: fromPatch.id,
            toPatchId: toPatch.id,
            defaultFrom: DEFAULT_FROM,
            defaultTo: DEFAULT_TO,
          })}
          className="context-patch-link"
          onClick={(e) => {
            if (!isPlainLeftClick(e)) return;
            e.preventDefault();
            navigate('compare');
          }}
        >
          <SlidersHorizontal size={12} aria-hidden="true" /> Đổi bản / Ghi chú Riot
        </a>
      </div>
    </div>
  );

  return (
    <div className="site-root">
      <SiteNav
        activePage={activePage}
        fromPatch={fromPatch}
        toPatch={toPatch}
        defaultFrom={DEFAULT_FROM}
        defaultTo={DEFAULT_TO}
        onNavigate={navigate}
      />

      <main className="app-shell">
        {activePage === 'home' && (
          <HomePage
            snapshot={snapshot}
            fromPatch={fromPatch}
            toPatch={toPatch}
            onNavigate={navigate}
            onPresetAndGo={presetAndGo}
          />
        )}

        {activePage === 'compare' && (
          <ComparePage
            snapshot={snapshot}
            fromPatch={fromPatch}
            toPatch={toPatch}
            mode={mode}
            coverage={coverage}
            balanceChanges={balanceChanges}
            onChangeFrom={(id) => updatePatches(id, toPatchId)}
            onChangeTo={(id) => updatePatches(fromPatchId, id)}
            onSwap={() => updatePatches(toPatchId, fromPatchId)}
            onPreset={(f, t) => updatePatches(f, t)}
            onSelectChampion={setSelectedChampId}
            onNavigate={(page) => navigate(page)}
          />
        )}

        {activePage === 'comps' && (
          <>
            <SubpageContextBar
              title="Đội hình & cách xếp cờ"
              desc="Xếp hạng từ 3 nguồn (TFTAcademy, TFT Flex, MetaTFT), kèm số liệu bổ sung Tactics.Tools, bàn cờ 4×7 và thay đổi Riot."
            />
            <CompsView
              snapshot={snapshot}
              fromPatch={fromPatch}
              toPatch={toPatch}
              mode={mode}
              activeSide={compSide}
              onChangeSide={handleChangeSide}
              balanceChanges={balanceChanges}
              onSelectChampion={setSelectedChampId}
              onOpenCompDetail={(id, side) => navigate('compDetail', id, side)}
              onJumpToPatch192={() => updatePatches(fromPatchId, '19.2')}
              onOpenChanges={() => navigate('compare')}
            />
          </>
        )}

        {activePage === 'compDetail' && activeCompId && (
          <CompDetailView
            compId={activeCompId}
            snapshot={snapshot}
            fromPatch={fromPatch}
            toPatch={toPatch}
            mode={mode}
            activeSide={compSide}
            onChangeSide={handleChangeSide}
            balanceChanges={balanceChanges}
            onNavigate={navigate}
            onSelectChampion={setSelectedChampId}
          />
        )}

        {activePage === 'augments' && (
          <>
            <SubpageContextBar
              title="Lõi nâng cấp"
              desc="Hạng biên tập TFTAcademy mới nhất kết hợp mô tả tiếng Việt từ Data Dragon và thay đổi chính thức của Riot."
            />
            <AugmentsView
              snapshot={snapshot}
              toPatch={toPatch}
              balanceChanges={balanceChanges}
              onJumpToPatch={(pid) => updatePatches(fromPatchId, pid)}
            />
          </>
        )}

        {activePage === 'items' && (
          <>
            <SubpageContextBar
              title="Trang bị"
              desc="So sánh Hạng TB, Top 4%, Top 1% và tướng dùng hợp nhất từ Tactics.Tools (Kim Cương+) cùng hạng biên tập TFTAcademy."
            />
            <ItemsView
              snapshot={snapshot}
              fromPatch={fromPatch}
              toPatch={toPatch}
              balanceChanges={balanceChanges}
              onSelectChampion={setSelectedChampId}
            />
          </>
        )}

        {activePage === 'champions' && (
          <>
            <SubpageContextBar
              title="Đồ theo tướng"
              desc="Tra cứu 94 tướng Mùa 19, so sánh Top 5 trang bị giữa hai phiên bản, mẫu 3★ tách riêng và bối cảnh đội hình."
            />
            <ChampionBisView
              snapshot={snapshot}
              fromPatch={fromPatch}
              toPatch={toPatch}
              balanceChanges={balanceChanges}
              onSelectChampion={setSelectedChampId}
            />
          </>
        )}
      </main>

      {selectedChampId && (
        <ChampionDetailModal
          unitId={selectedChampId}
          snapshot={snapshot}
          fromPatch={fromPatch}
          toPatch={toPatch}
          balanceChanges={balanceChanges}
          onClose={() => setSelectedChampId(null)}
        />
      )}
    </div>
  );
}
