import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, ExternalLink, ScrollText } from 'lucide-react';
import type {
  BalanceChange,
  ChangeCategory,
  ChangeDirection,
  ComparisonMode,
  PatchInfo,
  TftSnapshot,
} from '../data/types';
import {
  CHANGE_CATEGORY_LABELS,
  CHANGE_DIRECTION_LABELS,
  formatDateVi,
  getPatchById,
} from '../lib/compare';
import { AugmentIcon, ChampionAvatar, ItemIcon, TraitIcon } from './EntityIcons';
import { PatchChangeLine } from './PatchChangeLine';

interface BalanceChangesDrawerProps {
  snapshot: TftSnapshot;
  changes: BalanceChange[];
  fromPatch: PatchInfo;
  toPatch: PatchInfo;
  mode: ComparisonMode;
  isOpen: boolean;
  onToggle: () => void;
  highlightNotice: boolean;
  alwaysExpanded?: boolean;
}

function directionBadgeClass(dir: ChangeDirection): string {
  switch (dir) {
    case 'buff':
      return 'badge badge-good';
    case 'nerf':
      return 'badge badge-bad';
    case 'new':
      return 'badge badge-purple';
    case 'bugfix':
      return 'badge';
    default:
      return 'badge badge-warn';
  }
}

export function BalanceChangesDrawer({
  snapshot,
  changes,
  fromPatch,
  toPatch,
  mode,
  isOpen,
  onToggle,
  highlightNotice,
  alwaysExpanded = false,
}: BalanceChangesDrawerProps) {
  const [catFilter, setCatFilter] = useState<'all' | ChangeCategory>('all');
  const [dirFilter, setDirFilter] = useState<'all' | ChangeDirection>('all');

  const countsByDir = useMemo(() => {
    const out: Record<string, number> = { buff: 0, nerf: 0, adjust: 0, new: 0, bugfix: 0 };
    for (const c of changes) out[c.direction] = (out[c.direction] || 0) + 1;
    return out;
  }, [changes]);

  const filtered = useMemo(() => {
    return changes.filter((c) => {
      if (catFilter !== 'all' && c.category !== catFilter) return false;
      if (dirFilter !== 'all' && c.direction !== dirFilter) return false;
      return true;
    });
  }, [changes, catFilter, dirFilter]);

  const groupedByPatch = useMemo(() => {
    const map = new Map<string, BalanceChange[]>();
    for (const c of filtered) {
      const list = map.get(c.patchId) ?? [];
      list.push(c);
      map.set(c.patchId, list);
    }
    return [...map.entries()];
  }, [filtered]);

  const rangeLabel =
    mode === 'same'
      ? `bản ${toPatch.shortLabel}`
      : mode === 'reverse'
        ? `giữa ${toPatch.shortLabel} và ${fromPatch.shortLabel} (chiều ngược)`
        : `từ sau ${fromPatch.shortLabel} đến ${toPatch.shortLabel}`;

  const effectiveOpen = alwaysExpanded || isOpen;

  return (
    <section
      id="thay-doi-riot"
      className={`changes-panel ${highlightNotice ? 'is-highlighted' : ''}`}
      aria-label="Thay đổi cân bằng chính thức từ Riot"
    >
      {alwaysExpanded ? (
        <div className="changes-header is-static">
          <div className="changes-title-wrap">
            <ScrollText size={17} color="var(--gold-bright)" aria-hidden="true" />
            <span className="changes-title">
              Thay đổi chính thức từ Riot ({rangeLabel})
            </span>
            <span className="badge badge-gold">{changes.length} mục</span>
            {countsByDir.buff > 0 && <span className="badge badge-good">▲ {countsByDir.buff} Tăng</span>}
            {countsByDir.nerf > 0 && <span className="badge badge-bad">▼ {countsByDir.nerf} Giảm</span>}
            {countsByDir.adjust > 0 && <span className="badge badge-warn">◆ {countsByDir.adjust} Chỉnh sửa</span>}
            {countsByDir.bugfix > 0 && <span className="badge">{countsByDir.bugfix} Sửa lỗi</span>}
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="changes-header"
          onClick={onToggle}
          aria-expanded={effectiveOpen}
        >
          <div className="changes-title-wrap">
            <ScrollText size={17} color="var(--gold-bright)" aria-hidden="true" />
            <span className="changes-title">
              Thay đổi chính thức từ Riot ({rangeLabel})
            </span>
            <span className="badge badge-gold">{changes.length} mục</span>
            {countsByDir.buff > 0 && <span className="badge badge-good">▲ {countsByDir.buff} Tăng</span>}
            {countsByDir.nerf > 0 && <span className="badge badge-bad">▼ {countsByDir.nerf} Giảm</span>}
            {countsByDir.adjust > 0 && <span className="badge badge-warn">◆ {countsByDir.adjust} Chỉnh sửa</span>}
            {countsByDir.bugfix > 0 && <span className="badge">{countsByDir.bugfix} Sửa lỗi</span>}
          </div>
          <span className="badge" aria-hidden="true">
            {effectiveOpen ? (
              <>
                Thu gọn <ChevronUp size={14} />
              </>
            ) : (
              <>
                Xem chi tiết <ChevronDown size={14} />
              </>
            )}
          </span>
        </button>
      )}

      {effectiveOpen && (
        <div className="changes-body">
          {changes.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.84rem', margin: '14px 0 0' }}>
              Không có mục thay đổi cân bằng nào được ghi nhận trong khoảng phiên bản này.
            </p>
          ) : (
            <>
              <div className="changes-filters">
                <select
                  className="control-select toolbar-select"
                  aria-label="Lọc thay đổi theo nhóm"
                  value={catFilter}
                  onChange={(e) => setCatFilter(e.target.value as 'all' | ChangeCategory)}
                >
                  <option value="all">Tất cả nhóm ({changes.length})</option>
                  {(['champion', 'trait', 'item', 'augment', 'system'] as ChangeCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {CHANGE_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
                <select
                  className="control-select toolbar-select"
                  aria-label="Lọc thay đổi theo chiều"
                  value={dirFilter}
                  onChange={(e) => setDirFilter(e.target.value as 'all' | ChangeDirection)}
                >
                  <option value="all">Tất cả xu hướng</option>
                  {(['buff', 'nerf', 'adjust', 'new', 'bugfix'] as ChangeDirection[]).map((d) => (
                    <option key={d} value={d}>
                      {CHANGE_DIRECTION_LABELS[d]}
                    </option>
                  ))}
                </select>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginLeft: 'auto' }}>
                  Hiển thị <strong className="mono">{filtered.length}</strong> / {changes.length} mục
                </span>
              </div>

              {filtered.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                  Không có thay đổi khớp bộ lọc hiện tại.
                </p>
              ) : (
                groupedByPatch.map(([patchId, items]) => {
                  const pInfo = getPatchById(snapshot, patchId);
                  return (
                    <div key={patchId} className="changes-group">
                      <div className="changes-group-head">
                        <span className="changes-group-title">
                          Bản {pInfo.label} · {formatDateVi(pInfo.date)}
                        </span>
                        <a
                          href={pInfo.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="header-link-btn"
                        >
                          Ghi chú gốc Riot <ExternalLink size={12} aria-hidden="true" />
                        </a>
                      </div>
                      <div className="changes-grid">
                        {items.map((ch) => (
                          <article key={ch.id} className="change-card">
                            <div className="change-card-head">
                              <div className="change-target">
                                {ch.category === 'champion' && ch.targetId && (
                                  <ChampionAvatar
                                    id={ch.targetId}
                                    champ={snapshot.dictionaries.champions[ch.targetId]}
                                    size="sm"
                                  />
                                )}
                                {ch.category === 'item' && ch.targetId && (
                                  <ItemIcon
                                    id={ch.targetId}
                                    item={snapshot.dictionaries.items[ch.targetId]}
                                    size="sm"
                                  />
                                )}
                                {ch.category === 'augment' && ch.targetId && (
                                  <AugmentIcon
                                    id={ch.targetId}
                                    augment={snapshot.dictionaries.augments[ch.targetId]}
                                    size="sm"
                                  />
                                )}
                                {ch.category === 'trait' && ch.targetId && (
                                  <span style={{ width: 16, height: 16, display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
                                    <TraitIcon id={ch.targetId} trait={snapshot.dictionaries.traits[ch.targetId]} />
                                  </span>
                                )}
                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {ch.targetName}
                                </span>
                              </div>
                              <span className={directionBadgeClass(ch.direction)}>
                                {CHANGE_DIRECTION_LABELS[ch.direction]}
                              </span>
                            </div>
                            <ul className="chg-list">
                              {ch.lines.map((line, i) => (
                                <PatchChangeLine
                                  key={i}
                                  line={line}
                                  fallbackDirection={ch.direction}
                                />
                              ))}
                            </ul>
                          </article>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
