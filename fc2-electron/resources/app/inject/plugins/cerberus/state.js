// cerberus/state.js

const fs = require('fs');
const path = require('path');
const { AVAILABLE_COUNTRIES } = require('./constants.js');

const dataPath = path.join(__dirname, '..', 'cerberus_data.json');

if (!window.CerberusState) {
    window.CerberusState = {
        liveMasterOn: false, promoBotInterval: null, replyQueue: [],
        menuIsHovered: false, menuHideTimeout: null, menuShowTimeout: null, selfProfileHideTimeout: null, playerProfileHideTimeout: null,
        menuCleanupInterval: null, sidebarSearchTerm: '', sidebarSearchFocused: false, sidebarFreezeUntil: 0, lastUIRenderSignature: '',
        lastAutoRejectNotifyTime: 0,
        lastAutoRejectPerUser: {},
        lastToastPerUser: {},
        lastFavoriteJoinPerUser: {},
        notificationHistory: []
    };
}

const _writeQueues = new Map();

function atomicWriteJSON(filePath, data) {
    const prevPromise = _writeQueues.get(filePath) || Promise.resolve();

    const currentPromise = prevPromise.catch(() => { }).then(() => {
        return new Promise((resolve, reject) => {
            const uniqueId = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
            const tmpPath = `${filePath}.${uniqueId}.tmp`;
            const bakPath = filePath + '.bak';
            const json = JSON.stringify(data, null, 2);

            fs.writeFile(tmpPath, json, 'utf8', (err) => {
                if (err) {
                    try { fs.writeFileSync(filePath, json, 'utf8'); resolve(); } catch (e2) { reject(e2); }
                    return;
                }
                const afterBak = () => {
                    fs.rename(tmpPath, filePath, (errRen) => {
                        if (!errRen) { resolve(); return; }
                        try {
                            fs.writeFileSync(filePath, json, 'utf8');
                            try { fs.unlinkSync(tmpPath); } catch (_) { }
                            resolve();
                        } catch (eFallback) {
                            try { fs.unlinkSync(tmpPath); } catch (_) { }
                            reject(errRen);
                        }
                    });
                };
                if (fs.existsSync(filePath)) {
                    fs.copyFile(filePath, bakPath, () => afterBak());
                } else {
                    afterBak();
                }
            });
        });
    });

    _writeQueues.set(filePath, currentPromise);
    return currentPromise;
}

function safeLoadJSON(filePath, defaults) {
    const bakPath = filePath + '.bak';
    try { if (fs.existsSync(filePath)) return JSON.parse(fs.readFileSync(filePath, 'utf8')); } catch (e) { }
    try { if (fs.existsSync(bakPath)) return JSON.parse(fs.readFileSync(bakPath, 'utf8')); } catch (e) { }
    return typeof defaults === 'function' ? defaults() : (defaults || null);
}

let dataSaveTimeout = null;
const _normRepKey = (u) => String(u || '').trim().toLowerCase();

const PLAYER_TAG_DEFS = [
    { id: 'fake', tone: 'danger' },
    { id: 'ragequit', tone: 'danger' },
    { id: 'runahead', tone: 'warning' },
    { id: 'lag', tone: 'warning' },
    { id: 'toxic', tone: 'danger' },
    { id: 'gg', tone: 'positive' },
    { id: 'strong', tone: 'positive' },
    { id: 'guard', tone: 'info' }
];
const VALID_PLAYER_TAG_IDS = new Set(PLAYER_TAG_DEFS.map(t => t.id));
const PLAYER_FT_OPTIONS = ['2', '3', '5', '10', '20', 'casual'];
const VALID_PLAYER_FT_IDS = new Set(PLAYER_FT_OPTIONS);

