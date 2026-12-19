import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { PatchInfo } from '../data/types';
import { buildHref, isPlainLeftClick, type RoutePage } from '../lib/router';

interface SiteNavProps {
  activePage: RoutePage;
  fromPatch: PatchInfo;
  toPatch: PatchInfo;
  defaultFrom: string;
  defaultTo: string;
  onNavigate: (page: RoutePage, compId?: string | null) => void;
}

const NAV_ITEMS: Array<{ page: Exclude<RoutePage, 'home' | 'compDetail'>; label: string }> = [
  { page: 'compare', label: 'So sánh' },
  { page: 'comps', label: 'Đội hình' },
  { page: 'augments', label: 'Lõi nâng cấp' },
  { page: 'items', label: 'Trang bị' },
  { page: 'champions', label: 'Đồ theo tướng' },
];

export function SiteNav({
  activePage,
  fromPatch,
  toPatch,
  defaultFrom,
  defaultTo,
  onNavigate,
}: SiteNavProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const isNavActive = (page: RoutePage) =>
    activePage === page || (page === 'comps' && activePage === 'compDetail');

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, page: RoutePage) => {
    if (!isPlainLeftClick(e)) return;
    e.preventDefault();
    setMobileOpen(false);
    onNavigate(page);
  };

  return (
    <nav className="top-nav" aria-label="Điều hướng chính">
      <div className="top-nav-inner">
        <a
          href={buildHref('home', { fromPatchId: fromPatch.id, toPatchId: toPatch.id, defaultFrom, defaultTo })}
          className="nav-brand"
          onClick={(e) => handleLinkClick(e, 'home')}
        >
          <span className="nav-brand-dot" aria-hidden="true" />
          <span className="nav-brand-text">ĐTCL 19</span>
        </a>

        <div className="nav-links" role="list">
          {NAV_ITEMS.map((item) => {
            const active = isNavActive(item.page);
            return (
              <a
                key={item.page}
                href={buildHref(item.page, {
                  fromPatchId: fromPatch.id,
                  toPatchId: toPatch.id,
                  defaultFrom,
                  defaultTo,
                })}
                className={`nav-link ${active ? 'is-active' : ''}`}
                aria-current={active ? 'page' : undefined}
                onClick={(e) => handleLinkClick(e, item.page)}
              >
                {item.label}
              </a>
            );
          })}
        </div>

        <div className="nav-right">
          <a
            href={buildHref('compare', {
              fromPatchId: fromPatch.id,
              toPatchId: toPatch.id,
              defaultFrom,
              defaultTo,
            })}
            className="nav-patch-link mono"
            title="Chỉnh cặp phiên bản so sánh"
            onClick={(e) => handleLinkClick(e, 'compare')}
          >
            {fromPatch.id === toPatch.id ? toPatch.shortLabel : `${fromPatch.shortLabel} → ${toPatch.shortLabel}`}
          </a>

          <button
            type="button"
            className="nav-menu-btn"
            aria-label={mobileOpen ? 'Đóng menu' : 'Mở menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((v) => !v)}
          >
            {mobileOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="nav-mobile-drawer">
          {NAV_ITEMS.map((item) => {
            const active = isNavActive(item.page);
            return (
              <a
                key={item.page}
                href={buildHref(item.page, {
                  fromPatchId: fromPatch.id,
                  toPatchId: toPatch.id,
                  defaultFrom,
                  defaultTo,
                })}
                className={`nav-mobile-link ${active ? 'is-active' : ''}`}
                aria-current={active ? 'page' : undefined}
                onClick={(e) => handleLinkClick(e, item.page)}
              >
                {item.label}
              </a>
            );
          })}
        </div>
      )}
    </nav>
  );
}
