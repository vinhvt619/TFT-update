import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_FILE = path.join(ROOT, 'src', 'data', 'snapshot.json');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const URLS = {
  ddragonVersions: 'https://ddragon.leagueoflegends.com/api/versions.json',
  riot192Vi: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/teamfight-tactics-patch-19-2/',
  riot192En: 'https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-19-2/',
  riot191Vi: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/teamfight-tactics-patch-19-1/',
  riot191En: 'https://teamfighttactics.leagueoflegends.com/en-gb/news/game-updates/teamfight-tactics-patch-19-1/',
  ttTrends: 'https://tactics.tools/trends/latest',
  ttComps: 'https://tactics.tools/team-compositions',
  tftaComps: 'https://tftacademy.com/api/tierlist/comps?set=19',
  tftaCompsMeta: 'https://tftacademy.com/tierlist/comps/__data.json',
  tftaItems: 'https://tftacademy.com/api/tierlist/items?set=19',
  tftaItemsMeta: 'https://tftacademy.com/tierlist/items/__data.json',
  tftaAugments: 'https://tftacademy.com/api/tierlist/augments?set=19',
  tftaAugmentsMeta: 'https://tftacademy.com/tierlist/augments/__data.json',
};

/**
 * Fail-closed pin configuration for the verified Set 19 (19.1d -> 19.2) snapshot.
 * If any upstream provider rolls forward to a newer patch/rank/version, sync aborts
 * without overwriting src/data/snapshot.json. Update these pins intentionally after
 * reviewing upstream patch notes and rank scopes.
 */
const SYNC_CONFIG = {
  pinnedDdragonVersion: '16.24.1',
  expectedPrevPatchCode: 16243, // Tactics.Tools 19.1d (Diamond+ Ranked)
  expectedCurrPatchCode: 16250, // Tactics.Tools 19.2 aggregate (may include Dec 18 19.2b hotfix)
  expectedRankGroup: 1, // Diamond+
  expectedQueue: 1100, // Ranked TFT
  expectedTftAcademySet: 19,
  expectedTftAcademyPatch: '19.2',
  hotfix192bDateIso: '2026-12-18T00:00:00.000Z',
};

function assertValid(condition, message) {
  if (!condition) {
    throw new Error(
      `VALIDATION FAILED (snapshot preserved): ${message}\n` +
        'If upstream legitimately moved to a new patch, inspect the new payload and update SYNC_CONFIG in scripts/sync-data.mjs.',
    );
  }
}

function extractSvelteKitPatch(metaJson) {
  const nodes = metaJson?.nodes;
  if (!Array.isArray(nodes)) return null;
  for (const node of nodes) {
    const arr = node?.data;
    if (!Array.isArray(arr)) continue;
    for (const item of arr) {
      if (item && typeof item === 'object' && typeof item.patch === 'number') {
        const val = arr[item.patch];
        if (typeof val === 'string') return val;
      }
    }
  }
  return null;
}

async function fetchText(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);
  return res.text();
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);
  return res.json();
}

function extractNextData(html, label) {
  const m = html.match(/<script id="__NEXT_DATA__" type="application\/json">(.*?)<\/script>/s);
  if (!m) throw new Error(`Missing __NEXT_DATA__ on ${label}`);
  return JSON.parse(m[1]);
}

