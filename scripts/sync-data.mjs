import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  applyMetaTftUpdate,
  applyTftFlexUpdate,
  assertValid,
  auditCuratedEnrichments,
  buildMetaTftEntries,
  buildTftFlexEntries,
  classifyItemCategory,
  discoverDdragonVersion,
  enrichMetaTftFromCompsData,
  extractSvelteKitPatch,
  formatMarkdownSummary,
  hasSemanticChange,
  isOlderThanExisting,
  KNOWN_TT_PATCH_CODES,
  parseTftFlexDetailHtml,
  parseTftFlexHtml,
  preserveMetaTftBuildsOnError,
  preserveVerifiedTtLinks,
  stripVolatileCuratedFields,
  stripVolatileSnapshotFields,
  transformTacticsTools,
  transformTftAcademy,
  updateCompsArchive,
  validateAndMergeFlexDetail,
  validateDictionaries,
  validateMetaTftProbe,
  VERIFIED_BOARD_OBJECT_ICONS,
  VERIFIED_SPECIAL_ITEM_ICONS,
} from './lib/refresh-core.mjs';
import { extractMetaTftDom, findChromeBinary } from './lib/metatft-dom.mjs';
import { aggregateChangeDirection } from '../src/lib/classifyChangeLine.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DEFAULT_DATA_DIR = path.join(ROOT, 'src', 'data');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const URLS = {
  ddragonVersions: 'https://ddragon.leagueoflegends.com/api/versions.json',
  riot192Vi: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/teamfight-tactics-patch-19-2/',
  riot191Vi: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/teamfight-tactics-patch-19-1/',
  riot191En: 'https://teamfighttactics.leagueoflegends.com/en-gb/news/game-updates/teamfight-tactics-patch-19-1/',
  riot193ViProbe: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/teamfight-tactics-patch-19-3/',
  ttTrends: 'https://tactics.tools/trends/latest',
  ttComps: 'https://tactics.tools/team-compositions',
  tftaComps: 'https://tftacademy.com/api/tierlist/comps?set=19',
  tftaCompsMeta: 'https://tftacademy.com/tierlist/comps/__data.json',
  tftaItems: 'https://tftacademy.com/api/tierlist/items?set=19',
  tftaItemsMeta: 'https://tftacademy.com/tierlist/items/__data.json',
  tftaAugments: 'https://tftacademy.com/api/tierlist/augments?set=19',
  tftaAugmentsMeta: 'https://tftacademy.com/tierlist/augments/__data.json',
  tftFlexMeta: 'https://tftflex.com/en/meta',
  metaTftCompsData: 'https://api-hc.metatft.com/tft-comps-api/comps_data',
  metaTftCompsStatsBase: 'https://api-hc.metatft.com/tft-comps-api/comps_stats',
};

function parseArgs(argv) {
  const args = { dryRun: false, outDir: DEFAULT_DATA_DIR, summaryFile: null, statusFile: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') args.dryRun = true;
    else if (a === '--out-dir' && argv[i + 1]) args.outDir = path.resolve(argv[++i]);
    else if (a === '--summary-file' && argv[i + 1]) args.summaryFile = path.resolve(argv[++i]);
    else if (a === '--status-file' && argv[i + 1]) args.statusFile = path.resolve(argv[++i]);
  }
  return args;
}

async function fetchText(url, timeoutMs = 20000) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);
  return res.text();
}

async function fetchJson(url, timeoutMs = 20000) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);
  return res.json();
}

async function atomicWriteJson(filePath, data) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tmpFile = `${filePath}.tmp`;
  await fs.writeFile(tmpFile, JSON.stringify(data, null, 2) + '\n', 'utf8');
  await fs.rename(tmpFile, filePath);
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
      .replace(/%i:[A-Za-z0-9_]+%/g, ''),
  );
}

