import type { ChangeDirection } from '../data/types';

export type LineTone = 'buff' | 'nerf' | 'adjust' | 'new' | 'bugfix';

/**
 * Small explicit override table for Riot patch lines whose wording is compound,
 * ambiguous, or inverted relative to raw math sign.
 */
const EXACT_LINE_OVERRIDES: Array<{ match: RegExp; tone: LineTone }> = [
  // True Damage Face B penalty reduction (20% -> 10% is strictly favorable)
  { match: /phạt khi thua:\s*20%\s*→\s*10%/i, tone: 'buff' },
  // Twisted Fate 19.1d 4-of-a-kind replacement: 2x 4-costs -> 1x 4-cost + 1x 3-cost (strictly lower rarity/value)
  { match: /4-of-a-kind cashouts:\s*2x 4-costs\s*→\s*1x 4-cost \+ 1x 3-cost/i, tone: 'nerf' },
  // Twisted Fate 19.2 5-of-a-kind trade: -1 TF copy for +7 gold (mixed trade, not strictly buff/nerf)
  { match: /phần thưởng ngũ quý:/i, tone: 'adjust' },
  // Prodigy Emblem 19.1d: Riot shipped as a nerf despite terse "Mana Per 1% HP: 10 -> 15" wording
  { match: /mana per 1% hp:\s*10\s*→\s*15/i, tone: 'nerf' },
  // Encounter delay: waiting 3 rounds instead of 2 rounds to receive a champion
  { match: /số vòng đấu để nhận tướng:\s*2\s*→\s*3/i, tone: 'nerf' },
  // Dị Vật Tai Ương 19.2: more shield converted into value (40% -> 50% = buff; "giá trị" != cost)
  { match: /giá trị lá chắn được chuyển hóa:\s*40%\s*→\s*50%/i, tone: 'buff' },
];

function parseNumberList(str: string): number[] {
  if (!str) return [];
  // Normalize both English (150,000) and Vietnamese (1.000) thousands separators before decimals
  const normalized = str
    .replace(/(\d),(\d{3})(?!\d)/g, '$1$2')
    .replace(/(\d)\.(\d{3})(?!\d)/g, '$1$2')
    .replace(/(\d),(\d)/g, '$1.$2');
  const matches = normalized.match(/\d+(?:\.\d+)?/g);
  return matches ? matches.map(Number) : [];
}

function isCompoundRewardLine(beforeVal: string, afterVal: string): boolean {
  const combined = `${beforeVal} ${afterVal}`;
  // Multi-part reward bundles or unit-tier replacements (never compare unrelated positional numbers!)
  if (/[+]/.test(combined) && /\b\d+\s*(?:x\s*)?(?:cost|vàng|gold|gói|máy|tướng|twisted)/i.test(combined)) {
    return true;
  }
  if (/\b\d+x\s+\d+-cost/i.test(combined)) return true;
  return false;
}

/**
 * Conservative per-line semantic direction classifier for official Riot TFT notes.
 * Returns green ('buff'), red ('nerf'), or yellow ('adjust') when mixed/unchanged/ambiguous.
 */
