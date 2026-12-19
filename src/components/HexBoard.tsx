import { useMemo } from 'react';
import { Info } from 'lucide-react';
import type { CompBoardUnit, CompEntry, TftSnapshot } from '../data/types';
import { getCostColor } from '../lib/compare';
import { BoardObjectIcon, ChampionAvatar, ItemIcon } from './EntityIcons';

interface HexBoardProps {
  comp: CompEntry;
  snapshot: TftSnapshot;
  onSelectChampion: (unitId: string) => void;
}

const ROW_LABELS = [
  { row: 0, title: 'Hàng 1', sub: 'Tiền tuyến' },
  { row: 1, title: 'Hàng 2', sub: 'Hộ công' },
  { row: 2, title: 'Hàng 3', sub: 'Trung tuyến' },
  { row: 3, title: 'Hàng 4', sub: 'Hậu tuyến' },
];

// Deterministic heuristic for Tactics.Tools clusters lacking provider boardIndex.
// Clearly labeled "Gợi ý xếp cờ" — never claims provider-verified coordinates!
const TANK_TRAIT_HINTS = ['Juggernaut', 'Bodyguard', 'Mosher', 'Brawler', 'Defender', 'Warden', 'Sentinel'];
const RANGED_NAME_HINTS = ['Seraphine', 'Ahri', 'Vayne', 'Xayah', 'Jinx', 'Ashe', 'Kai', 'Ziggs', 'Twisted', 'Aurora', 'Ezreal', 'Caitlyn', 'Lucian', 'Miss Fortune', 'Jhin', 'Aphelios', 'Karthus', 'Sona', 'Lulu', 'Yuumi', 'Renata', 'Malzahar', 'Vel', 'Syndra', 'Orianna', 'Bard', 'Janna'];

function buildSuggestedLayout(comp: CompEntry, snapshot: TftSnapshot): {
  placed: Array<{ unit: CompBoardUnit; row: number; col: number }>;
  reason: string;
} {
  const carryIds = new Set(comp.carries.slice(0, 2).map((c) => c.unitId));
  const frontline: CompBoardUnit[] = [];
  const meleeCarry: CompBoardUnit[] = [];
  const backline: CompBoardUnit[] = [];

  for (const u of comp.board) {
    const ch = snapshot.dictionaries.champions[u.unitId];
    const nameEn = ch?.nameEn ?? u.unitId;
    const isRanged = RANGED_NAME_HINTS.some((h) => nameEn.toLowerCase().includes(h.toLowerCase()));
    const isTankItem = u.items.some((it) => /Warmog|Bramble|Dragon|Gargoyle|SpiritVisage|Sunfire|Crownguard|Steadfast|Protector|Ionic|Evenshroud/i.test(it));
    const hasTankTrait = TANK_TRAIT_HINTS.some((t) => comp.traits.some((tr) => tr.traitId.includes(t)));

    if (isRanged) {
      backline.push(u);
    } else if (carryIds.has(u.unitId) && !isTankItem) {
      meleeCarry.push(u);
    } else if (isTankItem || hasTankTrait || frontline.length < 4) {
      frontline.push(u);
    } else {
      backline.push(u);
    }
  }

  const placed: Array<{ unit: CompBoardUnit; row: number; col: number }> = [];
  const frontCols = [3, 2, 4, 1, 5, 0, 6];
  frontline.slice(0, 7).forEach((u, i) => {
    placed.push({ unit: u, row: 0, col: frontCols[i] ?? i });
  });
  const secondCols = [0, 6, 2, 4, 1, 5, 3];
  meleeCarry.forEach((u, i) => {
    placed.push({ unit: u, row: 1, col: secondCols[i] ?? i });
  });
  const backCols = [0, 6, 1, 5, 2, 4, 3];
  backline.forEach((u, i) => {
    const row = i < 4 ? 3 : 2;
    const col = backCols[i % 7];
    placed.push({ unit: u, row, col });
  });

  return {
    placed,
    reason:
      'Xếp gợi ý theo vai trò và trang bị: chống chịu ở hàng 1, chủ lực cận chiến lệch cánh hàng 2 để né dồn sát thương đầu giao tranh, chủ lực tầm xa ở góc hàng 4.',
  };
}