function parseUlTree(html) {
  const tokens = String(html || '').match(/<\/?(?:ul|li)(?:\s[^>]*)?>|[^<]+|<(?!(?:\/?(?:ul|li)(?:\s|>)))/gis) || [];
  const root = { text: '', children: [] };
  const stack = [{ type: 'ul', node: root }];

  for (const tok of tokens) {
    const lower = tok.toLowerCase();
    if (lower.startsWith('<ul')) {
      const parentLi = stack[stack.length - 1];
      if (parentLi && parentLi.type === 'li') stack.push({ type: 'ul', node: parentLi.node });
      else stack.push({ type: 'ul', node: root });
    } else if (lower.startsWith('</ul')) {
      if (stack.length > 1 && stack[stack.length - 1].type === 'ul') stack.pop();
    } else if (lower.startsWith('<li')) {
      while (stack.length > 1 && stack[stack.length - 1].type === 'li') stack.pop();
      const ul = stack[stack.length - 1];
      const item = { text: '', children: [] };
      ul.node.children.push(item);
      stack.push({ type: 'li', node: item });
    } else if (lower.startsWith('</li')) {
      if (stack.length > 1 && stack[stack.length - 1].type === 'li') stack.pop();
    } else {
      const top = stack[stack.length - 1];
      if (top && top.type === 'li') top.node.text += tok;
    }
  }

  function finalize(nodes) {
    return nodes
      .map((n) => ({ text: stripTags(n.text), children: finalize(n.children) }))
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
  for (const ch of node.children) out.push(...flattenChildren(ch, nextPrefix));
  return out;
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

function normAugmentKey(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[’'`]/g, '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s*\+\s*/g, '+ ')
    .replace(/[^a-z0-9+]+/g, ' ')
    .replace(/\s*\+/g, '+')
    .trim();
}

function buildLookup(dict, keyFn = normKey) {
  const byName = new Map();
  for (const [id, entry] of Object.entries(dict)) {
    const kVi = keyFn(entry.nameVi);
    const kEn = keyFn(entry.nameEn);
    if (kVi && !byName.has(kVi)) byName.set(kVi, id);
    if (kEn && !byName.has(kEn)) byName.set(kEn, id);
  }
  return byName;
}

function matchTargetId(name, category, lookups) {
  const raw = String(name || '').trim();
  if (category === 'augment') {
    const ka = normAugmentKey(raw);
    if (!ka) return null;
    if (lookups.augments.has(ka)) return lookups.augments.get(ka);
    // Preserve explicit '+' variants: NEVER fall back from a missing '+' augment into a base augment
    if (ka.includes('+')) return null;
    const cleanedAug = normAugmentKey(raw.replace(/:/g, ' '));
    return lookups.augments.has(cleanedAug) ? lookups.augments.get(cleanedAug) : null;
  }
  const k = normKey(raw);
  if (!k) return null;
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
          : null;
  if (primary && primary.has(k)) return primary.get(k);
  const cleaned = normKey(raw.replace(/\+/g, '').replace(/:/g, ' '));
  if (primary && primary.has(cleaned)) return primary.get(cleaned);
  return null;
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
      direction: aggregateChangeDirection(cleanLines, forceDir || 'adjust'),
      lines: cleanLines,
      sourceUrl,
    });
  };

  for (const blade of blades) {
    if (blade.type !== 'characterChanges') continue;
    const bladeTitle = decodeHtml(blade.title || '');
    if (/CẬP NHẬT GIỮA PHIÊN BẢN/i.test(bladeTitle)) {
      for (const ch of (blade.characters || []).flatMap((c) => c.changes || [])) {
        for (const node of parseUlTree(ch.description?.body || '')) {
          const t = node.text;
          if (/Lá Chắn của Annie|Annie.*→/i.test(t)) pushChange('19.2b', 'champion', 'Annie', [t], 'nerf');
          else if (/Jax.*→/i.test(t)) pushChange('19.2b', 'champion', 'Jax', [t], 'nerf');
          else if (/Smeech/i.test(t)) pushChange('19.2b', 'champion', 'Smeech', [t], 'bugfix');
          else if (/Locke/i.test(t)) pushChange('19.2b', 'champion', 'Locke', [t], 'bugfix');
          else if (/Cặp Đôi Hoàn Hảo/i.test(t)) pushChange('19.2b', 'system', 'Cặp Đôi Hoàn Hảo', [t], 'bugfix');
          else if (t.includes('→')) pushChange('19.2b', 'system', 'Cập nhật cân bằng 18/12', [t]);
          else pushChange('19.2b', 'system', 'Sửa lỗi 19.2b', [t], 'bugfix');
        }
      }
      continue;
    }
    if (/THAY ĐỔI LỚN/i.test(bladeTitle)) {
      for (const ch of (blade.characters || []).flatMap((c) => c.changes || [])) {
        const subTitle = decodeHtml(ch.title || '');
        const category = /TỘC\/HỆ/i.test(subTitle) ? 'trait' : /TƯỚNG/i.test(subTitle) ? 'champion' : null;
        if (!category) continue;
        for (const node of parseUlTree(ch.description?.body || '')) {
          const lines = node.children.length > 0 ? node.children.flatMap((c) => flattenChildren(c)) : [];
          if (lines.length > 0) pushChange('19.2', category, node.text, lines);
          else if (node.text.includes(':')) {
            const [name, ...rest] = node.text.split(':');
            pushChange('19.2', category, name, [rest.join(':').trim()]);
          }
        }
      }
      continue;
    }
    if (/^NÂNG CẤP$/i.test(bladeTitle)) {
      for (const ch of (blade.characters || []).flatMap((c) => c.changes || [])) {
        for (const group of parseUlTree(ch.description?.body || '')) {
          const groupName = group.text;
          const isNewGroup = /Nâng Cấp Mới/i.test(groupName);
          if (group.children.length === 0) {
            pushChange('19.2', 'augment', 'Nâng Cấp', [group.text], isNewGroup ? 'new' : null);
            continue;
          }
          for (const item of group.children) {
            if (item.children.length === 0) {
              // Suppress bare duplicate subheading where Riot HTML repeats the augment's own name (e.g. Nhân Bản)
              if (normKey(item.text) && normKey(item.text) === normKey(groupName)) continue;
              pushChange('19.2', 'augment', groupName, [item.text], isNewGroup ? 'new' : null);
            } else {
              pushChange('19.2', 'augment', item.text, item.children.flatMap((c) => flattenChildren(c)), isNewGroup ? 'new' : null);
            }
          }
        }
      }
      continue;
    }
    if (/^TRANG BỊ$/i.test(bladeTitle) || /^TẠO TÁC$/i.test(bladeTitle)) {
      for (const ch of (blade.characters || []).flatMap((c) => c.changes || [])) {
        for (const node of parseUlTree(ch.description?.body || '')) {
          const lines = node.children.length > 0 ? node.children.flatMap((c) => flattenChildren(c)) : [];
          if (lines.length > 0) pushChange('19.2', 'item', node.text, lines);
        }
      }
      continue;
    }
    if (/THAY ĐỔI VỀ HỆ THỐNG/i.test(bladeTitle)) {
      for (const ch of (blade.characters || []).flatMap((c) => c.changes || [])) {
        const tree = parseUlTree(ch.description?.body || '');
        const lines = tree.flatMap((n) => (n.children.length > 0 ? n.children.flatMap((c) => flattenChildren(c)) : [n.text]));
        if (lines.length > 0) pushChange('19.2', 'system', ch.title || 'Hệ thống', lines.slice(0, 12));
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
    changes.push({
      id: `19.1-${category}-${++idx}`,
      patchId: '19.1',
      category,
      targetId: matchTargetId(cleanName, category, lookups),
      targetName: cleanName,
      direction: forceDir || aggregateChangeDirection(cleanLines, 'adjust'),
      lines: cleanLines,
      sourceUrl,
    });
  };
  for (const blade of blades) {
    if (blade.type !== 'characterChanges' || !/THAY ĐỔI LỚN/i.test(decodeHtml(blade.title || ''))) continue;
    for (const ch of (blade.characters || []).flatMap((c) => c.changes || [])) {
      const subTitle = decodeHtml(ch.title || '');
      let category = 'system';
      if (/TỘC\/HỆ/i.test(subTitle)) category = 'trait';
      else if (/TRANG BỊ|TẠO TÁC|ÁNH SÁNG/i.test(subTitle)) category = 'item';
      else if (/NÂNG CẤP/i.test(subTitle)) category = 'augment';
      for (const node of parseUlTree(ch.description?.body || '')) {
        if (node.children.length > 0) push(category, node.text, node.children.flatMap((c) => flattenChildren(c)).slice(0, 10));
        else if (node.text.length > 0 && node.text.length < 220 && /^VÒNG KỲ NGỘ|^HỆ THỐNG/i.test(subTitle)) {
          push('system', subTitle.replace(/\s+/g, ' '), [node.text], 'new');
        }
      }
    }
  }
  const byCat = new Map();
  return changes.filter((c) => {
    const count = byCat.get(c.category) || 0;
    if (count < 16) {
      byCat.set(c.category, count + 1);
      return true;
    }
    return false;
  });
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
      direction: forceDir || aggregateChangeDirection(cleanLines, 'adjust'),
      lines: cleanLines,
      sourceUrl,
    });
  };
  const midBlade = blades.find((b) => b.type === 'characterChanges' && /MID-PATCH/i.test(b.title || ''));
  if (!midBlade) return changes;
  for (const ch of (midBlade.characters || []).flatMap((c) => c.changes || [])) {
    const title = decodeHtml(ch.title || '').toUpperCase();
    const body = ch.description?.body || '';
    if (title.includes('DECEMBER 2')) {
      const sections = body.split(/<(?:h[2-4]|p)[^>]*>\s*(?:<meta[^>]*>)?\s*(?:<strong[^>]*>)?\s*(BALANCE CHANGES|BUG FIXES|KNOWN ISSUES)\s*(?:<\/strong>)?\s*(?:&nbsp;)?\s*<\/(?:h[2-4]|p)>/i);
      const secMap = new Map();
      for (let i = 1; i < sections.length; i += 2) secMap.set(sections[i].trim().toUpperCase(), sections[i + 1] || '');
      const grouped = new Map();
      for (const node of parseUlTree(secMap.get('BALANCE CHANGES') || '')) {
        const t = node.text;
        let cat = 'champion';
        let target = t.split(/[:\s]/)[0];
        if (/^Collab/i.test(t)) { cat = 'trait'; target = 'Collab'; }
        else if (/^Seraphine/i.test(t)) target = 'Seraphine';
        else if (/^Ahri/i.test(t)) target = 'Ahri';
        else if (/^Kayle/i.test(t)) target = 'Kayle';
        else if (/^Yone/i.test(t)) target = 'Yone';
        else if (/^Sona/i.test(t)) target = 'Sona';
        else { cat = 'system'; target = 'Hotfix 02/12'; }
        const key = `${cat}::${target}`;
        if (!grouped.has(key)) grouped.set(key, { cat, target, lines: [] });
        grouped.get(key).lines.push(t);
      }
      for (const g of grouped.values()) push('19.1b', g.cat, g.target, g.lines);
      const bugLines = parseUlTree(secMap.get('BUG FIXES') || '').map((n) => n.text).filter(Boolean);
      if (bugLines.length > 0) push('19.1b', 'system', 'Sửa lỗi (02/12)', bugLines, 'bugfix');
    } else if (title.includes('DECEMBER 7')) {
      const bugLines = parseUlTree(body).map((n) => n.text).filter(Boolean);
      if (bugLines.length > 0) push('19.1c', 'system', 'Sửa lỗi & ổn định (07/12)', bugLines, 'bugfix');
    } else if (title.includes('DECEMBER 8')) {
      const normalized = body.replace(
        /<(?:h[2-4]|p)[^>]*>\s*(?:<[^>]+>\s*)*(TRAITS|2-COST UNITS|3-COST UNITS|4-COST UNITS|5-COST\s*\+?\s*UNITS|AUGMENTS|ITEMS|BUG FIXES)\s*(?:<\/[^>]+>\s*)*<\/(?:h[2-4]|p)>/gi,
        '\n<<<SECTION:$1>>>\n',
      );
      const parts = normalized.split(/<<<SECTION:([^>]+)>>>/i);
      for (let i = 1; i < parts.length; i += 2) {
        const sec = parts[i].trim().toUpperCase();
        const tree = parseUlTree(parts[i + 1] || '');
        if (sec === 'BUG FIXES') {
          const bugLines = tree.flatMap((n) => (n.children.length > 0 ? n.children.flatMap((c) => flattenChildren(c)) : [n.text]));
          if (bugLines.length > 0) push('19.1d', 'system', 'Sửa lỗi (08/12)', bugLines.slice(0, 12), 'bugfix');
          continue;
        }
        const cat = sec === 'TRAITS' ? 'trait' : sec === 'AUGMENTS' ? 'augment' : sec === 'ITEMS' ? 'item' : 'champion';
        for (const node of tree) {
          if (node.children.length > 0) push('19.1d', cat, node.text, node.children.flatMap((c) => flattenChildren(c)));
          else if (node.text.includes(':')) {
            const [name, ...rest] = node.text.split(':');
            push('19.1d', cat, name, [rest.join(':').trim()]);
          }
        }
      }
    }
  }
  return changes;
}

