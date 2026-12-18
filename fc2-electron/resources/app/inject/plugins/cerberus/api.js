// cerberus/api.js

const fs = require('fs');
const path = require('path');
const { atomicWriteJSON, safeLoadJSON } = require('./state.js');

const rankingsPath = path.join(__dirname, '..', 'cerberus_rankings.json');
const SYNC_ICON_HTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg>';

function getPlayerRankNumber(p, gameId) {
    if (!p) return null;
    
    // 0. Channel Rank for specified gameId (Fightcade client in-memory structure)
    if (gameId && p.channelRank && typeof p.channelRank === 'object' && typeof p.channelRank[gameId] === 'number') {
        return p.channelRank[gameId];
    }

    // 1. Nested inside p.gameinfo[gameId].rank for specified gameId (REST API structure)
    if (gameId && p.gameinfo && p.gameinfo[gameId] && typeof p.gameinfo[gameId].rank === 'number') {
        return p.gameinfo[gameId].rank;
    }

    // 2. Direct property on p.game for matching gameId
    if (gameId && p.game && (p.game.id === gameId || p.game.gameid === gameId) && typeof p.game.rank === 'number') {
        return p.game.rank;
    }

    // 3. Fallbacks ONLY when no specific gameId was requested
    if (!gameId) {
        if (typeof p.rank === 'number') return p.rank;
        if (p.channelRank && typeof p.channelRank === 'object') {
            for (const ch in p.channelRank) {
                if (typeof p.channelRank[ch] === 'number') return p.channelRank[ch];
            }
        }
        if (p.gameinfo) {
            for (const gId in p.gameinfo) {
                if (p.gameinfo[gId] && typeof p.gameinfo[gId].rank === 'number') {
                    return p.gameinfo[gId].rank;
                }
            }
        }
        const r = p.rank_letter || p.rank_name || p.tier || p.title || p.rank;
        if (r !== null && r !== undefined) {
            const rStr = String(r).toUpperCase().trim();
            if (rStr.includes('RANK S') || rStr === 'S') return 6;
            if (rStr.includes('RANK A') || rStr === 'A') return 5;
            if (rStr.includes('RANK B') || rStr === 'B') return 4;
            if (rStr.includes('RANK C') || rStr === 'C') return 3;
            if (rStr.includes('RANK D') || rStr === 'D') return 2;
            if (rStr.includes('RANK E') || rStr === 'E') return 1;
            const num = parseInt(rStr);
            if (!isNaN(num)) return num;
        }
    }

    return null;
}

function isRankAllowed(p, syncTarget, gameId) {
    if (!p || !syncTarget) return true;
    let num = getPlayerRankNumber(p, gameId);
    if (num === null || num === undefined) {
        if (typeof p.rank === 'number') num = p.rank;
        else if (typeof p.game?.rank === 'number') num = p.game.rank;
    }
    if (num === null || num === undefined) return true;

    // Fightcade API Rank Scale: 6=Rank S, 5=Rank A, 4=Rank B, 3=Rank C, 2=Rank D, 1=Rank E
    if (syncTarget === 'rankA' && num <= 4) return false; // Stop at Rank B (4) or lower
    if (syncTarget === 'rankB' && num <= 3) return false; // Stop at Rank C (3) or lower
    if (syncTarget === 'rankC' && num <= 2) return false; // Stop at Rank D (2) or lower

    return true;
}

let _rankSaveTimeout = null;

function getPreviousUserPosition(rankCacheData, gameId, username, CerberusData) {
    if (!gameId || !username) return null;
    const key = String(username).toLowerCase().trim();
    if (CerberusData && typeof CerberusData.getUserPositionHistory === 'function') {
        const hist = CerberusData.getUserPositionHistory(gameId, key);
        if (Array.isArray(hist) && hist.length > 0) {
            const last = hist[hist.length - 1];
            if (last && typeof last.pos === 'number' && last.pos > 0) return last.pos;
        }
    }
    const cached = rankCacheData && rankCacheData[gameId] && rankCacheData[gameId].players
        ? rankCacheData[gameId].players[key]
        : null;
    return (typeof cached === 'number' && cached > 0) ? cached : null;
}

function buildRankDeltaFeedback(prevPos, newPos, rankLetter, elo, userDisplay, t) {
    const hasPrev = typeof prevPos === 'number' && prevPos > 0;
    const delta = hasPrev ? (prevPos - newPos) : null;
    const tr = typeof t === 'function' ? t : ((k) => k);

    let type = 'success';
    let badge = `#${newPos}`;
    let badgeTone = 'info';
    let movementText = tr('profile.rankFirstSync');

    if (delta !== null) {
        if (delta > 0) {
            type = 'rank-up';
            badge = `▲ +${delta}`;
            badgeTone = 'up';
            movementText = delta === 1 ? tr('profile.rankUpSingle') : tr('profile.rankUpPlural', { count: delta });
        } else if (delta < 0) {
            type = 'rank-down';
            badge = `▼ ${delta}`;
            badgeTone = 'down';
            movementText = delta === -1 ? tr('profile.rankDownSingle') : tr('profile.rankDownPlural', { count: Math.abs(delta) });
        } else {
            type = 'success';
            badge = `= #${newPos}`;
            badgeTone = 'neutral';
            movementText = tr('profile.rankUnchanged');
        }
    }

    const desc = userDisplay ? `${userDisplay} · ${movementText}` : movementText;
    const chips = [
        (hasPrev && prevPos !== newPos) ? `#${prevPos} → #${newPos}` : `#${newPos}`,
        ...(rankLetter ? [`Rank ${rankLetter}`] : []),
        ...(elo ? [`${elo} Elo`] : [])
    ];

    return { delta, type, badge, badgeTone, movementText, desc, chips };
}

