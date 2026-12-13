// cerberus/stream_score.js
// Monitora p1score/p2score/p1name/p2name/vs.txt do FBNeo para gerar placar com Offset,
// detecção de FT / Match Point / Vencedor, auto-avanço Campeão Atual e exportação em .txt.

const fs = require('fs');
const path = require('path');

let customObsDir = null;
let configOverride = null;
let watcher = null;
let watchDebounceTimer = null;
let pollTimer = null;
let running = false;

const listeners = new Set();

const CERBERUS_OUTPUT_FILES = new Set([
    'cerberus_p1score.txt',
    'cerberus_p2score.txt',
    'cerberus_p1name.txt',
    'cerberus_p2name.txt',
    'cerberus_vs.txt',
    'cerberus_queue.txt',
    'cerberus_next.txt',
    'cerberus_king.txt',
    'cerberus_streak.txt'
]);

const state = {
    obsDir: '',
    dirExists: false,
    rawP1: 0,
    rawP2: 0,
    offsetP1: 0,
    offsetP2: 0,
    totalP1: 0,
    totalP2: 0,
    rawP1Name: 'P1',
    rawP2Name: 'P2',
    manualP1Name: null,
    manualP2Name: null,
    p1Name: 'P1',
    p2Name: 'P2',
    rawVsText: 'VS',
    detectedFt: 0,
    manualFt: null,
    effectiveFt: 0,
    vsDisplay: 'VS',
    matchPointSide: null,
    winnerSide: null,
    setWinnerRecorded: false,
    prevMatchPair: null,
    kingName: '',
    kingStreak: 0,
    lastResumeCandidate: null,
    lastWrittenP1: null,
    lastWrittenP2: null,
    lastWrittenP1Name: null,
    lastWrittenP2Name: null,
    lastWrittenVs: null,
    lastWrittenQueue: null,
    lastWrittenNext: null,
    lastWrittenKing: null,
    lastWrittenStreak: null,
    lastCheckedIniMtime: null,
    hadNonZeroRaw: false
};

function getLiveQueueCfg() {
    if (configOverride) return configOverride;
    try {
        const { ConfigManager } = require('./config.js');
        const cfg = ConfigManager.getSetting('liveQueue');
        if (cfg && typeof cfg === 'object') return cfg;
    } catch (_) { }
    return {
        streamScoreEnabled: false,
        autoResetOffsetOnNewMatch: false,
        winnerStaysEnabled: false,
        exportQueueTxt: false,
        obsOverlayEnabled: false
    };
}

function setConfigOverride(cfg) {
    configOverride = cfg || null;
}

function resolveObsDir() {
    if (customObsDir) return customObsDir;

    // 1. Layout instalado: <Fightcade>\fc2-electron\resources\app\inject\plugins\cerberus -> <Fightcade>\emulator\fbneo\fightcade
    const installed = path.resolve(__dirname, '..', '..', '..', '..', '..', '..', 'emulator', 'fbneo', 'fightcade');
    if (fs.existsSync(installed) || fs.existsSync(path.dirname(installed))) return installed;

    // 2. Layout de desenvolvimento no repositório: <repo>\plugins\cerberus -> <repo>\emulator\fbneo\fightcade
    return path.resolve(__dirname, '..', '..', 'emulator', 'fbneo', 'fightcade');
}

function resolveFbneoIniPath() {
    return path.join(path.dirname(resolveObsDir()), 'config', 'fcadefbneo.ini');
}

