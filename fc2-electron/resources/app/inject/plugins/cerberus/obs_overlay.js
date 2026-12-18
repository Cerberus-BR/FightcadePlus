// cerberus/obs_overlay.js
// Servidor HTTP + SSE local em 127.0.0.1 para servir o placar integrado Arcade Cyber no OBS Studio.

const http = require('http');
const fs = require('fs');
const path = require('path');

const OVERLAY_THEMES = {
    arcade_cyber: path.join(__dirname, 'obs_overlay', 'arcade_cyber.html'),
    evo_broadcast: path.join(__dirname, 'obs_overlay', 'evo_broadcast.html'),
    retro_crt: path.join(__dirname, 'obs_overlay', 'retro_crt.html')
};
const FRAME_HTML_PATH = path.join(__dirname, 'obs_overlay', 'full_frame.html');
const DEFAULT_LOGO_PATH = path.join(__dirname, 'logo.png');
const VORTEX_DIR = path.join(__dirname, 'obs_overlay', 'vortex_ring');
const CREST_DIR = path.join(__dirname, 'obs_overlay', 'championship_crest');
const SANWA_DIR = path.join(__dirname, 'obs_overlay', 'sanwa_button');
const SFX_DIR = path.join(__dirname, 'obs_overlay', 'sfx');
const FLAGS_DIR = path.resolve(__dirname, '../../../static/flags');

const ASSET_MIME = {
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml'
};
const ASSET_EXTS = Object.keys(ASSET_MIME);

function resolveThemeId(themeId) {
    const key = String(themeId || '').trim();
    return Object.prototype.hasOwnProperty.call(OVERLAY_THEMES, key) ? key : 'arcade_cyber';
}

const DEFAULT_PORT = 47391;
const MAX_PORT_ATTEMPTS = 6;
const VORTEX_FILE_RE = /^rank_(unranked|[EDCBAS])_vortex_ring\.webm$/;
const CREST_FILE_RE = /^rank_(unranked|[EDCBAS])_crest\.webm$/;
const SANWA_FILE_RE = /^rank_(unranked|[EDCBAS])_sanwa\.svg$/;
const SFX_FILE_RE = /^crt_shatter_[12]\.mp3$/;
const FLAG_FILE_RE = /^[a-z]{2}\.png$/i;

let server = null;
let boundPort = null;
let unsubScore = null;
let syncTimer = null;
let keepaliveTimer = null;
let lastPayloadJson = '';
let configOverride = null;

const sseClients = new Set();

function getLiveQueueCfg() {
    if (configOverride && typeof configOverride === 'object') return configOverride;
    try {
        const { ConfigManager } = require('./config.js');
        const cfg = ConfigManager.getSetting('liveQueue');
        if (cfg && typeof cfg === 'object') return cfg;
    } catch (_) {}
    return {
        obsOverlayEnabled: false,
        obsOverlayTheme: 'arcade_cyber',
        obsOverlayPort: DEFAULT_PORT,
        obsOverlayShowSubbar: false,
        obsOverlayAutoHide: false,
        obsOverlayCustomLabel: '',
        winnerStaysEnabled: false
    };
}

function setConfigOverride(cfg) {
    configOverride = cfg || null;
}

function isGenericPlayerName(name) {
    const clean = String(name || '').trim().toLowerCase();
    return !clean || clean === 'p1' || clean === 'p2' || clean === 'player 1' || clean === 'player 2' || clean === '---';
}

function lookupGlobalUser(FCADE, username) {
    if (!FCADE?.globalUsers || !username) return null;
    const direct = FCADE.globalUsers[username] || FCADE.globalUsers[username.toLowerCase()];
    if (direct) return direct;

    const target = username.toLowerCase();
    const values = Object.values(FCADE.globalUsers);
    for (let i = 0; i < values.length; i++) {
        const u = values[i];
        if (u && u.name && String(u.name).toLowerCase() === target) return u;
    }
    return null;
}