const RankCache = {
    data: {}, isSyncing: false, _abortController: null, _autoSyncDate: null,

    load() { this.data = safeLoadJSON(rankingsPath, null) || {}; },
    save() {
        clearTimeout(_rankSaveTimeout);
        _rankSaveTimeout = setTimeout(() => {
            atomicWriteJSON(rankingsPath, this.data).catch(() => { });
        }, 500);
    },
    clearRankings() {
        clearTimeout(_rankSaveTimeout);
        this.data = {};
        atomicWriteJSON(rankingsPath, this.data).catch(() => { });
        const { clearEloMemoCache } = require('./elo.js');
        if (typeof clearEloMemoCache === 'function') clearEloMemoCache();
    },
    cancelSync() {
        if (this._abortController) this._abortController.abort();
        const { getActiveChannelWrapper } = require('./utils.js');
        const { setSyncBtnState } = require('./ui.js');
        const cw = getActiveChannelWrapper();
        const btn = cw ? cw.querySelector('.cerb-sync-btn') : document.querySelector('.cerb-sync-btn');
        if (btn) {
            btn.classList.remove('syncing');
            btn.innerHTML = SYNC_ICON_HTML;
            setSyncBtnState(btn, false);
        }
    },

    _evictOldEntries(maxGames = 5) {
        const entries = Object.entries(this.data); if (entries.length <= maxGames) return;
        entries.sort((a, b) => (b[1].lastUpdate || 0) - (a[1].lastUpdate || 0));
        entries.slice(maxGames).forEach(entry => delete this.data[entry[0]]);
    },

    getPlayerTimePlayed(gameId, username) {
        if (!gameId || !username) return null;
        const t = this.data[gameId]?.playerTimes?.[String(username).toLowerCase()];
        return (typeof t === 'number' && !isNaN(t) && t >= 0) ? t : null;
    },

    getRank(gameId, username) {
        if (!gameId || !username || !this.data[gameId]) return null;
        return this.data[gameId].players[username.toLowerCase()] || null;
    },

    getRealElo(gameId, username) {
        if (!gameId || !username || !this.data[gameId]) return null;
        return this.data[gameId].playerElos?.[username.toLowerCase()] || null;
    },

    getPlayerRankLetter(gameId, username) {
        if (!gameId || !username || !this.data[gameId]) return null;
        return this.data[gameId].playerRanks?.[username.toLowerCase()] || null;
    },

    recordMatchRankUpdate(gameId, username, oldRankNum, newRankNum, rawElo) {
        if (!gameId || !username) return null;
        const userKey = String(username).toLowerCase().trim();
        if (!userKey) return null;

        const { parseRankLetter, clearEloMemoCache, ELO_RANGES } = require('./elo.js');
        const RANK_ORDER = { 'E': 1, 'D': 2, 'C': 3, 'B': 4, 'A': 5, 'S': 6 };

        const oldLetter = parseRankLetter(oldRankNum) || this.getPlayerRankLetter(gameId, userKey);
        const newLetter = parseRankLetter(newRankNum);

        let exactElo = (typeof rawElo === 'number' && rawElo > 0) ? Math.round(rawElo) : null;
        const hasTransition = Boolean(oldLetter && newLetter && oldLetter !== newLetter && RANK_ORDER[oldLetter] && RANK_ORDER[newLetter]);

        if (!exactElo && hasTransition) {
            const isPromo = RANK_ORDER[newLetter] > RANK_ORDER[oldLetter];
            const borderLetter = isPromo ? newLetter : oldLetter;
            const borderBase = ELO_RANGES[borderLetter]?.min || 1600;
            exactElo = isPromo ? Math.round(borderBase + 6) : Math.round(borderBase - 6);
        }

        if (!exactElo && !hasTransition) return null;

        if (!this.data[gameId]) {
            this.data[gameId] = {
                schemaVersion: 2,
                lastUpdate: 0,
                players: {},
                playerRanks: {},
                playerElos: {},
                rankCoverage: {},
                rankBounds: {},
                totalPlayers: 0,
                filter: { limit: 900 }
            };
        }

        const gameCache = this.data[gameId];
        if (!gameCache.playerRanks) gameCache.playerRanks = {};
        if (!gameCache.playerElos) gameCache.playerElos = {};

        if (newLetter) gameCache.playerRanks[userKey] = newLetter;
        if (exactElo) gameCache.playerElos[userKey] = exactElo;

        if (typeof clearEloMemoCache === 'function') clearEloMemoCache();
        this.save();

        return {
            username: userKey,
            oldLetter,
            newLetter,
            elo: exactElo,
            transitioned: hasTransition
        };
    },

    async syncUserRanking(gameId, targetUsername) {
        const { getActiveGameId, getActiveChannelWrapper, getLocalUsername, t } = require('./utils.js');
        const { fullChatScanScoped, updateSidebarScope } = require('./chat.js');
        const { CerberusData } = require('./state.js');
        const { parseRankLetter, clearEloMemoCache } = require('./elo.js');
        const { showSyncToast } = require('./ui.js');

        if (!gameId) return { success: false, reason: 'missing_game_id' };
        const userToFind = (targetUsername || getLocalUsername(window.CerberusFCADE) || '').toLowerCase().trim();
        if (!userToFind) return { success: false, reason: 'missing_username' };

        if (this.isSyncing) return { success: false, reason: 'sync_in_progress' };
        const prevPos = getPreviousUserPosition(this.data, gameId, userToFind, CerberusData);
        this.isSyncing = true;
        const controller = new AbortController();
        this._abortController = controller;
        const signal = controller.signal;

        if (typeof showSyncToast === 'function' && typeof t === 'function') {
            showSyncToast({
                id: 'sync-user',
                title: t('profile.toastTitle'),
                desc: t('profile.syncing'),
                type: 'sync',
                duration: 25000
            });
        }

        const maxLimit = 999;
        let offset = 0;
        let validPlayersFound = 0;
        let foundPlayer = null;
        let pagesFetched = 0;
        let hadHttpError = false;
        const maxPages = Math.ceil(maxLimit / 100);

        try {
            while (validPlayersFound < maxLimit && pagesFetched < maxPages) {
                if (signal.aborted) break;

                let res = await fetch('https://web.fightcade.com/api/', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    signal,
                    body: JSON.stringify({ req: "searchrankings", gameid: gameId, limit: 100, offset: offset, byElo: true, recent: true })
                });

                if (res.status === 429) {
                    markRateLimited(120);
                    await new Promise(resolve => {
                        const timeout = setTimeout(resolve, 10000);
                        signal.addEventListener('abort', () => { clearTimeout(timeout); resolve(); }, { once: true });
                    });
                    if (signal.aborted) break;
                    res = await fetch('https://web.fightcade.com/api/', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        signal,
                        body: JSON.stringify({ req: "searchrankings", gameid: gameId, limit: 100, offset: offset, byElo: true, recent: true })
                    });
                }

                if (res.status === 429 || res.status === 403) markRateLimited(120);
                if (!res.ok) { hadHttpError = true; break; }
                const players = (await res.json())?.results?.results || [];
                if (players.length === 0) break;

                pagesFetched++;

                for (const p of players) {
                    if (validPlayersFound >= maxLimit || !p.name) break;
                    validPlayersFound++;

                    const pName = p.name.toLowerCase().trim();
                    const playerRankNum = getPlayerRankNumber(p, gameId);
                    const rLetter = parseRankLetter(playerRankNum || p.game?.rank || p.rank);
                    const rawElo = p.game?.elo || p.elo || p.points || p.rating || (p.gameinfo && p.gameinfo[gameId] && p.gameinfo[gameId].elo) || null;

                    if (pName === userToFind) {
                        foundPlayer = {
                            position: validPlayersFound,
                            rankLetter: rLetter || null,
                            elo: (typeof rawElo === 'number' && rawElo > 0) ? Math.round(rawElo) : null
                        };
                        break;
                    }
                }

                if (foundPlayer) break;
                if (typeof showSyncToast === 'function' && typeof t === 'function' && validPlayersFound > 0) {
                    showSyncToast({
                        id: 'sync-user',
                        title: t('profile.toastTitle'),
                        desc: t('profile.syncScanning', { checked: validPlayersFound }),
                        type: 'sync',
                        duration: 25000,
                        silentHistory: true
                    });
                }
                offset += 100;
                await new Promise(resolve => {
                    const timeout = setTimeout(resolve, 250);
                    signal.addEventListener('abort', () => { clearTimeout(timeout); resolve(); }, { once: true });
                });
            }

            if (foundPlayer) {
                if (!this.data[gameId]) {
                    this.data[gameId] = {
                        schemaVersion: 2,
                        lastUpdate: 0,
                        players: {},
                        playerRanks: {},
                        playerElos: {},
                        rankCoverage: {},
                        rankBounds: {},
                        totalPlayers: 0,
                        filter: { limit: 900 }
                    };
                }
                const gameCache = this.data[gameId];
                if (!gameCache.players) gameCache.players = {};
                if (!gameCache.playerRanks) gameCache.playerRanks = {};
                if (!gameCache.playerElos) gameCache.playerElos = {};

                gameCache.players[userToFind] = foundPlayer.position;
                if (foundPlayer.rankLetter) gameCache.playerRanks[userToFind] = foundPlayer.rankLetter;
                if (foundPlayer.elo) gameCache.playerElos[userToFind] = foundPlayer.elo;

                CerberusData.recordUserPosition(gameId, userToFind, foundPlayer.position, foundPlayer.rankLetter, foundPlayer.elo);

                this.save();
                if (typeof clearEloMemoCache === 'function') clearEloMemoCache();

                const { ConfigManager } = require('./config.js');
                if (window.CerberusFCADE && ConfigManager?.getRuntimeConfig?.()) {
                    const cw = getActiveChannelWrapper();
                    if (cw) {
                        fullChatScanScoped(cw, window.CerberusFCADE, ConfigManager.getRuntimeConfig());
                        updateSidebarScope(cw.querySelector('.usersListWrapper'), window.CerberusFCADE, ConfigManager.getRuntimeConfig());
                    }
                }

                const fb = buildRankDeltaFeedback(prevPos, foundPlayer.position, foundPlayer.rankLetter, foundPlayer.elo, targetUsername || userToFind, t);
                if (typeof showSyncToast === 'function' && typeof t === 'function') {
                    showSyncToast({
                        id: 'sync-user',
                        title: t('profile.toastTitle'),
                        desc: fb.desc,
                        type: fb.type,
                        badge: fb.badge,
                        badgeTone: fb.badgeTone,
                        chips: fb.chips,
                        duration: 7000
                    });
                }
                return { success: true, ...foundPlayer, previousPosition: prevPos, delta: fb.delta };
            } else if (signal.aborted) {
                return { success: false, reason: 'aborted' };
            } else if (hadHttpError) {
                if (typeof showSyncToast === 'function' && typeof t === 'function') {
                    showSyncToast({
                        id: 'sync-user',
                        title: t('profile.toastTitle'),
                        desc: t('profile.syncError'),
                        type: 'error',
                        duration: 5000
                    });
                }
                return { success: false, reason: 'http_error' };
            } else {
                if (typeof showSyncToast === 'function' && typeof t === 'function') {
                    showSyncToast({
                        id: 'sync-user',
                        title: t('profile.toastTitle'),
                        desc: t('profile.syncNotFound'),
                        type: 'warn',
                        duration: 5000
                    });
                }
                return { success: false, reason: 'not_found_in_top_999', checkedPlayers: validPlayersFound };
            }
        } catch (err) {
            const isAbort = signal.aborted || err?.name === 'AbortError';
            if (!isAbort && typeof showSyncToast === 'function' && typeof t === 'function') {
                showSyncToast({
                    id: 'sync-user',
                    title: t('profile.toastTitle'),
                    desc: t('profile.syncError'),
                    type: 'error',
                    duration: 5000
                });
            }
            return { success: false, reason: isAbort ? 'aborted' : 'error', error: err?.message };
        } finally {
            if (this._abortController === controller) {
                this.isSyncing = false;
                this._abortController = null;
            }
        }
    },

    async syncRankings(gameId) {
        const { ConfigManager } = require('./config.js');
        const { t, getActiveGameId, getActiveChannelWrapper } = require('./utils.js');
        const { formatSyncRemaining, setSyncBtnState, showSyncToast } = require('./ui.js');
        const { fullChatScanScoped, updateSidebarScope } = require('./chat.js');

        if (!gameId) return;
        const lastSync = this.data[gameId]?.lastUpdate || 0; const cooldownMs = 30 * 60 * 1000;
        if (this.isSyncing) return;
        const remainingMs = cooldownMs - (Date.now() - lastSync);
        if (remainingMs > 0) {
            const waitMsg = typeof formatSyncRemaining === 'function'
                ? t('sync.waitRemaining', { time: formatSyncRemaining(remainingMs) })
                : t('sync.wait30');
            const cw = getActiveChannelWrapper();
            const btn = cw ? cw.querySelector('.cerb-sync-btn') : null;
            if (btn) setSyncBtnState(btn, true, remainingMs);
            if (typeof showSyncToast === 'function' && typeof t === 'function') {
                showSyncToast({
                    id: 'sync-rankings',
                    title: t('sync.toastTitle'),
                    desc: waitMsg,
                    type: 'warn',
                    duration: 4000
                });
            }
            return;
        }
        this.isSyncing = true;
        const controller = new AbortController();
        this._abortController = controller;
        const signal = controller.signal;

        if (typeof showSyncToast === 'function' && typeof t === 'function') {
            showSyncToast({
                id: 'sync-rankings',
                title: t('sync.toastTitle'),
                desc: t('sync.toastStarting'),
                type: 'sync',
                duration: 45000
            });
        }

        const initialGameId = gameId;
        let localSyncFeedback = null;
        let localSyncPos = null;
        const rawLimitSetting = String(ConfigManager.getSetting('rankings.limit') || '900');
        let targetLimit = 900;
        let syncRankCutoff = null;
        let progressLabel = '900';

        if (rawLimitSetting === 'rankA') {
            targetLimit = 9999; syncRankCutoff = 'rankA'; progressLabel = 'Rank A+';
        } else if (rawLimitSetting === 'rankB') {
            targetLimit = 9999; syncRankCutoff = 'rankB'; progressLabel = 'Rank B+';
        } else if (rawLimitSetting === 'rankC') {
            targetLimit = 9999; syncRankCutoff = 'rankC'; progressLabel = 'Rank C+';
        } else {
            targetLimit = parseInt(rawLimitSetting) || 900;
            progressLabel = String(targetLimit);
        }

        const cw = getActiveChannelWrapper();
        const btn = cw ? cw.querySelector('.cerb-sync-btn') : document.querySelector('.cerb-sync-btn');
        if (btn) {
            btn.classList.add('syncing');
            btn.innerHTML = '<span class="cerb-spin-icon"></span><span class="cerb-sync-progress">0/' + progressLabel + '</span>';
            btn.title = t ? t('sync.clickCancel') : 'Clique para cancelar';
        }

        let syncCompleted = false;
        let validPlayersFound = 0;
        let stopReason = 'natural_end';

        try {
            const RANK_ORDER = { 'S': 6, 'A': 5, 'B': 4, 'C': 3, 'D': 2, 'E': 1 };
        let offset = 0; let pagesFetched = 0; const maxPagesSafeguard = Math.max(50, Math.ceil(targetLimit / 100) + 10); const newCache = {};
        const playerRanks = {};
        const playerElos = {};
        const playerTimes = {};
        const rankBounds = {};
        const rankCoverage = {};
        let currentRankLetter = null;
        let currentRankWeight = null;
        let consecutiveEmptyPages = 0;
        let rankCutoffReached = false;
        syncCompleted = false;
        const { parseRankLetter, clearEloMemoCache } = require('./elo.js');

        while (validPlayersFound < targetLimit && !rankCutoffReached) {
            try {
                if (signal.aborted) { stopReason = 'aborted'; break; }
                if (getActiveGameId(window.CerberusFCADE) !== initialGameId) { stopReason = 'channel_changed'; break; }
                if (pagesFetched >= maxPagesSafeguard) { stopReason = 'max_pages'; break; }

                let res = await fetch('https://web.fightcade.com/api/', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    signal,
                    body: JSON.stringify({ req: "searchrankings", gameid: initialGameId, limit: 100, offset: offset, byElo: true, recent: true })
                });

                // [CERBERUS] Graceful HTTP 429 Rate-Limit Handling (10s cooldown retry)
                if (res.status === 429) {
                    markRateLimited(120);
                    await new Promise(resolve => { const timeout = setTimeout(resolve, 10000); signal.addEventListener('abort', () => { clearTimeout(timeout); resolve(); }, { once: true }); });
                    if (signal.aborted) { stopReason = 'aborted'; break; }
                    res = await fetch('https://web.fightcade.com/api/', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        signal,
                        body: JSON.stringify({ req: "searchrankings", gameid: initialGameId, limit: 100, offset: offset, byElo: true, recent: true })
                    });
                }

                if (res.status === 429 || res.status === 403) markRateLimited(120);
                if (!res.ok) { stopReason = 'http_error'; break; }
                const players = (await res.json())?.results?.results || [];
                if (players.length === 0) {
                    syncCompleted = true;
                    stopReason = 'natural_end';
                    break;
                }
                pagesFetched++;

                let addedThisPage = 0;
                for (const p of players) {
                    if (validPlayersFound >= targetLimit || !p.name) break;

                    const playerRankNum = getPlayerRankNumber(p, initialGameId);
                    const rLetter = parseRankLetter(playerRankNum || p.game?.rank || p.rank);

                    // Sync Limit Cutoff: stop when player rank falls outside target rank threshold
                    if (syncRankCutoff && !isRankAllowed(p, syncRankCutoff, initialGameId)) {
                        rankCutoffReached = true;
                        stopReason = 'rank_cutoff';
                        if (currentRankLetter && rankCoverage[currentRankLetter] && !rankCoverage[currentRankLetter].hasAnomaly && rankCoverage[currentRankLetter].stopReason !== 'order_anomaly') {
                            rankCoverage[currentRankLetter].complete = true;
                        }
                        break;
                    }

                    validPlayersFound++;
                    const pName = p.name.toLowerCase();
                    newCache[pName] = validPlayersFound;

                    // Capture real raw Elo if returned by Patreon/API
                    const rawElo = p.game?.elo || p.elo || p.points || p.rating || (p.gameinfo && p.gameinfo[initialGameId] && p.gameinfo[initialGameId].elo) || null;
                    if (typeof rawElo === 'number' && rawElo > 0) {
                        playerElos[pName] = Math.round(rawElo);
                    }
                    const rawTime = p.gameinfo?.[initialGameId]?.time_played ?? p.game?.time_played ?? p.time_played;
                    if (typeof rawTime === 'number' && !isNaN(rawTime) && rawTime >= 0) {
                        playerTimes[pName] = Math.round(rawTime);
                    }
                    
                    if (rLetter) {
                        playerRanks[pName] = rLetter;
                        const weight = RANK_ORDER[rLetter] || 0;

                        if (currentRankLetter === null) {
                            currentRankLetter = rLetter;
                            currentRankWeight = weight;
                            rankCoverage[rLetter] = {
                                firstPosition: validPlayersFound,
                                lastPosition: validPlayersFound,
                                firstPlayer: pName,
                                lastPlayer: pName,
                                complete: false,
                                stopReason: null
                            };
                        } else if (currentRankLetter === rLetter) {
                            rankCoverage[rLetter].lastPosition = validPlayersFound;
                            rankCoverage[rLetter].lastPlayer = pName;
                        } else if (weight < currentRankWeight) {
                            // Downward rank transition confirmed
                            if (rankCoverage[currentRankLetter] && rankCoverage[currentRankLetter].stopReason !== 'order_anomaly' && !rankCoverage[currentRankLetter].hasAnomaly) {
                                rankCoverage[currentRankLetter].complete = true;
                            }
                            currentRankLetter = rLetter;
                            currentRankWeight = weight;
                            if (!rankCoverage[rLetter]) {
                                rankCoverage[rLetter] = {
                                    firstPosition: validPlayersFound,
                                    lastPosition: validPlayersFound,
                                    firstPlayer: pName,
                                    lastPlayer: pName,
                                    complete: false,
                                    stopReason: null
                                };
                            } else {
                                rankCoverage[rLetter].lastPosition = validPlayersFound;
                                rankCoverage[rLetter].lastPlayer = pName;
                            }
                        } else {
                            // Order anomaly: rank climbed upwards
                            if (rankCoverage[currentRankLetter]) {
                                rankCoverage[currentRankLetter].complete = false;
                                rankCoverage[currentRankLetter].stopReason = 'order_anomaly';
                                rankCoverage[currentRankLetter].hasAnomaly = true;
                            }
                            currentRankLetter = rLetter;
                            currentRankWeight = weight;
                            if (!rankCoverage[rLetter]) {
                                rankCoverage[rLetter] = {
                                    firstPosition: validPlayersFound,
                                    lastPosition: validPlayersFound,
                                    firstPlayer: pName,
                                    lastPlayer: pName,
                                    complete: false,
                                    stopReason: 'order_anomaly',
                                    hasAnomaly: true
                                };
                            } else {
                                rankCoverage[rLetter].complete = false;
                                rankCoverage[rLetter].stopReason = 'order_anomaly';
                                rankCoverage[rLetter].hasAnomaly = true;
                            }
                        }

                        if (!rankBounds[rLetter]) rankBounds[rLetter] = { minPos: validPlayersFound, maxPos: validPlayersFound };
                        else rankBounds[rLetter].maxPos = validPlayersFound;
                    }
                    
                    addedThisPage++;
                }

                if (validPlayersFound >= targetLimit || rankCutoffReached) {
                    if (validPlayersFound >= targetLimit && !rankCutoffReached) {
                        stopReason = 'limit_reached';
                    }
                    syncCompleted = true;
                    break;
                }

                if (addedThisPage === 0) {
                    consecutiveEmptyPages++;
                } else {
                    consecutiveEmptyPages = 0;
                }

                if (consecutiveEmptyPages >= 3 || players.length < 100) {
                    syncCompleted = true;
                    stopReason = 'natural_end';
                    break;
                }
                offset += 100;

                if (btn) { const p = btn.querySelector('.cerb-sync-progress'); if (p) p.textContent = validPlayersFound + '/' + progressLabel; }

                // [CERBERUS] Adaptive Cloudflare Backoff (>900 users)
                // Offset < 900 (pages 1-9): Fast 2000ms delay
                // Offset >= 900 (pages 10+): +1000ms every 15 pages (up to 6000ms max)
                let delayMs = 2000;
                if (offset >= 900 && pagesFetched >= 9) {
                    const extraCycles = Math.floor((pagesFetched - 9) / 15);
                    delayMs = Math.min(2000 + (extraCycles + 1) * 1000, 6000);
                }

                await new Promise(resolve => { const timeout = setTimeout(resolve, delayMs); signal.addEventListener('abort', () => { clearTimeout(timeout); resolve(); }, { once: true }); });
            } catch (e) {
                stopReason = (signal.aborted || e?.name === 'AbortError') ? 'aborted' : 'error';
                break;
            }
        }

        if (stopReason === 'natural_end') {
            if (currentRankLetter && rankCoverage[currentRankLetter] && !rankCoverage[currentRankLetter].hasAnomaly && rankCoverage[currentRankLetter].stopReason !== 'order_anomaly') {
                rankCoverage[currentRankLetter].complete = true;
            }
        } else if (stopReason !== 'rank_cutoff') {
            if (currentRankLetter && rankCoverage[currentRankLetter] && !rankCoverage[currentRankLetter].complete) {
                rankCoverage[currentRankLetter].complete = false;
                rankCoverage[currentRankLetter].stopReason = stopReason;
            }
        }

        const previousData = this.data[initialGameId];
        const isFreshOrBetter = syncCompleted || !previousData || !previousData.totalPlayers || validPlayersFound >= previousData.totalPlayers;

        // [CERBERUS] Safe Overwrite: only replace if sync completed or provided a better/complete dataset
        if (Object.keys(newCache).length > 0 && isFreshOrBetter) {
            // [CERBERUS] Preserve confirmed rank boundaries from previous complete syncs
            // When a rank tier was previously completed (complete === true), its confirmed
            // lastPosition boundary is retained as a mathematical reference for Elo calculations
            // until replaced by another complete sync of that rank.
            // Player records (newCache) are always cleanly renewed with the fresh batch.
            if (previousData?.rankCoverage) {
                for (const letter of ['S', 'A', 'B', 'C', 'D', 'E']) {
                    const prevCov = previousData.rankCoverage[letter];
                    const newCov = rankCoverage[letter];
                    if (prevCov && prevCov.complete === true && typeof prevCov.lastPosition === 'number') {
                        if (!newCov) {
                            rankCoverage[letter] = {
                                firstPosition: prevCov.firstPosition,
                                lastPosition: prevCov.lastPosition,
                                complete: false,
                                preservedBoundary: true,
                                historicalLastPosition: prevCov.lastPosition
                            };
                            if (!rankBounds[letter] && previousData.rankBounds?.[letter]) {
                                rankBounds[letter] = { ...previousData.rankBounds[letter] };
                            }
                        } else if (newCov.complete !== true && newCov.stopReason !== 'order_anomaly' && !newCov.hasAnomaly) {
                            newCov.historicalLastPosition = prevCov.lastPosition;
                            newCov.preservedBoundary = true;
                            // Keep complete as false so partial rank remains incomplete
                            if (rankBounds[letter]) {
                                rankBounds[letter].historicalMaxPos = prevCov.lastPosition;
                            }
                        }
                    }
                }
            }

            this.data[initialGameId] = {
                schemaVersion: 2,
                lastUpdate: Date.now(),
                players: newCache,
                playerRanks: playerRanks,
                playerElos: playerElos,
                playerTimes: playerTimes,
                rankCoverage: rankCoverage,
                rankBounds: rankBounds,
                totalPlayers: validPlayersFound,
                filter: { limit: targetLimit }
            };
            this._evictOldEntries();
            this.save();
            if (typeof clearEloMemoCache === 'function') clearEloMemoCache();

            // [CERBERUS] Record local user position from fresh sync data
            try {
                const { getLocalUsername } = require('./utils.js');
                const localUserNick = getLocalUsername(window?.CerberusFCADE);
                if (localUserNick && newCache[localUserNick.toLowerCase()]) {
                    const freshPos = newCache[localUserNick.toLowerCase()];
                    const freshRank = playerRanks[localUserNick.toLowerCase()] || null;
                    const freshElo = playerElos[localUserNick.toLowerCase()] || null;
                    const { CerberusData } = require('./state.js');
                    const prevLocalPos = getPreviousUserPosition(previousData ? { [initialGameId]: previousData } : null, initialGameId, localUserNick, CerberusData);
                    CerberusData.recordUserPosition(initialGameId, localUserNick, freshPos, freshRank, freshElo);
                    localSyncPos = freshPos;
                    localSyncFeedback = buildRankDeltaFeedback(prevLocalPos, freshPos, freshRank, freshElo, null, t);
                }
            } catch (ePos) { }
        }
    } finally {
        if (this._abortController === controller) {
            this.isSyncing = false;
            this._abortController = null;
        }
        if (btn) {
            btn.classList.remove('syncing');
            btn.innerHTML = SYNC_ICON_HTML;
            const rem = cooldownMs - (Date.now() - (this.data[initialGameId]?.lastUpdate || 0));
            setSyncBtnState(btn, syncCompleted && rem > 0, rem);
        }
        if (typeof showSyncToast === 'function' && typeof t === 'function') {
            if (syncCompleted && validPlayersFound > 0) {
                if (localSyncFeedback && localSyncPos) {
                    showSyncToast({
                        id: 'sync-rankings',
                        title: t('sync.toastTitle'),
                        desc: `${t('sync.toastSuccessWithPos', { count: validPlayersFound, pos: localSyncPos })} · ${localSyncFeedback.movementText}`,
                        type: localSyncFeedback.type,
                        badge: localSyncFeedback.badge,
                        badgeTone: localSyncFeedback.badgeTone,
                        chips: localSyncFeedback.chips,
                        duration: 6500
                    });
                } else {
                    showSyncToast({
                        id: 'sync-rankings',
                        title: t('sync.toastTitle'),
                        desc: t('sync.toastSuccess', { count: validPlayersFound }),
                        type: 'success',
                        duration: 5000
                    });
                }
            } else if (stopReason === 'aborted' || stopReason === 'channel_changed') {
                showSyncToast({
                    id: 'sync-rankings',
                    title: t('sync.toastTitle'),
                    desc: t('sync.toastAborted'),
                    type: 'warn',
                    duration: 3000
                });
            } else if (stopReason === 'http_error' || stopReason === 'error') {
                showSyncToast({
                    id: 'sync-rankings',
                    title: t('sync.toastTitle'),
                    desc: t('sync.toastError'),
                    type: 'error',
                    duration: 5000
                });
            } else {
                const toast = document.getElementById('cerbToast_sync-rankings');
                if (toast && toast._dismissFn) toast._dismissFn();
            }
        }
        if (window.CerberusFCADE && ConfigManager.getRuntimeConfig()) {
            const cw = getActiveChannelWrapper();
            if (cw) {
                fullChatScanScoped(cw, window.CerberusFCADE, ConfigManager.getRuntimeConfig());
                updateSidebarScope(cw.querySelector('.usersListWrapper'), window.CerberusFCADE, ConfigManager.getRuntimeConfig());
            }
        }
    }
}
};

