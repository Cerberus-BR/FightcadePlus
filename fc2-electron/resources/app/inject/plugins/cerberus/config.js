// cerberus/config.js

const fs = require('fs');
const path = require('path');
const { defaultConfig } = require('./constants.js');
const { atomicWriteJSON, safeLoadJSON } = require('./state.js');

const configPath = path.join(__dirname, '..', 'cerberus_config.json');

let runtimeConfig = null;
let fullConfigCache = null;
let configSaveTimeout = null;

const ConfigManager = {
    loadConfig() {
        const { updateFilterShield } = require('./chat.js');
        const fullConfig = safeLoadJSON(configPath, null);
        if (fullConfig) {
            fullConfigCache = fullConfig; runtimeConfig = { ...defaultConfig, ...(fullConfig.cerberus || {}) };
            runtimeConfig.autoJoin = { ...defaultConfig.autoJoin, ...(runtimeConfig.autoJoin || {}) };
            runtimeConfig.chatUserInfo = { ...defaultConfig.chatUserInfo, ...(runtimeConfig.chatUserInfo || {}) };
            runtimeConfig.liveQueue = { ...defaultConfig.liveQueue, ...(runtimeConfig.liveQueue || {}) };
            runtimeConfig.rankings = { enableElo: false, enableSimulator: false, defaultFt: 5, ...defaultConfig.rankings, ...(runtimeConfig.rankings || {}) };
            if (!runtimeConfig.rankings.defaultFt) runtimeConfig.rankings.defaultFt = 5;
            runtimeConfig.countryFilter = { ...defaultConfig.countryFilter, ...(runtimeConfig.countryFilter || {}) };
            runtimeConfig.ftFilter = { ...defaultConfig.ftFilter, ...(runtimeConfig.ftFilter || {}) };
            runtimeConfig.pingFilter = { ...defaultConfig.pingFilter, ...(runtimeConfig.pingFilter || {}) };
            runtimeConfig.performance = { ...defaultConfig.performance, ...(runtimeConfig.performance || {}) };
            runtimeConfig.fbneoUi = { ...defaultConfig.fbneoUi, ...(runtimeConfig.fbneoUi || {}) };
            runtimeConfig.onboarding = { ...defaultConfig.onboarding, ...(runtimeConfig.onboarding || {}) };
        } else { 
            runtimeConfig = JSON.parse(JSON.stringify(defaultConfig)); 
            fullConfigCache = { cerberus: runtimeConfig }; 
            this.saveConfig(); 
        }
        updateFilterShield();
    },
    saveConfig() {
        clearTimeout(configSaveTimeout);
        configSaveTimeout = setTimeout(() => {
            if (!fullConfigCache) fullConfigCache = {}; 
            fullConfigCache.cerberus = runtimeConfig;
            atomicWriteJSON(configPath, fullConfigCache).catch(() => { });
        }, 500);
    },
    updateSetting(pathStr, value) {
        const { updateFilterShield, invalidateCountryFilterCache, fullChatScanScoped, updateSidebarScope } = require('./chat.js');
        const { getActiveChannelWrapper } = require('./utils.js');

        const keys = pathStr.split('.'); let current = runtimeConfig;
        for (let i = 0; i < keys.length - 1; i++) { if (!current[keys[i]]) current[keys[i]] = {}; current = current[keys[i]]; }
        current[keys[keys.length - 1]] = value; this.saveConfig();

        if (pathStr === 'rankings.limit') {
            const isRankCategory = (value === 'rankA' || value === 'rankB' || value === 'rankC');
            if (isRankCategory) {
                runtimeConfig.rankings.autoSync = false;
                this.saveConfig();
            }
            const autoSyncCheckbox = document.querySelector('input[data-setting="rankings.autoSync"]');
            if (autoSyncCheckbox) {
                if (isRankCategory) {
                    autoSyncCheckbox.checked = false;
                    autoSyncCheckbox.disabled = true;
                } else {
                    autoSyncCheckbox.disabled = false;
                }
                const toggleParent = autoSyncCheckbox.closest('.modern-toggle');
                if (toggleParent) {
                    toggleParent.style.opacity = isRankCategory ? '0.45' : '1';
                    toggleParent.style.pointerEvents = isRankCategory ? 'none' : 'auto';
                    const { t } = require('./utils.js');
                    toggleParent.title = isRankCategory ? (t('settings.autoSyncDisabledNotice') || 'Sincronização automática desativada para limites por Rank (A, B ou C)') : '';
                }
            }
        }

        if ((pathStr.startsWith('chatUserInfo.') && pathStr !== 'chatUserInfo.replacePingBarWithText') || pathStr === 'rankings.masterEnabled' || pathStr === 'rankings.enableElo') {
            const cw = getActiveChannelWrapper();
            const scope = cw || document;
            scope.querySelectorAll('.messageWrapper').forEach(wrapper => {
                wrapper.querySelectorAll('.cerberus-injected-status, .cerberus-injected-flag, .cerberus-injected-rank, .cerberus-injected-pingbar, .cerberus-injected-pingtext, .cerb-rank-badge, .cerb-challenge-elo-hint, .cerb-endgame-elo-box').forEach(el => el.remove());
                wrapper.removeAttribute('data-cerberus-processed'); wrapper.removeAttribute('data-cerb-identity');
            });
            if (window.CerberusFCADE && cw) {
                fullChatScanScoped(cw, window.CerberusFCADE, runtimeConfig);
                const usersListWrapper = cw.querySelector('.usersListWrapper');
                if (usersListWrapper) updateSidebarScope(usersListWrapper, window.CerberusFCADE, runtimeConfig);
            }
        }
        
        if (pathStr === 'chatUserInfo.replacePingBarWithText') {
            if (window.CerberusFCADE) {
                const cw = getActiveChannelWrapper();
                if (cw) {
                    const usersListWrapper = cw.querySelector('.usersListWrapper');
                    if (usersListWrapper) updateSidebarScope(usersListWrapper, window.CerberusFCADE, runtimeConfig);
                }
            }
        }
        
        if (pathStr === 'liveQueue.enabled' || pathStr.startsWith('liveQueue.')) {
            const getLoadedModule = (relPath) => {
                try {
                    const resolved = require.resolve(relPath);
                    return require.cache[resolved]?.exports || null;
                } catch (_) { return null; }
            };

            const syncStreamingRuntime = (lq) => {
                const enabled = lq?.enabled === true;
                const needsScore = enabled && (
                    lq.streamScoreEnabled === true ||
                    lq.winnerStaysEnabled === true ||
                    lq.exportQueueTxt === true ||
                    lq.obsOverlayEnabled === true
                );
                const needsOverlay = enabled && lq.obsOverlayEnabled === true;

                if (needsScore) require('./stream_score.js').start();
                else getLoadedModule('./stream_score.js')?.stop();

                if (needsOverlay) require('./obs_overlay.js').start();
                else getLoadedModule('./obs_overlay.js')?.stop();

                if (typeof window !== 'undefined' && typeof window.CerberusSyncLiveReplyTimer === 'function') {
                    window.CerberusSyncLiveReplyTimer(enabled);
                }
            };

            if (pathStr === 'liveQueue.enabled') {
                syncStreamingRuntime(runtimeConfig.liveQueue);
                if (value !== true) {
                    if (typeof window !== 'undefined' && window.CerberusState) {
                        window.CerberusState.lastUIRenderSignature = '';
                        window.CerberusState.liveMasterOn = false;
                        window.CerberusState.replyQueue = [];
                        if (window.CerberusState.promoBotInterval) {
                            clearInterval(window.CerberusState.promoBotInterval);
                            window.CerberusState.promoBotInterval = null;
                        }
                    }
                }
            } else if (runtimeConfig.liveQueue?.enabled === true) {
                syncStreamingRuntime(runtimeConfig.liveQueue);
                try {
                    getLoadedModule('./stream_score.js')?.syncNow();
                } catch (_) { }
                try {
                    const obsOverlay = getLoadedModule('./obs_overlay.js');
                    if (obsOverlay) {
                        if (pathStr === 'liveQueue.obsOverlayPort' && obsOverlay.isRunning()) {
                            obsOverlay.stop();
                            obsOverlay.start();
                        } else {
                            obsOverlay.broadcast();
                        }
                    }
                } catch (_) { }
                try {
                    if (typeof document !== 'undefined' && document.getElementById('cerberusQueueWindow')) {
                        require('./ui.js').renderQueueList();
                    }
                } catch (_) { }
            }
        }
        
        if (pathStr === 'countryFilter.enabled' || pathStr === 'countryFilter.autoReject' || pathStr === 'chatUserInfo.hideNegativeMessages' || pathStr === 'chatUserInfo.autoRejectNegative' || pathStr.startsWith('pingFilter.') || pathStr === 'rankings.minRankToAccept' || pathStr === 'rankings.autoRejectBelowMin' || pathStr.startsWith('ftFilter.')) { 
            updateFilterShield(); 
            invalidateCountryFilterCache(); 
        }

        if (pathStr === 'rankings.enableSimulator' || pathStr === 'liveQueue.enabled') {
            const { injectUIEnhancements } = require('./ui.js');
            injectUIEnhancements();
        }

        if (pathStr === 'chatUserInfo.blurMode') {
            document.querySelectorAll('.chatContent').forEach(el => el.classList.toggle('blur-all', value === 'all'));
        }

        if (pathStr === 'performance.lowPowerOnBlur') {
            if (value === false) {
                document.body.classList.remove('cerb-eco-mode');
            } else if (!document.hasFocus() || document.hidden) {
                document.body.classList.add('cerb-eco-mode');
            }
        }
    },
    getSetting(pathStr) {
        const keys = pathStr.split('.'); let current = runtimeConfig;
        for (const key of keys) { if (current === undefined || current === null) return undefined; current = current[key]; }
        return current;
    },
    getRuntimeConfig() {
        return runtimeConfig;
    }
};

module.exports = { ConfigManager };