function ensureFbneoOverlayFilesEnabled(force = false) {
    const iniPath = resolveFbneoIniPath();
    try {
        if (!fs.existsSync(iniPath)) return { ok: false, reason: 'missing' };
        const stat = fs.statSync(iniPath);
        if (!force && state.lastCheckedIniMtime === stat.mtimeMs) {
            return { ok: true, changed: false };
        }
        const content = fs.readFileSync(iniPath, 'utf8');
        const eol = content.includes('\r\n') ? '\r\n' : '\n';
        const re = /^([ \t]*bVidSaveOverlayFiles[ \t]+)(\d+)/m;
        const m = content.match(re);
        let nextContent = null;
        if (m) {
            if (m[2] === '1') {
                state.lastCheckedIniMtime = stat.mtimeMs;
                return { ok: true, changed: false };
            }
            nextContent = content.replace(re, '$11');
        } else {
            const endsWithNewline = content.endsWith('\n') || content.endsWith('\r') || content.length === 0;
            nextContent = content + (endsWithNewline ? '' : eol) + 'bVidSaveOverlayFiles 1' + eol;
        }
        fs.writeFileSync(iniPath, nextContent, 'utf8');
        state.lastCheckedIniMtime = fs.statSync(iniPath).mtimeMs;
        return { ok: true, changed: true };
    } catch (_) {
        return { ok: false, reason: 'error' };
    }
}

function setCustomDir(dir) {
    customObsDir = dir || null;
    state.lastWrittenP1 = null;
    state.lastWrittenP2 = null;
    state.lastWrittenP1Name = null;
    state.lastWrittenP2Name = null;
    state.lastWrittenVs = null;
    state.lastWrittenQueue = null;
    state.lastWrittenNext = null;
    state.lastWrittenKing = null;
    state.lastWrittenStreak = null;
    state.lastCheckedIniMtime = null;
    state.manualP1Name = null;
    state.manualP2Name = null;
    state.prevMatchPair = null;
    state.setWinnerRecorded = false;
    if (running) restartWatcher();
}

function sanitizeDisplayName(val) {
    if (val === null || val === undefined) return null;
    const cleaned = String(val).replace(/[\r\n\t\x00-\x1f\x7f]/g, ' ').trim().slice(0, 40);
    return cleaned ? cleaned : null;
}

function readIntFile(filePath) {
    try {
        if (!fs.existsSync(filePath)) return 0;
        const raw = fs.readFileSync(filePath, 'utf8').trim();
        if (!raw) return 0;
        const parsed = parseInt(raw, 10);
        return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    } catch (e) {
        return 0;
    }
}

function readFirstExistingText(candidates, fallback) {
    for (let i = 0; i < candidates.length; i++) {
        try {
            if (fs.existsSync(candidates[i])) {
                const text = fs.readFileSync(candidates[i], 'utf8').trim();
                if (text) return text;
            }
        } catch (e) { }
    }
    return fallback;
}

function parseFtFromVsText(raw) {
    if (!raw) return 0;
    const m = String(raw).match(/ft\s*(\d+)/i);
    if (!m) return 0;
    const n = parseInt(m[1], 10);
    return Number.isFinite(n) && n > 0 ? Math.min(99, n) : 0;
}

function writeIfChanged(dir, filename, content, cacheKey) {
    const filePath = path.join(dir, filename);
    const str = String(content);
    try {
        if (state[cacheKey] !== str || !fs.existsSync(filePath)) {
            fs.writeFileSync(filePath, str, 'utf8');
            state[cacheKey] = str;
        }
    } catch (_) { }
}

function isRealPlayerPair(p1, p2) {
    const a = (p1 || '').trim().toLowerCase();
    const b = (p2 || '').trim().toLowerCase();
    return Boolean(a && b && a !== 'p1' && b !== 'p2' && a !== b);
}

function notifyListeners() {
    const snapshot = getState();
    listeners.forEach(fn => {
        try { fn(snapshot); } catch (e) { }
    });
}