function resolveMatchContext(FCADE, p1Raw, p2Raw) {
    let cw = null;
    let gameId = null;
    const channelId = FCADE?.activeChannelId || null;

    try {
        const { getActiveGameId, getActiveChannelWrapper, normalizeUsername } = require('./utils.js');
        if (typeof getActiveChannelWrapper === 'function') cw = getActiveChannelWrapper();
        if (FCADE && typeof getActiveGameId === 'function') gameId = getActiveGameId(FCADE, cw);

        const normFn = typeof normalizeUsername === 'function' ? normalizeUsername : (s => String(s || '').trim());
        const n1 = !isGenericPlayerName(p1Raw) ? normFn(p1Raw).toLowerCase() : '';
        const n2 = !isGenericPlayerName(p2Raw) ? normFn(p2Raw).toLowerCase() : '';

        if ((n1 || n2) && typeof document !== 'undefined') {
            const wrappers = document.querySelectorAll('.channelWrapper');
            for (const w of wrappers) {
                const matchItems = w.querySelectorAll('.matchItem');
                for (const mItem of matchItems) {
                    const names = Array.from(mItem.querySelectorAll('.playerInfo .playerName'))
                        .map(el => normFn(el.textContent || (typeof el.getAttribute === 'function' ? el.getAttribute('title') : '') || '').toLowerCase())
                        .filter(Boolean);
                    const has1 = !n1 || names.includes(n1);
                    const has2 = !n2 || names.includes(n2);
                    if ((n1 && n2 && has1 && has2) || ((n1 || n2) && names.length > 0 && ((n1 && names.includes(n1)) || (n2 && names.includes(n2))))) {
                        const matchedGameId = typeof getActiveGameId === 'function' ? getActiveGameId(FCADE, w) : gameId;
                        return { cw: w, channelId: channelId || matchedGameId, gameId: matchedGameId || gameId };
                    }
                }
            }
        }
    } catch (_) {}

    return { cw, channelId, gameId };
}

function resolvePlayerMeta(rawName, displayName, matchCtx = null) {
    const candidate = !isGenericPlayerName(rawName) ? rawName : (!isGenericPlayerName(displayName) ? displayName : '');
    if (!candidate) return { rank: 'unranked', flag: '' };

    const FCADE = (typeof window !== 'undefined' && window.CerberusFCADE) ? window.CerberusFCADE : null;
    let lookupName = String(candidate).trim();
    let normFn = (s) => String(s || '').trim();
    try {
        const { normalizeUsername } = require('./utils.js');
        if (typeof normalizeUsername === 'function') {
            normFn = normalizeUsername;
            lookupName = normalizeUsername(lookupName) || lookupName;
        }
    } catch (_) {}
    const normLower = lookupName.toLowerCase();

    let flag = '';
    const userObj = lookupGlobalUser(FCADE, lookupName);
    if (userObj?.country?.iso_code) {
        flag = String(userObj.country.iso_code).trim().toUpperCase();
    }

    let rank = 'unranked';
    let ctx = matchCtx;
    if (!ctx) ctx = resolveMatchContext(FCADE, candidate, '');
    const activeGameId = ctx?.gameId || null;

    try {
        const { getPlayerRankLetter, parseRankLetter, RANK_IMG_MAP } = require('./elo.js');
        const { RankCache } = require('./api.js');
        if (typeof getPlayerRankLetter === 'function') {
            const letter = getPlayerRankLetter(lookupName, FCADE, activeGameId, RankCache);
            if (letter && ['S', 'A', 'B', 'C', 'D', 'E'].includes(String(letter).toUpperCase())) {
                rank = String(letter).toUpperCase();
            }
        }
        if (rank === 'unranked' && userObj?.channelRank && typeof userObj.channelRank === 'object' && typeof parseRankLetter === 'function') {
            const keys = [ctx?.channelId, activeGameId].filter(Boolean);
            for (const k of keys) {
                if (k in userObj.channelRank && userObj.channelRank[k] !== 0 && userObj.channelRank[k] !== '0') {
                    const parsed = parseRankLetter(userObj.channelRank[k]);
                    if (parsed) { rank = parsed; break; }
                }
            }
        }
        if ((rank === 'unranked' || !flag) && typeof document !== 'undefined') {
            const scope = ctx?.cw || document;
            const rows = scope.querySelectorAll('.matchItem .playerInfo, .userItem');
            for (const row of rows) {
                const pNameEl = row.querySelector('.playerName');
                const pText = normFn(pNameEl?.textContent || (typeof pNameEl?.getAttribute === 'function' ? pNameEl.getAttribute('title') : '') || '').toLowerCase();
                if (pText !== normLower) continue;

                if (rank === 'unranked') {
                    const rImg = row.querySelector('.playerRank img, .rankWrapper img, .rank img');
                    if (rImg) {
                        const src = rImg.src || (typeof rImg.getAttribute === 'function' ? rImg.getAttribute('src') : '') || '';
                        const m = src.match(/rank(\d+)\.png/i);
                        if (m && m[1] !== '0' && RANK_IMG_MAP?.[`rank${m[1]}`]) {
                            rank = RANK_IMG_MAP[`rank${m[1]}`];
                        } else {
                            const rTitle = (typeof rImg.getAttribute === 'function' ? rImg.getAttribute('title') : '') || rImg.title || '';
                            const tm = rTitle.match(/^Rank\s+([EDCBAS])$/i);
                            if (tm) rank = tm[1].toUpperCase();
                        }
                    }
                    if (rank === 'unranked') {
                        const rBox = row.querySelector('.playerRank, .rankWrapper');
                        const bTitle = rBox ? ((typeof rBox.getAttribute === 'function' ? rBox.getAttribute('title') : '') || rBox.title || '') : '';
                        const bm = bTitle.match(/^Rank\s+([EDCBAS])$/i);
                        if (bm) rank = bm[1].toUpperCase();
                    }
                }
                if (!flag) {
                    const flagEl = row.querySelector('.playerFlag, .flagWrapper');
                    const bg = flagEl?.style?.backgroundImage || (typeof flagEl?.getAttribute === 'function' ? flagEl.getAttribute('style') : '') || '';
                    const fm = bg.match(/flags\/([a-z]{2})\.png/i);
                    if (fm && fm[1]) flag = fm[1].toUpperCase();
                }
                if (rank !== 'unranked' && flag) break;
            }
        }
    } catch (_) {}

    return { rank, flag };
}