export function classifyChangeLine(line: string, fallback: ChangeDirection = 'adjust'): LineTone {
  const cleaned = String(line || '').replace(/::+/g, ':').trim();
  const lower = cleaned.toLowerCase();

  for (const ov of EXACT_LINE_OVERRIDES) {
    if (ov.match.test(cleaned)) return ov.tone;
  }

  if (fallback === 'new') return 'new';
  if (fallback === 'bugfix') return 'bugfix';
  if (/(?:sửa lỗi|fixed|no longer visually|now correctly|mô tả giờ|tooltip)/.test(lower) && !cleaned.includes('→')) {
    return 'bugfix';
  }
  if (!cleaned.includes('→')) {
    if (/đã loại bỏ tổ hợp.*thua|removed.*loss/.test(lower)) return 'buff';
    if (fallback === 'buff' || fallback === 'nerf') return fallback;
    return 'adjust';
  }

  const arrowIdx = cleaned.indexOf('→');
  const beforePart = cleaned.slice(0, arrowIdx).trim();
  const afterVal = cleaned.slice(arrowIdx + 1).trim();
  const colonIdx = beforePart.lastIndexOf(':');
  const label = colonIdx >= 0 ? beforePart.slice(0, colonIdx).trim().toLowerCase() : '';
  const beforeVal = colonIdx >= 0 ? beforePart.slice(colonIdx + 1).trim() : beforePart;

  if (isCompoundRewardLine(beforeVal, afterVal)) {
    return 'adjust';
  }

  // Exact unchanged text/value pair (e.g. Yuumi AoE 45% -> 45%)
  if (beforeVal.toLowerCase() === afterVal.toLowerCase()) {
    return 'adjust';
  }

  const beforeNums = parseNumberList(beforeVal);
  const afterNums = parseNumberList(afterVal);

  // Only compare numeric lists when shapes match identically (never compare unrelated arrays!)
  if (beforeNums.length === 0 || afterNums.length === 0 || beforeNums.length !== afterNums.length) {
    return 'adjust';
  }

  // Check if all numbers are unchanged (e.g. "45% lượng sát thương -> 45% lượng sát thương")
  const allEqual = beforeNums.every((n, i) => n === afterNums[i]);
  if (allEqual) return 'adjust';

  // Careful word-boundary / phrase matching so "giáp" (Armor) and "giá trị" (Value) NEVER match "giá" (cost),
  // and "thưởng năng lượng / năng lượng nhận được / bonus mana / mana gained" stay positive (higher = better)!
  const isStatReductionPositive =
    /(?:giảm kháng|shred|giảm giáp|sunder|rút ngắn|hút máu|hồi máu|mana regen|năng lượng hồi|phục hồi|tốc độ|mana reduction|giảm năng lượng|giảm tiêu hao|thưởng năng lượng|năng lượng nhận được|bonus mana|mana gained|giáp|armor|kháng phép|magic resist|giá trị lá chắn)/.test(
      label,
    );

  const isLowerBetter =
    !isStatReductionPositive &&
    /(?:^|\s)(?:năng lượng|tổng năng lượng|mana|total mana|thời gian hồi|cooldown|yêu cầu|required|requirement|needed|fame needed|số lần thi triển cần|máu tối thiểu|ngưỡng|minimum|giá vàng|giá mua|cost|phạt|penalty|vàng cần|cần để rút thưởng|gold required|gold needed|cashout requirement)(?:\s|$|:|-)/i.test(
      ` ${label} `,
    );

  // Special case: X/Y -> X/Z mana pairs compare starting mana (1st) and max mana (2nd)
  const isManaPair =
    /\b(?:năng lượng|mana)\b/.test(label) &&
    /\d+\s*\/\s*\d+/.test(beforeVal) &&
    /\d+\s*\/\s*\d+/.test(afterVal) &&
    beforeNums.length === 2 &&
    afterNums.length === 2;

  if (isManaPair) {
    const dStart = afterNums[0] - beforeNums[0];
    const dMax = afterNums[1] - beforeNums[1];
    if (dMax < 0 && dStart >= 0) return 'buff';
    if (dMax > 0 && dStart <= 0) return 'nerf';
    if (dStart > 0 && dMax === 0) return 'buff';
    if (dStart < 0 && dMax === 0) return 'nerf';
    return 'adjust';
  }

  let ups = 0;
  let downs = 0;
  for (let i = 0; i < beforeNums.length; i++) {
    if (afterNums[i] > beforeNums[i]) ups++;
    else if (afterNums[i] < beforeNums[i]) downs++;
  }

  if (ups > 0 && downs === 0) return isLowerBetter ? 'nerf' : 'buff';
  if (downs > 0 && ups === 0) return isLowerBetter ? 'buff' : 'nerf';
  return 'adjust';
}

/**
 * Single shared overall direction aggregator used by both ingestion (sync-data.mjs)
 * and tests/UI consistency checks.
 * - Preserves explicit Riot 'new' / 'bugfix' section overrides.
 * - Classifies each line purely with classifyChangeLine (no circular fallback).
 * - Ignores incidental 'bugfix' lines when non-bugfix balance lines exist.
 * - Mixed buff + nerf -> 'adjust'.
 */
export function aggregateChangeDirection(
  lines: string[],
  fallback: ChangeDirection = 'adjust',
): ChangeDirection {
  if (fallback === 'new' || fallback === 'bugfix') return fallback;
  const dirs = lines.map((line) => classifyChangeLine(line, 'adjust')).filter((d) => d !== 'bugfix');
  if (dirs.length === 0) return 'bugfix';
  const hasBuff = dirs.includes('buff');
  const hasNerf = dirs.includes('nerf');
  if (hasBuff && !hasNerf) return 'buff';
  if (hasNerf && !hasBuff) return 'nerf';
  if (hasBuff && hasNerf) return 'adjust';
  return fallback || 'adjust';
}