const profilesPath = path.join(__dirname, '..', 'cerberus_profiles.json');

const _h2hCache = new Map();
const _userQuarksCache = new Map();
const _userProfileCache = new Map();
const _inFlightH2H = new Map();
const _inFlightQuarks = new Map();
const _inFlightProfiles = new Map();

let _apiQueueChain = Promise.resolve();
let _lastApiDispatchMs = 0;

function _scheduleApiSlot(minGapMs = 300) {
    const waitTask = _apiQueueChain.then(async () => {
        const waitMs = Math.max(0, (_lastApiDispatchMs + minGapMs) - Date.now());
        if (waitMs > 0) {
            await new Promise(resolve => setTimeout(resolve, waitMs));
        }
        _lastApiDispatchMs = Date.now();
    });
    _apiQueueChain = waitTask.catch(() => {});
    return waitTask;
}

async function _postFightcadeApi(body, timeoutMs = 12000) {
    if (isRateLimited()) {
        return { ok: false, error: 'rate_limited', status: 429 };
    }

    await _scheduleApiSlot(300);

    if (isRateLimited()) {
        return { ok: false, error: 'rate_limited', status: 429 };
    }

    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    let timerId = null;
    try {
        const fetchOpts = {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        };
        if (controller) fetchOpts.signal = controller.signal;

        const timeoutPromise = new Promise((_, reject) => {
            timerId = setTimeout(() => {
                if (controller) {
                    try { controller.abort(); } catch (_) {}
                }
                const err = new Error('timeout');
                err.name = 'AbortError';
                reject(err);
            }, timeoutMs);
        });

        const res = await Promise.race([
            fetch('https://web.fightcade.com/api/', fetchOpts),
            timeoutPromise
        ]);

        if (res.status === 429 || res.status === 403) {
            markRateLimited(90);
            return { ok: false, error: 'rate_limited', status: res.status };
        }
        if (res.status === 503 || res.status === 504 || (res.status >= 520 && res.status <= 526)) {
            return { ok: false, error: 'timeout', status: res.status };
        }
        if (!res.ok) {
            return { ok: false, error: 'http_error', status: res.status };
        }

        const contentType = (res.headers?.get?.('content-type') || '').toLowerCase();
        if (contentType.includes('text/html')) {
            markRateLimited(60);
            return { ok: false, error: 'rate_limited', status: res.status || 403 };
        }

        let json;
        let parseTimerId = null;
        try {
            json = await Promise.race([
                res.json(),
                new Promise((_, reject) => {
                    parseTimerId = setTimeout(() => {
                        if (controller) {
                            try { controller.abort(); } catch (_) {}
                        }
                        const err = new Error('timeout');
                        err.name = 'AbortError';
                        reject(err);
                    }, Math.max(2000, Math.floor(timeoutMs / 2)));
                })
            ]);
        } catch (parseErr) {
            if (parseErr?.name === 'AbortError' || parseErr?.message === 'timeout') {
                return { ok: false, error: 'timeout' };
            }
            return { ok: false, error: 'http_error', status: res.status };
        } finally {
            if (parseTimerId !== null) clearTimeout(parseTimerId);
        }

        return { ok: true, json };
    } catch (err) {
        if (err?.name === 'AbortError' || err?.message === 'timeout') {
            return { ok: false, error: 'timeout' };
        }
        return { ok: false, error: 'network_error' };
    } finally {
        if (timerId !== null) clearTimeout(timerId);
    }
}

