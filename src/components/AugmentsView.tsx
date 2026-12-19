import { useMemo, useState } from 'react';
import { AlertCircle, ExternalLink, Search, Sparkles } from 'lucide-react';
import type {
  AugmentRarity,
  AugmentStage,
  BalanceChange,
  PatchInfo,
  TftSnapshot,
  Tier,
} from '../data/types';
import {
  AUGMENT_RARITY_LABELS,
  CHANGE_DIRECTION_LABELS,
  normalizeViSearch,
  summarizeDirection,
} from '../lib/compare';
import { AugmentIcon } from './EntityIcons';
import { PatchChangeLine } from './PatchChangeLine';

interface AugmentsViewProps {
  snapshot: TftSnapshot;
  toPatch: PatchInfo;
  balanceChanges: BalanceChange[];
  onJumpToPatch: (patchId: string) => void;
}

const TIER_ORDER: Record<Tier, number> = { S: 0, A: 1, B: 2, C: 3, D: 4, X: 5, unranked: 6 };

function rarityBadgeClass(rarity: AugmentRarity): string {
  switch (rarity) {
    case 'silver':
      return 'badge badge-silver';
    case 'gold':
      return 'badge badge-gold';
    case 'prismatic':
      return 'badge badge-purple';
  }
}

export function AugmentsView({
  snapshot,
  toPatch,
  balanceChanges,
  onJumpToPatch,
}: AugmentsViewProps) {
  const [query, setQuery] = useState('');
  const [rarityFilter, setRarityFilter] = useState<'all' | AugmentRarity>('all');
  const [stageFilter, setStageFilter] = useState<AugmentStage>('All');
  const [tierFilter, setTierFilter] = useState<'all' | Tier>('all');
  const [onlyChanged, setOnlyChanged] = useState(false);

  const augsPatch =
    snapshot.editorialTiers192.augmentsPatch ??
    snapshot.editorialTiers192.augments[0]?.patchId ??
    '19.2';
  const hasMatchingPatch = toPatch.id === augsPatch;

  const changesByAugId = useMemo(() => {
    const map = new Map<string, BalanceChange[]>();
    for (const ch of balanceChanges) {
      if (ch.category !== 'augment' || !ch.targetId) continue;
      const list = map.get(ch.targetId) ?? [];
      list.push(ch);
      map.set(ch.targetId, list);
    }
    return map;
  }, [balanceChanges]);

  const augBalanceList = useMemo(
    () => balanceChanges.filter((c) => c.category === 'augment'),
    [balanceChanges],
  );

  const rows = useMemo(() => {
    if (!hasMatchingPatch) return [];
    return snapshot.editorialTiers192.augments
      .map((entry) => {
        const meta = snapshot.dictionaries.augments[entry.id];
        const stageTier = entry.tiersByStage[stageFilter] ?? null;
        const relatedChanges = changesByAugId.get(entry.id) ?? [];
        return { entry, meta, stageTier, relatedChanges };
      })
      .filter(({ entry, meta, stageTier, relatedChanges }) => {
        if (!meta) return false;
        if (rarityFilter !== 'all' && entry.rarity !== rarityFilter) return false;
        if (stageFilter !== 'All' && !stageTier) return false;
        if (tierFilter !== 'all' && stageTier !== tierFilter) return false;
        if (onlyChanged && relatedChanges.length === 0) return false;
        if (query.trim()) {
          const q = normalizeViSearch(query);
          const hay = normalizeViSearch(`${meta.nameVi} ${meta.nameEn} ${meta.descriptionVi}`);
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const ta = a.stageTier ? TIER_ORDER[a.stageTier] : 9;
        const tb = b.stageTier ? TIER_ORDER[b.stageTier] : 9;
        if (ta !== tb) return ta - tb;
        return a.meta.nameVi.localeCompare(b.meta.nameVi, 'vi');
      });
  }, [hasMatchingPatch, snapshot, rarityFilter, stageFilter, tierFilter, onlyChanged, query, changesByAugId]);

  if (!hasMatchingPatch) {
    return (
      <div>
        <div className="notice-banner is-warn">
          <div className="notice-banner-main">
            <AlertCircle size={18} color="var(--warn)" aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>Chưa có bảng hạng Lõi nâng cấp riêng cho bản {toPatch.label}.</strong>{' '}
              Riot không công khai số liệu vị trí trung bình của Lõi nâng cấp. Bảng hạng biên tập mới nhất từ TFTAcademy hiện thuộc bản <strong>{augsPatch}</strong>.
              Bên dưới là các thay đổi Lõi nâng cấp chính thức từ Riot trong khoảng phiên bản bạn đang chọn.
            </div>
          </div>
          <button type="button" className="action-btn" onClick={() => onJumpToPatch(augsPatch)}>
            Xem bảng hạng {augsPatch}
          </button>
        </div>

        {augBalanceList.length > 0 ? (
          <div className="changes-grid">
            {augBalanceList.map((ch) => (
              <article key={ch.id} className="change-card">
                <div className="change-card-head">
                  <span className="change-target">{ch.targetName}</span>
                  <span
                    className={
                      ch.direction === 'buff'
                        ? 'badge badge-good'
                        : ch.direction === 'nerf'
                          ? 'badge badge-bad'
                          : ch.direction === 'new'
                            ? 'badge badge-purple'
                            : ch.direction === 'bugfix'
                              ? 'badge'
                              : 'badge badge-warn'
                    }
                  >
                    {ch.patchId} · {CHANGE_DIRECTION_LABELS[ch.direction]}
                  </span>
                </div>
                <ul className="chg-list">
                  {ch.lines.map((l, i) => (
                    <PatchChangeLine key={i} line={l} fallbackDirection={ch.direction} />
                  ))}
                </ul>
              </article>
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <Sparkles size={26} aria-hidden="true" />
            <h3>Không có chỉnh sửa Lõi nâng cấp riêng trong bản {toPatch.shortLabel}</h3>
            <p>Hãy chuyển sang bản {augsPatch} để duyệt đầy đủ bảng hạng Bạc, Vàng và Kim Cương.</p>
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      <div className="notice-banner">
        <div className="notice-banner-main">
          <Sparkles size={17} color="var(--info)" aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Hạng biên tập · Không kèm số liệu vị trí.</strong>{' '}
            Riot hạn chế dữ liệu công khai cho Lõi nâng cấp. Hạng S/A/B/C dưới đây lấy từ <strong>TFTAcademy (bản {augsPatch})</strong>,
            kết hợp tên/mô tả tiếng Việt từ <strong>Data Dragon ({snapshot.meta.ddragonVersion})</strong> và ghi chú chỉnh sửa chính thức của Riot.
          </div>
        </div>
        <a
          href="https://tftacademy.com/tierlist/augments"
          target="_blank"
          rel="noreferrer"
          className="header-link-btn"
        >
          TFTAcademy <ExternalLink size={12} aria-hidden="true" />
        </a>
      </div>

      <div className="section-toolbar">
        <div className="search-box">
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            className="control-input"
            placeholder="Tìm lõi nâng cấp theo tên hoặc hiệu ứng..."
            aria-label="Tìm lõi nâng cấp"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <select
          className="control-select toolbar-select"
          aria-label="Lọc theo bậc hiếm lõi nâng cấp"
          value={rarityFilter}
          onChange={(e) => setRarityFilter(e.target.value as 'all' | AugmentRarity)}
        >
          <option value="all">Tất cả bậc</option>
          <option value="silver">Bạc</option>
          <option value="gold">Vàng</option>
          <option value="prismatic">Kim Cương</option>
        </select>
        <select
          className="control-select toolbar-select"
          aria-label="Lọc theo vòng chọn lõi"
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value as AugmentStage)}
        >
          <option value="All">Mọi vòng (Tổng quan)</option>
          <option value="2-1">Vòng 2-1</option>
          <option value="3-2">Vòng 3-2</option>
          <option value="4-2">Vòng 4-2</option>
        </select>
        <select
          className="control-select toolbar-select"
          aria-label="Lọc theo hạng lõi nâng cấp"
          value={tierFilter}
          onChange={(e) => setTierFilter(e.target.value as 'all' | Tier)}
        >
          <option value="all">Tất cả hạng</option>
          <option value="S">Hạng S</option>
          <option value="A">Hạng A</option>
          <option value="B">Hạng B</option>
          <option value="C">Hạng C</option>
        </select>
        <button
          type="button"
          className={`chip-btn ${onlyChanged ? 'is-active' : ''}`}
          onClick={() => setOnlyChanged((v) => !v)}
        >
          Có chỉnh sửa Riot
        </button>
        <span className="toolbar-meta">
          <strong className="mono">{rows.length}</strong> lõi nâng cấp
        </span>
      </div>

      {rows.length === 0 ? (
        <div className="empty-state">
          <Search size={26} aria-hidden="true" />
          <h3>Không tìm thấy lõi nâng cấp khớp bộ lọc</h3>
          <p>Thử chuyển vòng chọn về “Mọi vòng” hoặc bỏ bộ lọc “Có chỉnh sửa Riot”.</p>
        </div>
      ) : (
        <div className="augments-grid">
          {rows.map(({ entry, meta, stageTier, relatedChanges }) => {
            const dir = summarizeDirection(relatedChanges);
            const displayTier = stageTier ?? entry.tiersByStage.All ?? 'B';
            return (
              <article key={entry.id} className="augment-card">
                <div className="augment-card-head">
                  <AugmentIcon id={entry.id} augment={meta} />
                  <div className="augment-title-wrap">
                    <h3 className="augment-name">{meta.nameVi}</h3>
                    {meta.nameEn !== meta.nameVi && <div className="augment-en">{meta.nameEn}</div>}
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 4 }}>
                      <span className={rarityBadgeClass(entry.rarity)}>
                        {AUGMENT_RARITY_LABELS[entry.rarity]}
                      </span>
                      {dir && (
                        <span
                          className={
                            dir === 'buff'
                              ? 'badge badge-good'
                              : dir === 'nerf'
                                ? 'badge badge-bad'
                                : dir === 'new'
                                  ? 'badge badge-purple'
                                  : 'badge badge-warn'
                          }
                        >
                          Riot: {CHANGE_DIRECTION_LABELS[dir]}
                        </span>
                      )}
                    </div>
                  </div>
                  <span className={`tier-pill tier-${displayTier}`} title={`Hạng biên tập (${stageFilter === 'All' ? 'Tổng quan' : stageFilter})`}>
                    {displayTier}
                  </span>
                </div>

                {meta.descriptionVi && <p className="augment-desc">{meta.descriptionVi}</p>}

                <div className="augment-stages">
                  {(['2-1', '3-2', '4-2'] as AugmentStage[]).map((st) => {
                    const t = entry.tiersByStage[st];
                    if (!t) return null;
                    return (
                      <span key={st} className={`stage-tag ${stageFilter === st ? 'is-active' : ''}`}>
                        <span>{st}:</span>
                        <strong className="mono">{t}</strong>
                      </span>
                    );
                  })}
                </div>

                {relatedChanges.length > 0 && (
                  <details style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                    <summary style={{ cursor: 'pointer', color: 'var(--gold-bright)', fontWeight: 600 }}>
                      Xem {relatedChanges.length} ghi chú cân bằng từ Riot
                    </summary>
                    <ul className="chg-list" style={{ marginTop: 6 }}>
                      {relatedChanges.flatMap((ch) =>
                        ch.lines.map((line, i) => (
                          <PatchChangeLine
                            key={`${ch.id}-${i}`}
                            line={line}
                            fallbackDirection={ch.direction}
                            prefix={<span className="chg-prefix mono">[{ch.patchId}] </span>}
                          />
                        )),
                      )}
                    </ul>
                  </details>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
