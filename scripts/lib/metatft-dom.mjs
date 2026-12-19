import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CHROME_CANDIDATES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
];

const EXPECTED_CHECKED_RANKS = ['Challenger', 'Diamond', 'Grandmaster', 'Master'];

export function findChromeBinary() {
  if (process.env.CHROME_BIN && process.env.CHROME_BIN.trim()) {
    return process.env.CHROME_BIN.trim();
  }
  for (const p of CHROME_CANDIDATES) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function isLegitimateMetaTftCompsUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const u = new URL(rawUrl);
    return u.protocol === 'https:' && u.hostname === 'www.metatft.com' && u.pathname.replace(/\/+$/, '') === '/comps';
  } catch {
    return false;
  }
}

function isLoopbackWsUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    return u.protocol === 'ws:' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost');
  } catch {
    return false;
  }
}

function sleepAbortable(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      return reject(signal.reason || Object.assign(new Error('Aborted'), { code: 'needs_review' }));
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason || Object.assign(new Error('Aborted'), { code: 'needs_review' }));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function stopChildBounded(child, maxWaitMs = 2500) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  await new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(killTimer);
      clearTimeout(hardTimer);
      child.removeListener('exit', finish);
      child.removeListener('close', finish);
      resolve();
    };
    child.once('exit', finish);
    child.once('close', finish);
    try {
      child.kill('SIGTERM');
    } catch {
      return finish();
    }
    const killTimer = setTimeout(() => {
      try {
        if (child.exitCode === null) child.kill('SIGKILL');
      } catch {}
    }, Math.min(1200, Math.floor(maxWaitMs / 2)));
    killTimer.unref?.();
    const hardTimer = setTimeout(finish, maxWaitMs);
    hardTimer.unref?.();
  });
}

function removeOwnTempDir(userDir) {
  if (!userDir || !userDir.startsWith(os.tmpdir())) return;
  for (let i = 0; i < 3; i++) {
    try {
      fs.rmSync(userDir, { recursive: true, force: true });
      return;
    } catch {
      // Brief retry on Windows file lock release
    }
  }
}

/**
 * Pure validator for DOM extraction payload (unit-testable without launching Chrome).
 */