function _setBounded(map, key, val, max = 150) {
    if (map.has(key)) map.delete(key);
    else if (map.size >= max) {
        const oldestKey = map.keys().next().value;
        if (oldestKey !== undefined) map.delete(oldestKey);
    }
    map.set(key, val);
}

let _profilesData = null;
let _profileSaveTimeout = null;
let _rateLimitedUntil = 0;

function isRateLimited() {
    return Date.now() < _rateLimitedUntil;
}

function markRateLimited(seconds = 120) {
    _rateLimitedUntil = Math.max(_rateLimitedUntil, Date.now() + (seconds * 1000));
}

function _loadProfilesData() {
    if (_profilesData) return _profilesData;
    const loaded = safeLoadJSON(profilesPath, null);
    _profilesData = {
        createdDates: (loaded?.createdDates && typeof loaded.createdDates === 'object') ? loaded.createdDates : {},
        h2h: (loaded?.h2h && typeof loaded.h2h === 'object') ? loaded.h2h : {},
        quits: (loaded?.quits && typeof loaded.quits === 'object') ? loaded.quits : {}
    };
    return _profilesData;
}

function _pruneProfileBucket(bucket, maxEntries, maxAgeMs = 0) {
    if (!bucket || typeof bucket !== 'object') return;
    const now = Date.now();
    const keys = Object.keys(bucket);
    if (maxAgeMs > 0) {
        for (const k of keys) {
            if (now - (bucket[k]?.timestamp || 0) > maxAgeMs) delete bucket[k];
        }
    }
    const rem = Object.keys(bucket);
    if (rem.length > maxEntries) {
        rem.sort((a, b) => (bucket[a]?.timestamp || 0) - (bucket[b]?.timestamp || 0));
        rem.slice(0, rem.length - maxEntries).forEach(k => delete bucket[k]);
    }
}

