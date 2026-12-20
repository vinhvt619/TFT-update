import { ArrowLeftRight, ShieldCheck, AlertTriangle, ArrowRight } from 'lucide-react';
import type { ComparisonMode, PatchInfo, TftSnapshot } from '../data/types';
import { formatDateVi, getMajors, getMinorsForMajor } from '../lib/compare';

interface PatchControlBarProps {
  snapshot: TftSnapshot;
  fromPatch: PatchInfo;
  toPatch: PatchInfo;
  mode: ComparisonMode;
  coverage: {
    compsStatsCount: number;
    compsEditorialCount: number;
    augmentsEditorialCount: number;
    itemsPairedCount: number;
    itemsSingleCount: number;
    champsPairedCount: number;
    champsTotal: number;
    balanceChangesCount: number;
    itemsCmp: { comparable: boolean; reason: string | null };
  };
  onChangeFrom: (patchId: string) => void;
  onChangeTo: (patchId: string) => void;
  onSwap: () => void;
  onPreset: (fromId: string, toId: string) => void;
}

export function PatchControlBar({
  snapshot,
  fromPatch,
  toPatch,
  mode,
  coverage,
  onChangeFrom,
  onChangeTo,
  onSwap,
  onPreset,
}: PatchControlBarProps) {
  const majors = getMajors(snapshot);
  const fromMinors = getMinorsForMajor(snapshot, fromPatch.major);
  const toMinors = getMinorsForMajor(snapshot, toPatch.major);

  const handleMajorChange = (side: 'from' | 'to', major: string) => {
    const minors = getMinorsForMajor(snapshot, major);
    // Pick the best comparable minor with stats if available, else the base/latest minor
    const preferred =
      minors.find((m) => m.statsCoverage.comps) ??
      minors.find((m) => m.statsCoverage.items) ??
      minors[0];
    if (!preferred) return;
    if (side === 'from') onChangeFrom(preferred.id);
    else onChangeTo(preferred.id);
  };

  const presets = [
    { from: '19.1d', to: '19.2', label: '19.1d → 19.2 (Kim Cương+)' },
    { from: '19.2', to: '19.2b', label: '19.2 → 19.2b (Hotfix 18/12)' },
    { from: '19.1', to: '19.2', label: '19.1 → 19.2 (Cả bản lớn)' },
  ];

  const modeBadge =
    mode === 'forward'
      ? { className: 'badge badge-gold', text: `So sánh tiến: ${fromPatch.shortLabel} → ${toPatch.shortLabel}` }
      : mode === 'reverse'
        ? { className: 'badge badge-warn', text: `Đang xem chiều ngược: ${fromPatch.shortLabel} → ${toPatch.shortLabel}` }
        : { className: 'badge badge-info', text: `Cùng phiên bản: ${toPatch.shortLabel} (Ảnh chụp đơn)` };

  const scopeBadge = coverage.itemsCmp.comparable
    ? {
        className: 'badge badge-good',
        icon: <ShieldCheck size={13} aria-hidden="true" />,
        text: `Cùng phạm vi · Kim Cương+${toPatch.mayIncludeHotfix || fromPatch.mayIncludeHotfix ? ' · Bản 19.2 có thể gồm hotfix' : ''}`,
      }
    : {
        className: 'badge badge-warn',
        icon: <AlertTriangle size={13} aria-hidden="true" />,
        text: coverage.itemsCmp.reason || 'Không đủ số liệu ghép cặp',
      };

  return (
    <section className="site-header" aria-label="Chọn cặp phiên bản so sánh">
      <div className="patch-selector-row" style={{ paddingTop: 0 }}>
        {/* FROM PATCH */}
        <div className="patch-picker-card">
          <div className="patch-picker-label">
            <span>Bản đối chiếu (Từ)</span>
            <span className="patch-picker-date">
              {fromPatch.isObservedFeedOnly ? 'Nguồn meta · chưa có ghi chú Riot' : formatDateVi(fromPatch.date)}
            </span>
          </div>
          <div className="patch-selects">
            <label className="field-wrap">
              <span className="field-mini-label">Bản lớn</span>
              <select
                className="control-select"
                aria-label="Chọn bản lớn đối chiếu"
                value={fromPatch.major}
                onChange={(e) => handleMajorChange('from', e.target.value)}
              >
                {majors.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
            <label className="field-wrap">
              <span className="field-mini-label">Bản nhỏ / Hotfix</span>
              <select
                className="control-select"
                aria-label="Chọn bản nhỏ hoặc hotfix đối chiếu"
                value={fromPatch.id}
                onChange={(e) => onChangeFrom(e.target.value)}
              >
                {fromMinors.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <button
          type="button"
          className="swap-btn"
          onClick={onSwap}
          aria-label="Đảo chiều hai phiên bản"
          title="Đảo chiều bản Từ và bản Đến"
        >
          <ArrowLeftRight size={15} aria-hidden="true" />
          Đảo chiều
        </button>

        {/* TO PATCH */}
        <div className="patch-picker-card is-target">
          <div className="patch-picker-label">
            <span>Bản đang xem (Đến)</span>
            <span className="patch-picker-date">
              {toPatch.isObservedFeedOnly ? 'Nguồn meta · chưa có ghi chú Riot' : formatDateVi(toPatch.date)}
            </span>
          </div>
          <div className="patch-selects">
            <label className="field-wrap">
              <span className="field-mini-label">Bản lớn</span>
              <select
                className="control-select"
                aria-label="Chọn bản lớn đang xem"
                value={toPatch.major}
                onChange={(e) => handleMajorChange('to', e.target.value)}
              >
                {majors.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
            <label className="field-wrap">
              <span className="field-mini-label">Bản nhỏ / Hotfix</span>
              <select
                className="control-select"
                aria-label="Chọn bản nhỏ hoặc hotfix đang xem"
                value={toPatch.id}
                onChange={(e) => onChangeTo(e.target.value)}
              >
                {toMinors.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      </div>

      <div className="preset-row">
        <span className="preset-label">Chọn nhanh:</span>
        {presets.map((pr) => {
          const active = fromPatch.id === pr.from && toPatch.id === pr.to;
          return (
            <button
              key={pr.label}
              type="button"
              className={`chip-btn ${active ? 'is-active' : ''}`}
              onClick={() => onPreset(pr.from, pr.to)}
            >
              {pr.label}
            </button>
          );
        })}
      </div>

      <div className="status-strip">
        <div className="status-pills">
          <span className={modeBadge.className}>
            <ArrowRight size={12} aria-hidden="true" />
            {modeBadge.text}
          </span>
          <span className={scopeBadge.className}>
            {scopeBadge.icon}
            {scopeBadge.text}
          </span>
        </div>

        <div className="coverage-summary" aria-label="Tóm tắt độ phủ dữ liệu">
          <span className="coverage-item">
            Đội hình: <strong>{coverage.compsStatsCount}</strong> số liệu / <strong>{coverage.compsEditorialCount}</strong> biên tập
          </span>
          <span className="coverage-item">
            Lõi: <strong>{coverage.augmentsEditorialCount}</strong>
          </span>
          <span className="coverage-item">
            Trang bị:{' '}
            <strong>
              {coverage.itemsPairedCount > 0 ? `${coverage.itemsPairedCount} cặp Δ` : coverage.itemsSingleCount}
            </strong>
          </span>
          <span className="coverage-item">
            Tướng:{' '}
            <strong>
              {coverage.champsPairedCount > 0 ? `${coverage.champsPairedCount} cặp Δ` : coverage.champsTotal}
            </strong>
          </span>
          <span className="coverage-item">
            Ghi chú Riot: <strong>{coverage.balanceChangesCount}</strong>
          </span>
        </div>
      </div>
    </section>
  );
}