function syncQueueFiles() {
    const cfg = getLiveQueueCfg();
    if (cfg.obsOverlayEnabled === true) {
        try {
            const resolved = require.resolve('./obs_overlay.js');
            const cached = require.cache[resolved]?.exports;
            if (cached && typeof cached.broadcast === 'function') cached.broadcast();
        } catch (_) { }
    }

    if (cfg.exportQueueTxt !== true) return;

    const dir = resolveObsDir();
    if (!fs.existsSync(dir)) return;

    let queueList = [];
    try {
        const { CerberusData } = require('./state.js');
        if (Array.isArray(CerberusData.liveQueue)) queueList = CerberusData.liveQueue;
    } catch (_) { }

    const activeSet = new Set([
        (state.rawP1Name || '').trim().toLowerCase(),
        (state.rawP2Name || '').trim().toLowerCase(),
        (state.p1Name || '').trim().toLowerCase(),
        (state.p2Name || '').trim().toLowerCase()
    ].filter(Boolean));

    const waiting = queueList.filter(q => {
        if (!q || q.played || !q.name) return false;
        const nL = q.name.trim().toLowerCase();
        return !activeSet.has(nL);
    });

    const queueText = waiting.map((q, idx) => `${idx + 1}. ${q.name}`).join('\n');
    const nextText = waiting.length > 0 ? waiting[0].name : '';

    writeIfChanged(dir, 'cerberus_queue.txt', queueText, 'lastWrittenQueue');
    writeIfChanged(dir, 'cerberus_next.txt', nextText, 'lastWrittenNext');
}

function handleMatchTransition(rawP1Name, rawP2Name, cfg) {
    if (!isRealPlayerPair(rawP1Name, rawP2Name)) return;

    const p1L = rawP1Name.trim().toLowerCase();
    const p2L = rawP2Name.trim().toLowerCase();

    if (!state.prevMatchPair) {
        state.prevMatchPair = { p1: rawP1Name, p2: rawP2Name };
        return;
    }

    const prev1 = state.prevMatchPair.p1;
    const prev2 = state.prevMatchPair.p2;
    const prev1L = prev1.trim().toLowerCase();
    const prev2L = prev2.trim().toLowerCase();

    const samePair = (p1L === prev1L && p2L === prev2L) || (p1L === prev2L && p2L === prev1L);
    if (samePair) return;

    const prevDisplay1 = state.manualP1Name || prev1;
    const prevDisplay2 = state.manualP2Name || prev2;
    const prev1Stayed = (prev1L === p1L || prev1L === p2L);
    const prev2Stayed = (prev2L === p1L || prev2L === p2L);
    const alreadyCredited = state.setWinnerRecorded;

    state.manualP1Name = null;
    state.manualP2Name = null;

    if (cfg.autoResetOffsetOnNewMatch === true) {
        state.offsetP1 = 0;
        state.offsetP2 = 0;
        state.lastResumeCandidate = null;
    }
    state.setWinnerRecorded = false;

    if (cfg.winnerStaysEnabled === true) {
        let markFn = null;
        try {
            const { CerberusData } = require('./state.js');
            if (typeof CerberusData.markPlayedByName === 'function') {
                markFn = (name) => CerberusData.markPlayedByName(name);
            }
        } catch (_) { }

        if (prev1Stayed && !prev2Stayed) {
            if (!alreadyCredited) {
                if (markFn) markFn(prev2);
                if (state.kingName.trim().toLowerCase() === prevDisplay1.trim().toLowerCase()) {
                    state.kingStreak += 1;
                } else {
                    state.kingName = prevDisplay1;
                    state.kingStreak = 1;
                }
            }
        } else if (prev2Stayed && !prev1Stayed) {
            if (!alreadyCredited) {
                if (markFn) markFn(prev1);
                if (state.kingName.trim().toLowerCase() === prevDisplay2.trim().toLowerCase()) {
                    state.kingStreak += 1;
                } else {
                    state.kingName = prevDisplay2;
                    state.kingStreak = 1;
                }
            }
        } else {
            if (!alreadyCredited && markFn) {
                markFn(prev1);
                markFn(prev2);
            }
            state.kingName = '';
            state.kingStreak = 0;
        }
    }

    state.prevMatchPair = { p1: rawP1Name, p2: rawP2Name };
}