function _saveProfilesData() {
    clearTimeout(_profileSaveTimeout);
    _profileSaveTimeout = setTimeout(() => {
        if (_profilesData) {
            _pruneProfileBucket(_profilesData.h2h, 500, 7 * 86400000);
            _pruneProfileBucket(_profilesData.quits, 500, 0);
            atomicWriteJSON(profilesPath, _profilesData).catch(() => {});
        }
    }, 500);
}

function _parseFightcadeDateMs(raw) {
    if (!raw) return null;
    if (typeof raw === 'number') {
        if (raw > 1e11) return raw;
        if (raw > 946684800) return raw * 1000;
        return null;
    }
    if (typeof raw === 'string') {
        const trimmed = raw.trim();
        if (/^\d+(\.\d+)?$/.test(trimmed)) {
            const num = parseFloat(trimmed);
            return num < 1e11 ? num * 1000 : num;
        }
        const parsed = Date.parse(trimmed);
        return isNaN(parsed) ? null : parsed;
    }
    if (typeof raw === 'object') {
        const inner = raw.$date ?? raw.time ?? raw.timestamp ?? null;
        if (inner) return _parseFightcadeDateMs(inner);
    }
    return null;
}

function getCachedUserCreatedMs(username) {
    if (!username) return null;
    const lower = String(username).toLowerCase().trim();
    const data = _loadProfilesData();
    if (data.createdDates[lower]) return data.createdDates[lower];
    const cached = _userProfileCache.get(lower);
    if (cached && cached.createdMs) return cached.createdMs;
    return null;
}

