// cerberus/index.js

function init(FCADE) {
    window.CerberusFCADE = FCADE;
    window.CerberusAPI = require('./api.js');
    const { CerberusData } = require('./state.js');
    const { ConfigManager } = require('./config.js');
    const { RankCache } = require('./api.js');
    const { injectStyles, createControlPanel, createQueuePanel, createSimulatorPanel, applyTheme, injectHeaderButtons, injectSidebarSearch, injectUIEnhancements, injectUpdateBanners, onChannelSwitch, unlockColorThemes } = require('./ui.js');
    const { connectToChannelWhenAvailable, setupAudioSilencer, checkForUpdates, executeChatMacro, blockAnalyticsAndTagManager, t } = require('./utils.js');
    const { updateFilterShield, attachMultiObservers, setupChatMessageInterceptor } = require('./chat.js');
    const { setupChallengeInterceptor } = require('./challenge.js');
    
    // 0. Privacy Shield & Safety Patch
    blockAnalyticsAndTagManager();
    const vueTargets = [
        FCADE?.constructor,
        FCADE?.constructor?.super,
        window.Vue
    ].filter(Boolean);

    for (const V of vueTargets) {
        if (typeof V.set === 'function' && !V._cerbSetPatched) {
            const origSet = V.set;
            V.set = function(target, key, val) {
                if (!target || typeof target !== 'object') return val;
                return origSet.call(this, target, key, val);
            };
            V._cerbSetPatched = true;
        }
    }

    if (FCADE && typeof FCADE.onUserAwayStateChanges === 'function' && !FCADE.onUserAwayStateChanges._cerbPatched) {
        const origOnUserAway = FCADE.onUserAwayStateChanges;
        FCADE.onUserAwayStateChanges = function(username, isAway, channelname) {
            if (!this.globalUsers || !username) return;
            const validKey = this.globalUsers[username] ? username : (this.globalUsers[username.toLowerCase()] ? username.toLowerCase() : null);
            if (!validKey) return;
            return origOnUserAway.call(this, validKey, isAway, channelname);
        };
        FCADE.onUserAwayStateChanges._cerbPatched = true;
    }

    if (FCADE && typeof FCADE.onUserPlayingStateChanges === 'function' && !FCADE.onUserPlayingStateChanges._cerbPatched) {
        const origOnUserPlaying = FCADE.onUserPlayingStateChanges;
        const preMatchRanks = new Map();
        FCADE.onUserPlayingStateChanges = function(username, isPlaying, channelname, quarkid, gameid, playerid, port, ranked, elo, rank, scores) {
            try {
                if (ConfigManager.getSetting('rankings.enableElo') !== false && username) {
                    const userObj = this.globalUsers?.[username] || this.globalUsers?.[username.toLowerCase()];
                    const chKey = `${channelname || gameid || ''}:${username.toLowerCase()}`;
                    const currentRank = userObj?.channelRank?.[channelname];
                    if (isPlaying) {
                        if (typeof currentRank === 'number' && currentRank > 0) {
                            if (preMatchRanks.size >= 500) {
                                const oldest = preMatchRanks.keys().next().value;
                                if (oldest !== undefined) preMatchRanks.delete(oldest);
                            }
                            preMatchRanks.set(chKey, currentRank);
                        }
                    } else {
                        const oldRank = preMatchRanks.get(chKey) ?? currentRank;
                        preMatchRanks.delete(chKey);
                        const targetGameId = gameid || (channelname ? String(channelname).replace(/-[0-9]+$/, '') : '');
                        if (targetGameId && ((typeof rank === 'number' && rank > 0) || (typeof elo === 'number' && elo > 0))) {
                            RankCache.recordMatchRankUpdate(targetGameId, username, oldRank, rank, elo);
                        }
                    }
                }
            } catch (e) {}
            return origOnUserPlaying.apply(this, arguments);
        };
        FCADE.onUserPlayingStateChanges._cerbPatched = true;
    }
    CerberusData.load();
    if (typeof CerberusData.consumeGuardEvents === 'function') {
        CerberusData.consumeGuardEvents();
    }
    ConfigManager.loadConfig();
    RankCache.load();
    
    // 2. Network Interceptors (WebSocket Layer)
    setupChallengeInterceptor(FCADE);
    setupChatMessageInterceptor(FCADE);

    // 3. Base Setup
    injectStyles();
    createControlPanel();
    setupAudioSilencer();

    const runtimeConfig = ConfigManager.getRuntimeConfig();
    attachMultiObservers(FCADE, runtimeConfig);

    if (runtimeConfig.autoJoin?.enabled) {
        connectToChannelWhenAvailable(FCADE, runtimeConfig.autoJoin);
    }

    window.CerberusSyncLiveReplyTimer = (en) => syncLiveReplyQueueTimer(FCADE, en);

    if (runtimeConfig.liveQueue?.enabled === true) {
        createQueuePanel();
        syncLiveReplyQueueTimer(FCADE, true);
        const lq = runtimeConfig.liveQueue;
        const needsScore = lq.streamScoreEnabled === true || lq.winnerStaysEnabled === true || lq.exportQueueTxt === true || lq.obsOverlayEnabled === true;
        if (needsScore) require('./stream_score.js').start();
        if (lq.obsOverlayEnabled === true) {
            require('./obs_overlay.js').start();
        }
    } else {
        syncLiveReplyQueueTimer(FCADE, false);
    }
    if (runtimeConfig.rankings?.enableSimulator === true) createSimulatorPanel();

    if (window.cerbMainLoopInterval) clearInterval(window.cerbMainLoopInterval);
    
    // [CERBERUS] Performance: Watchdog interval relaxed to 10s (Event-driven UI healing handles channel switches)
    window.cerbMainLoopInterval = setInterval(() => {
        // [CERBERUS] Eco Mode: Skip heavy DOM watchdog passes while window is hidden/unfocused
        if (document.hidden || document.body.classList.contains('cerb-eco-mode')) {
            return;
        }

        const rtCfg = ConfigManager.getRuntimeConfig() || runtimeConfig;
        updateFilterShield();

        if (document.querySelector('.chatContent:not([data-cerb-observed]), .usersListWrapper:not([data-cerb-observed])')) {
            attachMultiObservers(FCADE, rtCfg);
        }

        try {
            const cwList = document.querySelectorAll('.channelWrapper');
            let activeCw = null;
            for (let i = 0; i < cwList.length; i++) {
                if (cwList[i].style.display !== 'none') {
                    activeCw = cwList[i];
                    break;
                }
            }
            if (activeCw && !activeCw.querySelector('.usersOnlineTitle .cerb-settings-btn')) {
                injectHeaderButtons(FCADE);
            }
            if (cwList.length > document.querySelectorAll('.cerb-player-search-container').length) {
                injectSidebarSearch();
            }
            if (activeCw && !activeCw.querySelector('.chatWrapper .cerb-fabs-container')) {
                injectUIEnhancements();
            }
            if (activeCw) {
                const activeChatWrapper = activeCw.querySelector('.chatWrapper');
                if (activeChatWrapper) injectUpdateBanners(activeChatWrapper);
            }
            if (rtCfg.chatUserInfo?.unlockColorThemes !== false &&
                document.querySelector('.frontendOptions select.selectValue[disabled], .frontendOptions .option .title[disabled]')) {
                unlockColorThemes();
            }
        } catch (e) {}
    }, 10000);
    
    // [CERBERUS] Theme Fix: Timeout increased from 2.5s to 5s to wait for HTML construction
    setTimeout(() => applyTheme(CerberusData.selectedTheme), 5000);

    scheduleAutoSync(FCADE);
    observeChannelSwitches(FCADE);
    injectUpdateBanners();
    checkForUpdates().then(() => { injectUpdateBanners(); });
    setupPowerSaver(FCADE);
}

