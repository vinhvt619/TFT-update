import type { ChangeDirection } from '../data/types';
import { classifyChangeLine, type LineTone } from '../lib/classifyChangeLine';

export { classifyChangeLine, type LineTone };

const TONE_META: Record<LineTone, { symbol: string; srLabel: string; className: string }> = {
  buff: { symbol: '▲', srLabel: 'Tăng sức mạnh', className: 'chg-buff' },
  nerf: { symbol: '▼', srLabel: 'Giảm sức mạnh', className: 'chg-nerf' },
  adjust: { symbol: '◆', srLabel: 'Chỉnh sửa', className: 'chg-adjust' },
  new: { symbol: '✦', srLabel: 'Mới', className: 'chg-new' },
  bugfix: { symbol: '•', srLabel: 'Sửa lỗi', className: 'chg-bugfix' },
};

interface PatchChangeLineProps {
  line: string;
  fallbackDirection?: ChangeDirection;
  prefix?: React.ReactNode;
}

/**
 * Single shared renderer for official Riot before → after balance lines.
 * Colors ONLY the arrow + changed after-value in semantic green (buff),
 * red (nerf), or yellow (adjust/mixed), keeping the before-value neutral.
 */
export function PatchChangeLine({ line, fallbackDirection = 'adjust', prefix }: PatchChangeLineProps) {
  const tone = classifyChangeLine(line, fallbackDirection);
  const meta = TONE_META[tone];
  const cleanedLine = line.replace(/::+/g, ':');
  const arrowIdx = cleanedLine.indexOf('→');

  if (arrowIdx < 0) {
    return (
      <li className={`chg-line ${meta.className}`}>
        <span className="chg-marker" aria-hidden="true">
          {meta.symbol}
        </span>
        <span className="sr-only">{meta.srLabel}: </span>
        <span className="chg-body">
          {prefix}
          <span className={tone === 'adjust' || tone === 'buff' || tone === 'nerf' ? 'chg-after-text' : ''}>
            {cleanedLine}
          </span>
        </span>
      </li>
    );
  }

  const rawBefore = cleanedLine.slice(0, arrowIdx).trim();
  const after = cleanedLine.slice(arrowIdx + 1).trim();

  const colonIdx = rawBefore.lastIndexOf(':');
  const label = colonIdx >= 0 ? rawBefore.slice(0, colonIdx + 1) : '';
  const beforeVal = colonIdx >= 0 ? rawBefore.slice(colonIdx + 1).trim() : rawBefore;

  return (
    <li className={`chg-line ${meta.className}`}>
      <span className="chg-marker" aria-hidden="true">
        {meta.symbol}
      </span>
      <span className="sr-only">{meta.srLabel}: </span>
      <span className="chg-body">
        {prefix}
        {label && <span className="chg-label">{label} </span>}
        <span className="chg-before mono">{beforeVal}</span>
        <span className="chg-arrow" aria-hidden="true"> → </span>
        <strong className="chg-after mono">{after}</strong>
        <span className="chg-tone-tag">
          {tone === 'buff' ? 'Tăng' : tone === 'nerf' ? 'Giảm' : tone === 'adjust' ? 'Chỉnh sửa' : ''}
        </span>
      </span>
    </li>
  );
}
