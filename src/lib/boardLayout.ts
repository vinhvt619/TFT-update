import set19Roles from '../data/set19Roles.json' with { type: 'json' };
import type { CompBoardUnit, CompEntry } from '../data/types';

const ROLES: Record<string, string> = set19Roles;
const BEACH_POP = new Set([
  'DA_Taric19', 'DA_Zoe19', 'DA_Ashe19', 'DA_Renekton19', 'DA_Syndra19',
  'DA_Graves19', 'DA_Zac19', 'DA_Taliyah19',
]);
const ROCK = new Set([
  'DA_Olaf19', 'DA_Varus19', 'DA_Camille19', 'DA_Swain19',
  'DA_Locke19', 'DA_Vayne19', 'DA_Pyke19',
]);
const INSTRUMENTS = ['TFT19_Maracas', 'TFT19_Ukelele'];
const IDOL = 'TFT19_Demonvision_InfernalIdol';
const TANK_KIT = /Warmog|Bramble|DragonsClaw|Gargoyle|SpiritVisage|Sunfire|Crownguard|Steadfast|ProtectorsVow|Evenshroud/i;

export interface PlacedUnit {
  unit: CompBoardUnit;
  row: number;
  col: number;
  suggestedObject?: boolean;
}

const rowOrder = [
  [3, 2, 4, 1, 5, 0, 6],
  [1, 5, 2, 4, 0, 6, 3],
  [3, 2, 4, 1, 5, 0, 6],
  [1, 5, 2, 4, 0, 6, 3],
];

// Rows 2 and 4 are shifted half a column to the right, as in HexBoard.
export function areAdjacent(a: Pick<PlacedUnit, 'row' | 'col'>, b: Pick<PlacedUnit, 'row' | 'col'>): boolean {
  const rowDiff = Math.abs(a.row - b.row);
  if (rowDiff === 0) return Math.abs(a.col - b.col) === 1;
  return rowDiff === 1 && Math.abs(a.col + (a.row % 2) / 2 - b.col - (b.row % 2) / 2) === 0.5;
}

function isBoardObject(id: string): boolean {
  return id.startsWith('TFT19_');
}

function hasTrait(unit: CompBoardUnit, members: Set<string>, emblem: RegExp): boolean {
  return members.has(unit.unitId) || (!unit.itemsAreOptions && unit.items.some((id) => emblem.test(id)));
}

function countTrait(board: CompBoardUnit[], members: Set<string>, emblem: RegExp): number {
  return new Set(board.filter((u) => !isBoardObject(u.unitId) && hasTrait(u, members, emblem)).map((u) => u.unitId)).size;
}

function suggestedRow(unit: CompBoardUnit, carry: boolean): number {
  // Roles are from the public Set 19 unit roster (tft.ninja/sets/19/units).
  const role = ROLES[unit.unitId] ?? '';
  if (role.endsWith('Tank') || unit.items.filter((id) => TANK_KIT.test(id)).length >= 2) return 0;
  if (role.endsWith('Assassin') || (carry && role.endsWith('Fighter'))) return 1;
  if (role.endsWith('Fighter')) return 0;
  if (role.endsWith('Caster') || role.endsWith('Marksman') || unit.unitId === 'DA_Jhin19') return 3;
  return carry && role.endsWith('Specialist') ? 3 : 2;
}

function emptyCells(placed: PlacedUnit[], row: number) {
  return rowOrder[row]
    .filter((col) => !placed.some((p) => p.row === row && p.col === col))
    .map((col) => ({ row, col }));
}

function unitAtIndex(unit: CompBoardUnit, index: number): PlacedUnit {
  return { unit, row: Math.floor(index / 7), col: index % 7 };
}

function addObject(placed: PlacedUnit[], id: string, cell: Pick<PlacedUnit, 'row' | 'col'> | undefined) {
  if (!cell) return;
  placed.push({
    ...cell,
    unit: { unitId: id, stars: 0, isCarry: false, items: [] },
    suggestedObject: true,
  });
}