function _resolveH2HCacheKey(targetUsername, myUsername) {
    const lTarget = _normalizePlayerNick(targetUsername);
    let lMe = myUsername ? _normalizePlayerNick(myUsername) : '';
    if (!lMe) {
        const { getLocalUsername } = require('./utils.js');
        lMe = _normalizePlayerNick(getLocalUsername(window?.CerberusFCADE) || '');
    }
    return `${lTarget}:${lMe}`;
}

function getInFlightH2H(targetUsername, myUsername) {
    if (!targetUsername) return null;
    const cacheKey = _resolveH2HCacheKey(targetUsername, myUsername);
    return _inFlightH2H.get(cacheKey) || null;
}

function getInFlightUserProfile(username) {
    if (!username) return null;
    const lower = String(username).toLowerCase().trim();
    return _inFlightProfiles.get(lower) || null;
}

function getCachedH2H(targetUsername, myUsername) {
    if (!targetUsername) return null;
    const cacheKey = _resolveH2HCacheKey(targetUsername, myUsername);
    const mem = _h2hCache.get(cacheKey);
    if (mem && (Date.now() - mem.timestamp < 180000)) {
        return mem.data;
    }
    const data = _loadProfilesData();
    const diskEntry = data.h2h[cacheKey];
    if (diskEntry && diskEntry.data && diskEntry.data.h2h?.sets > 0 && (Date.now() - (diskEntry.timestamp || 0) < 7 * 86400000)) {
        _setBounded(_h2hCache, cacheKey, { data: diskEntry.data, timestamp: diskEntry.timestamp });
        return diskEntry.data;
    }
    return null;
}

