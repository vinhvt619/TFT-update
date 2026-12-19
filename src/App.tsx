import { useEffect, useMemo, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import rawSnapshot from './data/snapshot.json';
import type { TftSnapshot } from './data/types';
import {
  getComparisonMode,
  getCoverageSummary,
  getPatchById,
  getRelevantBalanceChanges,
} from './lib/compare';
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
  return snapshot.patches.some((p) => p.id === id) ? id : fallback;
}

export function App() {
  const initialRoute = useMemo(() => parseLocation(window.location.pathname, window.location.search), []);

  const [activePage, setActivePage] = useState<RoutePage>(initialRoute.page);
  const [activeCompId, setActiveCompId] = useState<string | null>(initialRoute.compId);
  const [fromPatchId, setFromPatchId] = useState(() => validatePatchId(initialRoute.fromPatchId, DEFAULT_FROM));
  const [toPatchId, setToPatchId] = useState(() => validatePatchId(initialRoute.toPatchId, DEFAULT_TO));
  const [selectedChampId, setSelectedChampId] = useState<string | null>(null);

  const pushRoute = (
    page: RoutePage,
    compId: string | null,
    nextFrom: string,
    nextTo: string,
    replace = false,
  ) => {
    const href = buildHref(page, {
      compId,
      fromPatchId: nextFrom,
      toPatchId: nextTo,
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
      setActivePage(parsed.page);
      setActiveCompId(parsed.compId);
      setFromPatchId(validatePatchId(parsed.fromPatchId, DEFAULT_FROM));
      setToPatchId(validatePatchId(parsed.toPatchId, DEFAULT_TO));
      setSelectedChampId(null);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = (page: RoutePage, compId: string | null = null) => {
    setActivePage(page);
    setActiveCompId(compId);
    setSelectedChampId(null);
    pushRoute(page, compId, fromPatchId, toPatchId, false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const updatePatches = (nextFrom: string, nextTo: string) => {
    setFromPatchId(nextFrom);
    setToPatchId(nextTo);
    pushRoute(activePage, activeCompId, nextFrom, nextTo, true);
  };

  const presetAndGo = (nextFrom: string, nextTo: string, page: RoutePage) => {
    setFromPatchId(nextFrom);
    setToPatchId(nextTo);
    setActivePage(page);
    setActiveCompId(null);
    pushRoute(page, null, nextFrom, nextTo, false);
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
    const titles: Record<RoutePage, string> = {
      home: 'ĐTCL Meta · Mùa 19 Nhạc Hội Muôn Màu',
      compare: `So sánh ${fromPatch.shortLabel} → ${toPatch.shortLabel} · ĐTCL Meta 19`,
      comps: 'Đội hình & Xếp cờ · ĐTCL Meta 19',
      compDetail: `${activeCompId ? (snapshot.comps.tacticsTools.find((c) => c.id === activeCompId)?.name ?? snapshot.comps.tftAcademy.find((c) => c.id === activeCompId)?.name ?? (snapshot.comps.tftFlex ?? []).find((c) => c.id === activeCompId)?.name ?? (snapshot.comps.metaTft ?? []).find((c) => c.id === activeCompId)?.name ?? 'Chi tiết đội hình') : 'Chi tiết đội hình'} · ĐTCL Meta 19`,
      augments: 'Lõi nâng cấp · ĐTCL Meta 19',
      items: 'Trang bị · ĐTCL Meta 19',
      champions: 'Đồ theo tướng · ĐTCL Meta 19',
    };
    document.title = titles[activePage];
  }, [activePage, activeCompId, fromPatch.shortLabel, toPatch.shortLabel]);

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
              balanceChanges={balanceChanges}
              onSelectChampion={setSelectedChampId}
              onOpenCompDetail={(id) => navigate('compDetail', id)}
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