function resolveAssetsDir() {
    const obsDir = require('./stream_score.js').resolveObsDir();
    return path.join(obsDir, 'cerberus_assets');
}

function findCustomAssetFile(kind) {
    if (kind !== 'logo' && kind !== 'banner') return null;
    try {
        const dir = resolveAssetsDir();
        if (!fs.existsSync(dir)) return null;
        for (let i = 0; i < ASSET_EXTS.length; i++) {
            const p = path.join(dir, `${kind}${ASSET_EXTS[i]}`);
            if (fs.existsSync(p)) {
                const stat = fs.statSync(p);
                if (stat.isFile()) return { path: p, ext: ASSET_EXTS[i], mtime: Math.floor(stat.mtimeMs) };
            }
        }
    } catch (_) {}
    return null;
}

function hasCustomAsset(kind) {
    return Boolean(findCustomAssetFile(kind));
}

function clearCustomAssetVariants(dir, kind) {
    for (let i = 0; i < ASSET_EXTS.length; i++) {
        const p = path.join(dir, `${kind}${ASSET_EXTS[i]}`);
        try { if (fs.existsSync(p)) fs.unlinkSync(p); } catch (_) {}
    }
}

function saveCustomAsset(kind, buffer, ext) {
    if (kind !== 'logo' && kind !== 'banner') return false;
    const normExt = String(ext || '.png').toLowerCase();
    const safeExt = ASSET_MIME[normExt] ? normExt : '.png';
    try {
        const dir = resolveAssetsDir();
        fs.mkdirSync(dir, { recursive: true });
        clearCustomAssetVariants(dir, kind);
        fs.writeFileSync(path.join(dir, `${kind}${safeExt}`), buffer);
        broadcast(true);
        return true;
    } catch (err) {
        console.error('[Cerberus OBS Overlay] Failed to save custom asset:', err);
        return false;
    }
}

function deleteCustomAsset(kind) {
    if (kind !== 'logo' && kind !== 'banner') return false;
    try {
        const dir = resolveAssetsDir();
        if (fs.existsSync(dir)) clearCustomAssetVariants(dir, kind);
        broadcast(true);
        return true;
    } catch (_) {
        return false;
    }
}