async function fetchUserProfile(username) {
    if (!username) return null;
    const lower = String(username).toLowerCase().trim();
    const cachedMs = getCachedUserCreatedMs(lower);
    if (cachedMs) {
        return { createdMs: cachedMs, cached: true };
    }
    if (isRateLimited()) {
        return { error: 'rate_limited' };
    }
    if (_inFlightProfiles.has(lower)) {
        return _inFlightProfiles.get(lower);
    }

    const promise = (async () => {
        try {
            const apiRes = await _postFightcadeApi({ req: 'getuser', username: lower }, 10000);
            if (!apiRes.ok) {
                return { error: apiRes.error, status: apiRes.status };
            }
            const json = apiRes.json;
            const u = json?.user || json?.results || null;
            if (!u || typeof u !== 'object') return null;

            let createdRaw = u.date ?? u.created ?? u.registered ?? u.join_date ?? u.joined ?? u.member_since ?? u.since ?? u.created_at ?? u.regdate ?? null;
            let createdMs = _parseFightcadeDateMs(createdRaw);
            if (!createdMs && u._id) {
                const oid = typeof u._id === 'string' ? u._id : (u._id.$oid || '');
                if (/^[0-9a-fA-F]{24}$/.test(oid)) {
                    createdMs = parseInt(oid.substring(0, 8), 16) * 1000;
                }
            }
            if (createdMs) {
                const data = _loadProfilesData();
                data.createdDates[lower] = createdMs;
                _saveProfilesData();
            }
            const entry = { user: u, createdMs: createdMs || null, timestamp: Date.now() };
            _setBounded(_userProfileCache, lower, entry);
            return entry;
        } catch (e) {
            return null;
        } finally {
            _inFlightProfiles.delete(lower);
        }
    })();

    _inFlightProfiles.set(lower, promise);
    return promise;
}

async function fetchQuarksForUser(username, limit = 100, offset = 0, text = null, forceRefresh = false) {
    if (!username) return [];
    const lower = _normalizePlayerNick(username);
    const cleanText = text ? _normalizePlayerNick(text) : '';
    const cacheKey = `${lower}:${cleanText}:${offset}:${limit}`;
    if (!forceRefresh) {
        const cached = _userQuarksCache.get(cacheKey);
        if (cached && Date.now() - cached.timestamp < 180000) {
            return cached.rows;
        }
    }

    if (isRateLimited()) {
        return { error: 'rate_limited', rows: [] };
    }

    if (_inFlightQuarks.has(cacheKey)) {
        return _inFlightQuarks.get(cacheKey);
    }

    const promise = (async () => {
        try {
            const body = { req: 'searchquarks', username: lower, limit, offset };
            if (cleanText) body.text = cleanText;
            const apiRes = await _postFightcadeApi(body, 12000);
            if (!apiRes.ok) {
                return { error: apiRes.error, status: apiRes.status, rows: [] };
            }
            const json = apiRes.json;
            const rows = json?.results?.results || json?.results || json?.quarks || [];
            const validRows = Array.isArray(rows) ? rows : [];
            _setBounded(_userQuarksCache, cacheKey, { rows: validRows, timestamp: Date.now() });
            return validRows;
        } catch (e) {
            return { error: 'network_error', rows: [] };
        } finally {
            _inFlightQuarks.delete(cacheKey);
        }
    })();

    _inFlightQuarks.set(cacheKey, promise);
    return promise;
}

function _normalizePlayerNick(name) {
    if (!name) return '';
    return String(name).toLowerCase().replace(/\s+/g, ' ').trim();
}

function _extractPlayerName(p) {
    if (!p) return '';
    return _normalizePlayerNick(p.name || p.username || p.id || '');
}