export function validateMetaTftDomPayload(payload) {
  const errors = [];
  if (!payload || typeof payload !== 'object') {
    return { ok: false, errors: ['Empty MetaTFT DOM payload'] };
  }
  if (!isLegitimateMetaTftCompsUrl(payload.url)) {
    errors.push(`Unexpected or missing page URL: "${payload.url}" (expected https://www.metatft.com/comps)`);
  }
  if (!/^19\.\d+[a-z]?$/.test(payload.patchId || '')) {
    errors.push(`Invalid or unsupported patchId: "${payload.patchId}"`);
  }
  if (payload.queue !== 'Ranked') {
    errors.push(`Queue is "${payload.queue}" (expected "Ranked")`);
  }
  if (payload.window !== 'Last 3 Days') {
    errors.push(`Window is "${payload.window}" (expected "Last 3 Days")`);
  }
  if (payload.rank !== 'Diamond+') {
    errors.push(`Rank is "${payload.rank}" (expected "Diamond+")`);
  }
  if (!Array.isArray(payload.checkedRanks)) {
    errors.push('Missing actual checkedRanks read from MetaTFT rank dropdown');
  } else {
    const actual = [...new Set(payload.checkedRanks)].sort();
    if (actual.join(',') !== EXPECTED_CHECKED_RANKS.join(',')) {
      errors.push(`Checked ranks mismatch: [${actual.join(',')}] (expected [${EXPECTED_CHECKED_RANKS.join(',')}])`);
    }
  }
  if (typeof payload.compsAnalyzed !== 'number' || !Number.isFinite(payload.compsAnalyzed) || payload.compsAnalyzed < 10000) {
    errors.push(`Comps Analyzed too low or missing: ${payload.compsAnalyzed}`);
  }
  if (typeof payload.placeholdersRemaining !== 'number' || payload.placeholdersRemaining > 0) {
    errors.push(`Incomplete hydration: ${payload.placeholdersRemaining} CompRowPlaceholder(s) remaining`);
  }
  if (!Array.isArray(payload.rows) || payload.rows.length < 20) {
    errors.push(`Too few rendered rows: ${payload.rows?.length ?? 0} (expected >= 20)`);
  }
  if (typeof payload.totalWrappers === 'number' && Array.isArray(payload.rows) && payload.rows.length !== payload.totalWrappers) {
    errors.push(`Row count mismatch: extracted=${payload.rows.length} vs totalWrappers=${payload.totalWrappers}`);
  }

  const seenRowIds = new Set();
  for (const r of payload.rows || []) {
    if (!r.rowId || seenRowIds.has(r.rowId)) {
      errors.push(`Duplicate or missing rowId: ${r.rowId}`);
      break;
    }
    seenRowIds.add(r.rowId);
    if (!['S', 'A', 'B', 'C', 'D'].includes(r.tier)) {
      errors.push(`Invalid tier "${r.tier}" on row ${r.rowId} (${r.title})`);
      break;
    }
    if (r.classTier && r.badgeTier && r.classTier !== r.badgeTier) {
      errors.push(`Tier mismatch on ${r.rowId}: class=${r.classTier} vs badge=${r.badgeTier}`);
      break;
    }
    if (!r.title || !Array.isArray(r.championNames) || r.championNames.length < 2) {
      errors.push(`Incomplete row data on ${r.rowId}: title="${r.title}", champs=${r.championNames?.length ?? 0}`);
      break;
    }
    if (r.avgPlace !== null && r.avgPlace !== undefined) {
      if (typeof r.avgPlace !== 'number' || !Number.isFinite(r.avgPlace) || r.avgPlace < 1 || r.avgPlace > 8) {
        errors.push(`Out-of-range avgPlace ${r.avgPlace} on ${r.rowId}`);
        break;
      }
    }
    if (r.pickRate !== null && r.pickRate !== undefined) {
      if (typeof r.pickRate !== 'number' || !Number.isFinite(r.pickRate) || r.pickRate < 0 || r.pickRate > 100) {
        errors.push(`Out-of-range pickRate ${r.pickRate} on ${r.rowId}`);
        break;
      }
    }
    for (const key of ['winRate', 'top4Rate']) {
      const val = r[key];
      if (val !== null && val !== undefined) {
        if (typeof val !== 'number' || !Number.isFinite(val) || val < 0 || val > 100) {
          errors.push(`Out-of-range ${key} ${val} on ${r.rowId}`);
          break;
        }
      }
    }
    if (errors.length > 0) break;
  }
  return { ok: errors.length === 0, errors };
}

/**
 * Narrow, bounded, standard headless Chrome DOM extractor for MetaTFT public /comps.
 * - Uses --remote-debugging-port=0 and reads DevToolsActivePort from its own isolated temp profile (loopback only).
 * - Full AbortController deadline + spawn/exit/WS close/error rejection for every pending CDP call.
 * - Never assumes checkedRanks: always opens the rank menu and reads real checkbox states.
 * - Zero ad clicks, zero login, zero bundle/formula copying, zero per-comp fetches, sandbox kept intact.
 */