function resolveWaitingQueue(st, maxItems = 5) {
    const out = [];
    try {
        const { CerberusData } = require('./state.js');
        if (!Array.isArray(CerberusData?.liveQueue)) return out;
        const activeSet = new Set([
            (st.rawP1Name || '').trim().toLowerCase(),
            (st.rawP2Name || '').trim().toLowerCase(),
            (st.p1Name || '').trim().toLowerCase(),
            (st.p2Name || '').trim().toLowerCase()
        ].filter(Boolean));

        for (let i = 0; i < CerberusData.liveQueue.length; i++) {
            const q = CerberusData.liveQueue[i];
            if (!q || q.played || !q.name) continue;
            const clean = String(q.name).trim();
            if (!activeSet.has(clean.toLowerCase())) {
                out.push(clean);
                if (out.length >= maxItems) break;
            }
        }
    } catch (_) {}
    return out;
}

function resolveNextInQueue(st) {
    const list = resolveWaitingQueue(st, 1);
    return list.length > 0 ? list[0] : '';
}

function getOverlayLabels() {
    try {
        const { t } = require('./locales.js');
        if (typeof t === 'function') {
            return {
                next: t('queue.obsNextLabel'),
                champ: t('queue.obsChampLabel'),
                matchPoint: t('queue.matchPoint'),
                setWinner: t('queue.obsSetWinner'),
                queueTitle: t('queue.obsQueueTitle'),
                chatTitle: t('queue.obsChatTitle'),
                liveBadge: t('queue.obsLiveBadge'),
                queueCmd: t('queue.obsQueueCmd'),
                emptyQueue: t('queue.obsEmptyQueue')
            };
        }
    } catch (_) {}
    return {
        next: 'PRÓXIMO',
        champ: 'CAMPEÃO',
        matchPoint: 'MATCH POINT',
        setWinner: 'VENCEDOR',
        queueTitle: 'MODO ARENA',
        chatTitle: 'CHAT DA LIVE',
        liveBadge: 'AO VIVO',
        queueCmd: '!join no chat',
        emptyQueue: 'FILA VAZIA — DIGITE !JOIN'
    };
}

function buildOverlayPayload() {
    const cfg = getLiveQueueCfg();
    let st = {};
    try {
        st = require('./stream_score.js').getState();
    } catch (_) {}

    const FCADE = (typeof window !== 'undefined' && window.CerberusFCADE) ? window.CerberusFCADE : null;
    const matchCtx = resolveMatchContext(FCADE, st.rawP1Name || st.p1Name, st.rawP2Name || st.p2Name);
    const p1Meta = resolvePlayerMeta(st.rawP1Name, st.p1Name, matchCtx);
    const p2Meta = resolvePlayerMeta(st.rawP2Name, st.p2Name, matchCtx);
    const winnerStays = cfg.winnerStaysEnabled === true && st.winnerStaysEnabled === true;

    const totalP1 = Number(st.totalP1) || 0;
    const totalP2 = Number(st.totalP2) || 0;
    const hasActiveMatch = (!isGenericPlayerName(st.rawP1Name) && !isGenericPlayerName(st.rawP2Name)) || totalP1 > 0 || totalP2 > 0;

    const queueList = resolveWaitingQueue(st, 5);
    const logoAsset = findCustomAssetFile('logo');
    const bannerAsset = findCustomAssetFile('banner');

    return {
        p1: {
            name: st.p1Name || 'P1',
            rawName: st.rawP1Name || 'P1',
            score: totalP1,
            rank: p1Meta.rank,
            flag: p1Meta.flag
        },
        p2: {
            name: st.p2Name || 'P2',
            rawName: st.rawP2Name || 'P2',
            score: totalP2,
            rank: p2Meta.rank,
            flag: p2Meta.flag
        },
        ft: Number(st.effectiveFt) || 0,
        vsDisplay: st.vsDisplay || 'VS',
        theme: resolveThemeId(cfg.obsOverlayTheme),
        customLabel: String(cfg.obsOverlayCustomLabel || '').trim(),
        matchPointSide: st.matchPointSide || null,
        winnerSide: st.winnerSide || null,
        nextPlayer: queueList.length > 0 ? queueList[0] : '',
        queueList,
        kingName: winnerStays ? (st.kingName || '') : '',
        kingStreak: winnerStays ? (Number(st.kingStreak) || 0) : 0,
        showSubbar: cfg.obsOverlayShowSubbar === true,
        visible: !(cfg.obsOverlayAutoHide === true) || hasActiveMatch,
        frame: {
            camRatio: cfg.obsFrameCamRatio === '4:3' ? '4:3' : '16:9',
            middleMode: cfg.obsFrameMiddleMode || 'queue',
            customSubMode: cfg.obsFrameCustomSubMode || 'text',
            customHeader: cfg.obsFrameCustomHeader !== undefined ? String(cfg.obsFrameCustomHeader) : 'AVISOS DA LIVE',
            customPill: cfg.obsFrameCustomPill !== undefined ? String(cfg.obsFrameCustomPill) : 'INFO',
            customText: String(cfg.obsFrameCustomText || ''),
            camName: String(cfg.obsFrameCamName || ''),
            brandTitle: cfg.obsFrameBrandTitle !== undefined ? String(cfg.obsFrameBrandTitle) : 'FIGHTCADEPLUS',
            brandSub: cfg.obsFrameBrandSub !== undefined ? String(cfg.obsFrameBrandSub) : 'STREAM EDITION',
            socials: [
                String(cfg.obsFrameSocial1 || ''),
                String(cfg.obsFrameSocial2 || ''),
                String(cfg.obsFrameSocial3 || '')
            ],
            footerText: String(cfg.obsFrameFooterText || ''),
            hideLogo: cfg.obsFrameHideLogo === true,
            logoUrl: logoAsset ? `/custom_asset/logo?v=${logoAsset.mtime}` : '/default_logo.png',
            bannerUrl: bannerAsset ? `/custom_asset/banner?v=${bannerAsset.mtime}` : ''
        },
        labels: getOverlayLabels()
    };
}