function fetchPlayerH2H(targetUsername, myUsername, forceRefresh = false) {
    if (!targetUsername) return Promise.resolve({ success: false, error: 'no_target' });
    const lTarget = _normalizePlayerNick(targetUsername);
    
    let lMe = myUsername ? _normalizePlayerNick(myUsername) : '';
    if (!lMe) {
        const { getLocalUsername } = require('./utils.js');
        lMe = _normalizePlayerNick(getLocalUsername(window?.CerberusFCADE) || '');
    }

    const cacheKey = `${lTarget}:${lMe}`;

    if (!forceRefresh) {
        const cachedResult = getCachedH2H(lTarget, lMe);
        if (cachedResult) {
            return Promise.resolve({ ...cachedResult, success: true, cached: true });
        }
    }

    if (isRateLimited()) {
        return Promise.resolve({ success: false, error: 'rate_limited' });
    }

    if (_inFlightH2H.has(cacheKey)) {
        return _inFlightH2H.get(cacheKey);
    }

    let overallTimerId = null;
    const workPromise = (async () => {
        try {
            // Direct Server-side H2H search (gently spaced through _scheduleApiSlot to prevent Cloudflare burst blocks):
            // 1. Target general history (50 matches) for ragequits & form
            // 2. Direct mutual matches querying my history with target nick via Fightcade 'text' filter
            // 3. Direct mutual matches querying target history with my nick via Fightcade 'text' filter
            // 4. Target profile for created date (if not cached)
            const needProfile = !getCachedUserCreatedMs(lTarget);
            const targetGeneralRes = await fetchQuarksForUser(lTarget, 50, 0, null, forceRefresh);
            if (targetGeneralRes?.error === 'rate_limited') {
                return { success: false, error: 'rate_limited' };
            }

            const myH2HRes = (lMe && lMe !== lTarget)
                ? await fetchQuarksForUser(lMe, 100, 0, lTarget, forceRefresh)
                : [];
            if (myH2HRes?.error === 'rate_limited') {
                return { success: false, error: 'rate_limited' };
            }

            const targetH2HRes = (lMe && lMe !== lTarget)
                ? await fetchQuarksForUser(lTarget, 100, 0, lMe, forceRefresh)
                : [];
            if (targetH2HRes?.error === 'rate_limited') {
                return { success: false, error: 'rate_limited' };
            }

            const userProfile = needProfile
                ? await fetchUserProfile(lTarget)
                : { createdMs: getCachedUserCreatedMs(lTarget) };

            const createdMs = userProfile?.createdMs || getCachedUserCreatedMs(lTarget) || null;
            if (createdMs) {
                const diskData = _loadProfilesData();
                if (!diskData.createdDates[lTarget]) {
                    diskData.createdDates[lTarget] = createdMs;
                    _saveProfilesData();
                }
            }

            if (userProfile?.error === 'rate_limited') {
                return { success: false, error: 'rate_limited', createdMs };
            }

            const errors = [targetGeneralRes?.error, myH2HRes?.error, targetH2HRes?.error].filter(Boolean);
            if (errors.includes('timeout')) {
                return { success: false, error: 'timeout', createdMs };
            }
            if (errors.length > 0 && !Array.isArray(targetGeneralRes)) {
                return { success: false, error: errors[0], createdMs };
            }

            const targetGeneralRows = Array.isArray(targetGeneralRes) ? targetGeneralRes : [];
            const myH2HRows = Array.isArray(myH2HRes) ? myH2HRes : [];
            const targetH2HRows = Array.isArray(targetH2HRes) ? targetH2HRes : [];

            if (targetGeneralRows.length === 0 && myH2HRows.length === 0 && targetH2HRows.length === 0) {
                return { success: false, error: errors[0] || 'no_data', createdMs };
            }

        const seenQuarkIds = new Set();
        const allRows = [];
        for (const row of [...myH2HRows, ...targetH2HRows, ...targetGeneralRows]) {
            if (!row) continue;
            const qid = String(row.quarkid || row.quarkId || row.id || `${row.date || row.created || ''}_${row.gameid || ''}_${JSON.stringify(row.players || [])}`);
            if (!seenQuarkIds.has(qid)) {
                seenQuarkIds.add(qid);
                allRows.push(row);
            }
        }

        const h2h = { w: 0, l: 0, sets: 0, gamesW: 0, gamesL: 0, lastDate: null };
        const form = { w: 0, l: 0, total: 0 };
        const quits = { ranked: 0, unfinished: 0, behind: 0 };

        for (const row of targetGeneralRows) {
            const players = Array.isArray(row?.players) ? row.players : [];
            if (players.length < 2) continue;

            const p1 = players[0];
            const p2 = players[1];
            const name1 = _extractPlayerName(p1);
            const name2 = _extractPlayerName(p2);
            if (!name1 || !name2) continue;

            const ft = +row.ranked || 0;
            const isTarget1 = (name1 === lTarget);
            const isTarget2 = (name2 === lTarget);
            if (!isTarget1 && !isTarget2) continue;

            const targetP = isTarget1 ? p1 : p2;
            const oppP = isTarget1 ? p2 : p1;
            const tScore = typeof targetP.score === 'number' ? targetP.score : null;
            const oScore = typeof oppP.score === 'number' ? oppP.score : null;
            if (tScore === null || oScore === null || (tScore === 0 && oScore === 0)) continue;

            if (ft > 0) {
                quits.ranked++;
                if (Math.max(tScore, oScore) < ft) {
                    quits.unfinished++;
                    if (tScore < oScore) quits.behind++;
                }
            }

            if (tScore !== oScore) {
                form.total++;
                if (tScore > oScore) form.w++; else form.l++;
            }
        }

        for (const row of allRows) {
            const players = Array.isArray(row.players) ? row.players : [];
            if (players.length < 2) continue;

            const p1 = players[0];
            const p2 = players[1];
            const name1 = _extractPlayerName(p1);
            const name2 = _extractPlayerName(p2);
            if (!name1 || !name2) continue;

            const date = row.date ?? row.created ?? row.time ?? row.timestamp;
            const isTarget1 = (name1 === lTarget);
            const isTarget2 = (name2 === lTarget);
            const isMe1 = lMe ? (name1 === lMe) : false;
            const isMe2 = lMe ? (name2 === lMe) : false;

            if ((isMe1 && isTarget2) || (isTarget1 && isMe2)) {
                const myP = isMe1 ? p1 : p2;
                const targetP = isMe1 ? p2 : p1;
                const myScore = typeof myP.score === 'number' ? myP.score : null;
                const targetScore = typeof targetP.score === 'number' ? targetP.score : null;

                if (myScore !== null && targetScore !== null && myScore !== targetScore) {
                    h2h.sets++;
                    h2h.gamesW += myScore;
                    h2h.gamesL += targetScore;
                    if (myScore > targetScore) h2h.w++;
                    else h2h.l++;
                    if (!h2h.lastDate || (date && date > h2h.lastDate)) h2h.lastDate = date;
                }
            }
        }

        console.log(`[Cerberus H2H] Target: ${lTarget}, Me: ${lMe}, Rows: ${allRows.length}, H2H Sets: ${h2h.sets} (${h2h.w}W - ${h2h.l}L), Games: ${h2h.gamesW} - ${h2h.gamesL}`);

        const { t } = require('./utils.js');
        let tag = 'new';
        let label = (typeof t === 'function' && t('profile.rivalryNew')) || 'Confronto Inédito';
        let winrateText = '00 vs 00 (0%)';
        const pct = h2h.sets > 0 ? Math.round((h2h.w / h2h.sets) * 100) : 0;

        if (h2h.sets >= 2) {
            if (pct >= 65) {
                tag = 'victim';
                label = (typeof t === 'function' && t('profile.rivalryVictim')) || 'Sua Vítima';
            } else if (pct <= 35) {
                tag = 'nemesis';
                label = (typeof t === 'function' && t('profile.rivalryNemesis')) || 'Seu Carrasco';
            } else {
                tag = 'rival';
                label = (typeof t === 'function' && t('profile.rivalryRival')) || 'Seu Rival';
            }
            winrateText = `${String(h2h.w).padStart(2, '0')} vs ${String(h2h.l).padStart(2, '0')} (${pct}%)`;
        } else if (h2h.sets === 1) {
            tag = h2h.w > 0 ? 'favorable' : 'unfavorable';
            label = h2h.w > 0 ? ((typeof t === 'function' && t('profile.rivalryAhead')) || 'Em Vantagem') : ((typeof t === 'function' && t('profile.rivalryBehind')) || 'Em Desvantagem');
            winrateText = `${String(h2h.w).padStart(2, '0')} vs ${String(h2h.l).padStart(2, '0')} (${pct}%)`;
        }

        const result = {
            success: true,
            createdMs,
            h2h: { ...h2h, pct },
            form,
            quits,
            rivalry: { tag, label, winrateText, pct }
        };

        // Cache policy:
        // Always save createdMs permanently to disk
        const diskData = _loadProfilesData();
        if (createdMs && !diskData.createdDates[lTarget]) {
            diskData.createdDates[lTarget] = createdMs;
            _saveProfilesData();
        }

        // Save quit stats per target so incoming challenges can check ragequit reputation
        if (quits && typeof quits.behind === 'number') {
            diskData.quits[lTarget] = {
                behind: quits.behind,
                ranked: quits.ranked,
                unfinished: quits.unfinished,
                timestamp: Date.now()
            };
            _saveProfilesData();

            if (quits.behind > 6) {
                const { CerberusData } = require('./state.js');
                if (typeof CerberusData?.setUserTag === 'function' && CerberusData.setUserTag(lTarget, 'ragequit', true)) {
                    try {
                        const { reprocessUserMessages } = require('./chat.js');
                        const { ConfigManager } = require('./config.js');
                        const hideNeg = ConfigManager.getSetting('chatUserInfo.hideNegativeMessages') === true;
                        if (typeof reprocessUserMessages === 'function') reprocessUserMessages(lTarget, hideNeg);
                    } catch (_) { }
                }
            }
        }

        // Only save H2H to disk when sets > 0 so empty/unplayed matches don't lock for 7d
        if (h2h.sets > 0) {
            diskData.h2h[cacheKey] = { timestamp: Date.now(), data: result };
            _saveProfilesData();
        }
            _setBounded(_h2hCache, cacheKey, { data: result, timestamp: Date.now() });

            return result;
        } catch (err) {
            console.error('[Cerberus H2H] Error:', err);
            return { success: false, error: err?.name === 'AbortError' ? 'timeout' : (err?.message || 'network_error') };
        }
    })();

    const safetyTimeoutPromise = new Promise(resolve => {
        overallTimerId = setTimeout(() => {
            resolve({ success: false, error: 'timeout' });
        }, 25000);
    });

    const trackedPromise = Promise.race([workPromise, safetyTimeoutPromise]).finally(() => {
        if (overallTimerId !== null) clearTimeout(overallTimerId);
        _inFlightH2H.delete(cacheKey);
    });

    _inFlightH2H.set(cacheKey, trackedPromise);
    return trackedPromise;
}

function getPlayerQuitStats(username) {
    if (!username) return null;
    const lower = _normalizePlayerNick(username);
    const data = _loadProfilesData();
    if (data.quits && data.quits[lower]) {
        return data.quits[lower];
    }
    for (const key in data.h2h) {
        if (key.startsWith(`${lower}:`) && data.h2h[key]?.data?.quits) {
            return data.h2h[key].data.quits;
        }
    }
    return null;
}

module.exports = {
    RankCache,
    getPlayerRankNumber,
    fetchPlayerH2H,
    fetchUserProfile,
    getCachedUserCreatedMs,
    getCachedH2H,
    getInFlightH2H,
    getInFlightUserProfile,
    getPlayerQuitStats,
    isRateLimited,
    buildRankDeltaFeedback,
    getPreviousUserPosition
};