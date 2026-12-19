import { useMemo } from 'react';
import { Info } from 'lucide-react';
import type { CompEntry, TftSnapshot } from '../data/types';
import { getCostColor } from '../lib/compare';
import { buildBoardLayout, type PlacedUnit } from '../lib/boardLayout';
import { BoardObjectIcon, ChampionAvatar, ItemIcon } from './EntityIcons';

interface HexBoardProps {
  comp: CompEntry;
  snapshot: TftSnapshot;
  onSelectChampion: (unitId: string) => void;
  levelUp?: { baseBoard: CompEntry['board']; unitName: string };
}

const ROW_LABELS = [
  { row: 0, title: 'Hàng 1', sub: 'Tiền tuyến' },
  { row: 1, title: 'Hàng 2', sub: 'Hộ công' },
  { row: 2, title: 'Hàng 3', sub: 'Trung tuyến' },
  { row: 3, title: 'Hàng 4', sub: 'Hậu tuyến' },
];

function buildPositioningGuidance(
  placed: PlacedUnit[],
  snapshot: TftSnapshot,
  isSuggested: boolean,
): string[] {
  const tips: string[] = [];
  const getLabel = (unitId: string) =>
    snapshot.dictionaries.champions[unitId]?.nameVi ||
    snapshot.dictionaries.boardObjects?.[unitId]?.nameVi ||
    unitId.replace(/^DA_|19$/g, '');

  const isChampion = (p: PlacedUnit) => Boolean(snapshot.dictionaries.champions[p.unit.unitId]);
  const front = placed.filter((p) => p.row === 0 && isChampion(p));
  const back = placed.filter((p) => p.row === 3 && isChampion(p));
  const mainFront = front.find((p) => p.unit.items.length > 0) || front[0];
  const mainBack = back.find((p) => p.unit.items.length > 0) || back[0];
  const row2Carries = placed.filter((p) => p.row === 1 && p.unit.isCarry);

  if (mainFront) {
    tips.push(
      `Tiền tuyến (hàng 1) đặt ${getLabel(mainFront.unit.unitId)} ở cột ${mainFront.col + 1}.`,
    );
  }
  if (mainBack) {
    tips.push(
      `Hậu tuyến (hàng 4) đặt ${getLabel(mainBack.unit.unitId)} ở cột ${mainBack.col + 1}.`,
    );
  }
  if (row2Carries.length > 0) {
    tips.push(
      `Hàng 2 có ${row2Carries.map((x) => `${getLabel(x.unit.unitId)} (cột ${x.col + 1})`).join(', ')}.`,
    );
  }
  const hasObjects = placed.some((p) => Boolean(snapshot.dictionaries.boardObjects?.[p.unit.unitId]));
  if (hasObjects) {
    tips.push(placed.some((p) => p.suggestedObject)
      ? 'Các ô ghi “vị trí gợi ý” được bổ sung theo tộc đã kích hoạt. Đặt đạo cụ Beach Pop cạnh các tướng cần hiệu ứng.'
      : 'Các ô vật thể và đạo cụ lấy từ sơ đồ của nguồn.');
  }
  if (isSuggested) tips.push('Điều chỉnh vị trí chủ lực theo cách xếp cờ của đối thủ.');

  return tips;
}

