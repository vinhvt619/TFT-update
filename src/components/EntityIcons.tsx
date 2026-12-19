import { useState } from 'react';
import type {
  AugmentDictEntry,
  BoardObjectDictEntry,
  ChampionDictEntry,
  ItemDictEntry,
  TraitDictEntry,
} from '../data/types';
import { getCostColor } from '../lib/compare';

function getInitials(name: string): string {
  const parts = String(name || '?').trim().split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
  return String(name || '?').slice(0, 2).toUpperCase();
}

export function ChampionAvatar({
  champ,
  id,
  size = 'md',
  stars,
}: {
  champ?: ChampionDictEntry;
  id: string;
  size?: 'sm' | 'md' | 'lg';
  stars?: number;
}) {
  const [failed, setFailed] = useState(false);
  const name = champ?.nameVi || id.replace(/^DA_|19$/g, '');
  const cost = champ?.cost ?? 1;
  const borderColor = getCostColor(cost);
  const sizeClass = size === 'sm' ? 'is-sm' : size === 'lg' ? 'is-lg' : '';

  return (
    <span className={`champ-frame ${sizeClass}`} style={{ borderColor }} title={`${name} (${cost} vàng)`}>
      {champ?.iconUrl && !failed ? (
        <img
          src={champ.iconUrl}
          alt={name}
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        <span
          className="icon-fallback"
          style={{ width: '100%', height: '100%', border: 0 }}
          aria-label={name}
        >
          {getInitials(name)}
        </span>
      )}
      {typeof stars === 'number' && stars >= 3 && (
        <span className="unit-stars" aria-label="3 sao">
          ★3
        </span>
      )}
    </span>
  );
}

export function ItemIcon({
  item,
  id,
  size = 'sm',
}: {
  item?: ItemDictEntry;
  id: string;
  size?: 'xs' | 'sm' | 'md';
}) {
  const [failed, setFailed] = useState(false);
  const name = item?.nameVi || id.replace(/^DA_/g, '');
  const sizeClass = size === 'xs' ? 'is-xs' : size === 'md' ? 'is-md' : '';

  if (item?.iconUrl && !failed) {
    return (
      <img
        className={`item-icon ${sizeClass}`}
        src={item.iconUrl}
        alt={name}
        title={name}
        loading="lazy"
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <span
      className={`item-icon icon-fallback ${sizeClass}`}
      title={name}
      aria-label={name}
    >
      {getInitials(name)}
    </span>
  );
}

export function AugmentIcon({
  augment,
  id,
  size = 'md',
}: {
  augment?: AugmentDictEntry;
  id: string;
  size?: 'sm' | 'md';
}) {
  const [failed, setFailed] = useState(false);
  const name = augment?.nameVi || id.replace(/^DA_/g, '');
  const px = size === 'sm' ? 16 : 44;

  if (augment?.iconUrl && !failed) {
    return (
      <img
        className={size === 'md' ? 'augment-icon' : ''}
        style={size === 'sm' ? { width: px, height: px, borderRadius: 3, objectFit: 'cover' } : undefined}
        src={augment.iconUrl}
        alt={name}
        title={name}
        loading="lazy"
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <span
      className="icon-fallback"
      style={{ width: px, height: px, borderRadius: size === 'sm' ? 3 : 9 }}
      title={name}
      aria-label={name}
    >
      {getInitials(name)}
    </span>
  );
}

export function TraitIcon({
  trait,
  id,
}: {
  trait?: TraitDictEntry;
  id: string;
}) {
  const [failed, setFailed] = useState(false);
  const name = trait?.nameVi || id.replace(/^DA_|19$/g, '');
  if (!trait?.iconUrl || failed) return null;
  return (
    <img
      src={trait.iconUrl}
      alt={name}
      loading="lazy"
      width={16}
      height={16}
      style={{ width: 16, height: 16, objectFit: 'contain', display: 'block', flexShrink: 0 }}
      onError={() => setFailed(true)}
    />
  );
}

export function BoardObjectIcon({
  obj,
  id,
  size = 'md',
}: {
  obj?: BoardObjectDictEntry;
  id: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const [failed, setFailed] = useState(false);
  const name = obj?.nameVi || id.replace(/^TFT19_|^DA_|19$/g, '');
  const kind = obj?.kind || 'Vật thể / đạo cụ bàn cờ';
  const sizeClass = size === 'sm' ? 'is-sm' : size === 'lg' ? 'is-lg' : '';

  return (
    <span
      className={`champ-frame board-obj-frame ${sizeClass}`}
      title={`${name} — ${kind} (không phải tướng)`}
      aria-label={`${name} (${kind})`}
    >
      {obj?.iconUrl && !failed ? (
        <img
          src={obj.iconUrl}
          alt={name}
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        <span
          className="icon-fallback"
          style={{ width: '100%', height: '100%', border: 0 }}
          aria-label={`${name} (${kind})`}
        >
          VT
        </span>
      )}
    </span>
  );
}