function decodeHtml(str) {
  return String(str || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&rsquo;|&lsquo;/gi, "'")
    .replace(/&ldquo;|&rdquo;/gi, '"')
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/&rarr;/gi, '→')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\u00a0/g, ' ')
    .replace(/\u2019/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTags(html) {
  return decodeHtml(String(html || '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' '));
}

function cleanDescription(text) {
  if (!text) return '';
  return decodeHtml(
    String(text)
      .replace(/<[^>]+>/g, ' ')
      .replace(/\{\{[^}]+\}\}/g, '')
      .replace(/@[A-Za-z0-9_.*+-]+@/g, '')
      .replace(/%i:[A-Za-z0-9_]+%/g, '')
  );
}

/**
 * Parse nested <ul><li>...<ul><li>...</li></ul></li></ul> into a tree:
 * Array<{ text: string, children: Node[] }>
 */
function parseUlTree(html) {
  const tokens = String(html || '').match(/<\/?(?:ul|li)(?:\s[^>]*)?>|[^<]+|<(?!(?:\/?(?:ul|li)(?:\s|>)))/gis) || [];
  const root = { text: '', children: [] };
  const stack = [{ type: 'ul', node: root }];

  for (const tok of tokens) {
    const lower = tok.toLowerCase();
    if (lower.startsWith('<ul')) {
      const parentLi = stack[stack.length - 1];
      if (parentLi && parentLi.type === 'li') {
        stack.push({ type: 'ul', node: parentLi.node });
      } else {
        stack.push({ type: 'ul', node: root });
      }
    } else if (lower.startsWith('</ul')) {
      if (stack.length > 1 && stack[stack.length - 1].type === 'ul') {
        stack.pop();
      }
    } else if (lower.startsWith('<li')) {
      // Find nearest ul
      while (stack.length > 1 && stack[stack.length - 1].type === 'li') {
        stack.pop();
      }
      const ul = stack[stack.length - 1];
      const item = { text: '', children: [] };
      ul.node.children.push(item);
      stack.push({ type: 'li', node: item });
    } else if (lower.startsWith('</li')) {
      if (stack.length > 1 && stack[stack.length - 1].type === 'li') {
        stack.pop();
      }
    } else {
      const top = stack[stack.length - 1];
      if (top && top.type === 'li') {
        top.node.text += tok;
      }
    }
  }

  function finalize(nodes) {
    return nodes
      .map((n) => ({
        text: stripTags(n.text),
        children: finalize(n.children),
      }))
      .filter((n) => n.text.length > 0 || n.children.length > 0);
  }
  return finalize(root.children);
}

function flattenChildren(node, prefix = '') {
  const out = [];
  if (node.children.length === 0) {
    if (node.text) out.push(prefix ? `${prefix}: ${node.text}` : node.text);
    return out;
  }
  const nextPrefix = node.text ? (prefix ? `${prefix} — ${node.text}` : node.text) : prefix;
  for (const ch of node.children) {
    out.push(...flattenChildren(ch, nextPrefix));
  }
  return out;
}

function parseFirstNumber(str) {
  if (!str) return null;
  const cleaned = str.replace(/\./g, (m, offset, s) => {
    // Vietnamese thousands separator like 1.000 vs decimal
    const after = s.slice(offset + 1);
    return /^\d{3}(\D|$)/.test(after) ? '' : '.';
  }).replace(/,/g, '.');
  const m = cleaned.match(/-?\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : null;
}

function parseNumberList(str) {
  if (!str) return [];
  const normalized = str
    .replace(/(\d)\.(\d{3})(?!\d)/g, '$1$2')
    .replace(/(\d),(\d)/g, '$1.$2');
  const matches = normalized.match(/\d+(?:\.\d+)?/g);
  return matches ? matches.map(Number) : [];
}

function inferLineDirection(line) {
  const lower = line.toLowerCase();
  if (/sửa lỗi|fixed|no longer visually|now correctly|mô tả giờ|tooltip/.test(lower) && !line.includes('→')) {
    return 'bugfix';
  }
  if (!line.includes('→')) return 'adjust';

  const parts = line.split('→');
  if (parts.length < 2) return 'adjust';
  const beforeRaw = parts[0].split(':').slice(-1)[0];
  const afterRaw = parts[1];

  const isLowerBetter =
    /(?:năng lượng|mana|thời gian hồi|cooldown|yêu cầu|required|needed|số lần thi triển cần|giá|cost|máu tối thiểu|ngưỡng|minimum|tổng năng lượng|total mana)/.test(lower) &&
    !/(?:giảm kháng|shred|giảm giáp|sunder|rút ngắn|hút máu|hồi máu|mana regen|năng lượng hồi|phục hồi|tốc độ|mana reduction|giảm năng lượng|giảm tiêu hao)/.test(lower);

  // Special case: Mana X/Y -> X/Z compares max mana (second number)
  const isManaPair = /năng lượng|mana/.test(lower) && /\d+\s*\/\s*\d+/.test(beforeRaw) && /\d+\s*\/\s*\d+/.test(afterRaw);

  const beforeNums = parseNumberList(beforeRaw);
  const afterNums = parseNumberList(afterRaw);
  if (beforeNums.length === 0 || afterNums.length === 0) return 'adjust';

  if (isManaPair && beforeNums.length >= 2 && afterNums.length >= 2) {
    const dStart = afterNums[0] - beforeNums[0];
    const dMax = afterNums[1] - beforeNums[1];
    if (dMax < 0 && dStart >= 0) return 'buff';
    if (dMax > 0 && dStart <= 0) return 'nerf';
    if (dStart > 0 && dMax === 0) return 'buff';
    if (dStart < 0 && dMax === 0) return 'nerf';
    return 'adjust';
  }

  const len = Math.min(beforeNums.length, afterNums.length);
  let ups = 0;
  let downs = 0;
  for (let i = 0; i < len; i++) {
    if (afterNums[i] > beforeNums[i]) ups++;
    else if (afterNums[i] < beforeNums[i]) downs++;
  }
  if (ups > 0 && downs === 0) return isLowerBetter ? 'nerf' : 'buff';
  if (downs > 0 && ups === 0) return isLowerBetter ? 'buff' : 'nerf';
  if (ups === 0 && downs === 0) {
    const b = parseFirstNumber(beforeRaw);
    const a = parseFirstNumber(afterRaw);
    if (b !== null && a !== null && a !== b) {
      return (a > b) !== isLowerBetter ? 'buff' : 'nerf';
    }
  }
  return 'adjust';
}

function aggregateDirection(lines, fallback = 'adjust') {
  if (fallback === 'new' || fallback === 'bugfix') return fallback;
  const dirs = lines.map(inferLineDirection).filter((d) => d !== 'bugfix');
  if (dirs.length === 0) return 'bugfix';
  const hasBuff = dirs.includes('buff');
  const hasNerf = dirs.includes('nerf');
  const hasAdjust = dirs.includes('adjust');
  if (hasBuff && !hasNerf) return 'buff';
  if (hasNerf && !hasBuff) return 'nerf';
  if (hasBuff && hasNerf) return 'adjust';
  if (hasAdjust) return fallback;
  return 'adjust';
}

function normKey(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[’'`]/g, '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function buildLookup(dict) {
  const byName = new Map();
  for (const [id, entry] of Object.entries(dict)) {
    const kVi = normKey(entry.nameVi);
    const kEn = normKey(entry.nameEn);
    if (kVi && !byName.has(kVi)) byName.set(kVi, id);
    if (kEn && !byName.has(kEn)) byName.set(kEn, id);
  }
  return byName;
}

function matchTargetId(name, category, lookups) {
  const raw = String(name || '').trim();
  const k = normKey(raw);
  if (!k) return null;

  // Handle dual Akali variants explicitly
  if (category === 'champion' && k === 'akali') {
    if (/true\s*damage/i.test(raw)) return 'DA_Akali_TrueDamage19';
    if (/k\/?da/i.test(raw)) return 'DA_AkaliKDA19';
  }
  if (category === 'champion' && /^seraphine/.test(k)) {
    if (lookups.championsById.has('DA_Seraphine19_Indie')) return 'DA_Seraphine19_Indie';
  }

  const primary =
    category === 'champion'
      ? lookups.champions
      : category === 'trait'
        ? lookups.traits
        : category === 'item'
          ? lookups.items
          : category === 'augment'
            ? lookups.augments
            : null;

  if (primary && primary.has(k)) return primary.get(k);

  // Strip common suffixes like "(Tạo Tác)" / "(Artifact)" / "+"
  const cleaned = normKey(raw.replace(/\+/g, '').replace(/:/g, ' '));
  if (primary && primary.has(cleaned)) return primary.get(cleaned);

  return null;
}

function classifyItemCategory(id, tftaItemCatMap) {
  if (tftaItemCatMap.has(id)) return tftaItemCatMap.get(id);
  const low = id.toLowerCase();
  if (low.includes('emblem')) return 'emblem';
  if (low.includes('artifact') || low.includes('ornn')) return 'artifact';
  if (low.includes('radiant')) return 'radiant';
  if (low.includes('tactician') || low.includes('spatula') || low.includes('fryingpan')) return 'other';
  if (low.includes('support')) return 'other';
  return 'craftable';
}

function tierFromPlace(place) {
  if (place < 4.10) return 'S';
  if (place <= 4.25) return 'A';
  if (place <= 4.40) return 'B';
  return 'C';
}

const STYLE_MAP_VI = {
  '1-Cost Reroll': 'Reroll 1 vàng',
  '2-Cost Reroll': 'Reroll 2 vàng',
  '3-Cost Reroll': 'Reroll 3 vàng',
  'Fast 8': 'Lên 8 nhanh',
  'Fast 9': 'Lên 9 nhanh',
  'Fast 10': 'Lên 10 nhanh',
  'Slow Roll': 'Chậm roll',
  'Standard': 'Tiêu chuẩn',
  'Flex': 'Linh hoạt',
  'Level 7': 'Cấp 7',
  'Level 8': 'Cấp 8',
  'Level 9': 'Cấp 9',
  'Augment': 'Theo lõi',
};

function translateStyle(style) {
  if (!style) return 'Khác';
  if (STYLE_MAP_VI[style]) return STYLE_MAP_VI[style];
  return style.replace(/(\d)-Cost Reroll/i, 'Reroll $1 vàng').replace(/Fast (\d+)/i, 'Lên $1 nhanh');
}

function parseRiot192Notes(blades, lookups, sourceUrl) {
  const changes = [];
  let idx = 0;
  const pushChange = (patchId, category, targetName, lines, forceDir = null) => {
    const cleanName = decodeHtml(targetName).replace(/^\s*[•-]\s*/, '').replace(/:$/, '').trim();
    const cleanLines = lines.map((l) => decodeHtml(l)).filter(Boolean);
    if (!cleanName || cleanLines.length === 0) return;
    const targetId = matchTargetId(cleanName, category, lookups);
    const resolvedName =
      targetId && category === 'champion'
        ? (cleanName.includes('(') ? cleanName : lookups.championsById.get(targetId).nameVi)
        : targetId && category === 'trait'
          ? lookups.traitsById.get(targetId).nameVi
          : targetId && category === 'item'
            ? lookups.itemsById.get(targetId).nameVi
            : targetId && category === 'augment'
              ? lookups.augmentsById.get(targetId).nameVi
              : cleanName;

    changes.push({
      id: `${patchId}-${category}-${++idx}`,
      patchId,
      category,
      targetId,
      targetName: resolvedName,
      direction: aggregateDirection(cleanLines, forceDir || 'adjust'),
      lines: cleanLines,
      sourceUrl,
    });
  };

  for (const blade of blades) {
    if (blade.type !== 'characterChanges') continue;
    const bladeTitle = decodeHtml(blade.title || '');

    // 19.2b Mid-patch Dec 18
    if (/CẬP NHẬT GIỮA PHIÊN BẢN/i.test(bladeTitle)) {
      for (const ch of (blade.characters || []).flatMap((c) => c.changes || [])) {
        const body = ch.description?.body || '';
        const allItems = parseUlTree(body);
        for (const node of allItems) {
          const t = node.text;
          if (/Lá Chắn của Annie|Annie.*→/i.test(t)) {
            pushChange('19.2b', 'champion', 'Annie', [t], 'nerf');
          } else if (/Jax.*→/i.test(t)) {
            pushChange('19.2b', 'champion', 'Jax', [t], 'nerf');
          } else if (/Smeech/i.test(t)) {
            pushChange('19.2b', 'champion', 'Smeech', [t], 'bugfix');
          } else if (/Locke/i.test(t)) {
            pushChange('19.2b', 'champion', 'Locke', [t], 'bugfix');
          } else if (/Cặp Đôi Hoàn Hảo/i.test(t)) {
            pushChange('19.2b', 'system', 'Cặp Đôi Hoàn Hảo', [t], 'bugfix');
          } else if (t.includes('→')) {
            pushChange('19.2b', 'system', 'Cập nhật cân bằng 18/12', [t]);
          } else {
            pushChange('19.2b', 'system', 'Sửa lỗi 19.2b', [t], 'bugfix');
          }
        }
      }
      continue;
    }

    // 19.2 Large Changes (Traits + Champions)
    if (/THAY ĐỔI LỚN/i.test(bladeTitle)) {
      for (const ch of (blade.characters || []).flatMap((c) => c.changes || [])) {
        const subTitle = decodeHtml(ch.title || '');
        const category = /TỘC\/HỆ/i.test(subTitle) ? 'trait' : /TƯỚNG/i.test(subTitle) ? 'champion' : null;
        if (!category) continue;
        const tree = parseUlTree(ch.description?.body || '');
        for (const node of tree) {
          const lines = node.children.length > 0 ? node.children.flatMap((c) => flattenChildren(c)) : [];
          if (lines.length > 0) {
            pushChange('19.2', category, node.text, lines);
          } else if (node.text.includes(':')) {
            const [name, ...rest] = node.text.split(':');
            pushChange('19.2', category, name, [rest.join(':').trim()]);
          }
        }
      }
      continue;
    }

    // 19.2 Augments
    if (/^NÂNG CẤP$/i.test(bladeTitle)) {
      for (const ch of (blade.characters || []).flatMap((c) => c.changes || [])) {
        const tree = parseUlTree(ch.description?.body || '');
        for (const group of tree) {
          const groupName = group.text;
          const isNewGroup = /Nâng Cấp Mới/i.test(groupName);
          if (group.children.length === 0) {
            pushChange('19.2', 'augment', 'Nâng Cấp', [group.text], isNewGroup ? 'new' : null);
            continue;
          }
          for (const item of group.children) {
            if (item.children.length === 0) {
              pushChange('19.2', 'augment', groupName, [item.text], isNewGroup ? 'new' : null);
            } else {
              const lines = item.children.flatMap((c) => flattenChildren(c));
              pushChange('19.2', 'augment', item.text, lines, isNewGroup ? 'new' : null);
            }
          }
        }
      }
      continue;
    }

    // 19.2 Items & Artifacts
    if (/^TRANG BỊ$/i.test(bladeTitle) || /^TẠO TÁC$/i.test(bladeTitle)) {
      for (const ch of (blade.characters || []).flatMap((c) => c.changes || [])) {
        const tree = parseUlTree(ch.description?.body || '');
        for (const node of tree) {
          const lines = node.children.length > 0 ? node.children.flatMap((c) => flattenChildren(c)) : [];
          if (lines.length > 0) {
            pushChange('19.2', 'item', node.text, lines);
          }
        }
      }
      continue;
    }

    // 19.2 System changes (Opening encounters)
    if (/THAY ĐỔI VỀ HỆ THỐNG/i.test(bladeTitle)) {
      for (const ch of (blade.characters || []).flatMap((c) => c.changes || [])) {
        const tree = parseUlTree(ch.description?.body || '');
        const lines = tree.flatMap((n) => (n.children.length > 0 ? n.children.flatMap((c) => flattenChildren(c)) : [n.text]));
        if (lines.length > 0) {
          pushChange('19.2', 'system', ch.title || 'Hệ thống', lines.slice(0, 12));
        }
      }
    }
  }

  return changes;
}

function parseRiot191ViLaunch(blades, lookups, sourceUrl) {
  const changes = [];
  let idx = 0;
  const push = (category, targetName, lines, forceDir = null) => {
    const cleanName = decodeHtml(targetName).trim();
    const cleanLines = lines.map((l) => decodeHtml(l)).filter(Boolean);
    if (!cleanName || cleanLines.length === 0) return;
    const targetId = matchTargetId(cleanName, category, lookups);
    changes.push({
      id: `19.1-${category}-${++idx}`,
      patchId: '19.1',
      category,
      targetId,
      targetName: cleanName,
      direction: forceDir || aggregateDirection(cleanLines, 'adjust'),
      lines: cleanLines,
      sourceUrl,
    });
  };

  for (const blade of blades) {
    if (blade.type !== 'characterChanges') continue;
    const bladeTitle = decodeHtml(blade.title || '');
    if (!/THAY ĐỔI LỚN/i.test(bladeTitle)) continue;

    for (const ch of (blade.characters || []).flatMap((c) => c.changes || [])) {
      const subTitle = decodeHtml(ch.title || '');
      let category = 'system';
      if (/TỘC\/HỆ/i.test(subTitle)) category = 'trait';
      else if (/TRANG BỊ|TẠO TÁC|ÁNH SÁNG/i.test(subTitle)) category = 'item';
      else if (/NÂNG CẤP/i.test(subTitle)) category = 'augment';

      const tree = parseUlTree(ch.description?.body || '');
      for (const node of tree) {
        if (node.children.length > 0) {
          const lines = node.children.flatMap((c) => flattenChildren(c)).slice(0, 10);
          push(category, node.text, lines);
        } else if (node.text.length > 0 && node.text.length < 220) {
          if (/^VÒNG KỲ NGỘ|^HỆ THỐNG/i.test(subTitle)) {
            push('system', subTitle.replace(/\s+/g, ' '), [node.text], 'new');
          }
        }
      }
    }
  }
  // Keep concise launch summary entries (avoid huge launch dump)
  const byCat = new Map();
  const capped = [];
  for (const c of changes) {
    const count = byCat.get(c.category) || 0;
    if (count < 16) {
      capped.push(c);
      byCat.set(c.category, count + 1);
    }
  }
  return capped;
}

function parseRiot191MidPatches(blades, lookups, sourceUrl) {
  const changes = [];
  let idx = 0;

  const push = (patchId, category, targetName, lines, forceDir = null) => {
    const cleanName = decodeHtml(targetName).replace(/^\s*[•-]\s*/, '').replace(/:$/, '').trim();
    const cleanLines = lines.map((l) => decodeHtml(l)).filter(Boolean);
    if (!cleanName || cleanLines.length === 0) return;
    const targetId = matchTargetId(cleanName, category, lookups);
    const resolvedName =
      targetId && category === 'item'
        ? lookups.itemsById.get(targetId).nameVi
        : targetId && category === 'trait'
          ? lookups.traitsById.get(targetId).nameVi
          : targetId && category === 'augment'
            ? lookups.augmentsById.get(targetId).nameVi
            : targetId && category === 'champion'
              ? (cleanName.includes('(') ? cleanName : lookups.championsById.get(targetId).nameVi)
              : cleanName;

    changes.push({
      id: `${patchId}-${category}-${++idx}`,
      patchId,
      category,
      targetId,
      targetName: resolvedName,
      direction: forceDir || aggregateDirection(cleanLines, 'adjust'),
      lines: cleanLines,
      sourceUrl,
    });
  };

  const midBlade = blades.find((b) => b.type === 'characterChanges' && /MID-PATCH/i.test(b.title || ''));
  if (!midBlade) return changes;

  const allSubs = (midBlade.characters || []).flatMap((c) => c.changes || []);

  for (const ch of allSubs) {
    const title = decodeHtml(ch.title || '').toUpperCase();
    const body = ch.description?.body || '';

    if (title.includes('DECEMBER 2')) {
      // Balance hotfix 19.1b — split strictly by HTML heading tags
      const sections = body.split(/<(?:h[2-4]|p)[^>]*>\s*(?:<meta[^>]*>)?\s*(?:<strong[^>]*>)?\s*(BALANCE CHANGES|BUG FIXES|KNOWN ISSUES)\s*(?:<\/strong>)?\s*(?:&nbsp;)?\s*<\/(?:h[2-4]|p)>/i);
      const secMap = new Map();
      for (let i = 1; i < sections.length; i += 2) {
        secMap.set(sections[i].trim().toUpperCase(), sections[i + 1] || '');
      }
      const balanceHtml = secMap.get('BALANCE CHANGES') || '';
      const tree = parseUlTree(balanceHtml);
      const grouped = new Map();
      for (const node of tree) {
        const t = node.text;
        let cat = 'champion';
        let target = t.split(/[:\s]/)[0];
        if (/^Collab/i.test(t)) { cat = 'trait'; target = 'Collab'; }
        else if (/^Seraphine/i.test(t)) { target = 'Seraphine'; }
        else if (/^Ahri/i.test(t)) { target = 'Ahri'; }
        else if (/^Kayle/i.test(t)) { target = 'Kayle'; }
        else if (/^Yone/i.test(t)) { target = 'Yone'; }
        else if (/^Sona/i.test(t)) { target = 'Sona'; }
        else { cat = 'system'; target = 'Hotfix 02/12'; }
        const key = `${cat}::${target}`;
        if (!grouped.has(key)) grouped.set(key, { cat, target, lines: [] });
        grouped.get(key).lines.push(t);
      }
      for (const g of grouped.values()) {
        push('19.1b', g.cat, g.target, g.lines);
      }
      const bugPart = secMap.get('BUG FIXES') || '';
      const bugLines = parseUlTree(bugPart).map((n) => n.text).filter(Boolean);
      if (bugLines.length > 0) push('19.1b', 'system', 'Sửa lỗi (02/12)', bugLines, 'bugfix');
    } else if (title.includes('DECEMBER 7')) {
      // Bugfix update 19.1c
      const bugLines = parseUlTree(body).map((n) => n.text).filter(Boolean);
      if (bugLines.length > 0) {
        push('19.1c', 'system', 'Sửa lỗi & ổn định (07/12)', bugLines, 'bugfix');
      }
    } else if (title.includes('DECEMBER 8')) {
      // Mid-patch balance 19.1d (Dec 8) — allow optional <meta> / inline tags inside heading
      const normalized = body.replace(
        /<(?:h[2-4]|p)[^>]*>\s*(?:<[^>]+>\s*)*(TRAITS|2-COST UNITS|3-COST UNITS|4-COST UNITS|5-COST\s*\+?\s*UNITS|AUGMENTS|ITEMS|BUG FIXES)\s*(?:<\/[^>]+>\s*)*<\/(?:h[2-4]|p)>/gi,
        '\n<<<SECTION:$1>>>\n'
      );

      const parts = normalized.split(/<<<SECTION:([^>]+)>>>/i);
      for (let i = 1; i < parts.length; i += 2) {
        const sec = parts[i].trim().toUpperCase();
        const htmlSec = parts[i + 1] || '';
        const tree = parseUlTree(htmlSec);

        if (sec === 'BUG FIXES') {
          const bugLines = tree.flatMap((n) => (n.children.length > 0 ? n.children.flatMap((c) => flattenChildren(c)) : [n.text]));
          if (bugLines.length > 0) {
            push('19.1d', 'system', 'Sửa lỗi (08/12)', bugLines.slice(0, 12), 'bugfix');
          }
          continue;
        }

        const cat =
          sec === 'TRAITS'
            ? 'trait'
            : sec === 'AUGMENTS'
              ? 'augment'
              : sec === 'ITEMS'
                ? 'item'
                : 'champion';

        for (const node of tree) {
          if (node.children.length > 0) {
            const lines = node.children.flatMap((c) => flattenChildren(c));
            push('19.1d', cat, node.text, lines);
          } else if (node.text.includes(':')) {
            const [name, ...rest] = node.text.split(':');
            push('19.1d', cat, name, [rest.join(':').trim()]);
          }
        }
      }
    }
  }

  return changes;
}

function buildCompNameVi(traits, carryUnits, championsById, traitsById) {
  const topTraitId = traits?.[0]?.[0];
  const topTrait = topTraitId ? traitsById.get(topTraitId)?.nameVi : '';
  const carryNames = carryUnits
    .slice(0, 2)
    .map(([uid]) => championsById.get(uid)?.nameVi || uid.replace(/^DA_|19$/g, ''));
  // Prefer Bodyguard if it is a defining synergy (e.g. Bodyguard Jax & Seraphine)
  const bodyguard = traits?.find((t) => t[0] === 'DA_Bodyguard19');
  const headlineTrait =
    bodyguard && carryUnits.some((c) => c[0] === 'DA_Jax19')
      ? traitsById.get('DA_Bodyguard19')?.nameVi || topTrait
      : topTrait;
  return [headlineTrait, carryNames.join(' & ')].filter(Boolean).join(' ');
}

async function main() {
  console.log('1/5 Fetching Riot Data Dragon (pinned version)...');
  const versions = await fetchJson(URLS.ddragonVersions);
  assertValid(
    Array.isArray(versions) && versions.includes(SYNC_CONFIG.pinnedDdragonVersion),
    `Pinned Data Dragon version ${SYNC_CONFIG.pinnedDdragonVersion} not found in versions.json`,
  );
  const ddVersion = SYNC_CONFIG.pinnedDdragonVersion;
  console.log(`    Pinned Data Dragon version verified: ${ddVersion}`);

  const [champVi, champEn, itemVi, itemEn, augVi, augEn, traitVi, traitEn] = await Promise.all([
    fetchJson(`https://ddragon.leagueoflegends.com/cdn/${ddVersion}/data/vi_VN/tft-champion.json`),
    fetchJson(`https://ddragon.leagueoflegends.com/cdn/${ddVersion}/data/en_US/tft-champion.json`),
    fetchJson(`https://ddragon.leagueoflegends.com/cdn/${ddVersion}/data/vi_VN/tft-item.json`),
    fetchJson(`https://ddragon.leagueoflegends.com/cdn/${ddVersion}/data/en_US/tft-item.json`),
    fetchJson(`https://ddragon.leagueoflegends.com/cdn/${ddVersion}/data/vi_VN/tft-augments.json`),
    fetchJson(`https://ddragon.leagueoflegends.com/cdn/${ddVersion}/data/en_US/tft-augments.json`),
    fetchJson(`https://ddragon.leagueoflegends.com/cdn/${ddVersion}/data/vi_VN/tft-trait.json`),
    fetchJson(`https://ddragon.leagueoflegends.com/cdn/${ddVersion}/data/en_US/tft-trait.json`),
  ]);

  console.log('2/5 Fetching TFTAcademy editorial tier lists & validating patch metadata...');
  const [tftaCompsRaw, tftaCompsMeta, tftaItemsRaw, tftaItemsMeta, tftaAugsRaw, tftaAugsMeta] = await Promise.all([
    fetchJson(URLS.tftaComps),
    fetchJson(URLS.tftaCompsMeta),
    fetchJson(URLS.tftaItems),
    fetchJson(URLS.tftaItemsMeta),
    fetchJson(URLS.tftaAugments),
    fetchJson(URLS.tftaAugmentsMeta),
  ]);

  const compsPatch = extractSvelteKitPatch(tftaCompsMeta);
  const itemsPatch = extractSvelteKitPatch(tftaItemsMeta);
  const augsPatch = extractSvelteKitPatch(tftaAugsMeta);
  assertValid(
    compsPatch === SYNC_CONFIG.expectedTftAcademyPatch,
    `TFTAcademy comps moved to patch "${compsPatch}" (expected "${SYNC_CONFIG.expectedTftAcademyPatch}")`,
  );
  assertValid(
    itemsPatch === SYNC_CONFIG.expectedTftAcademyPatch,
    `TFTAcademy items moved to patch "${itemsPatch}" (expected "${SYNC_CONFIG.expectedTftAcademyPatch}")`,
  );
  assertValid(
    augsPatch === SYNC_CONFIG.expectedTftAcademyPatch,
    `TFTAcademy augments moved to patch "${augsPatch}" (expected "${SYNC_CONFIG.expectedTftAcademyPatch}")`,
  );
  assertValid(
    Array.isArray(tftaCompsRaw?.guides) &&
      tftaCompsRaw.guides.length > 0 &&
      tftaCompsRaw.guides.every((g) => g.set === SYNC_CONFIG.expectedTftAcademySet),
    `TFTAcademy comps contains guides outside Set ${SYNC_CONFIG.expectedTftAcademySet}`,
  );

  // Extract latest TFTAcademy item tiers (deduped by type, skipping older PBE snapshots)
  const itemCatMap = {
    craftables: 'craftable',
    ornns: 'artifact',
    radiants: 'radiant',
    emblems: 'emblem',
  };
  const tftaItemLatestByType = new Map();
  for (const row of tftaItemsRaw.items_tierlists || []) {
    if (!itemCatMap[row.type]) continue;
    const prev = tftaItemLatestByType.get(row.type);
    if (!prev || row.updated > prev.updated) {
      tftaItemLatestByType.set(row.type, row);
    }
  }
  const tftaItemTierMap = new Map();
  const tftaItemCatMap = new Map();
  let tftaItemsUpdated = '';
  for (const [type, row] of tftaItemLatestByType.entries()) {
    if (row.updated > tftaItemsUpdated) tftaItemsUpdated = row.updated;
    const cat = itemCatMap[type];
    for (const [tier, ids] of Object.entries(row.tier || {})) {
      if (!['S', 'A', 'B', 'C'].includes(tier)) continue;
      for (const id of ids) {
        if (!id || /CHANGEME/i.test(id)) continue;
        tftaItemCatMap.set(id, cat);
        if (!tftaItemTierMap.has(id)) {
          tftaItemTierMap.set(id, tier);
        }
      }
    }
  }

  // Extract TFTAcademy augment tiers across rarity (1=silver,2=gold,3=prismatic) and stage (All,2-1,3-2,4-2)
  const rarityMap = { 1: 'silver', 2: 'gold', 3: 'prismatic' };
  const tftaAugMap = new Map();
  const seenAugBuckets = new Set();
  let tftaAugsUpdated = '';
  for (const row of tftaAugsRaw.augments_tierlists || []) {
    assertValid(row.set === SYNC_CONFIG.expectedTftAcademySet, `TFTAcademy augment row has unexpected set: ${row.set}`);
    const bucketKey = `${row.augmenttier}-${row.stage}`;
    assertValid(!seenAugBuckets.has(bucketKey), `Duplicate TFTAcademy augment tierlist bucket: ${bucketKey}`);
    seenAugBuckets.add(bucketKey);
    if (row.updated > tftaAugsUpdated) tftaAugsUpdated = row.updated;
    const rarity = rarityMap[row.augmenttier];
    const stage = row.stage;
    if (!rarity || !stage) continue;
    for (const [tier, ids] of Object.entries(row.tier || {})) {
      if (!['S', 'A', 'B', 'C', 'X'].includes(tier)) continue;
      for (const id of ids) {
        if (!id || /CHANGEME/i.test(id)) continue;
        if (!tftaAugMap.has(id)) {
          tftaAugMap.set(id, { rarity, tiersByStage: {} });
        }
        const entry = tftaAugMap.get(id);
        entry.tiersByStage[stage] = tier;
      }
    }
  }

  const ddImg = (group, file) =>
    file ? `https://ddragon.leagueoflegends.com/cdn/${ddVersion}/img/${group}/${encodeURIComponent(file)}` : null;

  // Build normalized Data Dragon dictionaries
  const champions = {};
  for (const [id, c] of Object.entries(champVi.data || {})) {
    const en = champEn.data?.[id];
    const iconFile = c.image?.icon || c.image?.full;
    champions[id] = {
      id,
      nameVi: c.name,
      nameEn: en?.name || c.name,
      cost: c.tier ?? 1,
      iconUrl: ddImg('tft-champion', iconFile),
      splashUrl: ddImg('tft-champion', c.image?.full),
    };
  }

  const items = {};
  for (const [id, it] of Object.entries(itemVi.data || {})) {
    const en = itemEn.data?.[id];
    items[id] = {
      id,
      nameVi: it.name,
      nameEn: en?.name || it.name,
      category: classifyItemCategory(id, tftaItemCatMap),
      iconUrl: ddImg('tft-item', it.image?.full),
    };
  }
  // Honest original-name fallback for items present in public stats but absent from Data Dragon catalog
  const FALLBACK_ITEM_LABELS = {
    DA_Manager19_Emblem: { nameVi: 'Manager Emblem (thiếu dữ liệu DD)', nameEn: 'Manager Emblem', category: 'emblem' },
    DA_GlitterBomb19_Emblem: { nameVi: 'Glitter Bomb Emblem (thiếu dữ liệu DD)', nameEn: 'Glitter Bomb Emblem', category: 'emblem' },
  };
  for (const [id, meta] of Object.entries(FALLBACK_ITEM_LABELS)) {
    if (!items[id]) {
      items[id] = { id, ...meta, iconUrl: null };
    }
  }

  const traits = {};
  for (const [id, tr] of Object.entries(traitVi.data || {})) {
    const en = traitEn.data?.[id];
    traits[id] = {
      id,
      nameVi: tr.name,
      nameEn: en?.name || tr.name,
      iconUrl: ddImg('tft-trait', tr.image?.full),
    };
  }

  const augments = {};
  for (const [id, au] of Object.entries(augVi.data || {})) {
    const en = augEn.data?.[id];
    augments[id] = {
      id,
      nameVi: au.name,
      nameEn: en?.name || au.name,
      descriptionVi: cleanDescription(au.description || ''),
      iconUrl: ddImg('tft-augment', au.image?.full),
    };
  }

  const lookups = {
    champions: buildLookup(champions),
    traits: buildLookup(traits),
    items: buildLookup(items),
    augments: buildLookup(augments),
    championsById: new Map(Object.entries(champions)),
    traitsById: new Map(Object.entries(traits)),
    itemsById: new Map(Object.entries(items)),
    augmentsById: new Map(Object.entries(augments)),
  };

  console.log('3/5 Fetching & validating Tactics.Tools public stats...');
  const [ttTrendsHtml, ttCompsHtml] = await Promise.all([
    fetchText(URLS.ttTrends),
    fetchText(URLS.ttComps),
  ]);
  const trendsPP = extractNextData(ttTrendsHtml, 'ttTrends').props.pageProps;
  const compsPP = extractNextData(ttCompsHtml, 'ttComps').props.pageProps;

  // Fail-closed validation of Tactics.Tools patch codes, rank scope, and queue
  assertValid(
    trendsPP.prevPatch === SYNC_CONFIG.expectedPrevPatchCode,
    `Tactics.Tools trends prevPatch moved to ${trendsPP.prevPatch} (expected ${SYNC_CONFIG.expectedPrevPatchCode})`,
  );
  assertValid(
    trendsPP.currPatch === SYNC_CONFIG.expectedCurrPatchCode,
    `Tactics.Tools trends currPatch moved to ${trendsPP.currPatch} (expected ${SYNC_CONFIG.expectedCurrPatchCode})`,
  );
  assertValid(
    compsPP.aperture?.patch?._0 === SYNC_CONFIG.expectedCurrPatchCode,
    `Tactics.Tools comps patch moved to ${compsPP.aperture?.patch?._0} (expected ${SYNC_CONFIG.expectedCurrPatchCode})`,
  );
  assertValid(
    compsPP.aperture?.rankGroup === SYNC_CONFIG.expectedRankGroup,
    `Tactics.Tools comps rankGroup is ${compsPP.aperture?.rankGroup} (expected ${SYNC_CONFIG.expectedRankGroup} Diamond+)`,
  );
  assertValid(
    compsPP.aperture?.queue === SYNC_CONFIG.expectedQueue,
    `Tactics.Tools comps queue is ${compsPP.aperture?.queue} (expected ${SYNC_CONFIG.expectedQueue} Ranked)`,
  );

  // Canonicalize known provider API ID casing differences (e.g., Tactics.Tools DA_KaiSa19 -> Data Dragon DA_Kaisa19)
  const UNIT_ID_ALIASES = {
    DA_KaiSa19: 'DA_Kaisa19',
  };
  const canonUnitId = (uid) => UNIT_ID_ALIASES[uid] || uid;

  // Normalize trends units & items for 19.1d (prevPatch=16243) and 19.2 (currPatch=16250)
  function normalizeStatsBucket(statsObj, patchCode, rankScope = 'Kim Cương+', queue = 1100) {
    const unitStats = {};
    for (const [rawUid, u] of Object.entries(statsObj.units || {})) {
      if (!u || typeof u.count !== 'number') continue;
      const uid = canonUnitId(rawUid);
      unitStats[uid] = {
        unitId: uid,
        count: u.count,
        place: Number(u.place.toFixed(2)),
        top4: Number(u.top4.toFixed(2)),
        won: Number(u.won.toFixed(2)),
        topItems: Array.isArray(u.topItems) ? u.topItems.slice(0, 5) : [],
        starCount: u.starCount ?? null,
        starPlace: typeof u.starPlace === 'number' ? Number(u.starPlace.toFixed(2)) : null,
        starTop4: typeof u.starTop4 === 'number' ? Number(u.starTop4.toFixed(2)) : null,
        starWon: typeof u.starWon === 'number' ? Number(u.starWon.toFixed(2)) : null,
      };
    }

    const itemStats = {};
    const rawItems = Array.isArray(statsObj.items) ? statsObj.items : Object.values(statsObj.items || {});
    for (const it of rawItems) {
      if (!it || !it.itemId || typeof it.count !== 'number') continue;
      itemStats[it.itemId] = {
        itemId: it.itemId,
        count: it.count,
        place: Number(it.place.toFixed(2)),
        top4: Number(it.top4.toFixed(2)),
        won: Number(it.won.toFixed(2)),
        topUsers: Array.isArray(it.topUsers)
          ? it.topUsers
              .filter((pair) => Array.isArray(pair) && pair.length >= 2)
              .slice(0, 3)
              .map(([uid, delta]) => ({ unitId: canonUnitId(uid), delta: Number(delta.toFixed(2)) }))
          : [],
      };
    }

    return {
      provider: 'Tactics.Tools',
      providerPatchCode: patchCode,
      rankScope,
      queue,
      totalEntries: statsObj.totalEntries,
      lastUpdated: new Date(statsObj.lastUpdated * 1000).toISOString(),
      sourceUrl: URLS.ttTrends,
      units: unitStats,
      items: itemStats,
    };
  }

  const ttStats191d = normalizeStatsBucket(trendsPP.pastStats, trendsPP.prevPatch, 'Kim Cương+', 1100);
  const ttStats192 = normalizeStatsBucket(trendsPP.currStats, trendsPP.currPatch, 'Kim Cương+', 1100);

  // Normalize Tactics.Tools 19.2 clustered comps
  const ttComps = (compsPP.initialData?.groups || []).map((g, idx) => {
    const full = g.full;
    const total = full.count || 1;
    const top4Rate = Number(((full.top4 / total) * 100).toFixed(1));
    const winRate = Number(((full.win / total) * 100).toFixed(1));
    const avgPlace = Number(full.place.toFixed(2));
    const boardUnitIds = (full.comps?.[0]?.units || []).map(canonUnitId);
    const starMap = Object.fromEntries(Object.entries(full.starUnits || {}).map(([k, v]) => [canonUnitId(k), v]));
    const carryList = (full.carryUnits || []).slice(0, 3).map(([uid, avg]) => [canonUnitId(uid), avg]);

    // Group verified unitItems per champion (sorted by pick count desc)
    const rawUnitItems = Array.isArray(full.unitItems) ? full.unitItems : Object.values(full.unitItems || {});
    const unitItemsGrouped = {};
    for (const ui of rawUnitItems) {
      if (!ui || !ui.unitId || !ui.itemId || !ui.count) continue;
      const uid = canonUnitId(ui.unitId);
      if (!unitItemsGrouped[uid]) unitItemsGrouped[uid] = [];
      unitItemsGrouped[uid].push({
        itemId: ui.itemId,
        count: ui.count,
        place: Number(ui.place.toFixed(2)),
        top4Rate: Number(((ui.top4 / ui.count) * 100).toFixed(1)),
      });
    }
    for (const uid of Object.keys(unitItemsGrouped)) {
      unitItemsGrouped[uid].sort((a, b) => b.count - a.count);
      unitItemsGrouped[uid] = unitItemsGrouped[uid].slice(0, 5);
    }

    const activeTraits = (full.traits || [])
      .slice(0, 5)
      .map(([traitId, level, count, place]) => ({
        traitId,
        level,
        count,
        place: Number(place.toFixed(2)),
      }));

    const board = boardUnitIds.map((uid) => {
      const starInfo = starMap[uid];
      const threeStarRate = Array.isArray(starInfo) ? starInfo[0] : 0;
      const carryRank = carryList.findIndex((c) => c[0] === uid);
      return {
        unitId: uid,
        stars: threeStarRate >= 0.45 ? 3 : 2,
        isCarry: carryRank >= 0,
        items: (unitItemsGrouped[uid] || []).slice(0, 3).map((x) => x.itemId),
        boardIndex: null,
      };
    });

    const carries = carryList.map(([uid, avgItems]) => ({
      unitId: uid,
      avgItems: Number(avgItems.toFixed(2)),
      items: (unitItemsGrouped[uid] || []).slice(0, 3),
    }));

    const compDates = (full.dateStats || []).map((d) => d[0]).sort();
    const mayIncludeHotfix =
      compDates.some((d) => d >= '2026-12-18') ||
      ttStats192.lastUpdated >= SYNC_CONFIG.hotfix192bDateIso;

    return {
      id: `tt-${full.code || idx}`,
      source: 'tactics_tools',
      patchId: '19.2',
      rankScope: 'Kim Cương+',
      queue: compsPP.aperture?.queue ?? 1100,
      name: buildCompNameVi(full.traits || [], carryList, lookups.championsById, lookups.traitsById),
      tier: tierFromPlace(avgPlace),
      tierSource: 'derived_stats',
      playstyle: board.filter((u) => u.stars === 3).length >= 2 ? 'Reroll' : 'Tiêu chuẩn',
      dateRange: compDates.length > 0 ? [compDates[0], compDates[compDates.length - 1]] : null,
      mayIncludeHotfix,
      updatedAt: ttStats192.lastUpdated,
      isPublic: true,
      stats: {
        count: total,
        place: avgPlace,
        top4Rate,
        winRate,
      },
      traits: activeTraits,
      board,
      carries,
      recommendedAugments: [],
      sourceUrl: URLS.ttComps,
    };
  });

  // Normalize TFTAcademy editorial comps (ONLY active isPublic === true rows; NO guide prose, NO fake stats, preserve X / unranked!)
  const VALID_TFTA_TIERS = new Set(['S', 'A', 'B', 'C', 'X']);
  const allTftaGuides = tftaCompsRaw.guides || [];
  const activeTftaGuides = allTftaGuides.filter((g) => g.isPublic === true);
  const excludedInactiveTftaCount = allTftaGuides.length - activeTftaGuides.length;
  const seenTftaIds = new Set();

  const tftaComps = activeTftaGuides.map((g) => {
    const seenBoardIdx = new Set();
    const units = (g.finalComp || []).map((u) => {
      const bi = u.boardIndex;
      if (bi !== undefined && bi !== null) {
        assertValid(
          typeof bi === 'number' && Number.isInteger(bi) && bi >= 0 && bi <= 27,
          `Invalid boardIndex ${bi} on TFTAcademy comp "${g.title}" (${u.apiName})`,
        );
        assertValid(!seenBoardIdx.has(bi), `Duplicate boardIndex ${bi} on TFTAcademy comp "${g.title}"`);
        seenBoardIdx.add(bi);
      }
      return {
        unitId: canonUnitId(u.apiName),
        stars: u.stars ?? 2,
        isCarry: Array.isArray(u.items) && u.items.length >= 2,
        items: Array.isArray(u.items) ? u.items.slice(0, 3) : [],
        boardIndex: typeof bi === 'number' ? bi : null,
      };
    });
    const carries = units
      .filter((u) => u.items.length > 0)
      .slice(0, 3)
      .map((u) => ({
        unitId: u.unitId,
        avgItems: null,
        items: u.items.map((itemId) => ({ itemId, count: null, place: null, top4Rate: null })),
      }));
    const recAugs = (g.augments || [])
      .filter((a) => a && a.apiName && !a.disabled)
      .slice(0, 6)
      .map((a) => a.apiName);

    const slug = typeof g.compSlug === 'string' && g.compSlug.trim() ? g.compSlug.trim() : null;
    const stableKey = slug || (typeof g.id === 'string' && g.id.trim() ? g.id.trim() : null);
    assertValid(Boolean(stableKey), `Active TFTAcademy comp "${g.title}" lacks both compSlug and id`);
    const compId = `tfta-${stableKey}`;
    assertValid(!seenTftaIds.has(compId), `Duplicate active TFTAcademy comp id: ${compId}`);
    seenTftaIds.add(compId);

    const rawTier = typeof g.tier === 'string' ? g.tier.trim().toUpperCase() : '';
    const tier = VALID_TFTA_TIERS.has(rawTier) ? rawTier : 'unranked';
    const updatedAt = typeof g.updated === 'string' ? g.updated : null;
    const mayIncludeHotfix = Boolean(updatedAt && updatedAt >= '2026-12-18');

    return {
      id: compId,
      source: 'tftacademy',
      patchId: SYNC_CONFIG.expectedTftAcademyPatch,
      rankScope: 'Biên tập',
      queue: null,
      name: g.title,
      tier,
      tierSource: 'editorial',
      playstyle: translateStyle(g.style),
      dateRange: null,
      mayIncludeHotfix,
      updatedAt,
      isPublic: true,
      stats: null,
      traits: [],
      board: units,
      carries,
      recommendedAugments: recAugs,
      sourceUrl: slug ? `https://tftacademy.com/tierlist/comps/${slug}` : 'https://tftacademy.com/tierlist/comps',
    };
  });
  assertValid(tftaComps.length > 0, 'Expected at least 1 active (isPublic === true) TFTAcademy comp');

  // Attach verified exact 8/8 champion equivalence links from Tactics.Tools -> TFTAcademy
  for (const tt of ttComps) {
    const ttSet = new Set(tt.board.map((u) => u.unitId));
    const exactMatch = tftaComps.find((tf) => {
      const tfChamps = tf.board.map((u) => u.unitId).filter((id) => Boolean(champions[id]));
      return tfChamps.length === ttSet.size && tfChamps.every((id) => ttSet.has(id));
    });
    tt.equivalentCompId = exactMatch ? exactMatch.id : null;
  }

  const boardObjects = {
    TFT19_Demonvision_InfernalIdol: {
      id: 'TFT19_Demonvision_InfernalIdol',
      nameVi: 'Tượng Địa Ngục',
      nameEn: 'Infernal Idol',
      kind: 'Vật thể triệu hồi (Ác Quỷ)',
    },
    TFT19_Maracas: {
      id: 'TFT19_Maracas',
      nameVi: 'Lục Lạc Maracas',
      nameEn: 'Maracas',
      kind: 'Đạo cụ nhạc cụ (Beach Pop)',
    },
    TFT19_Ukelele: {
      id: 'TFT19_Ukelele',
      nameVi: 'Đàn Ukulele',
      nameEn: 'Ukulele',
      kind: 'Đạo cụ nhạc cụ (Beach Pop)',
    },
  };

  console.log('4/5 Fetching & parsing official Riot patch notes...');
  const [riot192ViHtml, riot191ViHtml, riot191EnHtml] = await Promise.all([
    fetchText(URLS.riot192Vi),
    fetchText(URLS.riot191Vi),
    fetchText(URLS.riot191En),
  ]);

  const riot192ViBlades = extractNextData(riot192ViHtml, 'riot192Vi').props.pageProps.page.blades;
  const riot191ViBlades = extractNextData(riot191ViHtml, 'riot191Vi').props.pageProps.page.blades;
  const riot191EnBlades = extractNextData(riot191EnHtml, 'riot191En').props.pageProps.page.blades;

  const balanceChanges = [
    ...parseRiot192Notes(riot192ViBlades, lookups, URLS.riot192Vi),
    ...parseRiot191MidPatches(riot191EnBlades, lookups, URLS.riot191En),
    ...parseRiot191ViLaunch(riot191ViBlades, lookups, URLS.riot191Vi),
  ];

  assertValid(balanceChanges.filter((c) => c.patchId === '19.2b' && c.direction === 'nerf').length >= 2, 'Expected >=2 nerfs in Riot 19.2b');
  assertValid(balanceChanges.filter((c) => c.patchId === '19.2').length >= 50, 'Expected >=50 entries in Riot 19.2');
  assertValid(balanceChanges.filter((c) => c.patchId === '19.1d').length >= 15, 'Expected >=15 entries in Riot 19.1d');

  // Build augment tier list rows for 19.2 (only augments present in TFTAcademy editorial list OR Data Dragon Set 19 / referenced in Riot notes)
  const augmentTiers = [];
  for (const [id, data] of tftaAugMap.entries()) {
    const meta = augments[id];
    if (!meta) continue;
    augmentTiers.push({
      id,
      rarity: data.rarity,
      tiersByStage: data.tiersByStage,
      source: 'tftacademy',
      patchId: '19.2',
      sourceUrl: 'https://tftacademy.com/tierlist/augments',
    });
  }

  // Sort augment tiers: S > A > B > C then Vietnamese name
  const tierRank = { S: 0, A: 1, B: 2, C: 3 };
  augmentTiers.sort((a, b) => {
    const ta = tierRank[a.tiersByStage.All || a.tiersByStage['2-1'] || a.tiersByStage['3-2'] || a.tiersByStage['4-2']] ?? 9;
    const tb = tierRank[b.tiersByStage.All || b.tiersByStage['2-1'] || b.tiersByStage['3-2'] || b.tiersByStage['4-2']] ?? 9;
    if (ta !== tb) return ta - tb;
    return (augments[a.id]?.nameVi || a.id).localeCompare(augments[b.id]?.nameVi || b.id, 'vi');
  });

  // Build item editorial tier map object for 19.2
  const itemEditorialTiers192 = Object.fromEntries(tftaItemTierMap.entries());

  const patches = [
    {
      id: '19.1',
      major: '19.1',
      minor: 'base',
      order: 1,
      label: '19.1 (Bản chính)',
      shortLabel: '19.1',
      date: '2026-12-01',
      note: 'Ra mắt Mùa 19: Nhạc Hội Muôn Màu (94 tướng, cơ chế Mở Khóa). Không có ảnh chụp số liệu độc lập sau các hotfix.',
      sourceUrl: URLS.riot191Vi,
      statsCoverage: { comps: false, items: false, champions: false, augments: false },
      providerNotes: 'Chỉ có ghi chú phát hành chính thức từ Riot.',
    },
    {
      id: '19.1b',
      major: '19.1',
      minor: 'b',
      order: 2,
      label: '19.1b (Hotfix 02/12)',
      shortLabel: '19.1b',
      date: '2026-12-02',
      note: 'Điều chỉnh cân bằng nhanh ngày 02/12 (ghi chú EN của Riot): Collab, Seraphine 3★, Ahri, Kayle, Yone, Sona và sửa lỗi.',
      sourceUrl: URLS.riot191En,
      statsCoverage: { comps: false, items: false, champions: false, augments: false },
      providerNotes: 'Tactics.Tools gộp dữ liệu lịch sử theo nhãn 19.1d; không tách riêng cửa sổ 02/12.',
    },
    {
      id: '19.1c',
      major: '19.1',
      minor: 'c',
      order: 3,
      label: '19.1c (Sửa lỗi 07/12)',
      shortLabel: '19.1c',
      date: '2026-12-07',
      note: 'Đợt sửa lỗi kỹ thuật ngày 07/12 (ghi chú EN của Riot). Không có thay đổi cân bằng tướng.',
      sourceUrl: URLS.riot191En,
      statsCoverage: { comps: false, items: false, champions: false, augments: false },
      providerNotes: 'Chỉ có ghi chú sửa lỗi chính thức; không có số liệu tách riêng.',
    },
    {
      id: '19.1d',
      major: '19.1',
      minor: 'd',
      order: 4,
      label: '19.1d (Cân bằng 08/12)',
      shortLabel: '19.1d',
      date: '2026-12-08',
      note: 'Cập nhật cân bằng giữa phiên bản ngày 08/12 (trước Convergence Fest). Đối chiếu số liệu Tactics.Tools mã bản 16243 (Kim Cương+).',
      sourceUrl: URLS.riot191En,
      statsCoverage: { comps: false, items: true, champions: true, augments: false },
      providerNotes: 'Nhãn 19.1d từ Tactics.Tools (mã 16243, cập nhật cuối 15/12/2026) tương ứng giai đoạn sau bản vá 08/12.',
    },
    {
      id: '19.2',
      major: '19.2',
      minor: 'base',
      order: 5,
      label: '19.2 (Bản chính · gộp 16250)',
      shortLabel: '19.2',
      date: '2026-12-15',
      note: 'Bản cập nhật lớn đầu tiên của Mùa 19. Mã số liệu 16250 của Tactics.Tools gộp dữ liệu ngày 15–18/12 (cập nhật 19/12 00:10 UTC) nên có thể bao gồm trận sau hotfix 19.2b.',
      sourceUrl: URLS.riot192Vi,
      statsCoverage: { comps: true, items: true, champions: true, augments: true },
      mayIncludeHotfix: true,
      providerNotes: 'Đội hình & xu hướng: Tactics.Tools mã 16250 (Kim Cương+, gộp 15–18/12, có thể gồm trận sau hotfix 18/12). Hạng lõi & trang bị biên tập: TFTAcademy 19.2 (cập nhật 18/12).',
    },
    {
      id: '19.2b',
      major: '19.2',
      minor: 'b',
      order: 6,
      label: '19.2b (Hotfix 18/12)',
      shortLabel: '19.2b',
      date: '2026-12-18',
      note: 'Hotfix cuối năm ngày 18/12 từ Riot: giảm sức mạnh Annie & Jax, sửa lỗi Smeech và Locke.',
      sourceUrl: URLS.riot192Vi,
      statsCoverage: { comps: false, items: false, champions: false, augments: false },
      providerNotes: 'Tactics.Tools chưa tách dữ liệu 19.2b khỏi mã 16250 (tính đến 19/12/2026). Không tạo số liệu giả.',
    },
  ];

  const snapshot = {
    meta: {
      capturedAt: new Date().toISOString(),
      setNumber: 19,
      setNameVi: 'Nhạc Hội Muôn Màu',
      setNameEn: 'Prismatic Tour',
      ddragonVersion: ddVersion,
      defaultFromPatch: '19.1d',
      defaultToPatch: '19.2',
      sources: [
        {
          id: 'riot-19-2',
          name: 'Ghi chú Riot — Bản 19.2 & Hotfix 18/12',
          url: URLS.riot192Vi,
          scope: 'Chính thức (VI)',
          updatedAt: '2026-12-18',
        },
        {
          id: 'riot-19-1',
          name: 'Ghi chú Riot — Bản 19.1 & Cập nhật giữa bản (02, 07, 08/12)',
          url: URLS.riot191En,
          scope: 'Chính thức (VI + EN)',
          updatedAt: '2026-12-08',
        },
        {
          id: 'ddragon',
          name: `Riot Data Dragon (${ddVersion})`,
          url: 'https://developer.riotgames.com/docs/tft',
          scope: 'Tên & biểu tượng VI/EN',
          updatedAt: ddVersion,
        },
        {
          id: 'tactics-tools-trends',
          name: 'Tactics.Tools — Xu hướng 19.1d → 19.2',
          url: URLS.ttTrends,
          scope: `Kim Cương+ · Xếp hạng (16243: ${ttStats191d.totalEntries.toLocaleString('en-US')} mẫu, 16250: ${ttStats192.totalEntries.toLocaleString('en-US')} mẫu)`,
          updatedAt: ttStats192.lastUpdated,
        },
        {
          id: 'tactics-tools-comps',
          name: 'Tactics.Tools — Đội hình 19.2',
          url: URLS.ttComps,
          scope: `Kim Cương+ · Xếp hạng (${(compsPP.initialData?.count || 0).toLocaleString('en-US')} trận, ${ttComps.length} cụm chính)`,
          updatedAt: ttStats192.lastUpdated,
        },
        {
          id: 'tftacademy',
          name: 'TFTAcademy — Bảng hạng biên tập 19.2',
          url: 'https://tftacademy.com/tierlist/comps',
          scope: `Biên tập (${tftaComps.length} đội hình công khai đang hoạt động, đã loại ${excludedInactiveTftaCount} mục isPublic=false; ${Object.keys(itemEditorialTiers192).length} trang bị, ${augmentTiers.length} lõi)`,
          updatedAt: tftaAugsUpdated || tftaItemsUpdated,
        },
      ],
      notes: [
        'Không tính chênh lệch (Δ) nếu thiếu dữ liệu một trong hai phiên bản hoặc khác phạm vi xếp hạng.',
        'Mã dữ liệu 16250 của Tactics.Tools (19.2) bao phủ các ngày 15–18/12/2026 (cập nhật 19/12/2026 00:10 UTC), tức giao cắt thời điểm ra mắt hotfix 19.2b (18/12). Do nhà cung cấp không tách riêng, 19.2 được xem là số liệu tổng hợp mã 16250 — không phải mốc trước hotfix sạch.',
        'Tất cả tuyến công khai /team-compositions/* của Tactics.Tools hiện chỉ trả về mã 16250, không có ảnh chụp cụm đội hình 19.1d (16243). Vì vậy tab Đội hình trình bày so sánh chính thức theo thay đổi Riot và Δ cá nhân của tướng nòng cốt từ trends/latest, không tạo Δ giả cho cả đội hình.',
        'Các chỉ số starCount / starPlace trên Tactics.Tools là thống kê khi tướng đạt 3 sao (đã kiểm chứng trên tướng 1–2 vàng reroll và 4–7 vàng).',
        'Riot hạn chế số liệu công khai của Lõi nâng cấp, nên mục Lõi nâng cấp dùng hạng biên tập từ TFTAcademy (19.2) kèm mô tả Data Dragon vi_VN và thay đổi chính thức của Riot.',
        'Hạng đội hình và tướng dựa trên số liệu Tactics.Tools áp dụng ngưỡng công khai: S (< 4.10), A (4.10–4.25), B (4.26–4.40), C (> 4.40). Hạng biên tập TFTAcademy chỉ lấy các đội hình công khai đang hoạt động (isPublic = true) và giữ nguyên nhãn X (Tình huống).',
        'Trong so sánh Hạng TB, Δ âm (màu xanh lá) nghĩa là cải thiện thứ hạng; Δ dương (màu đỏ) nghĩa là giảm hiệu quả.',
      ],
    },
    patches,
    dictionaries: {
      champions,
      items,
      traits,
      augments,
      boardObjects,
    },
    statsByPatch: {
      '19.1d': ttStats191d,
      '19.2': ttStats192,
    },
    comps: {
      tacticsTools: ttComps,
      tftAcademy: tftaComps,
      totalGames192: compsPP.initialData?.count || 0,
    },
    editorialTiers192: {
      items: itemEditorialTiers192,
      augments: augmentTiers,
      itemsUpdatedAt: tftaItemsUpdated,
      augmentsUpdatedAt: tftaAugsUpdated,
    },
    balanceChanges,
  };

  console.log('5/5 Writing src/data/snapshot.json (atomic after validation)...');
  await fs.mkdir(path.dirname(OUT_FILE), { recursive: true });
  const tmpFile = `${OUT_FILE}.tmp`;
  await fs.writeFile(tmpFile, JSON.stringify(snapshot, null, 2), 'utf8');
  await fs.rename(tmpFile, OUT_FILE);

  const tftaTierDist = tftaComps.reduce((acc, c) => {
    acc[c.tier] = (acc[c.tier] || 0) + 1;
    return acc;
  }, {});
  const sizeKb = (Buffer.byteLength(JSON.stringify(snapshot), 'utf8') / 1024).toFixed(1);
  console.log(`Done! Saved ${OUT_FILE} (${sizeKb} KB compact)`);
  console.log({
    ddVersion,
    champions: Object.keys(champions).length,
    items: Object.keys(items).length,
    traits: Object.keys(traits).length,
    augmentsDict: Object.keys(augments).length,
    stats191dUnits: Object.keys(ttStats191d.units).length,
    stats191dItems: Object.keys(ttStats191d.items).length,
    stats192Units: Object.keys(ttStats192.units).length,
    stats192Items: Object.keys(ttStats192.items).length,
    ttComps: ttComps.length,
    tftaComps: tftaComps.length,
    tftaExcludedInactive: excludedInactiveTftaCount,
    tftaUniqueIds: seenTftaIds.size,
    tftaTierDist,
    editorialItems: Object.keys(itemEditorialTiers192).length,
    editorialAugments: augmentTiers.length,
    balanceChanges: balanceChanges.length,
    changesByPatch: balanceChanges.reduce((acc, c) => {
      acc[c.patchId] = (acc[c.patchId] || 0) + 1;
      return acc;
    }, {}),
  });
}

main().catch((err) => {
  console.error('SYNC FAILED:', err);
  process.exit(1);
});