function buildPositioningGuidance(
  placed: Array<{ unit: CompBoardUnit; row: number; col: number }>,
  snapshot: TftSnapshot,
  isSuggested: boolean,
): string[] {
  const tips: string[] = [];
  const getLabel = (unitId: string) =>
    snapshot.dictionaries.champions[unitId]?.nameVi ||
    snapshot.dictionaries.boardObjects?.[unitId]?.nameVi ||
    unitId.replace(/^DA_|19$/g, '');

  const front = placed.filter((p) => p.row === 0);
  const back = placed.filter((p) => p.row === 3);
  const mainFront = front.find((p) => p.unit.items.length > 0) || front[0];
  const mainBack = back.find((p) => p.unit.items.length > 0) || back[0];
  const row2Carries = placed.filter((p) => p.row === 1 && p.unit.isCarry);

  if (mainFront) {
    tips.push(
      `Tiền tuyến (Hàng 1): Đặt ${getLabel(mainFront.unit.unitId)} ở cột ${mainFront.col + 1} để nhận sát thương đầu tiên${front.length > 1 ? `, giữ ${front.length} tướng hàng 1 che chắn trục giữa` : ''}.`,
    );
  }
  if (mainBack) {
    const side = mainBack.col <= 2 ? 'góc trái' : mainBack.col >= 4 ? 'góc phải' : 'giữa hàng sau';
    tips.push(
      `Chủ lực sau (Hàng 4): Giữ ${getLabel(mainBack.unit.unitId)} ở ${side} (cột ${mainBack.col + 1}) và kẹp tướng bảo kê gần ô lân cận để câu thời gian tích năng lượng.`,
    );
  }
  if (row2Carries.length > 0) {
    tips.push(
      `Chủ lực cận chiến (Hàng 2): ${row2Carries.map((x) => `${getLabel(x.unit.unitId)} (cột ${x.col + 1})`).join(', ')} đặt lệch sau dàn chống chịu để tránh bị chọn mục tiêu đầu tiên.`,
    );
  }
  const hasObjects = placed.some((p) => Boolean(snapshot.dictionaries.boardObjects?.[p.unit.unitId]));
  if (hasObjects) {
    tips.push('Vật thể triệu hồi/đạo cụ được giữ nguyên đúng ô từ nguồn; không thay bằng tướng khác.');
  }
  tips.push(
    isSuggested
      ? 'Điều chỉnh giao tranh: Đổi góc chủ lực nếu đối thủ có khống chế diện rộng hoặc sát thủ đánh từ cánh cùng phía.'
      : 'Điều chỉnh giao tranh: Linh hoạt đảo bên chủ lực hàng 4 theo hướng đội hình địch để né kỹ năng xuyên tuyến.',
  );

  return tips;
}

export function HexBoard({ comp, snapshot, onSelectChampion }: HexBoardProps) {
  const hasExactIndices =
    comp.board.length > 0 &&
    comp.board.every(
      (u) => typeof u.boardIndex === 'number' && Number.isInteger(u.boardIndex) && u.boardIndex >= 0 && u.boardIndex <= 27,
    );

  const { placed, isSuggested, reason } = useMemo(() => {
    if (hasExactIndices) {
      return {
        placed: comp.board.map((u) => ({
          unit: u,
          row: Math.floor((u.boardIndex as number) / 7),
          col: (u.boardIndex as number) % 7,
        })),
        isSuggested: false,
        reason: 'Sơ đồ 4×7 theo bảng xếp cờ TFTAcademy (Hàng 1 là tiền tuyến gần địch, Hàng 4 là hậu tuyến).',
      };
    }
    const sug = buildSuggestedLayout(comp, snapshot);
    return {
      placed: sug.placed,
      isSuggested: true,
      reason: sug.reason,
    };
  }, [comp, snapshot, hasExactIndices]);

  const cellMap = useMemo(() => {
    const map = new Map<string, CompBoardUnit>();
    for (const p of placed) map.set(`${p.row}-${p.col}`, p.unit);
    return map;
  }, [placed]);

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
            {itemBasisNote ? ` ${itemBasisNote}` : ''}
          </p>
        </div>
        <span className={isSuggested ? 'source-label is-suggested' : 'source-label is-exact'}>
          {isSuggested ? `Gợi ý xếp cờ · ${sourceName} ${comp.patchId} (không kèm tọa độ)` : `Tọa độ xác thực · TFTAcademy ${comp.patchId}`}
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
                    const unit = cellMap.get(`${row}-${col}`);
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
                          className="hex-slot is-object"
                          title={`${obj.nameVi} — ${obj.kind} (không phải tướng · ${title}, cột ${col + 1})`}
                          aria-label={`${title}, cột ${col + 1}: ${obj.nameVi} (${obj.kind})`}
                        >
                          <div className="hex-face">
                            <span className="hex-unit-img-wrap">
                              <BoardObjectIcon obj={obj} id={unit.unitId} size="sm" />
                            </span>
                            <span className="hex-cell-name">{obj.nameVi}</span>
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
          {sortedSummary.map(({ unit, row, col }) => {
            const champ = snapshot.dictionaries.champions[unit.unitId];
            const obj = snapshot.dictionaries.boardObjects?.[unit.unitId];
            const name = obj?.nameVi || champ?.nameVi || unit.unitId.replace(/^DA_|19$/g, '');
            return (
              <div key={`${row}-${col}-${unit.unitId}`} className="pos-readout-row">
                <span className="pos-coord mono">H{row + 1}·C{col + 1}</span>
                <span className="pos-unit-name">
                  {name}
                  {!obj && unit.stars >= 3 && <span className="pos-star"> ★3</span>}
                  {obj && <span className="pos-obj-tag"> ({obj.kind})</span>}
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