function broadcast(force = false) {
    if (sseClients.size === 0) return;
    let json = '';
    try {
        json = JSON.stringify(buildOverlayPayload());
    } catch (_) {
        return;
    }
    if (!force && json === lastPayloadJson) return;
    lastPayloadJson = json;

    const frame = `data: ${json}\n\n`;
    for (const client of sseClients) {
        try {
            client.write(frame);
        } catch (_) {
            sseClients.delete(client);
            try { client.end(); } catch (__) {}
        }
    }
}

function serveFileWithRange(req, res, filePath, contentType, cacheControl) {
    fs.stat(filePath, (err, stats) => {
        if (err || !stats.isFile()) {
            res.writeHead(404);
            res.end('Not Found');
            return;
        }
        const total = stats.size;
        const range = req.headers.range;
        if (range) {
            const match = /^bytes=(\d*)-(\d*)$/.exec(String(range).trim());
            if (!match) {
                res.writeHead(416, { 'Content-Range': `bytes */${total}` });
                res.end();
                return;
            }
            const start = match[1] ? parseInt(match[1], 10) : 0;
            const end = match[2] ? Math.min(total - 1, parseInt(match[2], 10)) : (total - 1);
            if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= total) {
                res.writeHead(416, { 'Content-Range': `bytes */${total}` });
                res.end();
                return;
            }
            res.writeHead(206, {
                'Content-Range': `bytes ${start}-${end}/${total}`,
                'Accept-Ranges': 'bytes',
                'Content-Length': (end - start) + 1,
                'Content-Type': contentType,
                'Cache-Control': cacheControl
            });
            if (req.method === 'HEAD') {
                res.end();
                return;
            }
            fs.createReadStream(filePath, { start, end }).pipe(res);
            return;
        }

        res.writeHead(200, {
            'Content-Length': total,
            'Accept-Ranges': 'bytes',
            'Content-Type': contentType,
            'Cache-Control': cacheControl
        });
        if (req.method === 'HEAD') {
            res.end();
            return;
        }
        fs.createReadStream(filePath).pipe(res);
    });
}