function buildLookups(dicts) {
  return {
    champions: buildLookup(dicts.champions),
    traits: buildLookup(dicts.traits),
    items: buildLookup(dicts.items),
    augments: buildLookup(dicts.augments, normAugmentKey),
    championsById: new Map(Object.entries(dicts.champions)),
    traitsById: new Map(Object.entries(dicts.traits)),
    itemsById: new Map(Object.entries(dicts.items)),
    augmentsById: new Map(Object.entries(dicts.augments)),
  };
}

function updateSourceEntry(sources, id, patch) {
  const idx = sources.findIndex((s) => s.id === id);
  if (idx >= 0) sources[idx] = { ...sources[idx], ...patch };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const snapshotPath = path.join(DEFAULT_DATA_DIR, 'snapshot.json');
  const curatedPath = path.join(DEFAULT_DATA_DIR, 'curatedSources.json');
  const outSnapshotPath = path.join(args.outDir, 'snapshot.json');
  const outCuratedPath = path.join(args.outDir, 'curatedSources.json');
  const outStatusPath = path.join(args.outDir, 'refreshStatus.json');

  const prevSnapshot = JSON.parse(await fs.readFile(snapshotPath, 'utf8'));
  const prevCurated = JSON.parse(await fs.readFile(curatedPath, 'utf8'));
  const nextSnapshot = structuredClone(prevSnapshot);
  let nextCurated = structuredClone(prevCurated);

  const runAt = new Date().toISOString();
  const sourceReports = [];
  const discoveryNotes = [];
  const authoritativeSources = new Set();
  let anyAutomatedSucceeded = false;

  // 1. Data Dragon (independent)
  let ddVersion = nextSnapshot.meta.ddragonVersion;
  let itemCatMapFromTfta = null;
  try {
    const versions = await fetchJson(URLS.ddragonVersions);
    ddVersion = discoverDdragonVersion(versions, nextSnapshot.meta.ddragonVersion);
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
    const ddImg = (group, file) =>
      file ? `https://ddragon.leagueoflegends.com/cdn/${ddVersion}/img/${group}/${encodeURIComponent(file)}` : null;

    const champions = {};
    for (const [id, c] of Object.entries(champVi.data || {})) {
      const en = champEn.data?.[id];
      champions[id] = {
        id,
        nameVi: c.name,
        nameEn: en?.name || c.name,
        cost: c.tier ?? 1,
        iconUrl: ddImg('tft-champion', c.image?.icon || c.image?.full),
        splashUrl: ddImg('tft-champion', c.image?.full),
      };
    }
    const items = {};
    for (const [id, it] of Object.entries(itemVi.data || {})) {
      const en = itemEn.data?.[id];
      const prevCat = prevSnapshot.dictionaries.items[id]?.category;
      items[id] = {
        id,
        nameVi: it.name,
        nameEn: en?.name || it.name,
        category: prevCat || classifyItemCategory(id, null),
        iconUrl: ddImg('tft-item', it.image?.full),
      };
    }
    const FALLBACK_ITEM_LABELS = {
      DA_Manager19_Emblem: {
        nameVi: 'Ấn Manager (Manager Emblem)',
        nameEn: 'Manager Emblem',
        category: 'emblem',
        iconUrl: VERIFIED_SPECIAL_ITEM_ICONS.DA_Manager19_Emblem,
      },
      DA_GlitterBomb19_Emblem: {
        nameVi: 'Ấn Glitter Bomb (Glitter Bomb Emblem)',
        nameEn: 'Glitter Bomb Emblem',
        category: 'emblem',
        iconUrl: VERIFIED_SPECIAL_ITEM_ICONS.DA_GlitterBomb19_Emblem,
      },
    };
    for (const [id, meta] of Object.entries(FALLBACK_ITEM_LABELS)) {
      if (!items[id]) items[id] = { id, ...meta };
      else if (!items[id].iconUrl && meta.iconUrl) items[id].iconUrl = meta.iconUrl;
    }
    // Attach verified source assets to Set 19 board objects (summoned objects / instruments)
    const boardObjects = structuredClone(prevSnapshot.dictionaries.boardObjects || {});
    for (const [id, iconUrl] of Object.entries(VERIFIED_BOARD_OBJECT_ICONS)) {
      if (boardObjects[id]) boardObjects[id].iconUrl = iconUrl;
      if (id === 'TFT19_Demonvision_InfernalIdol' && boardObjects[id]) {
        boardObjects[id].kind = 'Vật thể triệu hồi (Rock)';
      }
    }
    const traits = {};
    for (const [id, tr] of Object.entries(traitVi.data || {})) {
      const en = traitEn.data?.[id];
      traits[id] = { id, nameVi: tr.name, nameEn: en?.name || tr.name, iconUrl: ddImg('tft-trait', tr.image?.full) };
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
    const counts = validateDictionaries({ champions, items, traits, augments });
    nextSnapshot.meta.ddragonVersion = ddVersion;
    nextSnapshot.dictionaries = {
      ...nextSnapshot.dictionaries,
      champions,
      items,
      traits,
      augments,
      boardObjects,
    };
    updateSourceEntry(nextSnapshot.meta.sources, 'ddragon', {
      name: `Riot Data Dragon (${ddVersion})`,
      updatedAt: ddVersion,
    });
    anyAutomatedSucceeded = true;
    sourceReports.push({ name: 'Data Dragon', status: 'ok', detail: `${ddVersion} (${counts.set19Champions} Set 19 champs, ${counts.items} items, ${counts.augments} augments)` });
  } catch (err) {
    sourceReports.push({ name: 'Data Dragon', status: err.code || 'failed', detail: `Preserved last-known-good (${err.message})` });
  }

  // 2. TFTAcademy (independent, supports Set 19 patch rollover e.g. 19.2 -> 19.2b)
  try {
    const [compsRaw, compsMeta, itemsRaw, itemsMeta, augsRaw, augsMeta] = await Promise.all([
      fetchJson(URLS.tftaComps),
      fetchJson(URLS.tftaCompsMeta),
      fetchJson(URLS.tftaItems),
      fetchJson(URLS.tftaItemsMeta),
      fetchJson(URLS.tftaAugments),
      fetchJson(URLS.tftaAugmentsMeta),
    ]);
    const tfta = transformTftAcademy({
      compsRaw,
      compsPatch: extractSvelteKitPatch(compsMeta),
      itemsRaw,
      itemsPatch: extractSvelteKitPatch(itemsMeta),
      augsRaw,
      augsPatch: extractSvelteKitPatch(augsMeta),
      expectedSet: 19,
      augmentsDict: nextSnapshot.dictionaries.augments,
    });
    itemCatMapFromTfta = tfta.itemCategories;
    for (const [id, cat] of tfta.itemCategories.entries()) {
      if (nextSnapshot.dictionaries.items[id]) nextSnapshot.dictionaries.items[id].category = cat;
    }
    nextSnapshot.comps.tftAcademy = tfta.comps;
    authoritativeSources.add('tftacademy');
    nextSnapshot.editorialTiers192 = {
      items: tfta.items,
      augments: tfta.augments,
      itemsUpdatedAt: tfta.itemsUpdatedAt,
      augmentsUpdatedAt: tfta.augmentsUpdatedAt,
      compsPatch: tfta.compsPatch,
      itemsPatch: tfta.itemsPatch,
      augmentsPatch: tfta.augsPatch,
    };
    if (nextCurated.meta?.tftAcademy) {
      nextCurated.meta.tftAcademy.patch = tfta.compsPatch;
    }
    updateSourceEntry(nextSnapshot.meta.sources, 'tftacademy', {
      name: `TFTAcademy — Bảng hạng biên tập ${tfta.compsPatch}`,
      scope: `Biên tập (${tfta.comps.length} đội hình công khai đang hoạt động, đã loại ${tfta.excludedInactiveCount} mục isPublic=false; ${Object.keys(tfta.items).length} trang bị, ${tfta.augments.length} lõi)`,
      updatedAt: tfta.augmentsUpdatedAt || tfta.itemsUpdatedAt,
    });
    if (tfta.compsPatch !== prevSnapshot.comps.tftAcademy[0]?.patchId) {
      discoveryNotes.push(`TFTAcademy rolled patch: ${prevSnapshot.comps.tftAcademy[0]?.patchId} -> ${tfta.compsPatch}`);
    }
    anyAutomatedSucceeded = true;
    sourceReports.push({
      name: 'TFTAcademy',
      status: 'ok',
      detail: `patch=${tfta.compsPatch}, ${tfta.comps.length} active comps (excluded ${tfta.excludedInactiveCount}), ${Object.keys(tfta.items).length} items, ${tfta.augments.length} augments`,
    });
  } catch (err) {
    sourceReports.push({ name: 'TFTAcademy', status: err.code || 'failed', detail: `Preserved last-known-good (${err.message})` });
  }

  // Re-apply item categories if DD ran after fallback
  if (itemCatMapFromTfta) {
    for (const [id, cat] of itemCatMapFromTfta.entries()) {
      if (nextSnapshot.dictionaries.items[id]) nextSnapshot.dictionaries.items[id].category = cat;
    }
  }

  // 3. Tactics.Tools (independent, fails closed on unknown patch codes, preserves historical statsByPatch)
  try {
    const [ttTrendsHtml, ttCompsHtml] = await Promise.all([
      fetchText(URLS.ttTrends),
      fetchText(URLS.ttComps),
    ]);
    const trendsPP = extractNextData(ttTrendsHtml, 'ttTrends').props.pageProps;
    const compsPP = extractNextData(ttCompsHtml, 'ttComps').props.pageProps;
    const tt = transformTacticsTools({
      trendsPP,
      compsPP,
      trendsUrl: URLS.ttTrends,
      compsUrl: URLS.ttComps,
      championsDict: nextSnapshot.dictionaries.champions,
      traitsDict: nextSnapshot.dictionaries.traits,
      knownPatchCodes: KNOWN_TT_PATCH_CODES,
    });
    const prevCurrBucket = prevSnapshot.statsByPatch[tt.currLabel];
    if (isOlderThanExisting(tt.currBucket.lastUpdated, prevCurrBucket?.lastUpdated)) {
      sourceReports.push({
        name: 'Tactics.Tools',
        status: 'needs_review',
        detail: `Ignored older upstream ${tt.currLabel} row (${tt.currBucket.lastUpdated} < saved ${prevCurrBucket.lastUpdated}); preserved last-known-good.`,
      });
    } else {
      const nextStatsByPatch = { ...nextSnapshot.statsByPatch };
      const prevPrevBucket = prevSnapshot.statsByPatch[tt.prevLabel];
      if (!isOlderThanExisting(tt.prevBucket.lastUpdated, prevPrevBucket?.lastUpdated)) {
        nextStatsByPatch[tt.prevLabel] = tt.prevBucket;
      }
      nextStatsByPatch[tt.currLabel] = tt.currBucket;
      nextSnapshot.statsByPatch = nextStatsByPatch;
      nextSnapshot.comps.tacticsTools = tt.comps;
      authoritativeSources.add('tactics_tools');
      nextSnapshot.comps.totalGames192 = tt.totalGames;
      const ttPatch = nextSnapshot.patches.find((patch) => patch.id === tt.currLabel);
      if (ttPatch && tt.currLabel === '19.2b') {
        ttPatch.statsCoverage = { comps: true, items: true, champions: true, augments: false };
        ttPatch.providerNotes = `Tactics.Tools có số liệu riêng cho ${tt.currLabel} (mã ${tt.currBucket.providerPatchCode}, Xếp Hạng Kim Cương+).`;
      }
      updateSourceEntry(nextSnapshot.meta.sources, 'tactics-tools-trends', {
        scope: `Kim Cương+ · Xếp hạng (${trendsPP.prevPatch}: ${tt.prevBucket.totalEntries.toLocaleString('en-US')} mẫu, ${trendsPP.currPatch}: ${tt.currBucket.totalEntries.toLocaleString('en-US')} mẫu)`,
        updatedAt: tt.currBucket.lastUpdated,
      });
      updateSourceEntry(nextSnapshot.meta.sources, 'tactics-tools-comps', {
        scope: `Kim Cương+ · Xếp hạng (${tt.totalGames.toLocaleString('en-US')} trận, ${tt.comps.length} cụm chính)`,
        updatedAt: tt.currBucket.lastUpdated,
      });
      anyAutomatedSucceeded = true;
      sourceReports.push({
        name: 'Tactics.Tools',
        status: 'ok',
        detail: `${tt.prevLabel}(${trendsPP.prevPatch}) -> ${tt.currLabel}(${trendsPP.currPatch}), ${tt.totalGames.toLocaleString('en-US')} games, ${tt.comps.length} comps, updated ${tt.currBucket.lastUpdated}`,
      });
    }
  } catch (err) {
    sourceReports.push({ name: 'Tactics.Tools', status: err.code || 'failed', detail: `Preserved last-known-good (${err.message})` });
  }

  // Preserve ONLY previously verified TT -> active non-X TFTAcademy links (no blind new auto-merges)
  const linkCheck = preserveVerifiedTtLinks(
    nextSnapshot.comps.tacticsTools,
    prevSnapshot.comps.tacticsTools,
    nextSnapshot.comps.tftAcademy,
    nextSnapshot.dictionaries.champions,
  );
  nextSnapshot.comps.tacticsTools = linkCheck.comps;
  for (const d of linkCheck.detached) {
    discoveryNotes.push(`Detached TT link ${d.ttId} -> ${d.prevEquivalentCompId} (${d.reason}).`);
  }
  for (const cand of linkCheck.newCandidates) {
    discoveryNotes.push(`Unverified TT -> Academy candidate (not auto-merged): ${cand.ttId} ~= ${cand.candidateAcademyId}.`);
  }

  // 4. Riot Official Patch Notes (independent + read-only probe for patch 19.3)
  try {
    const lookups = buildLookups(nextSnapshot.dictionaries);
    const [riot192ViHtml, riot191ViHtml, riot191EnHtml] = await Promise.all([
      fetchText(URLS.riot192Vi),
      fetchText(URLS.riot191Vi),
      fetchText(URLS.riot191En),
    ]);
    const balanceChanges = [
      ...parseRiot192Notes(extractNextData(riot192ViHtml, 'riot192Vi').props.pageProps.page.blades, lookups, URLS.riot192Vi),
      ...parseRiot191MidPatches(extractNextData(riot191EnHtml, 'riot191En').props.pageProps.page.blades, lookups, URLS.riot191En),
      ...parseRiot191ViLaunch(extractNextData(riot191ViHtml, 'riot191Vi').props.pageProps.page.blades, lookups, URLS.riot191Vi),
    ];
    assertValid(balanceChanges.filter((c) => c.patchId === '19.2b' && c.direction === 'nerf').length >= 2, 'Expected >=2 nerfs in Riot 19.2b');
    assertValid(balanceChanges.filter((c) => c.patchId === '19.2').length >= 50, 'Expected >=50 entries in Riot 19.2');
    assertValid(balanceChanges.filter((c) => c.patchId === '19.1d').length >= 15, 'Expected >=15 entries in Riot 19.1d');
    nextSnapshot.balanceChanges = balanceChanges;
    anyAutomatedSucceeded = true;
    sourceReports.push({ name: 'Riot Patch Notes', status: 'ok', detail: `${balanceChanges.length} entries (19.1–19.2b)` });

    try {
      const probeRes = await fetch(URLS.riot193ViProbe, { method: 'HEAD', headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) });
      if (probeRes.ok) discoveryNotes.push('Detected live Riot patch 19.3 page — add parser & patch metadata intentionally.');
    } catch {
      // Optional discovery probe only
    }
  } catch (err) {
    sourceReports.push({ name: 'Riot Patch Notes', status: err.code || 'failed', detail: `Preserved last-known-good (${err.message})` });
  }

  // 5. TFT Flex (discover ALL live SSR rows into snapshot.comps.tftFlex + update verified curated slugs on same patch)
  try {
    const flexHtml = await fetchText(URLS.tftFlexMeta);
    const parsedFlex = parseTftFlexHtml(flexHtml);
    const liveFlexEntries = buildTftFlexEntries(parsedFlex, nextSnapshot.dictionaries.champions);
    assertValid(
      liveFlexEntries.length >= 20 && liveFlexEntries.length === parsedFlex.totalSlugs,
      `TFT Flex partial/truncated output rejected (${liveFlexEntries.length} built vs ${parsedFlex.totalSlugs} HTML slugs)`,
      'needs_review',
    );
    const prevFlexUpdated = prevSnapshot.comps.tftFlex?.[0]?.updatedAt ?? null;
    if (isOlderThanExisting(parsedFlex.latestUpdatedAt, prevFlexUpdated)) {
      sourceReports.push({
        name: 'TFT Flex',
        status: 'needs_review',
        detail: `Ignored older upstream TFT Flex payload (${parsedFlex.latestUpdatedAt} < saved ${prevFlexUpdated}); preserved last-known-good.`,
      });
    } else {
      // Enrich TFT Flex rows from FREE public Comp overview pages (bounded concurrency=4, cached on unchanged updatedAt)
      const prevFlexById = new Map((prevSnapshot.comps.tftFlex || []).map((f) => [f.id, f]));
      let enrichedCount = 0;
      let fetchedDetails = 0;
      const CONCURRENCY = 4;
      const enrichedFlex = [...liveFlexEntries];
      for (let i = 0; i < enrichedFlex.length; i += CONCURRENCY) {
        const batch = enrichedFlex.slice(i, i + CONCURRENCY);
        await Promise.all(
          batch.map(async (entry, offset) => {
            const idx = i + offset;
            const prev = prevFlexById.get(entry.id);
            const ssrCarryId = entry.carries?.[0]?.unitId ?? null;
            const forceFetch = process.env.REFRESH_FLEX_DETAILS === '1';
            const ssrUnitIds = [...new Set((entry.board || []).map((u) => u.unitId).filter(Boolean))];
            const prevUnitIds = new Set((prev?.board || []).map((u) => u.unitId));
            const cacheCarryOk = !ssrCarryId || (prev?.carries?.[0]?.unitId === ssrCarryId && prevUnitIds.has(ssrCarryId));
            const cacheOverlapOk = ssrUnitIds.length === 0 || ssrUnitIds.filter((uid) => prevUnitIds.has(uid)).length >= Math.ceil(ssrUnitIds.length * 0.6);
            if (!forceFetch && prev && prev.board.length >= 5 && prev.updatedAt === entry.updatedAt && prev.patchId === entry.patchId && cacheCarryOk && cacheOverlapOk) {
              const merged = validateAndMergeFlexDetail({
                entry,
                parsedDet: {
                  rawTitle: prev.name,
                  patchId: prev.patchId,
                  finalUrl: prev.sourceUrl,
                  traits: prev.traits,
                  board: prev.board,
                  variants: prev.variants ?? [],
                },
                prev,
                ssrCarryId,
                rawOk: true,
              });
              enrichedFlex[idx] = merged.entry;
              if (merged.enriched) enrichedCount++;
              return;
            }
            try {
              const res = await fetch(entry.sourceUrl, {
                headers: { 'User-Agent': UA },
                redirect: 'follow',
                signal: AbortSignal.timeout(12000),
              });
              if (!res.ok) {
                const fallback = validateAndMergeFlexDetail({ entry, parsedDet: null, prev, ssrCarryId, rawOk: false });
                enrichedFlex[idx] = fallback.entry;
                if (fallback.enriched) enrichedCount++;
                discoveryNotes.push(`TFT Flex detail HTTP ${res.status} on ${entry.slug}: ${fallback.preserved ? 'preserved last same-patch board' : 'kept SSR summary'}.`);
                return;
              }
              fetchedDetails++;
              const detailHtml = await res.text();
              const parsedDet = parseTftFlexDetailHtml(
                detailHtml,
                res.url || entry.sourceUrl,
                nextSnapshot.dictionaries.champions,
                nextSnapshot.dictionaries.items,
                nextSnapshot.dictionaries.traits,
              );
              const merged = validateAndMergeFlexDetail({ entry, parsedDet, prev, ssrCarryId, rawOk: true });
              enrichedFlex[idx] = merged.entry;
              if (merged.enriched) enrichedCount++;
              if (merged.reason && (merged.preserved || merged.degraded)) {
                discoveryNotes.push(`TFT Flex detail ${entry.slug}: ${merged.reason}.`);
              }
            } catch (detErr) {
              const fallback = validateAndMergeFlexDetail({ entry, parsedDet: null, prev, ssrCarryId, rawOk: false });
              enrichedFlex[idx] = fallback.entry;
              if (fallback.enriched) enrichedCount++;
              discoveryNotes.push(`TFT Flex detail error on ${entry.slug} (${detErr.message}): ${fallback.preserved ? 'preserved last same-patch board' : 'kept SSR summary'}.`);
            }
          }),
        );
      }
      nextSnapshot.comps.tftFlex = enrichedFlex;
      authoritativeSources.add('tftflex');
      anyAutomatedSucceeded = true;
      const applied = applyTftFlexUpdate(nextCurated, parsedFlex);
      nextCurated = applied.curated;
      if (applied.needsReview) {
        for (const reason of applied.reviewReasons) discoveryNotes.push(reason);
      }
      const changeSummary =
        applied.changes.length > 0
          ? `; curated changed: ${applied.changes.map((c) => `${c.slug} ${c.fromTier}->${c.toTier}`).join(', ')}`
          : '; curated tiers unchanged';
      sourceReports.push({
        name: 'TFT Flex',
        status: applied.needsReview ? 'needs_review' : 'ok',
        detail: `patch=${parsedFlex.patchId}, ${enrichedFlex.length} live rows (${enrichedCount} full public boards, ${fetchedDetails} fetched), ${applied.updatedCount} curated fingerprint-verified${changeSummary}`,
      });
    }
  } catch (err) {
    sourceReports.push({ name: 'TFT Flex', status: err.code || 'failed', detail: `Preserved last-known-good (${err.message})` });
  }

  // 6. MetaTFT (bounded headless Chrome DOM extraction for exact Diamond+ / Ranked / Last 3 Days; safe fallback to JSON probe & dated manual entries)
  try {
    let domHandled = false;
    if (process.env.SKIP_METATFT_DOM !== '1' && findChromeBinary()) {
      try {
        const dom = await extractMetaTftDom({ url: 'https://www.metatft.com/comps', timeoutMs: 45000 });
        if (!dom.validation?.ok) {
          throw Object.assign(
            new Error(`MetaTFT DOM validation failed: ${(dom.validation?.errors || []).join('; ')}`),
            { code: 'needs_review' },
          );
        }
        const liveMetaRaw = buildMetaTftEntries(dom, nextSnapshot.dictionaries.champions, runAt);
        assertValid(
          liveMetaRaw.length >= 20 && liveMetaRaw.length === dom.rows.length,
          `MetaTFT partial DOM output rejected (${liveMetaRaw.length} built vs ${dom.rows.length} rendered rows)`,
          'needs_review',
        );
        // Enrich with real units, popular builds (items), and augments from MetaTFT public comps_data JSON
        let liveMetaEntries = liveMetaRaw;
        try {
          const compsData = await fetchJson(URLS.metaTftCompsData);
          let compsStats = null;
          try {
            const cid = compsData?.cluster_id;
            if (cid) {
              const statsUrl = `${URLS.metaTftCompsStatsBase}?queue=1100&patch=current&days=3&rank=DIAMOND,MASTER,GRANDMASTER,CHALLENGER&permit_filter_adjustment=false&cluster_id=${encodeURIComponent(cid)}`;
              compsStats = await fetchJson(statsUrl);
            }
          } catch {
            // Optional patch verification; compsData Set19/queue checks still enforced
          }
          liveMetaEntries = enrichMetaTftFromCompsData(
            liveMetaRaw,
            compsData,
            nextSnapshot.dictionaries.champions,
            nextSnapshot.dictionaries.items,
            { requireStatsPatchCheck: true, compsStatsJson: compsStats, expectedPatchId: dom.patchId },
          );
        } catch (metaJsonErr) {
          liveMetaEntries = preserveMetaTftBuildsOnError(liveMetaRaw, prevSnapshot.comps.metaTft || []);
          discoveryNotes.push(`MetaTFT comps_data enrichment fallback (preserved matching same-patch kits): ${metaJsonErr.message}`);
        }
        // Preserve previous updatedAt on identical semantic rows to avoid timestamp churn
        const prevMetaRows = (prevSnapshot.comps.metaTft || []).map(({ updatedAt, ...rest }) => rest);
        const nextMetaRows = liveMetaEntries.map(({ updatedAt, ...rest }) => rest);
        if (JSON.stringify(prevMetaRows) === JSON.stringify(nextMetaRows) && prevSnapshot.comps.metaTft?.length) {
          nextSnapshot.comps.metaTft = prevSnapshot.comps.metaTft;
        } else {
          nextSnapshot.comps.metaTft = liveMetaEntries;
        }
        const appliedMeta = applyMetaTftUpdate(nextCurated, liveMetaEntries, dom.patchId, runAt);
        nextCurated = appliedMeta.curated;
        if (appliedMeta.needsReview) {
          for (const reason of appliedMeta.reviewReasons) discoveryNotes.push(reason);
        }
        authoritativeSources.add('metatft');
        anyAutomatedSucceeded = true;
        const metaChanges =
          appliedMeta.changes.length > 0
            ? `; curated changed: ${appliedMeta.changes.map((c) => `${c.title} ${c.fromTier}->${c.toTier}`).join(', ')}`
            : '; curated tiers unchanged';
        sourceReports.push({
          name: 'MetaTFT',
          status: appliedMeta.needsReview ? 'needs_review' : 'ok',
          detail: `DOM Diamond+ Last 3 Days patch=${dom.patchId}, ${liveMetaEntries.length} live rows (0 placeholders, analyzed=${dom.compsAnalyzed?.toLocaleString('en-US') ?? '—'}), ${appliedMeta.updatedCount} curated exact-verified${metaChanges}`,
        });
        domHandled = true;
      } catch (domErr) {
        discoveryNotes.push(`MetaTFT headless DOM fallback to JSON probe: ${domErr.message}`);
      }
    }

    if (!domHandled) {
      const compsData = await fetchJson(URLS.metaTftCompsData);
      const cid = compsData?.cluster_id;
      const statsUrl = `${URLS.metaTftCompsStatsBase}?queue=1100&patch=current&days=3&rank=DIAMOND,MASTER,GRANDMASTER,CHALLENGER&permit_filter_adjustment=false&cluster_id=${encodeURIComponent(cid)}`;
      const compsStats = await fetchJson(statsUrl);
      const probe = validateMetaTftProbe(compsData, compsStats);
      sourceReports.push({
        name: 'MetaTFT',
        status: 'manual_review_required',
        detail: `Live JSON probe OK: patch=${probe.resolvedPatch}, cluster_id=${probe.clusterId}, ${probe.clusterCount} clusters, sample=${probe.sampleSize?.toLocaleString('en-US') ?? '—'}, updated=${probe.updatedAt}. Preserved last-known-good MetaTFT rows/curated references.`,
      });
    }
  } catch (err) {
    sourceReports.push({ name: 'MetaTFT', status: err.code || 'failed', detail: `Preserved last-known-good (${err.message})` });
  }

  // Maintain compact latest-per-(source, exact patch) archive (no bloated time series)
  nextSnapshot.compsArchive = updateCompsArchive(
    prevSnapshot.compsArchive,
    {
      tftacademy: nextSnapshot.comps.tftAcademy,
      tftflex: nextSnapshot.comps.tftFlex || [],
      metatft: nextSnapshot.comps.metaTft || [],
      tactics_tools: nextSnapshot.comps.tacticsTools,
    },
    { authoritativeSources },
  );

  // Audit curated enrichments against live boards for silent drift
  const driftWarnings = auditCuratedEnrichments(nextCurated, nextSnapshot.comps.tftAcademy, nextSnapshot.comps.tacticsTools);
  for (const w of driftWarnings) discoveryNotes.push(w);

  // Compute deterministic semantic diffs (ignoring volatile capturedAt timestamps)
  const snapshotChanged = hasSemanticChange(prevSnapshot, nextSnapshot, stripVolatileSnapshotFields);
  const curatedChanged = hasSemanticChange(prevCurated, nextCurated, stripVolatileCuratedFields);

  if (snapshotChanged) {
    nextSnapshot.meta.capturedAt = runAt;
  } else {
    nextSnapshot.meta.capturedAt = prevSnapshot.meta.capturedAt;
  }

  if (curatedChanged) {
    nextCurated.meta.consensusCapturedAt = runAt;
  } else {
    nextCurated.meta.consensusCapturedAt = prevCurated.meta.consensusCapturedAt;
  }

  const refreshStatus = {
    runAt,
    snapshotChanged,
    curatedChanged,
    anyAutomatedSucceeded,
    sources: sourceReports,
    discoveryNotes,
  };

  if (!args.dryRun && anyAutomatedSucceeded) {
    const writingOutsideDefault = args.outDir !== DEFAULT_DATA_DIR;
    if (snapshotChanged || writingOutsideDefault) {
      await atomicWriteJson(outSnapshotPath, nextSnapshot);
    }
    if (curatedChanged || writingOutsideDefault) {
      await atomicWriteJson(outCuratedPath, nextCurated);
    }
    if (snapshotChanged || curatedChanged || writingOutsideDefault) {
      await atomicWriteJson(outStatusPath, refreshStatus);
    }
  }

  // Always write current-run report to explicit --status-file (e.g. $RUNNER_TEMP) without touching committed no-op semantics
  if (args.statusFile) {
    await atomicWriteJson(args.statusFile, refreshStatus);
  }

  const summaryMd = formatMarkdownSummary(refreshStatus);
  console.log(summaryMd);
  if (args.summaryFile) {
    await fs.mkdir(path.dirname(args.summaryFile), { recursive: true });
    await fs.appendFile(args.summaryFile, summaryMd + '\n', 'utf8');
  }

  if (!anyAutomatedSucceeded) {
    console.error('ALL automated sources failed — refusing to publish.');
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('SYNC FAILED:', err);
  process.exit(1);
});