function syncNow() {
    const cfg = getLiveQueueCfg();
    const dir = resolveObsDir();
    state.obsDir = dir;
    state.dirExists = fs.existsSync(dir);

    if (!state.dirExists) {
        state.rawP1 = 0;
        state.rawP2 = 0;
        state.totalP1 = Math.max(0, state.offsetP1);
        state.totalP2 = Math.max(0, state.offsetP2);
        state.p1Name = state.manualP1Name || state.rawP1Name;
        state.p2Name = state.manualP2Name || state.rawP2Name;
        state.effectiveFt = (state.manualFt !== null) ? state.manualFt : state.detectedFt;
        state.vsDisplay = state.effectiveFt > 0 ? `FT${state.effectiveFt}` : (state.rawVsText || 'VS');
        state.winnerSide = null;
        state.matchPointSide = null;
        notifyListeners();
        return getState();
    }

    const rawP1 = readIntFile(path.join(dir, 'p1score.txt'));
    const rawP2 = readIntFile(path.join(dir, 'p2score.txt'));
    const rawP1Name = readFirstExistingText([path.join(dir, 'p1name.txt'), path.join(dir, 'p1_name.txt')], 'P1');
    const rawP2Name = readFirstExistingText([path.join(dir, 'p2name.txt'), path.join(dir, 'p2_name.txt')], 'P2');
    const rawVsText = readFirstExistingText([path.join(dir, 'vs.txt')], 'VS');
    const detectedFt = parseFtFromVsText(rawVsText);

    handleMatchTransition(rawP1Name, rawP2Name, cfg);

    if (rawP1 > 0 || rawP2 > 0) {
        state.hadNonZeroRaw = true;
    }

    const effP1Name = state.manualP1Name || rawP1Name;
    const effP2Name = state.manualP2Name || rawP2Name;

    state.rawP1 = rawP1;
    state.rawP2 = rawP2;
    state.rawP1Name = rawP1Name;
    state.rawP2Name = rawP2Name;
    state.p1Name = effP1Name;
    state.p2Name = effP2Name;
    state.rawVsText = rawVsText;
    state.detectedFt = detectedFt;

    state.totalP1 = Math.max(0, rawP1 + state.offsetP1);
    state.totalP2 = Math.max(0, rawP2 + state.offsetP2);

    if (state.totalP1 === 0 && state.totalP2 === 0) {
        state.setWinnerRecorded = false;
    }

    const effectiveFt = (state.manualFt !== null) ? state.manualFt : detectedFt;
    state.effectiveFt = effectiveFt;
    state.vsDisplay = effectiveFt > 0 ? `FT${effectiveFt}` : (rawVsText || 'VS');

    if (effectiveFt > 0) {
        if (state.totalP1 >= effectiveFt && state.totalP1 > state.totalP2) {
            state.winnerSide = 'p1';
            state.matchPointSide = null;
        } else if (state.totalP2 >= effectiveFt && state.totalP2 > state.totalP1) {
            state.winnerSide = 'p2';
            state.matchPointSide = null;
        } else {
            state.winnerSide = null;
            const p1Mp = state.totalP1 === effectiveFt - 1;
            const p2Mp = state.totalP2 === effectiveFt - 1;
            state.matchPointSide = (p1Mp && p2Mp) ? 'both' : (p1Mp ? 'p1' : (p2Mp ? 'p2' : null));
        }
    } else {
        state.winnerSide = null;
        state.matchPointSide = null;
    }

    if (state.winnerSide && !state.setWinnerRecorded && cfg.winnerStaysEnabled === true && isRealPlayerPair(rawP1Name, rawP2Name)) {
        const effWinNick = state.winnerSide === 'p1' ? effP1Name : effP2Name;
        const rawLoseNick = state.winnerSide === 'p1' ? rawP2Name : rawP1Name;
        const effLoseNick = state.winnerSide === 'p1' ? effP2Name : effP1Name;
        try {
            const { CerberusData } = require('./state.js');
            if (typeof CerberusData.markPlayedByName === 'function') {
                CerberusData.markPlayedByName(rawLoseNick);
                if (effLoseNick.trim().toLowerCase() !== rawLoseNick.trim().toLowerCase()) {
                    CerberusData.markPlayedByName(effLoseNick);
                }
            }
        } catch (_) { }
        if (state.kingName.trim().toLowerCase() === effWinNick.trim().toLowerCase()) {
            state.kingStreak += 1;
        } else {
            state.kingName = effWinNick;
            state.kingStreak = 1;
        }
        state.setWinnerRecorded = true;
    }

    if (state.totalP1 > 0 || state.totalP2 > 0) {
        state.lastResumeCandidate = {
            p1: state.totalP1,
            p2: state.totalP2,
            p1Name: rawP1Name,
            p2Name: rawP2Name
        };
    }

    if (cfg.streamScoreEnabled === true) {
        writeIfChanged(dir, 'cerberus_p1score.txt', String(state.totalP1), 'lastWrittenP1');
        writeIfChanged(dir, 'cerberus_p2score.txt', String(state.totalP2), 'lastWrittenP2');
        writeIfChanged(dir, 'cerberus_p1name.txt', effP1Name, 'lastWrittenP1Name');
        writeIfChanged(dir, 'cerberus_p2name.txt', effP2Name, 'lastWrittenP2Name');
        writeIfChanged(dir, 'cerberus_vs.txt', state.vsDisplay, 'lastWrittenVs');
    }

    if (cfg.winnerStaysEnabled === true) {
        writeIfChanged(dir, 'cerberus_king.txt', state.kingName || '', 'lastWrittenKing');
        writeIfChanged(dir, 'cerberus_streak.txt', String(state.kingStreak || 0), 'lastWrittenStreak');
    }

    syncQueueFiles();
    notifyListeners();
    return getState();
}