function handleRequest(req, res) {
    const reqUrl = (req.url || '/').split('?')[0];

    if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405);
        res.end('Method Not Allowed');
        return;
    }

    if (reqUrl === '/' || reqUrl === '/scoreboard') {
        let queryTheme = '';
        try {
            queryTheme = new URL(req.url, 'http://127.0.0.1').searchParams.get('theme') || '';
        } catch (_) {}
        const themeId = resolveThemeId(queryTheme || getLiveQueueCfg().obsOverlayTheme);
        fs.readFile(OVERLAY_THEMES[themeId], (err, buf) => {
            if (err) {
                res.writeHead(404);
                res.end('Overlay HTML not found');
                return;
            }
            res.writeHead(200, {
                'Content-Type': 'text/html; charset=utf-8',
                'Cache-Control': 'no-cache'
            });
            res.end(req.method === 'HEAD' ? undefined : buf);
        });
        return;
    }

    if (reqUrl === '/full') {
        fs.readFile(FRAME_HTML_PATH, (err, buf) => {
            if (err) {
                res.writeHead(404);
                res.end('Frame HTML not found');
                return;
            }
            res.writeHead(200, {
                'Content-Type': 'text/html; charset=utf-8',
                'Cache-Control': 'no-cache'
            });
            res.end(req.method === 'HEAD' ? undefined : buf);
        });
        return;
    }

    if (reqUrl === '/default_logo.png') {
        fs.readFile(DEFAULT_LOGO_PATH, (err, buf) => {
            if (err) {
                res.writeHead(404);
                res.end('Default logo not found');
                return;
            }
            res.writeHead(200, {
                'Content-Type': 'image/png',
                'Cache-Control': 'public, max-age=86400'
            });
            res.end(req.method === 'HEAD' ? undefined : buf);
        });
        return;
    }

    if (reqUrl === '/custom_asset/logo' || reqUrl === '/custom_asset/banner') {
        const kind = reqUrl.endsWith('/logo') ? 'logo' : 'banner';
        const asset = findCustomAssetFile(kind);
        if (!asset) {
            res.writeHead(404);
            res.end('Asset not found');
            return;
        }
        fs.readFile(asset.path, (err, buf) => {
            if (err) {
                res.writeHead(404);
                res.end('Asset not found');
                return;
            }
            res.writeHead(200, {
                'Content-Type': ASSET_MIME[asset.ext] || 'application/octet-stream',
                'Cache-Control': 'no-store'
            });
            res.end(req.method === 'HEAD' ? undefined : buf);
        });
        return;
    }

    if (reqUrl === '/state') {
        const json = JSON.stringify(buildOverlayPayload());
        res.writeHead(200, {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store'
        });
        res.end(req.method === 'HEAD' ? undefined : json);
        return;
    }

    if (reqUrl === '/events') {
        res.writeHead(200, {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-cache, no-transform',
            'Connection': 'keep-alive',
            'Access-Control-Allow-Origin': '*'
        });
        sseClients.add(res);
        try {
            const initJson = JSON.stringify(buildOverlayPayload());
            lastPayloadJson = initJson;
            res.write(`data: ${initJson}\n\n`);
        } catch (_) {}

        req.on('close', () => {
            sseClients.delete(res);
        });
        return;
    }

    if (reqUrl.startsWith('/vortex_ring/')) {
        const fileName = reqUrl.slice('/vortex_ring/'.length);
        if (!VORTEX_FILE_RE.test(fileName)) {
            res.writeHead(403);
            res.end('Forbidden');
            return;
        }
        const filePath = path.join(VORTEX_DIR, fileName);
        serveFileWithRange(req, res, filePath, 'video/webm', 'public, max-age=86400');
        return;
    }

    if (reqUrl.startsWith('/championship_crest/')) {
        const fileName = reqUrl.slice('/championship_crest/'.length);
        if (!CREST_FILE_RE.test(fileName)) {
            res.writeHead(403);
            res.end('Forbidden');
            return;
        }
        const filePath = path.join(CREST_DIR, fileName);
        serveFileWithRange(req, res, filePath, 'video/webm', 'public, max-age=86400');
        return;
    }

    if (reqUrl.startsWith('/sanwa_button/')) {
        const fileName = reqUrl.slice('/sanwa_button/'.length);
        if (!SANWA_FILE_RE.test(fileName)) {
            res.writeHead(403);
            res.end('Forbidden');
            return;
        }
        const filePath = path.join(SANWA_DIR, fileName);
        serveFileWithRange(req, res, filePath, 'image/svg+xml; charset=utf-8', 'public, max-age=86400');
        return;
    }

    if (reqUrl.startsWith('/sfx/')) {
        const fileName = reqUrl.slice('/sfx/'.length);
        if (!SFX_FILE_RE.test(fileName)) {
            res.writeHead(403);
            res.end('Forbidden');
            return;
        }
        const filePath = path.join(SFX_DIR, fileName);
        serveFileWithRange(req, res, filePath, 'audio/mpeg', 'public, max-age=86400');
        return;
    }

    if (reqUrl.startsWith('/flags/')) {
        const fileName = reqUrl.slice('/flags/'.length).toLowerCase();
        if (!FLAG_FILE_RE.test(fileName)) {
            res.writeHead(403);
            res.end('Forbidden');
            return;
        }
        const filePath = path.join(FLAGS_DIR, fileName);
        fs.readFile(filePath, (err, buf) => {
            if (err) {
                res.writeHead(404);
                res.end('Flag not found');
                return;
            }
            res.writeHead(200, {
                'Content-Type': 'image/png',
                'Cache-Control': 'public, max-age=86400'
            });
            res.end(req.method === 'HEAD' ? undefined : buf);
        });
        return;
    }

    res.writeHead(404);
    res.end('Not Found');
}