function hasExactPositions(board: CompBoardUnit[]): boolean {
  const positions = board.map((unit) => unit.boardIndex);
  return positions.length > 0 &&
    positions.every((index) => typeof index === 'number' && Number.isInteger(index) && index >= 0 && index < 28) &&
    new Set(positions).size === positions.length;
}

export function buildBoardLayout(comp: CompEntry, baseBoard?: CompBoardUnit[]): { placed: PlacedUnit[]; exact: boolean } {
  const exact = hasExactPositions(comp.board);
  const placed = exact ? comp.board.map((unit) => unitAtIndex(unit, unit.boardIndex!)) : [];
  const carries = new Set(comp.carries.slice(0, 3).map((c) => c.unitId));
  const isCarry = (unit: CompBoardUnit) => unit.isCarry || carries.has(unit.unitId);

  if (!exact) {
    if (baseBoard && hasExactPositions(baseBoard)) {
      const units = new Map(comp.board.map((unit) => [unit.unitId, unit]));
      for (const base of baseBoard) {
        const unit = units.get(base.unitId) ?? (isBoardObject(base.unitId) ? base : null);
        if (unit) placed.push(unitAtIndex(unit, base.boardIndex!));
      }
    }
    const alreadyPlaced = new Set(placed.map(({ unit }) => unit.unitId));
    const ordered = comp.board.filter((u) => !isBoardObject(u.unitId) && !alreadyPlaced.has(u.unitId)).sort((a, b) =>
      Number(isCarry(b)) - Number(isCarry(a)) || b.items.length - a.items.length);
    for (const unit of ordered) {
      const primary = suggestedRow(unit, isCarry(unit));
      const rows = [primary, ...[0, 1, 2, 3].filter((r) => r !== primary).sort((a, b) => Math.abs(a - primary) - Math.abs(b - primary))];
      const cell = rows.flatMap((r) => emptyCells(placed, r))[0];
      if (cell) placed.push({ ...cell, unit });
    }
  }

  const rockCount = countTrait(comp.board, ROCK, /demonvision.*emblem/i);
  if (!placed.some((p) => p.unit.unitId === IDOL) && (rockCount >= 3 || comp.board.some((u) => u.unitId === IDOL))) {
    addObject(placed, IDOL, [...emptyCells(placed, 0), ...emptyCells(placed, 1), ...emptyCells(placed, 2), ...emptyCells(placed, 3)][0]);
  }

  const popCount = countTrait(comp.board, BEACH_POP, /ocean.?song.*emblem/i);
  const instruments = placed.filter((p) => INSTRUMENTS.includes(p.unit.unitId));
  const expectedInstruments = Math.max(
    comp.board.filter((u) => INSTRUMENTS.includes(u.unitId)).length,
    popCount >= 5 ? 2 : popCount >= 3 ? 1 : 0,
  );
  for (const id of INSTRUMENTS.filter((key) => !instruments.some((p) => p.unit.unitId === key))
    .slice(0, expectedInstruments - instruments.length)) {
    const score = (cell: Pick<PlacedUnit, 'row' | 'col'>) =>
      placed.filter((p) => !isBoardObject(p.unit.unitId) && areAdjacent(p, cell))
        .reduce((sum, p) => {
          const previous = placed.some((q) => INSTRUMENTS.includes(q.unit.unitId) && areAdjacent(p, q));
          const pop = hasTrait(p.unit, BEACH_POP, /ocean.?song.*emblem/i);
          return sum + (pop ? isCarry(p.unit) ? 8 : 4 : 1) * (previous ? 0.2 : 1);
        }, 0);
    const cells = [2, 3, 1, 0].flatMap((r) => emptyCells(placed, r));
    addObject(placed, id, cells.sort((a, b) => score(b) - score(a))[0]);
  }

  // Preserve any additional board objects supplied by a coordinate-free provider.
  for (const object of comp.board.filter((u) => isBoardObject(u.unitId))) {
    if (placed.some((p) => p.unit.unitId === object.unitId)) continue;
    const cell = [1, 2, 0, 3].flatMap((r) => emptyCells(placed, r))[0];
    if (cell) placed.push({ ...cell, unit: object, suggestedObject: true });
  }
  return { placed, exact };
}