const CerberusData = {
    blockedCountriesSet: new Set(), positive: new Set(), negative: new Set(), selectedTheme: 'bretema', lastUpdateCheck: 0, latestVersion: null, downloadUrl: null, dismissedUpdateVersion: null, remoteNotices: [], liveQueue: [], queueTimestamp: 0, dismissedMotds: new Set(), restoredMotds: new Set(), userPositionHistory: {}, playerNotes: {}, playerTags: {}, playerFtFilters: {},

    load() {
        const data = safeLoadJSON(dataPath, null);
        if (data) {
            if (data.blockedCountries) this.blockedCountriesSet = new Set(data.blockedCountries);
            else if (data.allowedCountries) {
                const allowed = new Set(data.allowedCountries);
                Object.keys(AVAILABLE_COUNTRIES).forEach(code => { if (!allowed.has(code)) this.blockedCountriesSet.add(code); });
            }
            this.positive = new Set((data.positive || []).map(_normRepKey).filter(Boolean));
            this.negative = new Set((data.negative || []).map(_normRepKey).filter(Boolean));
            this.selectedTheme = data.selectedTheme || 'bretema';
            this.lastUpdateCheck = data.lastUpdateCheck || 0; this.latestVersion = data.latestVersion || null; this.downloadUrl = data.downloadUrl || null; this.dismissedUpdateVersion = (typeof data.dismissedUpdateVersion === 'string') ? data.dismissedUpdateVersion : null; this.queueTimestamp = data.queueTimestamp || 0;
            this.remoteNotices = Array.isArray(data.remoteNotices) ? data.remoteNotices : [];
            this.userPositionHistory = (data.userPositionHistory && typeof data.userPositionHistory === 'object' && !Array.isArray(data.userPositionHistory)) ? data.userPositionHistory : {};
            this.playerNotes = (data.playerNotes && typeof data.playerNotes === 'object' && !Array.isArray(data.playerNotes)) ? data.playerNotes : {};
            this.playerTags = (data.playerTags && typeof data.playerTags === 'object' && !Array.isArray(data.playerTags)) ? data.playerTags : {};
            this.playerFtFilters = (data.playerFtFilters && typeof data.playerFtFilters === 'object' && !Array.isArray(data.playerFtFilters)) ? data.playerFtFilters : {};
            if (Date.now() - this.queueTimestamp > 43200000) { this.liveQueue = []; this.queueTimestamp = Date.now(); } else { this.liveQueue = data.liveQueue || []; }
            this.dismissedMotds = new Set();
            this.restoredMotds = new Set();
        }
    },
    save() {
        clearTimeout(dataSaveTimeout);
        dataSaveTimeout = setTimeout(() => {
            atomicWriteJSON(dataPath, { blockedCountries: [...this.blockedCountriesSet], positive: [...this.positive], negative: [...this.negative], selectedTheme: this.selectedTheme, lastUpdateCheck: this.lastUpdateCheck, latestVersion: this.latestVersion, downloadUrl: this.downloadUrl, dismissedUpdateVersion: this.dismissedUpdateVersion, remoteNotices: this.remoteNotices, liveQueue: this.liveQueue, queueTimestamp: this.queueTimestamp, userPositionHistory: this.userPositionHistory, playerNotes: this.playerNotes, playerTags: this.playerTags, playerFtFilters: this.playerFtFilters, lastUpdated: new Date().toISOString() }).catch(() => { });
        }, 500);
    },
    notifyQueueFilesIfNeeded() {
        try {
            const { ConfigManager } = require('./config.js');
            if (ConfigManager.getSetting('liveQueue.enabled') !== true) return;
            const needsSync = ConfigManager.getSetting('liveQueue.exportQueueTxt') === true ||
                ConfigManager.getSetting('liveQueue.obsOverlayEnabled') === true;
            if (needsSync) require('./stream_score.js').syncQueueFiles();
        } catch (_) { }
    },
    addQueue(playerName) {
        const { ConfigManager } = require('./config.js');
        const { renderQueueList } = require('./ui.js');
        if (ConfigManager.getSetting('liveQueue.enabled') !== true) return false;
        if (!playerName || playerName.trim() === '') return false; const name = playerName.trim(); const limit = ConfigManager.getSetting('liveQueue.limit') || 20;
        if (this.liveQueue.length >= limit || this.liveQueue.some(q => q.name.toLowerCase() === name.toLowerCase()) || this.isNegative(name)) return false;
        this.liveQueue.push({ name: name, played: false }); this.queueTimestamp = Date.now(); this.save(); renderQueueList();
        this.notifyQueueFilesIfNeeded();
        return true;
    },
    removeQueue(index) {
        const { renderQueueList } = require('./ui.js');
        if (!Number.isInteger(index) || index < 0 || index >= this.liveQueue.length) return;
        this.liveQueue.splice(index, 1); this.queueTimestamp = Date.now(); this.save(); renderQueueList();
        this.notifyQueueFilesIfNeeded();
    },
    togglePlayedQueue(index) {
        const { renderQueueList } = require('./ui.js');
        if (!Number.isInteger(index) || !this.liveQueue[index]) return;
        this.liveQueue[index].played = !this.liveQueue[index].played;
        if (this.liveQueue[index].played) { const item = this.liveQueue.splice(index, 1)[0]; this.liveQueue.push(item); }
        this.queueTimestamp = Date.now(); this.save(); renderQueueList();
        this.notifyQueueFilesIfNeeded();
    },
    markPlayedByName(playerName) {
        if (!playerName || typeof playerName !== 'string') return false;
        const target = playerName.trim().toLowerCase();
        if (!target) return false;
        const idx = this.liveQueue.findIndex(q => !q.played && q.name && q.name.trim().toLowerCase() === target);
        if (idx === -1) return false;
        this.liveQueue[idx].played = true;
        const item = this.liveQueue.splice(idx, 1)[0];
        this.liveQueue.push(item);
        this.queueTimestamp = Date.now();
        this.save();
        try { require('./ui.js').renderQueueList(); } catch (_) { }
        this.notifyQueueFilesIfNeeded();
        return true;
    },
    moveQueue(index, direction) {
        const { renderQueueList } = require('./ui.js');
        if (!Number.isInteger(index) || !Number.isInteger(direction)) return;
        if (index < 0 || index >= this.liveQueue.length) return;
        const newIndex = index + direction;
        if (newIndex < 0 || newIndex >= this.liveQueue.length) return;
        const temp = this.liveQueue[index]; this.liveQueue[index] = this.liveQueue[newIndex]; this.liveQueue[newIndex] = temp; this.queueTimestamp = Date.now(); this.save(); renderQueueList();
        this.notifyQueueFilesIfNeeded();
    },
    clearQueue() {
        const { renderQueueList } = require('./ui.js');
        this.liveQueue = []; this.queueTimestamp = Date.now(); this.save(); renderQueueList();
        this.notifyQueueFilesIfNeeded();
    },
    blockCountry(code) {
        const { invalidateCountryFilterCache } = require('./chat.js');
        if (!code) return; this.blockedCountriesSet.add(code.toUpperCase()); this.save(); invalidateCountryFilterCache();
    },
    unblockCountry(code) {
        const { invalidateCountryFilterCache } = require('./chat.js');
        if (!code) return; this.blockedCountriesSet.delete(code.toUpperCase()); this.save(); invalidateCountryFilterCache();
    },
    isCountryAllowed(code) {
        let evalCode = code ? code.toUpperCase() : 'XX';
        if (!AVAILABLE_COUNTRIES[evalCode]) evalCode = 'XX';
        return !this.blockedCountriesSet.has(evalCode);
    },
    allowAllCountries() {
        const { invalidateCountryFilterCache } = require('./chat.js');
        this.blockedCountriesSet.clear(); this.save(); invalidateCountryFilterCache();
    },
    blockAllCountries() {
        const { invalidateCountryFilterCache } = require('./chat.js');
        Object.keys(AVAILABLE_COUNTRIES).forEach(c => this.blockedCountriesSet.add(c)); this.save(); invalidateCountryFilterCache();
    },
    markPositive(userId) { const k = _normRepKey(userId); if (!k) return; this.positive.add(k); this.negative.delete(k); this.save(); },
    markNegative(userId) { const k = _normRepKey(userId); if (!k) return; this.negative.add(k); this.positive.delete(k); this.save(); },
    clearReputation(userId) { const k = _normRepKey(userId); if (!k) return; this.positive.delete(k); this.negative.delete(k); this.save(); },
    isPositive(userId) { const k = _normRepKey(userId); return k ? this.positive.has(k) : false; },
    isNegative(userId) { const k = _normRepKey(userId); return k ? this.negative.has(k) : false; },
    setTheme(theme) { this.selectedTheme = theme; this.save(); },
    isMotdDismissed(gameId) { return !this.restoredMotds.has(gameId || 'global'); },
    dismissMotd(gameId) { const k = gameId || 'global'; this.restoredMotds.delete(k); this.dismissedMotds.add(k); },
    restoreMotd(gameId) { const k = gameId || 'global'; this.dismissedMotds.delete(k); this.restoredMotds.add(k); },
    dismissUpdateVersion(ver) { this.dismissedUpdateVersion = ver ? String(ver) : null; this.save(); },
    recordUserPosition(gameId, username, position, rankLetter, elo) {
        if (!gameId || !username || typeof position !== 'number' || position <= 0) return false;
        const key = `${String(gameId).toLowerCase()}:${String(username).toLowerCase().trim()}`;
        if (!this.userPositionHistory[key]) {
            this.userPositionHistory[key] = [];
        }
        const history = this.userPositionHistory[key];
        const last = history[history.length - 1];
        if (last && last.pos === position) {
            if (rankLetter && last.rank !== rankLetter) last.rank = rankLetter;
            if (elo && last.elo !== elo) last.elo = elo;
            return false;
        }
        history.push({
            timestamp: Date.now(),
            pos: position,
            rank: rankLetter || null,
            elo: elo || null
        });
        if (history.length > 10) {
            this.userPositionHistory[key] = history.slice(-10);
        }
        this.save();
        return true;
    },
    getUserPositionHistory(gameId, username) {
        if (!gameId || !username) return [];
        const key = `${String(gameId).toLowerCase()}:${String(username).toLowerCase().trim()}`;
        return this.userPositionHistory[key] || [];
    },
    getUserPositionDelta(gameId, username) {
        const history = this.getUserPositionHistory(gameId, username);
        if (!history || history.length === 0) return null;
        const current = history[history.length - 1];
        if (history.length === 1) {
            return {
                diff: 0,
                status: 'initial',
                text: '',
                previousPos: null,
                currentPos: current.pos,
                history
            };
        }
        const previous = history[history.length - 2];
        const diff = previous.pos - current.pos;
        let status = 'same';
        let text = '—';
        if (diff > 0) {
            status = 'up';
            text = `▲ +${diff}`;
        } else if (diff < 0) {
            status = 'down';
            text = `▼ ${diff}`;
        }
        return {
            diff,
            status,
            text,
            previousPos: previous.pos,
            currentPos: current.pos,
            history
        };
    },
    getUserNote(userKey) {
        if (!userKey) return '';
        const key = String(userKey).toLowerCase().trim();
        return this.playerNotes[key] || '';
    },
    setUserNote(userKey, noteText) {
        if (!userKey) return;
        const key = String(userKey).toLowerCase().trim();
        const text = typeof noteText === 'string' ? noteText.trim() : '';
        if (!text) {
            delete this.playerNotes[key];
        } else {
            this.playerNotes[key] = text.slice(0, 500);
        }
        this.save();
    },
    getUserTags(userKey) {
        if (!userKey) return [];
        const key = _normRepKey(userKey);
        const raw = this.playerTags[key];
        if (!Array.isArray(raw)) return [];
        return raw.filter(id => VALID_PLAYER_TAG_IDS.has(id));
    },
    toggleUserTag(userKey, tagId) {
        if (!userKey || !VALID_PLAYER_TAG_IDS.has(tagId)) return [];
        const key = _normRepKey(userKey);
        const current = new Set(this.getUserTags(key));
        if (current.has(tagId)) current.delete(tagId);
        else current.add(tagId);
        const next = [...current];
        if (next.length === 0) delete this.playerTags[key];
        else this.playerTags[key] = next;
        this.save();
        return next;
    },
    setUserTag(userKey, tagId, enabled = true, skipSave = false) {
        if (!userKey || !VALID_PLAYER_TAG_IDS.has(tagId)) return false;
        const key = _normRepKey(userKey);
        const current = new Set(this.getUserTags(key));
        const had = current.has(tagId);
        if (enabled) {
            if (had) return false;
            current.add(tagId);
        } else {
            if (!had) return false;
            current.delete(tagId);
        }
        const next = [...current];
        if (next.length === 0) delete this.playerTags[key];
        else this.playerTags[key] = next;
        if (!skipSave) this.save();
        return true;
    },
    getUserFtFilter(userKey) {
        if (!userKey) return [];
        const key = _normRepKey(userKey);
        const raw = this.playerFtFilters[key];
        if (!Array.isArray(raw)) return [];
        const activeSet = new Set(raw.filter(id => VALID_PLAYER_FT_IDS.has(id)));
        return PLAYER_FT_OPTIONS.filter(id => activeSet.has(id));
    },
    toggleUserFtOption(userKey, ftId) {
        if (!userKey || !VALID_PLAYER_FT_IDS.has(ftId)) return [];
        const key = _normRepKey(userKey);
        const current = new Set(this.getUserFtFilter(key));
        if (current.has(ftId)) current.delete(ftId);
        else current.add(ftId);
        const next = PLAYER_FT_OPTIONS.filter(id => current.has(id));
        if (next.length === 0) delete this.playerFtFilters[key];
        else this.playerFtFilters[key] = next;
        this.save();
        return next;
    },
    clearUserFtFilter(userKey) {
        if (!userKey) return [];
        const key = _normRepKey(userKey);
        if (Object.prototype.hasOwnProperty.call(this.playerFtFilters, key)) {
            delete this.playerFtFilters[key];
            this.save();
        }
        return [];
    },
    buildUserFtConfig(userKey) {
        const list = this.getUserFtFilter(userKey);
        if (list.length === 0) return null;
        const set = new Set(list);
        return {
            allowFt2: set.has('2'),
            allowFt3: set.has('3'),
            allowFt5: set.has('5'),
            allowFt10: set.has('10'),
            allowFt20: set.has('20'),
            allowCasual: set.has('casual')
        };
    },
    consumeGuardEvents() {
        const localAppData = process.env.LOCALAPPDATA;
        if (!localAppData) return [];
        const eventsPath = path.join(localAppData, 'FightcadePlus', 'guard_events.jsonl');
        if (!fs.existsSync(eventsPath)) return [];

        let raw = '';
        try {
            raw = fs.readFileSync(eventsPath, 'utf8');
            fs.unlinkSync(eventsPath);
        } catch (_) {
            try { fs.writeFileSync(eventsPath, '', 'utf8'); } catch (__) { }
        }
        if (!raw || !raw.trim()) return [];

        const changedUsers = new Set();
        let mutated = false;
        for (const line of raw.split(/\r?\n/)) {
            const trimmed = line.trim();
            if (!trimmed) continue;
            try {
                const ev = JSON.parse(trimmed);
                const nick = _normRepKey(ev?.user);
                if (!nick) continue;
                if (ev.event === 'runahead') {
                    let uChanged = this.setUserTag(nick, 'runahead', true, true);
                    if (this.setUserTag(nick, 'guard', false, true)) uChanged = true;
                    if (uChanged) {
                        mutated = true;
                        changedUsers.add(nick);
                    }
                } else if (ev.event === 'no_guard') {
                    if (this.setUserTag(nick, 'guard', false, true)) {
                        mutated = true;
                        changedUsers.add(nick);
                    }
                } else if (ev.event === 'guard') {
                    let uChanged = this.setUserTag(nick, 'guard', true, true);
                    if (this.setUserTag(nick, 'runahead', false, true)) uChanged = true;
                    if (uChanged) {
                        mutated = true;
                        changedUsers.add(nick);
                    }
                }
            } catch (_) { }
        }
        if (mutated) this.save();
        return [...changedUsers];
    }
};

module.exports = { CerberusData, PLAYER_TAG_DEFS, PLAYER_FT_OPTIONS, safeLoadJSON, atomicWriteJSON };