function tryListen(portIndex, basePort) {
    if (!server || portIndex >= MAX_PORT_ATTEMPTS) return;
    const candidatePort = basePort + portIndex;

    const onError = (err) => {
        if (err && err.code === 'EADDRINUSE' && portIndex + 1 < MAX_PORT_ATTEMPTS) {
            tryListen(portIndex + 1, basePort);
        } else {
            console.error('[Cerberus OBS Overlay] Failed to bind local server:', err?.message || err);
        }
    };

    server.once('error', onError);
    server.listen(candidatePort, '127.0.0.1', () => {
        server.removeListener('error', onError);
        boundPort = candidatePort;
        broadcast(true);
    });
}

function start() {
    if (server) return getUrl();

    const cfg = getLiveQueueCfg();
    const rawPort = parseInt(cfg.obsOverlayPort, 10);
    const basePort = (Number.isFinite(rawPort) && rawPort >= 1024 && rawPort <= 65530) ? rawPort : DEFAULT_PORT;

    server = http.createServer(handleRequest);
    tryListen(0, basePort);

    try {
        const StreamScore = require('./stream_score.js');
        if (typeof StreamScore.subscribe === 'function') {
            unsubScore = StreamScore.subscribe(() => broadcast());
        }
    } catch (_) {}

    if (syncTimer) clearInterval(syncTimer);
    syncTimer = setInterval(() => {
        if (sseClients.size > 0) broadcast();
    }, 2000);

    if (keepaliveTimer) clearInterval(keepaliveTimer);
    keepaliveTimer = setInterval(() => {
        if (sseClients.size === 0) return;
        for (const client of sseClients) {
            try { client.write(': keepalive\n\n'); } catch (_) { sseClients.delete(client); }
        }
    }, 25000);

    return getUrl();
}

function stop() {
    if (unsubScore) {
        try { unsubScore(); } catch (_) {}
        unsubScore = null;
    }
    if (syncTimer) {
        clearInterval(syncTimer);
        syncTimer = null;
    }
    if (keepaliveTimer) {
        clearInterval(keepaliveTimer);
        keepaliveTimer = null;
    }
    for (const client of sseClients) {
        try { client.end(); } catch (_) {}
    }
    sseClients.clear();
    lastPayloadJson = '';

    if (server) {
        try { server.close(); } catch (_) {}
        server = null;
    }
    boundPort = null;
}

function isRunning() {
    return Boolean(server && boundPort);
}

function getPort() {
    return boundPort;
}

function getUrl() {
    if (!boundPort) return '';
    return `http://127.0.0.1:${boundPort}/scoreboard`;
}

function getFrameUrl() {
    if (!boundPort) return '';
    return `http://127.0.0.1:${boundPort}/full`;
}

module.exports = {
    start,
    stop,
    isRunning,
    getPort,
    getUrl,
    getFrameUrl,
    broadcast,
    buildOverlayPayload,
    resolveAssetsDir,
    saveCustomAsset,
    deleteCustomAsset,
    hasCustomAsset,
    setConfigOverride
};