function syncLiveReplyQueueTimer(FCADE, enabled) {
    if (window.cerbReplyQueueInterval) {
        clearInterval(window.cerbReplyQueueInterval);
        window.cerbReplyQueueInterval = null;
    }
    if (enabled !== true) return;

    window.cerbReplyQueueInterval = setInterval(() => {
        const replyQueue = window.CerberusState?.replyQueue;
        if (!replyQueue || replyQueue.length === 0) return;

        const rtCfg = ConfigManager.getRuntimeConfig();
        if (rtCfg.liveQueue?.enabled !== true) {
            window.CerberusState.replyQueue = [];
            return;
        }

        if (window.CerberusState.liveMasterOn && rtCfg.liveQueue?.autoReply) {
            const currentChannel = FCADE.activeChannelId;
            const validEntries = replyQueue.filter(q => q.channelId === currentChannel);

            window.CerberusState.replyQueue = replyQueue.filter(q => q.channelId !== currentChannel);

            if (validEntries.length > 0) {
                const names = validEntries.map(q => q.name).join(', ');
                const msg1 = `${t('queue.welcome')} ${names}`;
                let queueStr = CerberusData.liveQueue.filter(p => !p.played).map((p, i) => `${i + 1}. ${p.name}`).join(', ');
                executeChatMacro(queueStr ? [msg1, `${t('queue.currentQueue')} ${queueStr}`] : [msg1]);
            }
        }
    }, 15000);
}