export function HexBoard({ comp, snapshot, onSelectChampion, levelUp }: HexBoardProps) {
  const { placed, exact } = useMemo(() => buildBoardLayout(comp, levelUp?.baseBoard), [comp, levelUp?.baseBoard]);
  const isSuggested = !exact;
  const hasSuggestedObjects = placed.some((p) => p.suggestedObject);
  const reason = levelUp
    ? `Giữ khung cấp 8 và thêm ${levelUp.unitName}. Trang bị theo bộ mẫu MetaTFT.`
    : exact
    ? 'Hàng 1 gần phía đối thủ; hàng 4 gần phía người chơi.'
    : 'Chống chịu đứng trước, chủ lực cận chiến né ô nhận sát thương đầu, chủ lực tầm xa đứng sau.';

  const cellMap = useMemo(() => new Map(placed.map((p) => [`${p.row}-${p.col}`, p])), [placed]);

  const guidance = useMemo(
    () => buildPositioningGuidance(placed, snapshot, isSuggested),
    [placed, snapshot, isSuggested],
  );

  const sortedSummary = useMemo(
    () => [...placed].sort((a, b) => a.row - b.row || a.col - b.col),
    [placed],
  );

  const sourceName =
    comp.source === 'tftflex'
      ? 'TFT Flex'
      : comp.source === 'metatft'
        ? 'MetaTFT'
        : comp.source === 'tactics_tools'
          ? 'Tactics.Tools'
          : 'TFTAcademy';
  const itemBasisNote =
    comp.itemBasis === 'popular_build'
      ? 'Bộ trang bị phổ biến theo trận đấu (không phải hướng dẫn biên tập).'
      : comp.itemBasis === 'stats'
        ? 'Trang bị theo số liệu thống kê.'
        : null;

  return (
    <section className="hex-board-section" aria-label="Bàn cờ cách xếp đội hình">
      <div className="hex-board-head">
        <div>
          <h3 className="hex-board-title">
            {isSuggested ? `Gợi ý xếp đội hình (4×7) · ${comp.patchId}` : `Cách xếp đội hình (4×7) · ${comp.patchId}`}
          </h3>
          <p className="hex-board-reason">
            {reason}
            {itemBasisNote && !levelUp ? ` ${itemBasisNote}` : ''}
          </p>
        </div>
        <span className={isSuggested ? 'source-label is-suggested' : 'source-label is-exact'}>
            {levelUp
              ? `Vị trí gốc từ TFTAcademy · Ô ${levelUp.unitName} là gợi ý`
              : isSuggested ? `Gợi ý xếp cờ · ${sourceName} ${comp.patchId} (không kèm tọa độ)` : `Tọa độ tướng · ${sourceName} ${comp.patchId}${hasSuggestedObjects ? ' · Ô đạo cụ bổ sung có chấm vàng' : ''}`}
        </span>
      </div>

      {/* Player-perspective staggered 4x7 hex grid */}
      <div className="hex-grid-wrap" role="group" aria-label="Sơ đồ 4 hàng 7 ô từ góc nhìn người chơi">
        <div className="hex-orientation-bar">
          <span>↑ Hướng đối thủ (Tiền tuyến)</span>
          <span>Trái · Cột 1 → 7 · Phải</span>
        </div>

        <div className="hex-rows">
          {ROW_LABELS.map(({ row, title, sub }) => {
            const isStaggered = row % 2 === 1;
            return (
              <div key={row} className="hex-row-line">
                <div className="hex-row-meta">
                  <span className="hex-row-name">{title}</span>
                  <span className="hex-row-sub">{sub}</span>
                </div>
                <div className={`hex-row-cells ${isStaggered ? 'is-staggered' : ''}`}>
                  {[0, 1, 2, 3, 4, 5, 6].map((col) => {
                    const position = cellMap.get(`${row}-${col}`);
                    const unit = position?.unit;
                    if (!unit) {
                      return (
                        <div
                          key={col}
                          className="hex-slot is-empty"
                          aria-label={`${title}, cột ${col + 1}: trống`}
                        >
                          <span className="hex-face" aria-hidden="true" />
                        </div>
                      );
                    }

                    const champ = snapshot.dictionaries.champions[unit.unitId];
                    const obj = snapshot.dictionaries.boardObjects?.[unit.unitId];
                    const itemNames = unit.items
                      .map((id) => snapshot.dictionaries.items[id]?.nameVi || id)
                      .join(', ');

                    if (obj) {
                      return (
                        <div
                          key={col}
                          className={`hex-slot is-object${position?.suggestedObject ? ' is-suggested-object' : ''}`}
                          title={`${obj.nameVi} — ${obj.kind} (không phải tướng · ${title}, cột ${col + 1})`}
                          aria-label={`${title}, cột ${col + 1}: ${obj.nameVi} (${obj.kind}${position?.suggestedObject ? ' · vị trí gợi ý' : ''})`}
                        >
                          <div className="hex-face">
                            <span className="hex-unit-img-wrap">
                              <BoardObjectIcon obj={obj} id={unit.unitId} size="sm" />
                            </span>
                            <span className="hex-cell-name">{obj.nameVi}</span>
                            {position?.suggestedObject && <span className="hex-suggestion-dot" aria-hidden="true" />}
                          </div>
                        </div>
                      );
                    }

                    const label = champ?.nameVi || unit.unitId.replace(/^DA_|19$/g, '');
                    const costColor = getCostColor(champ?.cost ?? 1);
                    const itemsLabelPrefix = unit.itemsAreOptions ? 'Tùy chọn trang bị' : 'Trang bị';
                    const extraItemsCount = unit.items.length > 3 ? unit.items.length - 3 : 0;

                    return (
                      <button
                        key={col}
                        type="button"
                        className="hex-slot is-unit"
                        style={{ '--hex-accent': costColor } as React.CSSProperties}
                        onClick={() => champ && onSelectChampion(unit.unitId)}
                        disabled={!champ}
                        title={`${label}${unit.stars >= 3 ? ' (3★)' : ''}${itemNames ? ` · ${itemsLabelPrefix}: ${itemNames}` : ''} — ${title}, cột ${col + 1}`}
                        aria-label={`${title}, cột ${col + 1}: ${label}${unit.stars >= 3 ? ' 3 sao' : ''}${itemNames ? `, ${itemsLabelPrefix.toLowerCase()}: ${itemNames}` : ''}`}
                      >
                        <span className="hex-face">
                          <span className="hex-unit-img-wrap">
                            <ChampionAvatar id={unit.unitId} champ={champ} size="sm" stars={unit.stars} />
                          </span>
                          <span className="hex-cell-name">{label}</span>
                          {unit.items.length > 0 && (
                            <span className="hex-cell-items">
                              {unit.items.slice(0, 3).map((itId, i) => (
                                <ItemIcon
                                  key={`${itId}-${i}`}
                                  id={itId}
                                  item={snapshot.dictionaries.items[itId]}
                                  size="xs"
                                />
                              ))}
                              {extraItemsCount > 0 && (
                                <span className="unit-items-more" title={`Còn ${extraItemsCount} tùy chọn khác`}>
                                  +{extraItemsCount}
                                </span>
                              )}
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        <div className="hex-orientation-bar is-bottom">
          <span>↓ Góc nhìn người chơi (Hậu tuyến)</span>
          <span>Đọc nhanh theo hàng và cột bên dưới</span>
        </div>
      </div>

      {/* Non-hover accessible position readout table */}
      <div className="pos-readout">
        <div className="pos-readout-title">Vị trí chi tiết (không cần rê chuột)</div>
        <div className="pos-readout-grid">
          {sortedSummary.map(({ unit, row, col, suggestedObject }) => {
            const champ = snapshot.dictionaries.champions[unit.unitId];
            const obj = snapshot.dictionaries.boardObjects?.[unit.unitId];
            const name = obj?.nameVi || champ?.nameVi || unit.unitId.replace(/^DA_|19$/g, '');
            return (
              <div key={`${row}-${col}-${unit.unitId}`} className="pos-readout-row">
                <span className="pos-coord mono">H{row + 1}·C{col + 1}</span>
                <span className="pos-unit-name">
                  {name}
                  {!obj && unit.stars >= 3 && <span className="pos-star"> ★3</span>}
                  {obj && <span className="pos-obj-tag"> ({obj.kind}{suggestedObject ? ' · vị trí gợi ý' : ''})</span>}
                </span>
                {unit.items.length > 0 && (
                  <span className="pos-items">
                    {unit.itemsAreOptions && <span className="pos-opt-tag">Tùy chọn: </span>}
                    {unit.items.map((itId) => snapshot.dictionaries.items[itId]?.nameVi || itId).join(', ')}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Practical grounded Vietnamese positioning guidance */}
      <div className="positioning-tips">
        <div className="positioning-tips-head">
          <Info size={15} aria-hidden="true" />
          <strong>Hướng dẫn xếp cờ ngắn gọn</strong>
        </div>
        <ul>
          {guidance.map((tip, i) => (
            <li key={i}>{tip}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