export async function extractMetaTftDom({
  url = 'https://www.metatft.com/comps',
  timeoutMs = 45000,
  maxScrollSteps = 30,
  chromePath = findChromeBinary(),
  chromeArgs = [],
} = {}) {
  if (!chromePath) {
    throw Object.assign(
      new Error('No local Chromium/Chrome binary found (set CHROME_BIN to enable MetaTFT DOM probe).'),
      { code: 'needs_review' },
    );
  }

  const controller = new AbortController();
  const { signal } = controller;
  const hardTimer = setTimeout(() => {
    controller.abort(Object.assign(new Error(`MetaTFT DOM probe timed out after ${timeoutMs}ms`), { code: 'failed' }));
  }, timeoutMs);
  hardTimer.unref?.();

  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tft-metatft-cdp-'));
  let chrome = null;
  let ws = null;
  let settledChildError = null;
  const pending = new Map();

  const rejectAllPending = (err) => {
    const finalErr = err instanceof Error ? err : new Error(String(err));
    if (!finalErr.code) finalErr.code = 'failed';
    for (const [, entry] of pending.entries()) {
      clearTimeout(entry.timer);
      entry.reject(finalErr);
    }
    pending.clear();
  };

  const onAbort = () => {
    const reason = signal.reason || Object.assign(new Error('MetaTFT DOM probe aborted'), { code: 'failed' });
    rejectAllPending(reason);
    try { ws?.close(); } catch {}
    try { chrome?.kill(); } catch {}
  };
  signal.addEventListener('abort', onAbort, { once: true });

  const onWsMessage = (ev) => {
    let data;
    try {
      data = JSON.parse(String(ev.data));
    } catch {
      return;
    }
    if (data && typeof data.id === 'number' && pending.has(data.id)) {
      const entry = pending.get(data.id);
      pending.delete(data.id);
      clearTimeout(entry.timer);
      if (data.error) entry.reject(new Error(data.error.message || 'CDP command error'));
      else entry.resolve(data.result);
    }
  };
  const onWsError = (ev) => {
    const err = ev?.error || new Error('CDP WebSocket error');
    controller.abort(err);
  };
  const onWsClose = () => {
    if (!signal.aborted && pending.size > 0) {
      rejectAllPending(Object.assign(new Error('CDP WebSocket closed unexpectedly'), { code: 'failed' }));
    }
  };

  try {
    const launchArgs =
      chromeArgs.length > 0
        ? chromeArgs
        : [
            '--headless=new',
            '--disable-gpu',
            '--no-first-run',
            '--no-default-browser-check',
            '--window-size=1440,900',
            '--remote-debugging-port=0',
            `--user-data-dir=${userDir}`,
            'about:blank',
          ];

    try {
      chrome = spawn(chromePath, launchArgs, { stdio: 'ignore' });
    } catch (spawnSyncErr) {
      throw Object.assign(new Error(`Failed to spawn Chrome "${chromePath}": ${spawnSyncErr.message}`), { code: 'failed' });
    }

    chrome.once('error', (err) => {
      settledChildError = Object.assign(new Error(`Chrome spawn error (${chromePath}): ${err.message}`), { code: 'failed' });
      controller.abort(settledChildError);
    });
    chrome.once('exit', (code, sig) => {
      if (!signal.aborted) {
        settledChildError = Object.assign(
          new Error(`Chrome exited prematurely (code=${code}, signal=${sig})`),
          { code: 'failed' },
        );
        controller.abort(settledChildError);
      }
    });

    // Wait for DevToolsActivePort written inside our isolated temp user-data-dir
    const activePortPath = path.join(userDir, 'DevToolsActivePort');
    let port = null;
    while (!signal.aborted) {
      if (settledChildError) throw settledChildError;
      if (fs.existsSync(activePortPath)) {
        const raw = fs.readFileSync(activePortPath, 'utf8').trim();
        const firstLine = raw.split(/\r?\n/)[0]?.trim();
        const parsedPort = Number(firstLine);
        if (Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535) {
          port = parsedPort;
          break;
        }
      }
      await sleepAbortable(150, signal);
    }
    if (!port) {
      throw signal.reason || Object.assign(new Error('Chrome did not write DevToolsActivePort before deadline.'), { code: 'failed' });
    }

    // Attach ONLY to our isolated loopback CDP target
    let wsUrl = null;
    for (let i = 0; i < 40 && !signal.aborted; i++) {
      try {
        const list = await fetch(`http://127.0.0.1:${port}/json/list`, { signal }).then((r) => r.json());
        const page = Array.isArray(list) ? list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl) : null;
        if (page && isLoopbackWsUrl(page.webSocketDebuggerUrl)) {
          wsUrl = page.webSocketDebuggerUrl;
          break;
        }
      } catch {
        if (signal.aborted) break;
      }
      await sleepAbortable(200, signal);
    }
    if (!wsUrl) {
      throw signal.reason || Object.assign(new Error('Failed to attach to isolated loopback Chrome CDP target.'), { code: 'failed' });
    }

    ws = new WebSocket(wsUrl);
    ws.addEventListener('message', onWsMessage);
    ws.addEventListener('error', onWsError);
    ws.addEventListener('close', onWsClose);

    await new Promise((resolve, reject) => {
      if (signal.aborted) return reject(signal.reason || new Error('Aborted before CDP open'));
      const onOpen = () => {
        signal.removeEventListener('abort', onOpenAbort);
        resolve();
      };
      const onOpenAbort = () => {
        ws.removeEventListener('open', onOpen);
        reject(signal.reason || new Error('Aborted opening CDP WebSocket'));
      };
      ws.addEventListener('open', onOpen, { once: true });
      signal.addEventListener('abort', onOpenAbort, { once: true });
    });

    let seq = 0;
    const send = (method, params = {}, cmdTimeoutMs = 15000) =>
      new Promise((resolve, reject) => {
        if (signal.aborted) return reject(signal.reason || new Error('MetaTFT DOM probe aborted'));
        const id = ++seq;
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(Object.assign(new Error(`CDP command "${method}" timed out after ${cmdTimeoutMs}ms`), { code: 'failed' }));
        }, cmdTimeoutMs);
        timer.unref?.();
        pending.set(id, { resolve, reject, timer });
        try {
          ws.send(JSON.stringify({ id, method, params }));
        } catch (sendErr) {
          pending.delete(id);
          clearTimeout(timer);
          reject(sendErr);
        }
      });

    const evalJs = async (expression) => {
      const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) {
        throw new Error(`DOM eval error: ${r.exceptionDetails.text}`);
      }
      return r.result?.value;
    };

    await send('Page.enable');
    await send('Page.navigate', { url });

    // Wait for initial comp rows & filter bar to render
    let ready = false;
    for (let i = 0; i < 40 && !signal.aborted; i++) {
      const state = await evalJs(`(() => ({
        rows: document.querySelectorAll('.CompRowWrapper').length,
        bodyText: (document.body?.innerText || '').slice(0, 600),
      }))()`);
      if (/verify you are human|captcha|cloudflare|turnstile|access denied/i.test(state?.bodyText || '')) {
        throw Object.assign(new Error('MetaTFT blocked headless browser with anti-bot/verification wall.'), { code: 'needs_review' });
      }
      if (state && state.rows >= 10) {
        ready = true;
        break;
      }
      await sleepAbortable(500, signal);
    }
    if (!ready) {
      throw Object.assign(new Error('MetaTFT /comps did not render >=10 rows within wait budget.'), { code: 'needs_review' });
    }

    // ALWAYS open Rank filter dropdown and inspect/apply exact Diamond+ checked states (never assume constants!)
    const switchResult = await evalJs(`(async () => {
      const wait = (ms) => new Promise(r => setTimeout(r, ms));
      const filterEls = [...document.querySelectorAll('.FilterElement')];
      const rankBtn = filterEls.find(el => /^(Platinum|Diamond|Emerald|Master|Grandmaster|Challenger|All)/i.test((el.textContent || '').trim()));
      if (!rankBtn) return { found: false, allFilters: filterEls.map(e => e.textContent.trim()) };
      const initialRank = rankBtn.textContent.trim();

      rankBtn.click();
      await wait(550);

      const menu = document.querySelector('.MuiMenu-list[role="menu"]');
      if (!menu) return { found: true, menuOpened: false, initialRank, finalChecked: null };

      const wanted = new Set(['Diamond', 'Master', 'Grandmaster', 'Challenger']);
      const rows = [...menu.querySelectorAll('li[role="menuitem"]')];
      const toggled = [];
      for (const li of rows) {
        const label = (li.querySelector('.FilterCheckboxText')?.textContent || '').trim();
        const cb = li.querySelector('input[type="checkbox"]');
        if (!label || !cb) continue;
        const shouldCheck = wanted.has(label);
        if (cb.checked !== shouldCheck) {
          cb.click();
          toggled.push(label + ':' + (shouldCheck ? 'on' : 'off'));
          await wait(120);
        }
      }
      const finalChecked = rows
        .map(li => ({
          label: (li.querySelector('.FilterCheckboxText')?.textContent || '').trim(),
          checked: Boolean(li.querySelector('input[type="checkbox"]')?.checked),
        }))
        .filter(x => x.checked)
        .map(x => x.label);

      const applyBtn = [...menu.querySelectorAll('button, li')].find(el => /\\bApply\\b/i.test((el.textContent || '').trim()));
      if (!applyBtn) return { found: true, menuOpened: true, applyFound: false, finalChecked };
      if (toggled.length > 0) {
        applyBtn.click();
        await wait(1000);
      } else {
        // Close menu cleanly via Escape without triggering redundant reload
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        await wait(250);
      }
      return { found: true, clickedOption: toggled.length > 0, initialRank, toggled, finalChecked };
    })()`);

    if (!Array.isArray(switchResult?.finalChecked)) {
      throw Object.assign(new Error('Could not read actual checkbox states from MetaTFT rank dropdown.'), { code: 'needs_review' });
    }

    // Wait for Diamond+ reload when filter changed
    if (switchResult.clickedOption) {
      for (let i = 0; i < 25 && !signal.aborted; i++) {
        const snap = await evalJs(`(() => {
          const filters = [...document.querySelectorAll('.FilterElement')].map(e => (e.textContent || '').trim());
          const m = (document.body?.innerText || '').match(/Comps Analyzed:\\s*([\\d,]+)/i);
          return {
            filters,
            analyzed: m ? Number(m[1].replace(/,/g, '')) : null,
          };
        })()`);
        if (snap?.filters?.includes('Diamond+') && snap.analyzed && snap.analyzed < 600000) {
          break;
        }
        await sleepAbortable(400, signal);
      }
    }

    // Bounded scroll pass to hydrate every lazy CompRowPlaceholder
    let scrollReport = null;
    for (let step = 0; step < maxScrollSteps && !signal.aborted; step++) {
      scrollReport = await evalJs(`(() => {
        const total = document.querySelectorAll('.CompRowWrapper').length;
        const placeholders = document.querySelectorAll('.CompRowPlaceholder').length;
        return { total, placeholders, scrollY: window.scrollY, scrollHeight: document.body.scrollHeight };
      })()`);
      if (scrollReport.placeholders === 0 && scrollReport.total >= 20) break;
      await evalJs(`(() => {
        const firstPh = document.querySelector('.CompRowPlaceholder');
        if (firstPh) firstPh.scrollIntoView({ behavior: 'instant', block: 'center' });
        else window.scrollBy(0, 750);
      })()`);
      await sleepAbortable(420, signal);
    }
    await sleepAbortable(500, signal);

    // Extract strictly factual public rendered DOM fields
    const payload = await evalJs(`(() => {
      const filters = [...document.querySelectorAll('.FilterElement')].map(e => (e.textContent || '').replace(/\\s+/g, ' ').trim());
      const queue = filters.find(t => /^Ranked$/i.test(t)) ? 'Ranked' : (filters[0] || null);
      const patchFromFilter = filters.find(t => /^19\\.\\d+[a-z]?$/i.test(t)) || null;
      const patchFromTitle = ((document.title || '').match(/Patch\\s+(19\\.\\d+[a-z]?)/i) || [])[1] || null;
      const patchId = patchFromFilter || patchFromTitle;
      const winLabel = filters.find(t => /Last 3 Days/i.test(t)) ? 'Last 3 Days' : (filters[2] || null);
      const rank = filters.find(t => /^(Diamond\\+|Platinum\\+|Emerald\\+|Master\\+|All)/i.test(t)) || null;
      const headText = (document.body?.innerText || '').slice(0, 2500);
      const analyzedMatch = headText.match(/Comps Analyzed:\\s*([\\d,]+)/i);
      const compsAnalyzed = analyzedMatch ? Number(analyzedMatch[1].replace(/,/g, '')) : null;

      const wrappers = [...document.querySelectorAll('.CompRowWrapper')];
      let placeholdersRemaining = 0;
      const rows = [];
      for (const w of wrappers) {
        const rowEl = w.querySelector('.CompRow');
        if (!rowEl || rowEl.classList.contains('CompRowPlaceholder')) {
          placeholdersRemaining++;
          continue;
        }
        const rowId = rowEl.id || null;
        const classTierMatch = (rowEl.className || '').match(/\\bTier([SABCD])\\b/);
        const classTier = classTierMatch ? classTierMatch[1] : null;
        const badgeEl = rowEl.querySelector('.CompRowTierBadge');
        const badgeTier = badgeEl ? badgeEl.textContent.trim().toUpperCase() : null;
        const nameEl = rowEl.querySelector('.CompRowName');
        const slugKey = nameEl?.id || null;
        const titleEl = rowEl.querySelector('.Comp_Title, .CompTitle');
        const rawTitle = titleEl ? titleEl.textContent.replace(/\\s+/g, ' ').trim() : (nameEl ? (nameEl.innerText || '').split('\\n')[0].trim() : '');
        const tagEls = [...rowEl.querySelectorAll('.CompTag, .Comp_Tag, .DifficultyTag, .CompRowTags > div, .CompRowTags > span')];
        const playstyle = tagEls.map(e => e.textContent.trim()).find(t => /^(Fast \\d+|lvl \\d+|Reroll|Slow Roll|Standard)/i.test(t)) || 'Biên tập';

        const champNames = [...rowEl.querySelectorAll('.UnitsContainer .Unit_Wrapper .UnitNames, .UnitNames')]
          .map(e => e.textContent.replace(/\\s+/g, ' ').trim())
          .filter(Boolean);

        const emblemImgs = [...rowEl.querySelectorAll('.UnitsContainer img, .Unit_Wrapper img')]
          .map(img => img.getAttribute('alt') || img.getAttribute('src') || '')
          .filter(s => /emblem/i.test(s));
        const hasEmblemText = /emblem/i.test(rawTitle) || emblemImgs.length > 0;

        const rowText = (rowEl.innerText || '').replace(/\\s+/g, ' ');
        const avgMatch = rowText.match(/Avg Place\\s*([\\d.]+)/i);
        const pickMatch = rowText.match(/Pick Rate\\s*([\\d.]+)/i);
        const winMatch = rowText.match(/Win Rate\\s*([\\d.]+)%/i);
        const top4Match = rowText.match(/Top 4 Rate\\s*([\\d.]+)%/i);

        rows.push({
          rowId,
          slugKey,
          tier: badgeTier || classTier,
          classTier,
          badgeTier,
          title: rawTitle,
          playstyle,
          avgPlace: avgMatch ? Number(avgMatch[1]) : null,
          pickRate: pickMatch ? Number(pickMatch[1]) : null,
          winRate: winMatch ? Number(winMatch[1]) : null,
          top4Rate: top4Match ? Number(top4Match[1]) : null,
          championNames: champNames,
          hasEmblem: hasEmblemText,
          emblemHints: [...new Set(emblemImgs.map(s => s.split('/').pop().replace(/\\.(png|webp|jpg).*/i, '')))].slice(0, 4),
        });
      }

      return {
        url: location.href,
        patchId,
        queue,
        window: winLabel,
        rank,
        compsAnalyzed,
        filterBarTexts: filters,
        totalWrappers: wrappers.length,
        placeholdersRemaining,
        rows,
      };
    })()`);

    const fullPayload = { ...payload, checkedRanks: switchResult.finalChecked };
    return {
      ...fullPayload,
      switchResult,
      scrollReport,
      validation: validateMetaTftDomPayload(fullPayload),
    };
  } finally {
    clearTimeout(hardTimer);
    signal.removeEventListener('abort', onAbort);
    rejectAllPending(new Error('MetaTFT DOM probe cleanup'));
    if (ws) {
      ws.removeEventListener('message', onWsMessage);
      ws.removeEventListener('error', onWsError);
      ws.removeEventListener('close', onWsClose);
      try { ws.close(); } catch {}
    }
    await stopChildBounded(chrome, 2500);
    removeOwnTempDir(userDir);
  }
}