function closeWatcher() {
    if (watchDebounceTimer) {
        clearTimeout(watchDebounceTimer);
        watchDebounceTimer = null;
    }
    if (watcher) {
        try { watcher.close(); } catch (e) { }
        watcher = null;
    }
}

function startWatcherIfDirExists() {
    if (watcher) return;
    const dir = resolveObsDir();
    if (!fs.existsSync(dir)) return;

    try {
        watcher = fs.watch(dir, (eventType, filename) => {
            if (filename && CERBERUS_OUTPUT_FILES.has(String(filename).toLowerCase())) {
                return;
            }
            if (watchDebounceTimer) clearTimeout(watchDebounceTimer);
            watchDebounceTimer = setTimeout(() => {
                watchDebounceTimer = null;
                syncNow();
            }, 80);
        });
        watcher.on('error', () => closeWatcher());
    } catch (e) {
        watcher = null;
    }
}

function restartWatcher() {
    closeWatcher();
    startWatcherIfDirExists();
}

function start() {
    if (running) {
        ensureFbneoOverlayFilesEnabled(false);
        startWatcherIfDirExists();
        return getState();
    }
    running = true;
    ensureFbneoOverlayFilesEnabled(true);
    syncNow();
    startWatcherIfDirExists();

    pollTimer = setInterval(() => {
        if (!running) return;
        ensureFbneoOverlayFilesEnabled(false);
        startWatcherIfDirExists();
        syncNow();
    }, 2000);

    return getState();
}

function stop() {
    running = false;
    closeWatcher();
    if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
    }
}

function isRunning() {
    return running;
}

function sanitizeOffset(val) {
    const num = parseInt(val, 10);
    if (!Number.isFinite(num) || num < 0) return 0;
    return Math.min(999, num);
}

function setOffsets(p1, p2) {
    state.offsetP1 = sanitizeOffset(p1);
    state.offsetP2 = sanitizeOffset(p2);
    return syncNow();
}

function adjustOffset(side, delta) {
    const d = parseInt(delta, 10) || 0;
    if (side === 'p1') {
        state.offsetP1 = sanitizeOffset(state.offsetP1 + d);
    } else if (side === 'p2') {
        state.offsetP2 = sanitizeOffset(state.offsetP2 + d);
    }
    return syncNow();
}

function swapOffsets() {
    const tmp = state.offsetP1;
    state.offsetP1 = state.offsetP2;
    state.offsetP2 = tmp;
    const tmpName = state.manualP1Name;
    state.manualP1Name = state.manualP2Name;
    state.manualP2Name = tmpName;
    return syncNow();
}