function scheduleAutoSync(FCADE) {
    const { getActiveGameId } = require('./utils.js');
    const { RankCache } = require('./api.js');
    const { ConfigManager } = require('./config.js');
    
    if (window.cerbAutoSyncInterval) clearInterval(window.cerbAutoSyncInterval);
    
    window.cerbAutoSyncInterval = setInterval(() => {
        const autoSyncEnabled = ConfigManager.getSetting('rankings.autoSync') !== false;
        if (!autoSyncEnabled) return;

        const gameId = getActiveGameId(FCADE);
        if (gameId && !RankCache.isSyncing) {
            const lastSync = RankCache.data[gameId]?.lastUpdate || 0;
            if (Date.now() - lastSync > 43200000) { 
                RankCache.syncRankings(gameId);
            }
        }
    }, 60000);
}

// [CERBERUS] Multi-Room Fix: Observe channel tab switches via MutationObserver
function observeChannelSwitches(FCADE) {
    if (window.cerbChannelSwitchObserver) {
        window.cerbChannelSwitchObserver.disconnect();
        window.cerbChannelSwitchObserver = null;
    }

    const channelsList = document.querySelector('.channelsList');
    if (!channelsList) return;

    let switchDebounce = null;

    window.cerbChannelSwitchObserver = new MutationObserver(mutations => {
        let switchDetected = false;
        for (const mut of mutations) {
            if (mut.type === 'attributes' && mut.attributeName === 'class') {
                const target = mut.target;
                if (target.classList?.contains('channelItem') && target.classList.contains('active')) {
                    switchDetected = true;
                    break;
                }
            }
        }

        if (switchDetected) {
            clearTimeout(switchDebounce);
            switchDebounce = setTimeout(() => {
                const { onChannelSwitch } = require('./ui.js');
                onChannelSwitch(FCADE);
            }, 100);
        }
    });

    window.cerbChannelSwitchObserver.observe(channelsList, {
        subtree: true,
        attributes: true,
        attributeFilter: ['class']
    });
}

// [CERBERUS] Eco Mode: Throttle animations and DOM watchdog passes when window is unfocused
function setupPowerSaver(FCADE) {
    if (window._cerbPowerSaverInitialized) return;
    window._cerbPowerSaverInitialized = true;

    const { ConfigManager } = require('./config.js');

    const updatePowerState = (isUnfocused) => {
        const isEnabled = ConfigManager.getSetting('performance.lowPowerOnBlur') !== false;
        if (!isEnabled) {
            document.body.classList.remove('cerb-eco-mode');
            return;
        }

        if (isUnfocused) {
            document.body.classList.add('cerb-eco-mode');
        } else {
            const wasInEco = document.body.classList.contains('cerb-eco-mode');
            document.body.classList.remove('cerb-eco-mode');
            if (wasInEco) {
                try {
                    const { CerberusData } = require('./state.js');
                    const { injectHeaderButtons, injectSidebarSearch, injectUIEnhancements } = require('./ui.js');
                    const { updateFilterShield, attachMultiObservers, flushEcoSuspendedViews, reprocessUserMessages } = require('./chat.js');
                    const rtCfg = ConfigManager.getRuntimeConfig();
                    const guardUsers = typeof CerberusData.consumeGuardEvents === 'function' ? CerberusData.consumeGuardEvents() : [];
                    updateFilterShield();
                    attachMultiObservers(FCADE, rtCfg);
                    injectHeaderButtons(FCADE);
                    injectSidebarSearch();
                    injectUIEnhancements();
                    if (typeof flushEcoSuspendedViews === 'function') {
                        flushEcoSuspendedViews(FCADE);
                    }
                    if (guardUsers.length > 0 && typeof reprocessUserMessages === 'function') {
                        const hideNeg = rtCfg?.chatUserInfo?.hideNegativeMessages === true;
                        guardUsers.forEach(u => reprocessUserMessages(u, hideNeg));
                    }
                } catch (e) {}
            }
        }
    };

    window.addEventListener('blur', () => updatePowerState(true));
    window.addEventListener('focus', () => updatePowerState(false));
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) updatePowerState(true);
        else updatePowerState(!document.hasFocus());
    });

    if (!document.hasFocus() || document.hidden) {
        updatePowerState(true);
    }
}

module.exports = { init };