function setManualName(side, val) {
    const clean = sanitizeDisplayName(val);
    if (side === 'p1') {
        state.manualP1Name = clean;
    } else if (side === 'p2') {
        state.manualP2Name = clean;
    }
    return syncNow();
}

function resetManualNames() {
    state.manualP1Name = null;
    state.manualP2Name = null;
    return syncNow();
}

function resetOffsets() {
    state.offsetP1 = 0;
    state.offsetP2 = 0;
    return syncNow();
}

function setManualFt(val) {
    if (val === null || val === undefined || val === '') {
        state.manualFt = null;
    } else {
        const n = parseInt(val, 10);
        state.manualFt = (Number.isFinite(n) && n >= 0) ? Math.min(99, n) : null;
    }
    return syncNow();
}

function adjustStreak(delta) {
    const d = parseInt(delta, 10) || 0;
    state.kingStreak = Math.max(0, Math.min(999, (state.kingStreak || 0) + d));
    return syncNow();
}

function resetStreak() {
    state.kingName = '';
    state.kingStreak = 0;
    return syncNow();
}

function resumeLastScore() {
    const cand = state.lastResumeCandidate;
    if (!cand) return getState();

    const p1L = (state.rawP1Name || '').toLowerCase();
    const p2L = (state.rawP2Name || '').toLowerCase();
    const c1L = (cand.p1Name || '').toLowerCase();
    const c2L = (cand.p2Name || '').toLowerCase();

    const isSwapped = p1L && p2L && c1L && c2L && p1L !== p2L && p1L === c2L && p2L === c1L;
    if (isSwapped) {
        state.offsetP1 = sanitizeOffset(cand.p2);
        state.offsetP2 = sanitizeOffset(cand.p1);
    } else {
        state.offsetP1 = sanitizeOffset(cand.p1);
        state.offsetP2 = sanitizeOffset(cand.p2);
    }
    return syncNow();
}

function getState() {
    const cfg = getLiveQueueCfg();
    return {
        obsDir: state.obsDir || resolveObsDir(),
        dirExists: state.dirExists,
        rawP1: state.rawP1,
        rawP2: state.rawP2,
        offsetP1: state.offsetP1,
        offsetP2: state.offsetP2,
        totalP1: state.totalP1,
        totalP2: state.totalP2,
        rawP1Name: state.rawP1Name,
        rawP2Name: state.rawP2Name,
        manualP1Name: state.manualP1Name,
        manualP2Name: state.manualP2Name,
        p1Name: state.p1Name,
        p2Name: state.p2Name,
        rawVsText: state.rawVsText,
        detectedFt: state.detectedFt,
        manualFt: state.manualFt,
        effectiveFt: state.effectiveFt,
        vsDisplay: state.vsDisplay,
        matchPointSide: state.matchPointSide,
        winnerSide: state.winnerSide,
        kingName: state.kingName,
        kingStreak: state.kingStreak,
        hadNonZeroRaw: state.hadNonZeroRaw,
        streamScoreEnabled: cfg.streamScoreEnabled === true,
        autoResetOffsetOnNewMatch: cfg.autoResetOffsetOnNewMatch === true,
        winnerStaysEnabled: cfg.winnerStaysEnabled === true,
        exportQueueTxt: cfg.exportQueueTxt === true,
        lastResumeCandidate: state.lastResumeCandidate ? { ...state.lastResumeCandidate } : null
    };
}

function subscribe(fn) {
    if (typeof fn !== 'function') return () => { };
    listeners.add(fn);
    return () => listeners.delete(fn);
}

module.exports = {
    start,
    stop,
    isRunning,
    syncNow,
    syncQueueFiles,
    getState,
    setOffsets,
    adjustOffset,
    swapOffsets,
    resetOffsets,
    setManualName,
    resetManualNames,
    setManualFt,
    adjustStreak,
    resetStreak,
    resumeLastScore,
    subscribe,
    resolveObsDir,
    resolveFbneoIniPath,
    ensureFbneoOverlayFilesEnabled,
    setCustomDir,
    setConfigOverride
};
