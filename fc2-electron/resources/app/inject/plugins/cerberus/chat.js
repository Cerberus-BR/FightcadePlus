// cerberus/chat.js

// [CERBERUS] Performance: Lazy-cached module references
// Circular deps resolved once on first use, eliminating thousands of require() lookups per cycle
let _d = null;
function _deps() {
    if (_d) return _d;
    return (_d = {
        ...require('./state.js'),
        ...require('./api.js'),
        ...require('./config.js'),
        ...require('./constants.js'),
        ...require('./utils.js'),
        ...require('./ui.js'),
        ...require('./elo.js'),
        ...require('./challenge.js')
    });
}

function updateFilterShield() {
    const { ConfigManager } = _deps();
    const isCountryActive = ConfigManager.getSetting('countryFilter.enabled') === true;
    const isPingActive = ConfigManager.getSetting('pingFilter.enabled') === true && ConfigManager.getSetting('pingFilter.hideHighPing') === true;
    const isHideNegActive = ConfigManager.getSetting('chatUserInfo.hideNegativeMessages') === true;
    const isSearchActive = (window.CerberusState.sidebarSearchTerm || '') !== '';
    if (isCountryActive || isPingActive || isHideNegActive || isSearchActive) document.body.classList.add('cerb-filters-active');
    else document.body.classList.remove('cerb-filters-active');
}

function unfilterAllMessages() {
    document.querySelectorAll('[data-cerberus-hidden]').forEach(msg => {
        const wrapper = msg.closest('.messageWrapper');
        if (wrapper) wrapper.style.display = '';
        msg.style.display = '';
        msg.removeAttribute('data-cerberus-hidden');
    });
}

function unfilterAllUsers() {
    document.querySelectorAll('[data-country-blocked]').forEach(el => {
        el.style.display = '';
        el.removeAttribute('data-country-blocked');
    });
}

function invalidateCountryFilterCache() {
    const { getActiveChannelWrapper, ConfigManager } = _deps();

    unfilterAllMessages(); unfilterAllUsers();
    if (window.CerberusFCADE && ConfigManager.getRuntimeConfig()) {
        const cw = getActiveChannelWrapper();
        if (cw) {
            fullChatScanScoped(cw, window.CerberusFCADE, ConfigManager.getRuntimeConfig());
            const sidebar = cw.querySelector('.usersListWrapper');
            if (sidebar) updateSidebarScope(sidebar, window.CerberusFCADE, ConfigManager.getRuntimeConfig());
        }
    }
}

function attachSidebarTooltip(sidebar, FCADE) {
    if (!sidebar || sidebar.dataset.cerbTooltipDelegated) return;
    sidebar.dataset.cerbTooltipDelegated = "true";

    const onHoverBadge = (e) => {
        const target = e.target.closest('.cerb-rank-badge, .rankWrapper, .rank');
        if (!target) return;
        const item = target.closest('.userItem');
        if (!item) return;

        const { ConfigManager, getActiveGameId, RANK_IMG_MAP, getPlayerEloInfo, getLocalUserInfo, getRecommendation, getNextRankRequirement, t, RankCache, normalizeUsername } = _deps();
        const config = ConfigManager.getRuntimeConfig();
        const rankingsEnabled = (config?.rankings?.masterEnabled !== false) && (ConfigManager.getSetting('rankings.masterEnabled') !== false);
        const eloEnabled = rankingsEnabled && (config?.rankings?.enableElo === true || ConfigManager.getSetting('rankings.enableElo') === true);

        if (!eloEnabled) {
            if (target.hasAttribute('title')) target.removeAttribute('title');
            const wrapper = target.closest('.rankWrapper');
            if (wrapper && wrapper.hasAttribute('title')) wrapper.removeAttribute('title');
            return;
        }

        const playerNameEl = item.querySelector('.playerName');
        const userKey = normalizeUsername(playerNameEl?.textContent || item.dataset.currentUser);
        if (!userKey) return;

        const cw = item.closest('.channelWrapper');
        const activeGameId = getActiveGameId(FCADE, cw);
        if (!activeGameId) return;

        const rankImg = item.querySelector('.rankWrapper img, .rank img');
        let oppLetter = null;
        let isExplicitlyUnranked = false;

        if (rankImg) {
            const m = (rankImg.src || rankImg.getAttribute('src') || '').match(/rank(\d+)\.png/);
            if (m) {
                if (m[1] === '0') {
                    isExplicitlyUnranked = true;
                } else if (RANK_IMG_MAP[`rank${m[1]}`]) {
                    oppLetter = RANK_IMG_MAP[`rank${m[1]}`];
                }
            }
        }

        // Live check in FCADE.globalUsers
        if (!oppLetter && !isExplicitlyUnranked && FCADE?.globalUsers) {
            const u = FCADE.globalUsers[userKey.toLowerCase()] || FCADE.globalUsers[userKey];
            if (u?.channelRank && typeof u.channelRank === 'object' && activeGameId in u.channelRank) {
                const r = u.channelRank[activeGameId];
                if (r === 0 || r === '0') {
                    isExplicitlyUnranked = true;
                } else if (r >= 1 && r <= 6) {
                    oppLetter = RANK_IMG_MAP[`rank${r}`] || null;
                }
            }
        }

        // Fallback to RankCache ONLY if not explicitly unranked
        if (!oppLetter && !isExplicitlyUnranked && RankCache?.getPlayerRankLetter) {
            oppLetter = RankCache.getPlayerRankLetter(activeGameId, userKey) || null;
        }

        if (!oppLetter || isExplicitlyUnranked) {
            const unrankedText = t ? (t('elo.unrankedHover') || 'Rank Indefinido (Sem dados de rank)') : 'Rank Indefinido (Sem dados de rank)';
            if (target.title !== unrankedText) target.title = unrankedText;
            const wrapper = target.closest('.rankWrapper');
            if (wrapper && wrapper.title !== unrankedText) wrapper.title = unrankedText;
            const innerImg = wrapper ? wrapper.querySelector('img') : null;
            if (innerImg && innerImg.title !== unrankedText) innerImg.title = unrankedText;
            return;
        }

        const oppInfo = getPlayerEloInfo(userKey, oppLetter, activeGameId, RankCache);
        const oppElo = oppInfo.elo;
        const rankDetails = oppInfo.source === 'partial'
            ? `~${oppElo} Elo · ${t ? t('elo.rangeLabel', { min: oppInfo.minElo, max: oppInfo.maxElo }) : `faixa: ${oppInfo.minElo}–${oppInfo.maxElo}`}`
            : (oppInfo.source === 'reported' ? `${oppElo} Elo` : `~${oppElo} Elo`);

        const localUser = getLocalUserInfo(FCADE, activeGameId, RankCache);
        const isSelf = Boolean(userKey && localUser?.username && userKey.toLowerCase() === localUser.username.toLowerCase());

        if (isSelf && (localUser.isUnranked || !localUser.rankLetter)) {
            const unrankedText = t ? (t('elo.unrankedHover') || 'Rank Indefinido (Sem dados de rank)') : 'Rank Indefinido (Sem dados de rank)';
            if (target.title !== unrankedText) target.title = unrankedText;
            const wrapper = target.closest('.rankWrapper');
            if (wrapper && wrapper.title !== unrankedText) wrapper.title = unrankedText;
            const innerImg = wrapper ? wrapper.querySelector('img') : null;
            if (innerImg && innerImg.title !== unrankedText) innerImg.title = unrankedText;
            return;
        }

        let tooltipText = '';
        if (isSelf) {
            const selfHeader = t ? t('elo.selfProfileHeader') : '(Your profile / current Elo)';
            const nextReq = getNextRankRequirement ? getNextRankRequirement(oppLetter, oppElo, activeGameId, RankCache) : null;
            let nextRankText = '';
            if (nextReq) {
                if (nextReq.isMaxRank) {
                    nextRankText = `\n${t ? t('elo.maxRankReached') : 'Max Rank reached (Rank S)'}`;
                } else if (nextReq.isSynced) {
                    nextRankText = `\n${t ? t('elo.nextRankTarget', { pts: nextReq.ptsNeeded, nextRank: nextReq.nextRank }) : `~${nextReq.ptsNeeded} pts to Rank ${nextReq.nextRank}`}`;
                }
            }
            let historyText = '';
            const { CerberusData } = _deps();
            const posHistory = CerberusData?.getUserPositionHistory ? CerberusData.getUserPositionHistory(activeGameId, userKey) : [];
            if (posHistory && posHistory.length > 1) {
                const maxTrailItems = 5;
                const recentHistory = posHistory.slice(-maxTrailItems);
                const hasMore = posHistory.length > maxTrailItems;
                const trail = (hasMore ? '... ➔ ' : '') + recentHistory.map(h => `#${h.pos}`).join(' ➔ ');
                const delta = CerberusData.getUserPositionDelta(activeGameId, userKey);
                const deltaStr = delta?.text ? `(${delta.text})` : '';
                historyText = `\n${t ? t('elo.posHistory', { trail, delta: deltaStr }) : `Histórico: ${trail} ${deltaStr}`}`;
            } else if (posHistory && posHistory.length === 1) {
                historyText = `\n${t ? t('elo.posRecorded', { pos: posHistory[0].pos }) : `Posição registrada: #${posHistory[0].pos}`}`;
            }
            tooltipText = `Rank ${oppLetter} (${rankDetails})\n${selfHeader}${nextRankText}${historyText}`;
        } else if (localUser && !localUser.isUnranked && localUser.elo) {
            const hoverFt = parseInt(ConfigManager?.getSetting?.('rankings.defaultFt'), 10) || 5;
            const rec = getRecommendation(localUser.elo, oppElo, hoverFt, t);
            tooltipText = `Rank ${oppLetter} (${rankDetails})\n${rec.diffText}\n${rec.text}`;
        } else {
            tooltipText = `Rank ${oppLetter} (${rankDetails})`;
        }

        if (target.title !== tooltipText) target.title = tooltipText;
        const wrapper = target.closest('.rankWrapper');
        if (wrapper && wrapper.title !== tooltipText) wrapper.title = tooltipText;
        const innerImg = wrapper ? wrapper.querySelector('img') : null;
        if (innerImg && innerImg.title !== tooltipText) innerImg.title = tooltipText;
    };

    sidebar.addEventListener('mouseover', onHoverBadge);
    sidebar.addEventListener('focusin', onHoverBadge);
}

function pushNegativesToBottom(vm) {
    if (!vm) return;
    try {
        const { CerberusData, normalizeUsername } = _deps();
        if (!CerberusData || typeof CerberusData.isNegative !== 'function') return;
        const partition = (arr) => {
            if (!Array.isArray(arr) || arr.length < 2) return arr;
            const normal = [];
            const negative = [];
            for (let i = 0; i < arr.length; i++) {
                const u = arr[i];
                const raw = u?.id || u?.name;
                const key = raw ? normalizeUsername(raw) : '';
                if (key && CerberusData.isNegative(key)) negative.push(u);
                else normal.push(u);
            }
            if (negative.length === 0 || normal.length === 0) return arr;
            return normal.concat(negative);
        };
        vm.usersOnline = partition(vm.usersOnline);
        vm.usersAway = partition(vm.usersAway);
    } catch (err) {
        console.error('[Cerberus] Error sorting negative users:', err);
    }
}

function hookUsersListVm(element) {
    if (!element) return null;
    let toolbar = null;
    if (element.classList?.contains('usersListToolbar')) toolbar = element;
    else if (element.closest) toolbar = element.closest('.usersListToolbar');
    if (!toolbar && element.querySelector) toolbar = element.querySelector('.usersListToolbar');
    if (!toolbar && element.parentNode?.querySelector) toolbar = element.parentNode.querySelector('.usersListToolbar');

    const vm = toolbar?.__vue__;
    if (!vm || typeof vm.rebuildUsersLists !== 'function' || vm._cerbRebuildHooked) return vm;

    vm._cerbRebuildHooked = true;
    const origRebuild = vm.rebuildUsersLists;
    vm._cerbPendingRebuild = false;

    vm.rebuildUsersLists = function() {
        const isSearching = Boolean(
            window.CerberusState?.sidebarSearchTerm ||
            window.CerberusState?.sidebarSearchFocused
        );
        if (isSearching) {
            // [CERBERUS] Freeze Vue list rebuilds while searching so items never jump under cursor
            vm._cerbPendingRebuild = true;
            return;
        }
        vm._cerbPendingRebuild = false;
        try {
            const res = origRebuild.apply(this, arguments);
            pushNegativesToBottom(this);
            return res;
        } catch (err) {
            console.error('[Cerberus] Error in rebuildUsersLists:', err);
        }
    };

    vm._cerbFlushRebuild = function() {
        if (vm._cerbPendingRebuild) {
            vm._cerbPendingRebuild = false;
            try {
                origRebuild.call(vm);
                pushNegativesToBottom(vm);
            } catch (err) {
                console.error('[Cerberus] Error in flush rebuildUsersLists:', err);
            }
        }
    };

    pushNegativesToBottom(vm);
    return vm;
}

function flushAllUsersListRebuilds() {
    document.querySelectorAll('.usersListToolbar').forEach(toolbar => {
        const vm = toolbar.__vue__;
        if (vm && typeof vm._cerbFlushRebuild === 'function') {
            vm._cerbFlushRebuild();
        }
    });
}

function isCerbEcoSuspended() {
    const { ConfigManager } = _deps();
    return (ConfigManager.getSetting('performance.lowPowerOnBlur') !== false) &&
           Boolean(document.hidden || document.body?.classList?.contains('cerb-eco-mode'));
}

function flushEcoSuspendedViews(FCADE) {
    if (!FCADE) return;
    const { ConfigManager } = _deps();
    const runtimeConfig = ConfigManager?.getRuntimeConfig?.();
    if (!runtimeConfig) return;

    document.querySelectorAll('.channelWrapper[data-cerb-eco-dirty="true"], .chatContent[data-cerb-eco-dirty="true"]').forEach(el => {
        const cw = el.classList.contains('channelWrapper') ? el : el.closest('.channelWrapper');
        if (!cw || cw.style.display === 'none') return;
        delete cw.dataset.cerbEcoDirty;
        const chatEl = cw.querySelector('.chatContent');
        if (chatEl) delete chatEl.dataset.cerbEcoDirty;
        fullChatScanScoped(cw, FCADE, runtimeConfig);
    });

    document.querySelectorAll('.usersListWrapper[data-cerb-eco-dirty="true"]').forEach(sidebar => {
        const cw = sidebar.closest('.channelWrapper');
        if (cw && cw.style.display === 'none') return;
        delete sidebar.dataset.cerbEcoDirty;
        updateSidebarScope(sidebar, FCADE, runtimeConfig);
    });
}

function attachMultiObservers(FCADE, configFull) {
    document.querySelectorAll('.chatContent:not([data-cerb-observed])').forEach(chatContent => {
        chatContent.dataset.cerbObserved = "true";
        if (configFull.chatUserInfo?.blurMode === 'all') chatContent.classList.add('blur-all');
        else chatContent.classList.remove('blur-all');

        const pendingWrappers = new Set();
        let chatTimeout = null;

        const isCerberusChatNode = (node) => {
            if (!node) return false;
            const el = node.nodeType === 1 ? node : node.parentElement;
            if (!el) return false;
            const cls = typeof el.className === 'string' ? el.className : '';
            if (cls.includes('cerb-') || cls.includes('cerberus-')) return true;
            return Boolean(el.closest?.('.cerb-rank-badge, .cerb-chat-trigger, .cerb-guard-avatar-badge, .cerb-challenge-elo-hint, .cerb-challenge-quit-hint, .cerb-challenge-tags-row, .cerb-endgame-elo-box, .cerb-motd-dismiss-btn, .cerb-motd-collapsed-bar, .cerberus-ping-text'));
        };

        const isCriticalWrapper = (w) => Boolean(w && (
            w.classList.contains('challengeRequested') ||
            w.classList.contains('endgame') ||
            w.querySelector?.('.challengeRequested, .challengeContent, .endgameMessageWrapper')
        ));

        const observer = new MutationObserver(mutations => {
            const cw = chatContent.closest('.channelWrapper');
            const ecoSuspended = isCerbEcoSuspended();
            const isHiddenRoom = Boolean(cw && cw.style.display === 'none');
            let hasChanges = false;
            let hasChallengeChange = false;
            mutations.forEach(mut => {
                if (mut.type === 'childList') {
                    mut.addedNodes.forEach(node => {
                        if (node.nodeType === 1) {
                            if (isCerberusChatNode(node)) return;
                            const w = node.classList?.contains('messageWrapper') ? node : node.closest('.messageWrapper');
                            if (!w) return;
                            const isCrit = isCriticalWrapper(w);
                            if ((ecoSuspended || isHiddenRoom) && !isCrit) {
                                chatContent.dataset.cerbEcoDirty = "true";
                                return;
                            }
                            pendingWrappers.add(w);
                            hasChanges = true;
                            if (w.classList.contains('challengeRequested') || node.classList?.contains('challengeContent') || node.querySelector?.('.challengeRequested, .challengeContent')) {
                                hasChallengeChange = true;
                            }
                        }
                    });
                } else if (mut.type === 'attributes') {
                    if (isCerberusChatNode(mut.target)) return;
                    const w = mut.target.closest('.messageWrapper');
                    if (w) {
                        const isCrit = isCriticalWrapper(w);
                        if ((ecoSuspended || isHiddenRoom) && !isCrit) {
                            chatContent.dataset.cerbEcoDirty = "true";
                            return;
                        }
                        pendingWrappers.add(w);
                        hasChanges = true;
                        if (w.classList.contains('challengeRequested')) hasChallengeChange = true;
                    }
                } else if (mut.type === 'characterData') {
                    if (isCerberusChatNode(mut.target)) return;
                    const w = mut.target.parentElement?.closest?.('.messageWrapper');
                    if (w) {
                        const isCrit = isCriticalWrapper(w);
                        if ((ecoSuspended || isHiddenRoom) && !isCrit) {
                            chatContent.dataset.cerbEcoDirty = "true";
                            return;
                        }
                        pendingWrappers.add(w);
                        hasChanges = true;
                        if (w.classList.contains('challengeRequested') || w.querySelector?.('.challengeRequested, .challengeContent')) {
                            hasChallengeChange = true;
                        }
                    }
                }
            });

            if (hasChanges) {
                clearTimeout(chatTimeout);
                chatTimeout = setTimeout(() => {
                    const wrappersArray = Array.from(pendingWrappers);
                    pendingWrappers.clear();
                    const { ConfigManager } = _deps();
                    processCollectedWrappers(wrappersArray, FCADE, ConfigManager.getRuntimeConfig() || configFull);
                }, hasChallengeChange ? 16 : 200);
            }
        });
        observer.observe(chatContent, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class'] });
    });

    function isCerberusSidebarNode(node) {
        if (!node || node.nodeType !== 1) return false;
        const cls = typeof node.className === 'string' ? node.className : (node.className?.baseVal || '');
        const id = node.id || '';
        if (id.startsWith('cerb') || cls.includes('cerb-') || cls.includes('cerberus-')) return true;
        if (node.closest?.('.cerb-rank-badge, .cerb-dev-badge, .cerb-pos-delta, .cerberus-ping-text, .cerb-flag-trigger, .cerb-player-search-container, #cerbPlayerSearchContainer')) return true;
        return false;
    }

    document.querySelectorAll('.usersListWrapper:not([data-cerb-observed])').forEach(sidebar => {
        sidebar.dataset.cerbObserved = "true";
        let sidebarTimeout = null;

        hookUsersListVm(sidebar);
        attachSidebarTooltip(sidebar, FCADE);

        const observer = new MutationObserver((mutations) => {
            if (isCerbEcoSuspended()) {
                sidebar.dataset.cerbEcoDirty = "true";
                clearTimeout(sidebarTimeout);
                return;
            }
            // [CERBERUS] Search Freeze: Hold background DOM re-scans while user is searching or typing
            if (window.CerberusState?.sidebarSearchTerm || window.CerberusState?.sidebarSearchFocused || Date.now() < (window.CerberusState?.sidebarFreezeUntil || 0)) {
                return;
            }

            let relevantChange = false;
            for (const mut of mutations) {
                if (mut.type === 'attributes') {
                    if (mut.target && mut.target.nodeType === 1 && mut.target.classList?.contains('ping')) {
                        relevantChange = true;
                        break;
                    }
                    continue;
                }
                if (isCerberusSidebarNode(mut.target)) continue;

                let hasRelevantNodes = false;
                for (const n of mut.addedNodes) {
                    if (n.nodeType === 1 && !isCerberusSidebarNode(n)) {
                        hasRelevantNodes = true;
                        break;
                    }
                }
                if (!hasRelevantNodes) {
                    for (const n of mut.removedNodes) {
                        if (n.nodeType === 1 && !isCerberusSidebarNode(n)) {
                            hasRelevantNodes = true;
                            break;
                        }
                    }
                }
                if (hasRelevantNodes) {
                    relevantChange = true;
                    break;
                }
            }
            if (!relevantChange) return;

            clearTimeout(sidebarTimeout);
            sidebarTimeout = setTimeout(() => {
                if (isCerbEcoSuspended()) {
                    sidebar.dataset.cerbEcoDirty = "true";
                    return;
                }
                if (window.CerberusState?.sidebarSearchTerm || window.CerberusState?.sidebarSearchFocused || Date.now() < (window.CerberusState?.sidebarFreezeUntil || 0)) {
                    return;
                }
                updateSidebarScope(sidebar, FCADE, configFull);
            }, 600);
        });
        observer.observe(sidebar, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'title'] });
    });
}

if (typeof document !== 'undefined' && typeof window !== 'undefined' && !window.cerbVisibilityHooked) {
    window.cerbVisibilityHooked = true;
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden && window.CerberusFCADE) {
            const { ConfigManager, getActiveChannelWrapper } = _deps();
            const runtimeConfig = ConfigManager?.getRuntimeConfig?.();
            if (runtimeConfig) {
                const cw = getActiveChannelWrapper();
                if (cw) {
                    fullChatScanScoped(cw, window.CerberusFCADE, runtimeConfig);
                    const sidebar = cw.querySelector('.usersListWrapper');
                    if (sidebar) updateSidebarScope(sidebar, window.CerberusFCADE, runtimeConfig);
                }
            }
        }
    });
}

function buildActiveUsersMap(FCADE, cw, forceRefresh = false) {
    const { normalizeUsername } = _deps();
    const now = Date.now();
    if (!forceRefresh && cw && cw._cerbActiveUsersMap && (now - (cw._cerbActiveUsersTime || 0) < 1000)) {
        return cw._cerbActiveUsersMap;
    }

    let resolvedChannelId = cw?._cerbChannelId;
    if (resolvedChannelId && cw && FCADE?.$refs?.[resolvedChannelId]?.[0]?.$el) {
        const refEl = FCADE.$refs[resolvedChannelId][0].$el;
        if (refEl !== cw && !refEl.contains(cw) && !cw.contains(refEl)) {
            resolvedChannelId = null;
        }
    } else {
        resolvedChannelId = null;
    }
    if (!resolvedChannelId) {
        resolvedChannelId = FCADE?.activeChannelId;
        if (cw && FCADE?.$refs) {
            for (const refKey of Object.keys(FCADE.$refs)) {
                const refArr = FCADE.$refs[refKey];
                if (refArr?.[0]?.$el && (refArr[0].$el === cw || refArr[0].$el.contains(cw) || cw.contains(refArr[0].$el))) {
                    resolvedChannelId = refKey;
                    break;
                }
            }
        }
        if (cw && resolvedChannelId) cw._cerbChannelId = resolvedChannelId;
    }
    const usersList = FCADE?.$refs?.[resolvedChannelId]?.[0]?.$refs?.usersList?.$children;
    const activeUsersMap = new Map();
    if (usersList && usersList.length > 0) {
        for (let i = 0; i < usersList.length; i++) {
            const child = usersList[i];
            if (child && child.user) {
                if (child.user.id) {
                    activeUsersMap.set(child.user.id, child);
                    activeUsersMap.set(normalizeUsername(child.user.id).toLowerCase(), child);
                }
                if (child.user.name) {
                    activeUsersMap.set(normalizeUsername(child.user.name).toLowerCase(), child);
                }
            }
        }
    }
    if (cw) {
        cw._cerbActiveUsersMap = activeUsersMap;
        cw._cerbActiveUsersTime = now;
    }
    return activeUsersMap;
}

function lookupActiveUser(activeUsersMap, userKey) {
    if (!activeUsersMap || !userKey) return null;
    return activeUsersMap.get(userKey) || activeUsersMap.get(String(userKey).toLowerCase()) || null;
}

function lookupGlobalUser(globalUsers, userKey, userFound = null) {
    if (!userKey) return userFound?.user || null;
    if (globalUsers) {
        const direct = globalUsers[userKey] || globalUsers[String(userKey).toLowerCase()];
        if (direct) return direct;
    }
    return userFound?.user || null;
}

function resolveUserPingData(userKey, activeUsersMap, globalUsers, FCADE) {
    const { extractPingRange, getMinPing, resolvePingNetType, getPingVisualInfo } = _deps();
    const userFound = lookupActiveUser(activeUsersMap, userKey);
    const user = lookupGlobalUser(globalUsers, userKey, userFound);

    let pingTitle = userFound?.pingTitle || '';
    let pingSrc = (userFound?.pingSrc || '').toLowerCase();
    if (!pingTitle && user && FCADE?.global?.getPingTitle) {
        try { pingTitle = FCADE.global.getPingTitle(user) || ''; } catch (_) {}
    }
    if (!pingSrc && user && FCADE?.global?.getPingSrc) {
        try { pingSrc = (FCADE.global.getPingSrc(user) || '').toLowerCase(); } catch (_) {}
    }

    const pingRange = extractPingRange(pingTitle);
    let minPingVal = pingRange ? pingRange.min : getMinPing(userFound);
    if (minPingVal === null && typeof user?.ping === 'number' && user.ping > 0) {
        minPingVal = Math.round(0.75 * user.ping);
    }
    const pingRangeText = pingRange
        ? pingRange.text
        : (minPingVal !== null && typeof user?.ping === 'number' && user.ping > 0
            ? `${minPingVal}~${user.ping}ms`
            : (minPingVal !== null ? `${minPingVal}ms` : null));

    const netType = resolvePingNetType({ pingSrc, pingTitle, userObj: user });
    const color = getPingVisualInfo(minPingVal, netType);
    return { user, userFound, minPingVal, pingRangeText, netType, color };
}

function syncChatPingsFromUsers(cw, activeUsersMap, globalUsers, FCADE, cfg) {
    if (!cw) return;
    const { ConfigManager, normalizeUsername, isSystemUser, createPingTextElement, updatePingTextElement } = _deps();
    const effectiveCfg = cfg || ConfigManager.getRuntimeConfig()?.chatUserInfo || {};
    const masterVisuals = effectiveCfg.masterEnabled !== false;
    const showPing = masterVisuals && effectiveCfg.enablePingText;

    cw.querySelectorAll('.messageWrapper').forEach(wrapper => {
        const msg = wrapper.querySelector('.message.chat');
        if (!msg) return;
        const author = msg.querySelector('span.author');
        if (!author) return;
        const userKey = wrapper.dataset.cerberusUser || normalizeUsername(getCleanAuthorText(author));
        if (!userKey || isSystemUser(userKey)) return;

        const existingPingEl = author.querySelector('.cerberus-ping-text');
        if (!showPing) {
            if (existingPingEl) existingPingEl.remove();
            return;
        }

        const { minPingVal, pingRangeText, netType } = resolveUserPingData(userKey, activeUsersMap, globalUsers, FCADE);
        if (minPingVal !== null) {
            if (existingPingEl) {
                updatePingTextElement(existingPingEl, minPingVal, netType, null, null, pingRangeText);
            } else {
                author.appendChild(createPingTextElement(minPingVal, netType, null, null, pingRangeText));
            }
            wrapper.dataset.cerberusPing = String(minPingVal);
        } else if (existingPingEl) {
            existingPingEl.remove();
            wrapper.removeAttribute('data-cerberus-ping');
        }
    });
}

function processCollectedWrappers(wrappersArray, FCADE, configFull) {
    const { getActiveGameId } = _deps();
    if (!wrappersArray || wrappersArray.length === 0) return;

    const cw = wrappersArray[0].closest('.channelWrapper');
    const isHiddenRoom = Boolean(cw && cw.style.display === 'none');
    let targetWrappers = wrappersArray;

    // In hidden background tabs, process only critical events (challenges/endgame) and defer chat visuals until tab switch
    if (isHiddenRoom) {
        targetWrappers = wrappersArray.filter(w =>
            w.classList.contains('challengeRequested') ||
            w.classList.contains('endgame') ||
            w.querySelector?.('.challengeRequested, .challengeContent, .endgameMessageWrapper')
        );
        if (targetWrappers.length < wrappersArray.length && cw) {
            cw.dataset.cerbEcoDirty = "true";
        }
        if (targetWrappers.length === 0) return;
    }

    const activeGameId = getActiveGameId(FCADE, cw);
    const globalUsers = FCADE.globalUsers || {};
    const activeUsersMap = buildActiveUsersMap(FCADE, cw, false);

    // [CERBERUS] Auto-Scroll Fix: Capture scroll-to-bottom status before DOM modification (using correct selector .chatContent)
    const container = (!isHiddenRoom && cw) ? cw.querySelector('.chatContent') : null;
    const wasAtBottom = container ? (container.scrollHeight - (container.scrollTop + container.clientHeight) < 150) : false;

    targetWrappers.forEach(wrapper => {
        checkAndProcessWrapper(wrapper, FCADE, configFull.chatUserInfo, configFull.countryFilter, configFull.liveQueue, globalUsers, activeGameId, activeUsersMap);
    });

    // [CERBERUS] Auto-Scroll Fix: Snap back to bottom to resolve height offsets immediately and after layout pass
    if (wasAtBottom && container) {
        container.scrollTop = container.scrollHeight;
        setTimeout(() => {
            if (container) container.scrollTop = container.scrollHeight;
        }, 50);
    }
}

function fullChatScanScoped(channelWrapper, FCADE, configFull) {
    if (!channelWrapper) return;
    delete channelWrapper.dataset.cerbEcoDirty;
    const chatEl = channelWrapper.querySelector('.chatContent');
    if (chatEl) delete chatEl.dataset.cerbEcoDirty;
    const wrappersArray = Array.from(channelWrapper.querySelectorAll('.messageWrapper'));
    processCollectedWrappers(wrappersArray, FCADE, configFull);
}

function setupMotdControls(wrapper, activeGameId) {
    const { CerberusData, t } = _deps();
    const gameKey = activeGameId || 'global';

    let dismissBtn = wrapper.querySelector('.cerb-motd-dismiss-btn');
    let collapsedBar = wrapper.querySelector('.cerb-motd-collapsed-bar');

    if (!dismissBtn) {
        dismissBtn = document.createElement('button');
        dismissBtn.type = 'button';
        dismissBtn.className = 'cerb-motd-dismiss-btn';
        dismissBtn.textContent = t('motd.hideMotd');
        dismissBtn.title = t('motd.hideMotd');
        dismissBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            CerberusData.dismissMotd(gameKey);
            wrapper.classList.add('cerb-motd-dismissed');
        });
        wrapper.appendChild(dismissBtn);
    }

    if (!collapsedBar) {
        collapsedBar = document.createElement('div');
        collapsedBar.className = 'cerb-motd-collapsed-bar';
        collapsedBar.innerHTML = `
            <span class="cerb-motd-collapsed-title">${t('motd.motdCollapsed')}</span>
            <button type="button" class="cerb-motd-expand-btn">${t('motd.showMotd')}</button>
        `;
        collapsedBar.querySelector('.cerb-motd-expand-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            CerberusData.restoreMotd(gameKey);
            wrapper.classList.remove('cerb-motd-dismissed');
        });
        wrapper.appendChild(collapsedBar);
    }

    const isCurrentlyDismissed = CerberusData.isMotdDismissed(gameKey);
    wrapper.classList.toggle('cerb-motd-dismissed', isCurrentlyDismissed);
}

function getCleanAuthorText(authorEl) {
    if (!authorEl) return '';
    for (let i = 0; i < authorEl.childNodes.length; i++) {
        const node = authorEl.childNodes[i];
        if (node.nodeType === 3) {
            const text = node.textContent.trim();
            if (text) return text;
        }
    }
    const clone = authorEl.cloneNode(true);
    clone.querySelectorAll('.cerberus-injected-status, .cerberus-injected-flag, .cerberus-injected-rank, .cerberus-injected-pingbar, .cerberus-injected-pingtext, .cerberus-ping-text, .cerb-rank-badge, .cerb-user-tag-dot, .cerb-chat-trigger, .cerb-dev-badge').forEach(el => el.remove());
    return clone.textContent.trim();
}

function insertTagDotAfterName(author, dot) {
    let anchor = null;
    for (let i = 0; i < author.childNodes.length; i++) {
        const node = author.childNodes[i];
        if (node.nodeType === 3 && node.textContent.trim()) {
            anchor = node.nextSibling;
            break;
        }
    }
    if (!anchor) {
        anchor = author.querySelector('.cerb-rank-badge, .cerberus-injected-flag, .cerberus-injected-rank, .cerberus-ping-text');
    }
    if (anchor) {
        author.insertBefore(dot, anchor);
    } else {
        author.appendChild(dot);
    }
}

function resolveChallengeWrapperMeta(wrapper, globalUsers) {
    const { normalizeUsername } = _deps();
    const msgVm = wrapper.firstElementChild?.__vue__ || null;
    const vmOpponent = msgVm?.data?.opponent || null;
    const chalNameEl = wrapper.querySelector('.challengeContent .name, .userInfo .name, .playerName, .name');

    let rawName = chalNameEl ? chalNameEl.textContent : (vmOpponent?.name || vmOpponent?.id || '');
    if (!rawName) {
        const titleEl = wrapper.querySelector('.challengeWrapper .title, .title');
        const titleText = titleEl ? (titleEl.textContent || '').trim() : '';
        const m = titleText.match(/(?:cancelled by|challenge from|play with)\s+(.+?)[!.]*$/i);
        if (m && m[1]) rawName = m[1];
    }

    const chalUserKey = normalizeUsername(rawName);
    const userObj = vmOpponent || (chalUserKey ? (globalUsers?.[chalUserKey] || globalUsers?.[chalUserKey.toLowerCase()]) : null) || null;
    return { chalUserKey, userObj, msgVm };
}

function evaluateChallengeWrapperFilter(wrapper, FCADE, cfg, filterCfg, globalUsers, activeGameId, activeUsersMap) {
    const { CerberusData, ConfigManager, RankCache, extractMinPing, getMinPing, silenceRecentAudios, getPlayerRankNumber, handleAutoRejectNotification, triggerChallengeFilterToast } = _deps();
    const { chalUserKey, userObj, msgVm } = resolveChallengeWrapperMeta(wrapper, globalUsers);
    if (!chalUserKey) return false;
    const isActiveChallenge = (msgVm?.data?.state === 'active') || Boolean(wrapper.querySelector('.challengeContent'));
    if (!isActiveChallenge) return false;

    const isPositive = CerberusData.isPositive(chalUserKey);
    const isNeg = CerberusData.isNegative(chalUserKey);
    const userCountry = userObj?.country?.iso_code?.toUpperCase();
    const isCountryBlocked = filterCfg?.enabled && !CerberusData.isCountryAllowed(userCountry) && !isPositive;

    let shouldFilter = false;
    let shouldReject = false;
    let rejectReason = '';
    let filterReason = '';

    if (isNeg) {
        shouldFilter = true;
        if (!filterReason) filterReason = 'reputation';
        if (cfg?.autoRejectNegative) {
            shouldReject = true;
            rejectReason = 'reputation';
        }
    }

    if (isCountryBlocked) {
        shouldFilter = true;
        if (!filterReason) filterReason = 'country';
        if (filterCfg?.autoReject) {
            shouldReject = true;
            if (!rejectReason) rejectReason = 'country';
        }
    }

    const minRank = ConfigManager.getSetting('rankings.minRankToAccept') || 0;
    if (minRank > 0 && !isPositive) {
        const rankImg = wrapper.querySelector('.challengeContent .userInfo .rank img, .userInfo .rank img, .rank img');
        let userRankNum = null;

        if (rankImg) {
            const match = (rankImg.src || rankImg.getAttribute('src') || '').match(/rank(\d+)\.png/);
            if (match) userRankNum = parseInt(match[1], 10);
        }
        if (userRankNum === null && userObj && typeof getPlayerRankNumber === 'function') {
            const chanId = msgVm?.channel?.id || activeGameId;
            const r = getPlayerRankNumber(userObj, chanId);
            if (typeof r === 'number') userRankNum = r;
        }
        if (userRankNum === null && activeGameId && RankCache) {
            const cachedLetter = RankCache.getPlayerRankLetter(activeGameId, chalUserKey);
            if (cachedLetter) {
                const tierMap = { 'E': 1, 'D': 2, 'C': 3, 'B': 4, 'A': 5, 'S': 6 };
                userRankNum = tierMap[cachedLetter] ?? null;
            }
        }
        if (userRankNum === null) userRankNum = 0;

        if (userRankNum < minRank) {
            shouldFilter = true;
            if (!filterReason) filterReason = 'rank';
            if (ConfigManager.getSetting('rankings.autoRejectBelowMin')) {
                shouldReject = true;
                if (!rejectReason) rejectReason = 'rank';
            }
        }
    }

    const pingCfg = ConfigManager.getSetting('pingFilter');
    if (pingCfg?.enabled && !isPositive) {
        const maxPingMs = pingCfg.maxPingMs || 150;
        const pingImg = wrapper.querySelector('.challengeContent .pingWrapper img, .ping img');
        const pingTitle = pingImg ? (pingImg.title || pingImg.getAttribute('title') || '') : (wrapper.querySelector('.pingWrapper')?.title || '');
        const userFound = activeUsersMap ? (activeUsersMap.get(chalUserKey) || activeUsersMap.get(chalUserKey.toLowerCase())) : null;
        const minPing = extractMinPing(pingTitle) || getMinPing(userFound) || (typeof userObj?.ping === 'number' && userObj.ping > 0 ? Math.round(0.75 * userObj.ping) : null);

        if (minPing !== null && minPing > maxPingMs) {
            shouldFilter = true;
            if (!filterReason) filterReason = 'ping';
            if (pingCfg.autoReject !== false) {
                shouldReject = true;
                if (!rejectReason) rejectReason = 'ping';
            }
        }
    }

    const ftCfg = ConfigManager.getSetting('ftFilter');
    const userFtCfg = typeof CerberusData.buildUserFtConfig === 'function' ? CerberusData.buildUserFtConfig(chalUserKey) : null;
    const effectiveFtCfg = userFtCfg || (ftCfg?.enabled && !isPositive ? ftCfg : null);
    if (effectiveFtCfg) {
        const vmRanked = msgVm?.data?.ranked;
        let ftTarget = null;
        let isCasual = false;
        if (typeof vmRanked === 'number') {
            if (vmRanked > 0) ftTarget = vmRanked;
            else isCasual = true;
        } else {
            const titleEl = wrapper.querySelector('.challengeWrapper .title, .challengeContent .title, .title');
            const titleText = titleEl ? (titleEl.textContent || '') : '';
            const ftMatch = titleText.match(/FT\s*(\d+)/i);
            ftTarget = ftMatch ? parseInt(ftMatch[1], 10) : null;
            isCasual = !ftMatch;
        }

        const allowedMap = {
            2: effectiveFtCfg.allowFt2 !== false,
            3: effectiveFtCfg.allowFt3 !== false,
            5: effectiveFtCfg.allowFt5 !== false,
            10: effectiveFtCfg.allowFt10 !== false,
            20: effectiveFtCfg.allowFt20 !== false
        };
        const isCasualAllowed = effectiveFtCfg.allowCasual !== false;
        const hasAnyAllowed = Object.values(allowedMap).some(Boolean) || isCasualAllowed;

        let isFtAllowed = true;
        if (hasAnyAllowed) {
            if (ftTarget !== null) isFtAllowed = allowedMap[ftTarget] === true;
            else if (isCasual) isFtAllowed = isCasualAllowed;
        }

        if (!isFtAllowed) {
            shouldFilter = true;
            if (!filterReason) filterReason = 'ft';
            if (userFtCfg || ftCfg?.autoReject !== false) {
                shouldReject = true;
                if (!rejectReason) rejectReason = 'ft';
            }
        }
    }

    if (shouldFilter) {
        wrapper.dataset.cerbRejected = "true";
        wrapper.style.display = 'none';
        silenceRecentAudios();

        if (shouldReject && wrapper.dataset.cerbAutoRejected !== "true") {
            wrapper.dataset.cerbAutoRejected = "true";
            wrapper.dataset.cerbFilterToastNotified = "true";
            const targetChanId = msgVm?.channel?.id || activeGameId;
            const declineBtn = wrapper.querySelector('.decline-challenge, .decline') || Array.from(wrapper.querySelectorAll('.button-generic, button, div')).find(b => /decline|recusar|reject|cancel/i.test(b.textContent));
            if (declineBtn) {
                declineBtn.click();
            }
            if (typeof handleAutoRejectNotification === 'function') {
                handleAutoRejectNotification(chalUserKey, rejectReason, targetChanId, { userObj, ranked: msgVm?.data?.ranked });
            }
        } else if (!shouldReject && wrapper.dataset.cerbFilterToastNotified !== "true") {
            wrapper.dataset.cerbFilterToastNotified = "true";
            const targetChanId = msgVm?.channel?.id || activeGameId;
            if (typeof triggerChallengeFilterToast === 'function') {
                triggerChallengeFilterToast(chalUserKey, filterReason || rejectReason, targetChanId, { userObj, ranked: msgVm?.data?.ranked, filteredOnly: true });
            }
        }
        return true;
    }

    if (wrapper.dataset.cerbRejected === "true") {
        wrapper.removeAttribute('data-cerb-rejected');
        wrapper.removeAttribute('data-cerb-auto-rejected');
        wrapper.removeAttribute('data-cerb-filter-toast-notified');
        wrapper.style.display = '';
    }
    return false;
}

function checkAndProcessWrapper(wrapper, FCADE, cfg, filterCfg, queueCfg, globalUsers, activeGameId, activeUsersMap) {
    const { CerberusData, RankCache, normalizeUsername, isSystemUser, getLocalUsername, getMinPing, extractMinPing, extractPingRange, playPopSound, silenceRecentAudios, createStatusElement, createFlagElement, createRankElement, createPingElement, createPingTextElement, updatePingTextElement, createRankBadge, getRankBadgeText, applyReputationStyleChat, addReputationControlsToElement, createChatTriggerElement, applyDevBadge, ConfigManager, executeChatMacro, t } = _deps();

    const isChalReq = wrapper.classList.contains('challengeRequested') || wrapper.querySelector('.challengeRequested, .challengeContent') !== null;
    const isChalSent = wrapper.classList.contains('requestChallenge') || wrapper.querySelector('.requestChallenge, .challengeContainer') !== null;
    const isEndgame = wrapper.classList.contains('endgame') || wrapper.querySelector('.endgameMessageWrapper') !== null;
    const isMotd = wrapper.classList.contains('motd') || wrapper.querySelector('.motd') !== null;
    const isImmuneSystem = isEndgame || isChalReq || isChalSent || isMotd;
    
    let identity = wrapper.className + '-' + (activeGameId || 'global'); 
    
    if (isEndgame) {
        const h3IdEl = wrapper.querySelector('.endgameMessageWrapper h3, h3');
        const h3IdText = h3IdEl ? (h3IdEl.textContent || '').replace(/\s+/g, ' ').trim() : (wrapper.textContent || '').replace(/\s+/g, ' ').substring(0, 80).trim();
        identity += '-endgame-' + h3IdText;
    } else if (isChalReq || isChalSent) {
        const chalName = wrapper.querySelector('.challengeContent .name, .userInfo .name, .playerName, .name');
        const chalTitle = wrapper.querySelector('.challengeWrapper .title, .challengeContent .title, .title');
        identity += '-chal-' + (chalName ? chalName.textContent.trim() : '') + '-' + (chalTitle ? chalTitle.textContent.replace(/\s+/g, ' ').trim() : '');
    } else {
        const authorEl = wrapper.querySelector('span.author');
        if (authorEl) {
            const cleanAuthor = getCleanAuthorText(authorEl);
            identity += '-' + cleanAuthor;
            const timeEl = wrapper.querySelector('.time');
            if (timeEl) identity += '-' + timeEl.textContent.trim();
        } else {
            identity += '-' + (wrapper.textContent.replace(/\s+/g, ' ').substring(0, 80).trim());
        }
    }

    if (wrapper.dataset.cerbIdentity !== identity) {
        wrapper.removeAttribute('data-cerb-rejected');
        wrapper.removeAttribute('data-cerb-auto-rejected');
        wrapper.removeAttribute('data-cerb-filter-toast-notified');
        wrapper.removeAttribute('data-cerb-hidden-endgame');
        wrapper.removeAttribute('data-cerb-elo-tracked');
        wrapper.removeAttribute('data-cerberus-processed'); 
        wrapper.removeAttribute('data-cerberus-hidden'); 
        wrapper.removeAttribute('data-cerberus-user');
        wrapper.removeAttribute('data-cerberus-country');
        wrapper.removeAttribute('data-cerberus-ping');
        wrapper.removeAttribute('data-current-user');
        wrapper.classList.remove('cerb-motd-dismissed');
        wrapper.style.display = '';
        wrapper.querySelectorAll('p[data-cerb-hidden-p]').forEach(p => { p.style.display = ''; p.removeAttribute('data-cerb-hidden-p'); });
        wrapper.querySelectorAll('.cerberus-injected-status, .cerberus-injected-flag, .cerberus-injected-rank, .cerberus-injected-pingbar, .cerberus-injected-pingtext, .cerberus-ping-text, .cerb-rank-badge, .cerb-user-tag-dot, .cerb-guard-avatar-badge, .cerb-chat-trigger, .cerb-challenge-elo-hint, .cerb-challenge-quit-hint, .cerb-challenge-tags-row, .cerb-endgame-elo-box, .cerb-motd-dismiss-btn, .cerb-motd-collapsed-bar').forEach(el => el.remove());
        wrapper.querySelectorAll('.cerb-guard-avatar, .cerb-ra-avatar').forEach(el => { el.classList.remove('cerb-guard-avatar'); el.classList.remove('cerb-ra-avatar'); });
        wrapper.dataset.cerbIdentity = identity;
    }

    if (isMotd) {
        setupMotdControls(wrapper, activeGameId);
        const { updateMotdNotices } = _deps();
        if (typeof updateMotdNotices === 'function') {
            const cw = wrapper.closest('.channelWrapper');
            if (cw) updateMotdNotices(cw, activeGameId);
        }
    }

    // [CERBERUS] Always evaluate incoming challenge filters (handles Vue recycling, late state changes, and live setting updates)
    if (isChalReq) {
        if (evaluateChallengeWrapperFilter(wrapper, FCADE, cfg, filterCfg, globalUsers, activeGameId, activeUsersMap)) {
            wrapper.dataset.cerberusProcessed = "true";
            return;
        }
    }

    // [CERBERUS] Never hide FT endgame results (even on Vue 2 DOM recycling from a filtered challenge)
    if (isEndgame && (wrapper.style.display === 'none' || wrapper.dataset.cerberusHidden === "true")) {
        wrapper.style.display = '';
        wrapper.removeAttribute('data-cerb-hidden-endgame');
        wrapper.dataset.cerberusHidden = "false";
        wrapper.removeAttribute('data-cerberus-processed');
    }

    if (!wrapper.dataset.cerberusProcessed) {
        if (isImmuneSystem) { 
            wrapper.dataset.cerberusHidden = "false"; 
            wrapper.style.display = ''; 

            if (isChalReq && !wrapper.dataset.cerbRejected && wrapper.querySelector('.challengeContent')) {
                const { chalUserKey } = resolveChallengeWrapperMeta(wrapper, globalUsers);
                if (chalUserKey) {
                    // [CERBERUS] Profile trigger icon next to challenger nickname
                    const chalNameEl = wrapper.querySelector('.challengeContent .name, .challengeContent .userInfo .name, .userInfo .name, .playerName, .name');
                    if (chalNameEl && chalNameEl.parentNode && !isSystemUser(chalUserKey) && !wrapper.querySelector('.cerb-chat-trigger')) {
                        const profileTrigger = createChatTriggerElement(chalUserKey);
                        chalNameEl.parentNode.insertBefore(profileTrigger, chalNameEl);
                    }

                    // [CERBERUS] Elo Recommendation for Received Challenge
                    const rankingsEnabled = ConfigManager.getSetting('rankings.masterEnabled') !== false;
                    const eloEnabled = rankingsEnabled && ConfigManager.getSetting('rankings.enableElo') === true;

                    if (eloEnabled) {
                        if (!wrapper.querySelector('.cerb-challenge-elo-hint')) {
                            const titleEl = wrapper.querySelector('.challengeWrapper .title, .challengeContent .title, .title');
                            const titleText = titleEl ? (titleEl.textContent || '') : '';
                            const ftMatch = titleText.match(/FT\s*(\d+)/i);
                            const isRanked = ftMatch !== null;

                            const hintEl = document.createElement('div');

                            if (!isRanked) {
                                hintEl.className = 'cerb-challenge-elo-hint unranked';
                                hintEl.textContent = t ? t('elo.unranked') : 'ℹ️ Não Ranqueado: Partida casual ou sem dados de Elo';
                            } else {
                                const ftTarget = parseInt(ftMatch[1], 10);
                                const rankImg = wrapper.querySelector('.challengeContent .userInfo .rank img, .userInfo .rank img, .rank img');
                                let chalRankLetter = null;
                                if (rankImg) {
                                    const match = (rankImg.src || rankImg.getAttribute('src') || '').match(/rank(\d+)\.png/);
                                    if (match) chalRankLetter = _deps().RANK_IMG_MAP[`rank${match[1]}`] || null;
                                }
                                if (!chalRankLetter && activeGameId && RankCache?.getPlayerRankLetter) {
                                    chalRankLetter = RankCache.getPlayerRankLetter(activeGameId, chalUserKey);
                                }

                                const localUser = _deps().getLocalUserInfo(FCADE, activeGameId, RankCache);
                                if (!chalRankLetter || !localUser || localUser.isUnranked || !localUser.elo) {
                                    hintEl.className = 'cerb-challenge-elo-hint unranked';
                                    hintEl.textContent = t ? t('elo.unranked') : 'ℹ️ Não Ranqueado: Partida casual ou sem dados de Elo';
                                } else {
                                    const oppElo = _deps().estimatePlayerElo(chalUserKey, chalRankLetter, activeGameId, RankCache);
                                    const rec = _deps().getRecommendation(localUser.elo, oppElo, ftTarget, t);

                                    let staleNotice = '';
                                    const lastSync = RankCache.data[activeGameId]?.lastUpdate;
                                    if (lastSync) {
                                        const ageDays = Math.floor((Date.now() - lastSync) / (24 * 3600 * 1000));
                                        if (ageDays >= 7) staleNotice = ` <span style="opacity:0.8">${t('elo.expiredNotice')}</span>`;
                                        else if (ageDays >= 1) staleNotice = ` <span style="opacity:0.8">${t('elo.staleNotice', { days: ageDays })}</span>`;
                                    }

                                    hintEl.className = `cerb-challenge-elo-hint ${rec.type}`;
                                    hintEl.innerHTML = `<div><strong>${rec.diffText}</strong></div><div>${rec.text}${staleNotice}</div>`;
                                }
                            }

                            const challengeTarget = wrapper.querySelector('.challengeContent') || wrapper.querySelector('.challengeWrapper') || wrapper.querySelector('.message') || wrapper;
                            if (challengeTarget) challengeTarget.appendChild(hintEl);
                        }
                    } else {
                        const existingHint = wrapper.querySelector('.cerb-challenge-elo-hint');
                        if (existingHint) existingHint.remove();
                    }

                    // [CERBERUS] Pre-Match Quit Reputation Alert for Received Challenge
                    const quitStats = _deps().getPlayerQuitStats ? _deps().getPlayerQuitStats(chalUserKey) : null;
                    const existingQuitHint = wrapper.querySelector('.cerb-challenge-quit-hint');
                    if (quitStats) {
                        const behindCount = quitStats.behind || 0;
                        const rankedCount = quitStats.ranked || 0;
                        if (rankedCount >= 1) {
                            if (!existingQuitHint) {
                                const quitHintEl = document.createElement('div');
                                if (behindCount > 6) {
                                    quitHintEl.className = 'cerb-challenge-quit-hint puller';
                                    quitHintEl.innerHTML = `<svg class="cerb-quit-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m19 5 3-3"/><path d="m2 22 3-3"/><path d="M6.3 20.3a2.4 2.4 0 0 0 3.4 0L12 18l-6-6-2.3 2.3a2.4 2.4 0 0 0 0 3.4Z"/><path d="M7.5 13.5 10 11"/><path d="M10.5 16.5 13 14"/><path d="m12 6 6 6 2.3-2.3a2.4 2.4 0 0 0 0-3.4l-2.6-2.6a2.4 2.4 0 0 0-3.4 0Z"/></svg><span>${t ? t('profile.preMatchQuitAlert', { count: behindCount }) : `Alerta: Puxador de Fio (${behindCount} abandonos)`}</span>`;
                                } else if (behindCount >= 4) {
                                    quitHintEl.className = 'cerb-challenge-quit-hint warning';
                                    quitHintEl.innerHTML = `<svg class="cerb-quit-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m19 5 3-3"/><path d="m2 22 3-3"/><path d="M6.3 20.3a2.4 2.4 0 0 0 3.4 0L12 18l-6-6-2.3 2.3a2.4 2.4 0 0 0 0 3.4Z"/><path d="M7.5 13.5 10 11"/><path d="M10.5 16.5 13 14"/><path d="m12 6 6 6 2.3-2.3a2.4 2.4 0 0 0 0-3.4l-2.6-2.6a2.4 2.4 0 0 0-3.4 0Z"/></svg><span>${t ? t('profile.preMatchQuitWarning', { count: behindCount }) : `Atenção: ${behindCount} abandonos perdendo`}</span>`;
                                } else {
                                    const cleanText = behindCount > 0
                                        ? ((typeof t === 'function' && t('profile.preMatchQuitCleanTolerated', { count: behindCount })) || `Oponente Confiável (${behindCount} quedas)`)
                                        : ((typeof t === 'function' && t('profile.preMatchQuitClean')) || 'Oponente Confiável');
                                    quitHintEl.className = 'cerb-challenge-quit-hint clean';
                                    quitHintEl.innerHTML = `<svg class="cerb-quit-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg><span>${cleanText}</span>`;
                                }
                                const challengeTarget = wrapper.querySelector('.challengeContent') || wrapper.querySelector('.challengeWrapper') || wrapper.querySelector('.message') || wrapper;
                                if (challengeTarget) challengeTarget.appendChild(quitHintEl);
                            }
                        } else if (existingQuitHint) {
                            existingQuitHint.remove();
                        }
                    } else if (existingQuitHint) {
                        existingQuitHint.remove();
                    }

                    // [CERBERUS] Saved Player Tags & Per-Player FT on Received Challenge
                    const userTags = typeof CerberusData.getUserTags === 'function' ? CerberusData.getUserTags(chalUserKey) : [];
                    const userFtList = typeof CerberusData.getUserFtFilter === 'function' ? CerberusData.getUserFtFilter(chalUserKey) : [];
                    const existingTagsRow = wrapper.querySelector('.cerb-challenge-tags-row');
                    if (userTags.length > 0 || userFtList.length > 0) {
                        if (!existingTagsRow) {
                            const { PLAYER_TAG_DEFS, escapeHtml } = _deps();
                            const toneMap = {};
                            (PLAYER_TAG_DEFS || []).forEach(def => { toneMap[def.id] = def.tone; });
                            const tagsRow = document.createElement('div');
                            tagsRow.className = 'cerb-challenge-tags-row';
                            const pills = userTags.map(tagId => {
                                const tone = toneMap[tagId] || 'warning';
                                const label = (typeof t === 'function' ? t(`profile.tags.${tagId}`) : null) || tagId;
                                return `<span class="cerb-challenge-tag-pill ${tone}">${escapeHtml ? escapeHtml(label) : label}</span>`;
                            });
                            if (userFtList.length > 0) {
                                const ftText = userFtList.map(id => (id === 'casual' ? (t('profile.ftFilterCasual') || 'Casual') : `FT${id}`)).join(', ');
                                pills.push(`<span class="cerb-challenge-tag-pill info">FT: ${escapeHtml ? escapeHtml(ftText) : ftText}</span>`);
                            }
                            tagsRow.innerHTML = pills.join('');
                            const challengeTarget = wrapper.querySelector('.challengeContent') || wrapper.querySelector('.challengeWrapper') || wrapper.querySelector('.message') || wrapper;
                            if (challengeTarget) challengeTarget.appendChild(tagsRow);
                        }
                    } else if (existingTagsRow) {
                        existingTagsRow.remove();
                    }
                }
            } else if (isChalSent) {
                // [CERBERUS] Elo Recommendation for Sent Challenge
                const rankingsEnabled = ConfigManager.getSetting('rankings.masterEnabled') !== false;
                const eloEnabled = rankingsEnabled && ConfigManager.getSetting('rankings.enableElo') === true;

                if (eloEnabled) {
                    if (!wrapper.querySelector('.cerb-challenge-elo-hint')) {
                        const titleEl = wrapper.querySelector('.challengeContainer .title, .challengeWrapper .title, .title');
                        if (titleEl) {
                            const titleText = titleEl.textContent || '';
                            const match = titleText.match(/challenged\s+(.+?)(?:\s+to\s+(?:a\s+)?FT\s*(\d+)|\s+to\s+(?:a\s+)?casual(?:\s+match)?|\s*$)/i);
                            if (match) {
                                const oppNick = normalizeUsername(match[1]);
                                const isRanked = Boolean(match[2]);
                                const hintEl = document.createElement('div');

                                if (!isRanked) {
                                    hintEl.className = 'cerb-challenge-elo-hint unranked';
                                    hintEl.textContent = t ? t('elo.unranked') : 'ℹ️ Não Ranqueado: Partida casual ou sem dados de Elo';
                                } else {
                                    const ftTarget = parseInt(match[2], 10);
                                    const localUser = _deps().getLocalUserInfo(FCADE, activeGameId, RankCache);
                                    const oppRankLetter = _deps().getPlayerRankLetter(oppNick, FCADE, activeGameId, RankCache);
                                    if (!oppRankLetter || !localUser || localUser.isUnranked || !localUser.elo) {
                                        hintEl.className = 'cerb-challenge-elo-hint unranked';
                                        hintEl.textContent = t ? t('elo.unranked') : 'ℹ️ Não Ranqueado: Partida casual ou sem dados de Elo';
                                    } else {
                                        const oppElo = _deps().estimatePlayerElo(oppNick, oppRankLetter, activeGameId, RankCache);
                                        const rec = _deps().getRecommendation(localUser.elo, oppElo, ftTarget, t);

                                        hintEl.className = `cerb-challenge-elo-hint ${rec.type}`;
                                        hintEl.innerHTML = `<div><strong>${rec.diffText}</strong></div><div>${rec.text}</div>`;
                                    }
                                }
                                
                                const container = wrapper.querySelector('.challengeContainer') || wrapper.querySelector('.message') || wrapper;
                                container.appendChild(hintEl);
                            }
                        }
                    }
                } else {
                    const existingHint = wrapper.querySelector('.cerb-challenge-elo-hint');
                    if (existingHint) existingHint.remove();
                }
            } else if (isEndgame) {
                // [CERBERUS] Endgame Match Result Analysis & Rage Quit Detection
                const h3 = wrapper.querySelector('.endgameMessageWrapper h3, h3');
                if (h3) {
                    const h3Text = (h3.textContent || '').replace(/\s+/g, ' ').trim();
                    const match = h3Text.match(/result\s*-\s*(.+?)\s+(\d+)\s+FT\s*(\d+)\s+(\d+)\s+(.+)$/i);
                    if (match) {
                        const s1 = parseInt(match[2], 10);
                        const s2 = parseInt(match[4], 10);

                        // [CERBERUS] 0-0 FT Cancellation: keep message visible in chat, only skip Elo delta box
                        if (s1 === 0 && s2 === 0) {
                            wrapper.style.display = '';
                            wrapper.dataset.cerberusHidden = "false";
                            wrapper.dataset.cerberusProcessed = "true";
                            const existingBox = wrapper.querySelector('.cerb-endgame-elo-box');
                            if (existingBox) existingBox.remove();
                            return;
                        }

                        const rankingsEnabled = ConfigManager.getSetting('rankings.masterEnabled') !== false;
                        const eloEnabled = rankingsEnabled && ConfigManager.getSetting('rankings.enableElo') === true;

                        if (eloEnabled) {
                            if (!wrapper.querySelector('.cerb-endgame-elo-box')) {
                                const p1 = normalizeUsername(match[1]);
                                const ftTarget = parseInt(match[3], 10) || 5;
                                const p2 = normalizeUsername(match[5]);

                                const p1RankLetter = _deps().getPlayerRankLetter(p1, FCADE, activeGameId, RankCache);
                                const p2RankLetter = _deps().getPlayerRankLetter(p2, FCADE, activeGameId, RankCache);
                                const p1Elo = _deps().estimatePlayerElo(p1, p1RankLetter, activeGameId, RankCache);
                                const p2Elo = _deps().estimatePlayerElo(p2, p2RankLetter, activeGameId, RankCache);
                                const res = _deps().analyzeEndgame(p1, p1Elo, s1, p2, p2Elo, s2, ftTarget);

                                const localUser = _deps().getLocalUserInfo(FCADE, activeGameId, RankCache);
                                const myNick = (localUser?.username || '').toLowerCase();
                                const isLocalP1 = Boolean(myNick && p1.toLowerCase() === myNick);
                                const isLocalP2 = Boolean(myNick && p2.toLowerCase() === myNick);

                                // Check for native Fightcade Patreon subscriber lines in the message
                                const allParas = wrapper.querySelectorAll('p');
                                let nativeRealElo = null;
                                let nativeRealDelta = null;

                                allParas.forEach(pEl => {
                                    const text = pEl.textContent?.trim() || '';
                                    const eloMatch = text.match(/Your elo score is\s*(\d+)/i);
                                    if (eloMatch) {
                                        nativeRealElo = parseInt(eloMatch[1], 10);
                                        if (isLocalP1 || isLocalP2) { pEl.style.display = 'none'; pEl.dataset.cerbHiddenP = "true"; }
                                    }
                                    const wonMatch = text.match(/You won\s*(\d+)\s*points/i);
                                    if (wonMatch) {
                                        nativeRealDelta = parseInt(wonMatch[1], 10);
                                        if (isLocalP1 || isLocalP2) { pEl.style.display = 'none'; pEl.dataset.cerbHiddenP = "true"; }
                                    }
                                    const lostMatch = text.match(/You lost\s*(\d+)\s*points/i);
                                    if (lostMatch) {
                                        nativeRealDelta = -parseInt(lostMatch[1], 10);
                                        if (isLocalP1 || isLocalP2) { pEl.style.display = 'none'; pEl.dataset.cerbHiddenP = "true"; }
                                    }
                                });

                                // If native Patreon real Elo is present, override estimates with official numbers
                                if (typeof nativeRealElo === 'number' && nativeRealElo > 0) {
                                    if (isLocalP1) {
                                        res.finalP1 = nativeRealElo;
                                        if (typeof nativeRealDelta === 'number') {
                                            res.delta1 = nativeRealDelta;
                                            res.delta2 = -nativeRealDelta;
                                            res.finalP2 = p2Elo - nativeRealDelta;
                                        }
                                    } else if (isLocalP2) {
                                        res.finalP2 = nativeRealElo;
                                        if (typeof nativeRealDelta === 'number') {
                                            res.delta2 = nativeRealDelta;
                                            res.delta1 = -nativeRealDelta;
                                            res.finalP1 = p1Elo - nativeRealDelta;
                                        }
                                    }
                                    if ((isLocalP1 || isLocalP2) && myNick && activeGameId && RankCache && RankCache.data) {
                                        if (!RankCache.data[activeGameId]) {
                                            RankCache.data[activeGameId] = { schemaVersion: 2, lastUpdate: 0, players: {}, playerRanks: {}, playerElos: {}, rankCoverage: {}, rankBounds: {}, totalPlayers: 0, filter: { limit: 900 } };
                                        }
                                        if (!RankCache.data[activeGameId].playerElos) RankCache.data[activeGameId].playerElos = {};
                                        RankCache.data[activeGameId].playerElos[myNick] = nativeRealElo;
                                        RankCache.save();
                                        if (typeof _deps().clearEloMemoCache === 'function') {
                                            _deps().clearEloMemoCache();
                                        }
                                    }
                                } else if ((isLocalP1 || isLocalP2) && myNick && activeGameId && h3Text.toLowerCase().includes('ranked') && RankCache?.getRealElo?.(activeGameId, myNick)) {
                                    const myRankL = isLocalP1 ? p1RankLetter : p2RankLetter;
                                    const rBounds = _deps().ELO_RANGES?.[myRankL];
                                    const rawFinal = isLocalP1 ? res.finalP1 : res.finalP2;
                                    if (rBounds && typeof rawFinal === 'number' && !wrapper.dataset.cerbEloTracked) {
                                        wrapper.dataset.cerbEloTracked = 'true';
                                        const clampedElo = Math.max(Math.round(rBounds.min), Math.min(Math.floor(rBounds.max), Math.round(rawFinal)));
                                        RankCache.data[activeGameId].playerElos[myNick] = clampedElo;
                                        RankCache.save();
                                        if (typeof _deps().clearEloMemoCache === 'function') {
                                            _deps().clearEloMemoCache();
                                        }
                                    }
                                }

                                const { escapeHtml } = _deps();
                                const safeP1Name = typeof escapeHtml === 'function' ? escapeHtml(res.p1Name) : res.p1Name;
                                const safeP2Name = typeof escapeHtml === 'function' ? escapeHtml(res.p2Name) : res.p2Name;
                                const realElo1Tag = (typeof nativeRealElo === 'number' && nativeRealElo > 0 && isLocalP1) ? ` <span style="opacity:0.75; font-size:11px;">(${res.finalP1} Elo)</span>` : '';
                                const realElo2Tag = (typeof nativeRealElo === 'number' && nativeRealElo > 0 && isLocalP2) ? ` <span style="opacity:0.75; font-size:11px;">(${res.finalP2} Elo)</span>` : '';
                                const d1Str = res.delta1 >= 0 ? `+${res.delta1}` : `${res.delta1}`;
                                const d2Str = res.delta2 >= 0 ? `+${res.delta2}` : `${res.delta2}`;
                                const isP1Winner = s1 > s2;
                                const isP2Winner = s2 > s1;
                                const isDraw = s1 === s2;
                                const crownSvg = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right:4px; vertical-align:-1px;"><path d="m2 4 3 12h14l3-12-6 7-4-7-4 7-6-7zm3 16h14"/></svg>';
                                const icon1 = isP1Winner ? crownSvg : (isDraw ? '<span style="color:#9ca3af; margin-right:4px;">=</span>' : (res.delta1 > 0 ? '<span style="color:#4ade80; margin-right:4px;">▲</span>' : '<span style="color:#f87171; margin-right:4px;">▼</span>'));
                                const icon2 = isP2Winner ? crownSvg : (isDraw ? '<span style="color:#9ca3af; margin-right:4px;">=</span>' : (res.delta2 > 0 ? '<span style="color:#4ade80; margin-right:4px;">▲</span>' : '<span style="color:#f87171; margin-right:4px;">▼</span>'));
                                const isAborted = res.isEarlyQuit || (wrapper.querySelector('p')?.textContent || '').includes('Not finishing') || (wrapper.textContent || '').includes('Not finishing');
                                const cw = wrapper.closest('.channelWrapper');
                                const isRankedMatch = h3Text.toLowerCase().includes('ranked') || Boolean(cw?.querySelector('.rankedWrapper, .ranked'));
                                const hasScore = (s1 > 0 || s2 > 0);
                                const showPenaltyWarning = isAborted && isRankedMatch && hasScore;

                                let motivationHtml = '';
                                if (isLocalP1 || isLocalP2) {
                                    const isWin = isLocalP1 ? isP1Winner : isP2Winner;
                                    const myDelta = isLocalP1 ? res.delta1 : res.delta2;

                                    if (isWin && myDelta >= 0) {
                                        motivationHtml = `<div class="cerb-endgame-motivation-row win">${t('elo.motivationWin')}</div>`;
                                    } else if (isWin && myDelta < 0) {
                                        motivationHtml = `<div class="cerb-endgame-motivation-row profit" style="color: #fbbf24;">${t('elo.motivationWinDeficit')}</div>`;
                                    } else if (!isWin && myDelta > 0) {
                                        motivationHtml = `<div class="cerb-endgame-motivation-row profit">${t('elo.motivationProfitLoss')}</div>`;
                                    } else {
                                        motivationHtml = `<div class="cerb-endgame-motivation-row defeat">${t('elo.motivationDefeat')}</div>`;
                                    }
                                }

                                const box = document.createElement('div');
                                box.className = 'cerb-endgame-elo-box';
                                box.innerHTML = `
                                    <div class="cerb-endgame-result-row">
                                        <div class="cerb-endgame-player">${icon1} <strong>${safeP1Name}</strong>: <span class="cerb-endgame-delta ${res.delta1 >= 0 ? 'gain' : 'loss'}">${d1Str} pts</span>${realElo1Tag}</div>
                                        <div class="cerb-endgame-player">${icon2} <strong>${safeP2Name}</strong>: <span class="cerb-endgame-delta ${res.delta2 >= 0 ? 'gain' : 'loss'}">${d2Str} pts</span>${realElo2Tag}</div>
                                    </div>
                                    ${motivationHtml}
                                    ${showPenaltyWarning ? `
                                        <div class="cerb-endgame-warning-row">
                                            <span class="cerb-warning-icon" style="display:inline-flex; align-items:center; margin-right:4px;"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg></span>
                                            <div class="cerb-warning-text">${t('elo.rageQuitWarning', { score: `${s1}x${s2}` })}</div>
                                        </div>` : ''}
                                `;

                                const innerDiv = wrapper.querySelector('.endgameMessageWrapper > div') || wrapper.querySelector('.endgameMessageWrapper') || wrapper.querySelector('.message') || wrapper;
                                if (innerDiv) {
                                    if (h3 && h3.parentNode === innerDiv) innerDiv.insertBefore(box, h3.nextSibling);
                                    else innerDiv.appendChild(box);
                                } else {
                                    wrapper.appendChild(box);
                                }
                            }
                        }
                    }
                } else {
                    const existingBox = wrapper.querySelector('.cerb-endgame-elo-box');
                    if (existingBox) existingBox.remove();
                }
            }

        } else {
            const msg = wrapper.querySelector('.message.chat');
            if (msg) {
                const author = msg.querySelector('span.author');
                if (author) {
                    let userKey = normalizeUsername(getCleanAuthorText(author));
                    if (userKey) {
                        applyDevBadge(author, userKey);

                        const masterVisuals = cfg.masterEnabled !== false;
                        const rankingsEnabled = ConfigManager.getSetting('rankings.masterEnabled') !== false;
                        const isVisualActive = masterVisuals && (cfg.enableStatus || cfg.enableFlag || cfg.enableRank || cfg.enablePingText);
                        const isRankActive = rankingsEnabled && cfg.showNumericRanks;
                        const isRepActive = cfg.enableReputation;
                        const pingCfg = ConfigManager.getSetting('pingFilter');
                        const hasChatFilter = filterCfg?.enabled === true || cfg?.hideNegativeMessages === true || (pingCfg?.enabled === true && pingCfg?.hideHighPing === true);

                        // [CERBERUS] Fast-path: When all chat visual decorations, reputation, and filters are off, exit immediately
                        if (!isVisualActive && !isRankActive && !isRepActive && !hasChatFilter) {
                            wrapper.dataset.cerberusProcessed = "true";
                            return;
                        }

                        const { user, userFound, minPingVal, pingRangeText, netType } = resolveUserPingData(userKey, activeUsersMap, globalUsers, FCADE);
                        const userCountry = user ? user.country?.iso_code?.toUpperCase() : null;

                        if (isVisualActive || isRankActive || isRepActive) {
                            let statusState = 'offline'; if (user && user.away === false) statusState = 'online'; else if (user && user.away === true) statusState = 'away';

                            if (isRankActive && activeGameId) {
                                const numericRank = RankCache.getRank(activeGameId, userKey);
                                const existingBadge = author.querySelector('.cerb-rank-badge');
                                if (numericRank !== null) {
                                    const desiredText = getRankBadgeText(numericRank);
                                    if (!existingBadge) {
                                        author.appendChild(createRankBadge(numericRank));
                                    } else if (existingBadge.textContent !== desiredText) {
                                        existingBadge.textContent = desiredText;
                                    }
                                } else if (existingBadge) {
                                    existingBadge.remove();
                                }
                            }

                            const elements = {
                                status: (masterVisuals && cfg.enableStatus) ? createStatusElement(statusState) : null,
                                flag: (masterVisuals && cfg.enableFlag && user?.country) ? createFlagElement(user.country) : null,
                                rank: (masterVisuals && cfg.enableRank && userFound?.rankSrc) ? createRankElement(userFound.rankSrc, userFound.rankTitle) : null,
                                pingText: (masterVisuals && cfg.enablePingText && minPingVal !== null) ? createPingTextElement(minPingVal, netType, null, null, pingRangeText) : null
                            };

                            if (isRepActive && !isSystemUser(userKey)) { 
                                applyReputationStyleChat(author, msg, userKey, false); 
                                wrapper.dataset.currentUser = userKey;
                                if (!wrapper.querySelector('.cerb-chat-trigger')) {
                                    const chatTrigger = createChatTriggerElement(userKey);
                                    const avatarEl = wrapper.querySelector('.avatar, .avatarWrapper, .userAvatar');
                                    if (avatarEl && avatarEl.nextSibling) {
                                        avatarEl.parentNode.insertBefore(chatTrigger, avatarEl.nextSibling);
                                    } else if (elements.status) {
                                        author.parentElement.insertBefore(chatTrigger, elements.status);
                                    } else {
                                        author.parentElement.insertBefore(chatTrigger, author);
                                    }
                                }
                            }
                            
                            if (elements.status) author.parentElement.insertBefore(elements.status, author);
                            if (elements.flag) author.appendChild(elements.flag); 
                            if (elements.rank) author.appendChild(elements.rank); 
                            if (elements.pingText) author.appendChild(elements.pingText);

                            const { PLAYER_TAG_DEFS, createTagDotElement, syncGuardAvatarIndicator } = _deps();
                            const chatTags = typeof CerberusData.getUserTags === 'function' ? CerberusData.getUserTags(userKey) : [];
                            if (chatTags.length > 0 && typeof createTagDotElement === 'function') {
                                insertTagDotAfterName(author, createTagDotElement(chatTags, PLAYER_TAG_DEFS));
                            }
                            if (typeof syncGuardAvatarIndicator === 'function') {
                                syncGuardAvatarIndicator(wrapper.querySelector('.message.chat .avatarWrapper'), chatTags.includes('guard'), chatTags.includes('runahead'));
                            }
                        }
                        if (cfg.blurMode === 'individual') msg.classList.add('blur-individual');
                        
                        wrapper.dataset.cerberusUser = userKey; 
                        if (userCountry) wrapper.dataset.cerberusCountry = userCountry;
                        if (minPingVal !== null) wrapper.dataset.cerberusPing = String(minPingVal);
                    }
                }
            } else { wrapper.dataset.cerberusHidden = "false"; wrapper.style.display = ''; }
        }
        wrapper.dataset.cerberusProcessed = "true";
    } else {
        // [CERBERUS] Refresh dynamic badges & ping colors on re-scans (e.g. after RankCache sync or ping updates)
        const rankingsEnabled = ConfigManager.getSetting('rankings.masterEnabled') !== false;
        const masterVisuals = cfg.masterEnabled !== false;
        const author = wrapper.querySelector('.message.chat span.author');
        if (author) {
            const userKey = wrapper.dataset.cerberusUser || normalizeUsername(getCleanAuthorText(author));
            if (userKey && !isSystemUser(userKey)) {
                if (rankingsEnabled && cfg.showNumericRanks && activeGameId) {
                    const numericRank = RankCache.getRank(activeGameId, userKey);
                    const existingBadge = author.querySelector('.cerb-rank-badge');
                    if (numericRank !== null) {
                        const desiredText = getRankBadgeText(numericRank);
                        if (!existingBadge) {
                            author.appendChild(createRankBadge(numericRank));
                        } else if (existingBadge.textContent !== desiredText) {
                            existingBadge.textContent = desiredText;
                        }
                    } else if (existingBadge) {
                        existingBadge.remove();
                    }
                }

                const existingPingEl = author.querySelector('.cerberus-ping-text');
                if (masterVisuals && cfg.enablePingText) {
                    const { minPingVal, pingRangeText, netType } = resolveUserPingData(userKey, activeUsersMap, globalUsers, FCADE);
                    if (minPingVal !== null) {
                        if (existingPingEl) {
                            updatePingTextElement(existingPingEl, minPingVal, netType, null, null, pingRangeText);
                        } else {
                            author.appendChild(createPingTextElement(minPingVal, netType, null, null, pingRangeText));
                        }
                        wrapper.dataset.cerberusPing = String(minPingVal);
                    } else if (existingPingEl) {
                        existingPingEl.remove();
                        wrapper.removeAttribute('data-cerberus-ping');
                    }
                } else if (existingPingEl) {
                    existingPingEl.remove();
                }

                const { PLAYER_TAG_DEFS, createTagDotElement, updateTagDotElement, syncGuardAvatarIndicator } = _deps();
                const chatTags = typeof CerberusData.getUserTags === 'function' ? CerberusData.getUserTags(userKey) : [];
                const existingDot = author.querySelector('.cerb-user-tag-dot');
                if (chatTags.length > 0) {
                    if (existingDot && typeof updateTagDotElement === 'function') {
                        updateTagDotElement(existingDot, chatTags, PLAYER_TAG_DEFS);
                    } else if (!existingDot && typeof createTagDotElement === 'function') {
                        insertTagDotAfterName(author, createTagDotElement(chatTags, PLAYER_TAG_DEFS));
                    }
                } else if (existingDot) {
                    existingDot.remove();
                }
                if (typeof syncGuardAvatarIndicator === 'function') {
                    syncGuardAvatarIndicator(wrapper.querySelector('.message.chat .avatarWrapper'), chatTags.includes('guard'), chatTags.includes('runahead'));
                }
            }
        }
    }

    const countryFilterEnabled = filterCfg?.enabled === true; 
    const hideNeg = cfg?.hideNegativeMessages;
    const pingCfg = ConfigManager.getSetting('pingFilter');
    const pingFilterActive = pingCfg?.enabled === true && pingCfg?.hideHighPing === true;
    const maxPing = pingCfg?.maxPingMs || 150;

    if (wrapper.dataset.cerbHiddenEndgame === "true") {
        wrapper.style.display = 'none';
        return;
    }

    if (isImmuneSystem || (!countryFilterEnabled && !hideNeg && !pingFilterActive)) { 
        if (wrapper.dataset.cerberusHidden === "true") { wrapper.style.display = ''; wrapper.dataset.cerberusHidden = "false"; } 
        return; 
    }

    const msgNode = wrapper.querySelector('.message.chat');
    if (!msgNode || isSystemUser(wrapper.dataset.cerberusUser)) { 
        if (wrapper.dataset.cerberusHidden === "true") { wrapper.style.display = ''; wrapper.dataset.cerberusHidden = "false"; } 
        return; 
    }

    const userKey = wrapper.dataset.cerberusUser; 
    const userCountry = wrapper.dataset.cerberusCountry;
    const userPing = wrapper.dataset.cerberusPing ? parseInt(wrapper.dataset.cerberusPing) : null;

    let isBlockedByCountry = countryFilterEnabled && !CerberusData.isCountryAllowed(userCountry) && !CerberusData.isPositive(userKey);
    let isBlockedByPing = pingFilterActive && userPing !== null && userPing > maxPing && !CerberusData.isPositive(userKey);
    let isBlockedByRep = hideNeg && CerberusData.isNegative(userKey);

    let shouldHide = isBlockedByRep || isBlockedByCountry || isBlockedByPing;

    if (shouldHide && wrapper.dataset.cerberusHidden !== "true") { wrapper.style.display = 'none'; wrapper.dataset.cerberusHidden = "true"; }
    else if (!shouldHide && wrapper.dataset.cerberusHidden !== "false") { wrapper.style.display = ''; wrapper.dataset.cerberusHidden = "false"; }
}

const updateSidebarScope = (sidebarElement, FCADE, configFull) => {
    const { CerberusData, RankCache, normalizeUsername, isSystemUser, extractMinPing, extractPingRange, getActiveGameId, createRankBadge, createPositionDeltaElement, getRankBadgeText, applyReputationStyleList, applyReputationStyleMatch, addReputationControlsToElement, applyDevBadge, ConfigManager, COUNTRY_NAME_TO_CODE, RANK_IMG_MAP, estimatePlayerElo, getPlayerEloInfo, getLocalUserInfo, getRecommendation, resolvePingNetType, getPingVisualInfo, t } = _deps();

    if (!sidebarElement) return;
    delete sidebarElement.dataset.cerbEcoDirty;
    hookUsersListVm(sidebarElement);
    attachSidebarTooltip(sidebarElement, FCADE);

    const cw = sidebarElement.closest('.channelWrapper');
    if (cw && cw.style.display === 'none') return;

    const globalUsers = FCADE.globalUsers; if (!globalUsers) return;

    const cfg = configFull.chatUserInfo; 
    const countryFilterEnabled = configFull.countryFilter?.enabled === true;
    const pingCfg = configFull.pingFilter;
    const pingFilterActive = pingCfg?.enabled === true && pingCfg?.hideHighPing === true;
    const maxPing = pingCfg?.maxPingMs || 150;

    const activeGameId = getActiveGameId(FCADE, cw);
    const localUser = getLocalUserInfo ? getLocalUserInfo(FCADE, activeGameId, RankCache) : null;
    const localUsername = (localUser?.username || '').toLowerCase();
    const searchTerm = window.CerberusState.sidebarSearchTerm || '';

    const masterVisuals = cfg.masterEnabled !== false;
    const rankingsEnabled = ConfigManager.getSetting('rankings.masterEnabled') !== false;

    if (masterVisuals && cfg?.replacePingBarWithText) document.body?.classList?.add('cerb-hide-sidebar-ping'); else document.body?.classList?.remove('cerb-hide-sidebar-ping');

    sidebarElement.querySelectorAll('.usersIgnoredTitle').forEach(titleEl => titleEl.childNodes.forEach(node => { if (node.nodeType === Node.TEXT_NODE && node.nodeValue.includes('Ignored')) node.nodeValue = node.nodeValue.replace('Ignored', 'Blocked'); }));

    const eloEnabled = rankingsEnabled && ConfigManager.getSetting('rankings.enableElo') === true;

    const hasAnySidebarFeature = Boolean(
        searchTerm !== '' ||
        countryFilterEnabled ||
        pingFilterActive ||
        eloEnabled ||
        (rankingsEnabled && cfg?.showNumericRanks) ||
        cfg?.enableReputation ||
        (masterVisuals && cfg?.replacePingBarWithText)
    );

    if (!hasAnySidebarFeature) {
        if (sidebarElement.dataset.cerbSidebarCleaned !== "true") {
            sidebarElement.querySelectorAll('.cerberus-ping-text, .cerb-rank-badge, .cerb-pos-delta, .cerb-flag-trigger, .cerb-user-tag-dot, .cerb-guard-avatar-badge').forEach(el => el.remove());
            sidebarElement.querySelectorAll('.cerb-guard-avatar, .cerb-ra-avatar').forEach(el => { el.classList.remove('cerb-guard-avatar'); el.classList.remove('cerb-ra-avatar'); });
            sidebarElement.querySelectorAll('.userItem').forEach(item => {
                if (item.style.display === 'none') item.style.display = '';
                item.removeAttribute('data-cerberus-processed');
                item.removeAttribute('data-cerb-identity');
                item.removeAttribute('data-cerb-search-hidden');
                item.removeAttribute('data-country-blocked');
            });
            sidebarElement.querySelectorAll('.matchesList .matchItem').forEach(match => {
                if (match.style.display === 'none') match.style.display = '';
                match.removeAttribute('data-cerberus-processed');
                match.removeAttribute('data-cerb-identity');
                match.removeAttribute('data-country-blocked');
            });
            sidebarElement.dataset.cerbSidebarCleaned = "true";
        }
        if (cw && masterVisuals && cfg?.enablePingText) {
            const freshMap = buildActiveUsersMap(FCADE, cw, true);
            syncChatPingsFromUsers(cw, freshMap, globalUsers, FCADE, cfg);
        }
        return;
    }
    delete sidebarElement.dataset.cerbSidebarCleaned;

    let anyPingChanged = false;
    sidebarElement.querySelectorAll('.userItem').forEach(item => {
        try {
            const playerNameEl = item.querySelector('.playerName'); if (!playerNameEl) return;
            const userKey = normalizeUsername(playerNameEl.textContent); if (!userKey) return;

            applyDevBadge(playerNameEl, userKey);

            const { PLAYER_TAG_DEFS, createTagDotElement, updateTagDotElement, syncGuardAvatarIndicator } = _deps();
            const userTags = typeof CerberusData.getUserTags === 'function' ? CerberusData.getUserTags(userKey) : [];
            const existingSideDot = playerNameEl.querySelector('.cerb-user-tag-dot');
            if (userTags.length > 0) {
                if (existingSideDot && typeof updateTagDotElement === 'function') {
                    updateTagDotElement(existingSideDot, userTags, PLAYER_TAG_DEFS);
                } else if (!existingSideDot && typeof createTagDotElement === 'function') {
                    playerNameEl.appendChild(createTagDotElement(userTags, PLAYER_TAG_DEFS));
                }
            } else if (existingSideDot) {
                existingSideDot.remove();
            }
            if (typeof syncGuardAvatarIndicator === 'function') {
                syncGuardAvatarIndicator(item.querySelector('.avatarWrapper'), userTags.includes('guard'), userTags.includes('runahead'));
            }

            const itemIdentity = userKey + '-' + (activeGameId || 'global');

            if (item.dataset.cerbIdentity !== itemIdentity) {
                item.removeAttribute('data-cerberus-processed'); 
                item.removeAttribute('data-cerb-search-hidden'); 
                item.removeAttribute('data-country-blocked');
                delete item.dataset.cerbRepState;
                item.style.display = ''; 
                item.querySelectorAll('.cerberus-ping-text, .cerb-rank-badge, .cerb-pos-delta').forEach(el => el.remove()); 
                const rankEl = item.querySelector('.rankWrapper, .rank');
                if (rankEl && rankEl.hasAttribute('title')) rankEl.removeAttribute('title');
                const pingElReset = item.querySelector('.pingWrapper');
                if (pingElReset && pingElReset.hasAttribute('title')) pingElReset.removeAttribute('title');
                item.dataset.cerbIdentity = itemIdentity;
            }
            item.dataset.currentUser = userKey;
            let matchesSearch = searchTerm === '' || userKey.toLowerCase().includes(searchTerm);

            const rankImg = item.querySelector('.rankWrapper img, .rank img');
            const isUnrankedLive = rankImg && (rankImg.src || rankImg.getAttribute('src') || '').includes('rank0.png');

            const isSelf = Boolean(localUsername && userKey.toLowerCase() === localUsername);

            if (rankingsEnabled && cfg.showNumericRanks && activeGameId && !isUnrankedLive) {
                const numericRank = RankCache.getRank(activeGameId, userKey); let badge = item.querySelector('.cerb-rank-badge');
                if (numericRank !== null) {
                    const desiredText = getRankBadgeText(numericRank);
                    if (!badge) {
                        badge = createRankBadge(numericRank); const rankEl = item.querySelector('.rankWrapper, .rank');
                        if (rankEl && rankEl.parentNode) rankEl.parentNode.insertBefore(badge, rankEl);
                        else { const pingWrapper = item.querySelector('.pingWrapper'); if (pingWrapper && pingWrapper.parentNode) pingWrapper.parentNode.insertBefore(badge, pingWrapper); }
                    } else if (badge.textContent !== desiredText) {
                        badge.textContent = desiredText;
                    }

                    // [CERBERUS] Position history tracking and delta indicator for logged-in user
                    if (isSelf) {
                        CerberusData.recordUserPosition(activeGameId, userKey, numericRank, localUser?.rankLetter, localUser?.elo);
                        const delta = CerberusData.getUserPositionDelta(activeGameId, userKey);
                        let deltaEl = item.querySelector('.cerb-pos-delta');
                        if (delta && delta.status !== 'initial') {
                            if (!deltaEl) {
                                deltaEl = createPositionDeltaElement(delta, t);
                                if (deltaEl && badge && badge.parentNode) {
                                    badge.parentNode.insertBefore(deltaEl, badge.nextSibling);
                                }
                            } else if (deltaEl.textContent !== delta.text) {
                                deltaEl.className = `cerb-pos-delta cerb-pos-${delta.status}`;
                                deltaEl.textContent = delta.text;
                                deltaEl.title = delta.status === 'up'
                                    ? (t ? t('elo.posDeltaUp', { diff: delta.diff, prev: delta.previousPos, curr: delta.currentPos }) : `Subiu ${delta.diff} posições`)
                                    : (delta.status === 'down'
                                        ? (t ? t('elo.posDeltaDown', { diff: Math.abs(delta.diff), prev: delta.previousPos, curr: delta.currentPos }) : `Caiu ${Math.abs(delta.diff)} posições`)
                                        : (t ? t('elo.posDeltaSame', { curr: delta.currentPos }) : 'Mesma posição'));
                            }
                        } else if (deltaEl) {
                            deltaEl.remove();
                        }
                    } else {
                        const deltaEl = item.querySelector('.cerb-pos-delta');
                        if (deltaEl) deltaEl.remove();
                    }
                } else {
                    if (badge) badge.remove();
                    const deltaEl = item.querySelector('.cerb-pos-delta');
                    if (deltaEl) deltaEl.remove();
                }
            } else { 
                const badge = item.querySelector('.cerb-rank-badge'); if (badge) badge.remove(); 
                const deltaEl = item.querySelector('.cerb-pos-delta'); if (deltaEl) deltaEl.remove();
                const rankEl = item.querySelector('.rankWrapper, .rank');
                if (rankEl && rankEl.hasAttribute('title')) rankEl.removeAttribute('title');
            }

            if (cfg?.enableReputation) { 
                applyReputationStyleList(playerNameEl, item, userKey); 
                addReputationControlsToElement(item, 'list'); 
            } else {
                const oldTrig = item.querySelector('.cerb-flag-trigger');
                if (oldTrig) oldTrig.remove();
                delete item.dataset.cerbHoverAdded;
                if (item.dataset.cerbRepState && item.dataset.cerbRepState !== 'neutral') {
                    delete item.dataset.cerbRepState;
                    item.style.backgroundColor = '';
                    item.style.boxShadow = '';
                    item.style.opacity = '';
                    playerNameEl.style.color = '';
                    playerNameEl.style.textDecoration = '';
                }
            }

            let minPingVal = null;
            const pingWrapper = item.querySelector('.pingWrapper');
            if (pingWrapper) {
                const img = pingWrapper.querySelector('img.ping'); 
                const rawPingTitle = (img ? (img.title || img.getAttribute('title')) : null) || pingWrapper.title || '';
                const pingRange = extractPingRange(rawPingTitle);
                minPingVal = pingRange ? pingRange.min : extractMinPing(rawPingTitle);
                const pingRangeText = pingRange ? pingRange.text : (minPingVal !== null ? `${minPingVal}ms` : null);
                if (masterVisuals && cfg?.replacePingBarWithText && minPingVal !== null) {
                    const imgSrc = (img ? (img.src || img.getAttribute('src') || '') : '').toLowerCase();
                    const imgTitle = ((img ? img.title : '') || pingWrapper.title || '').toLowerCase();
                    const netType = resolvePingNetType({
                        pingSrc: imgSrc,
                        pingTitle: imgTitle,
                        userObj: item.__vue__?.user || globalUsers[userKey] || globalUsers[userKey.toLowerCase()],
                        isWifiClass: Boolean(img?.classList?.contains('wifi'))
                    });
                    const color = getPingVisualInfo(minPingVal, netType);

                    let txt = pingWrapper.querySelector('.cerberus-ping-text');
                    const newText = `${minPingVal}ms`;
                    if (!txt) { 
                        txt = document.createElement('span'); 
                        txt.className = 'cerberus-ping-text'; 
                        Object.assign(txt.style, { fontSize: '11px', fontWeight: '500', fontVariantNumeric: 'tabular-nums', marginLeft: 'auto', verticalAlign: 'middle', display: 'inline-flex', alignItems: 'center' }); 
                        pingWrapper.appendChild(txt); 
                    }

                    let netIcon = txt.querySelector('.cerb-net-icon');
                    if (!netIcon) {
                        netIcon = document.createElement('span');
                        txt.insertBefore(netIcon, txt.firstChild);
                    }
                    const netClass = `cerb-net-icon cerb-net-${netType}`;
                    if (netIcon.className !== netClass) netIcon.className = netClass;
                    if (netIcon.style.backgroundColor !== color) netIcon.style.backgroundColor = color;

                    let numSpan = txt.querySelector('.cerb-ping-num');
                    if (!numSpan) {
                        numSpan = document.createElement('span');
                        numSpan.className = 'cerb-ping-num';
                        txt.appendChild(numSpan);
                    }
                    if (numSpan.textContent !== newText) numSpan.textContent = newText;
                    if (txt.style.color !== color) txt.style.color = color;
                    const { t } = _deps();
                    const netLabel = (typeof t === 'function' ? t(`settings.connectionTypes.${netType}`) : null) || (netType === 'cable' ? 'Cable' : (netType === 'wifi' ? 'Wi-Fi' : 'VPN'));
                    const tooltipText = pingRangeText ? `${netLabel} (${pingRangeText})` : (minPingVal !== null ? `${netLabel} (${minPingVal}ms)` : netLabel);
                    if (txt.title !== tooltipText) txt.title = tooltipText;
                    if (pingWrapper.title !== tooltipText) pingWrapper.title = tooltipText;
                    const pingSig = `${minPingVal}|${netType}|${color}`;
                    if (item._cerbPingSig !== pingSig) {
                        item._cerbPingSig = pingSig;
                        anyPingChanged = true;
                    }
                } else if (item._cerbPingSig !== '') {
                    item._cerbPingSig = '';
                    anyPingChanged = true;
                }
            }
            if (!masterVisuals || !cfg?.replacePingBarWithText) {
                if (pingWrapper) { const txt = pingWrapper.querySelector('.cerberus-ping-text'); if (txt) txt.remove(); }
                if (item._cerbPingSig !== '') {
                    item._cerbPingSig = '';
                    anyPingChanged = true;
                }
            }

            let userCountry = globalUsers[userKey]?.country?.iso_code?.toUpperCase();
            if (!userCountry) { const flagEl = item.querySelector('.flagWrapper'); if (flagEl && flagEl.title) userCountry = COUNTRY_NAME_TO_CODE[flagEl.title]; }

            let isBlockedByCountry = countryFilterEnabled && !CerberusData.isCountryAllowed(userCountry) && !CerberusData.isPositive(userKey);
            let isBlockedByPing = pingFilterActive && minPingVal !== null && minPingVal > maxPing && !CerberusData.isPositive(userKey);
            let isBlocked = isBlockedByCountry || isBlockedByPing;

            // [CERBERUS] CPU Guard: Only updates display if target style differs from current
            const targetDisplay = (!matchesSearch || isBlocked) ? 'none' : '';
            if (item.style.display !== targetDisplay) item.style.display = targetDisplay;
            item.dataset.cerbSearchHidden = !matchesSearch ? "true" : "false"; 
            item.dataset.countryBlocked = isBlocked ? "true" : "false";
            item.dataset.cerberusProcessed = "true";
        } catch (e) { }
    });

    sidebarElement.querySelectorAll('.matchesList .matchItem').forEach(match => {
        try {
            let shouldHideMatch = countryFilterEnabled; let matchesSearch = false; 
            
            let identity = 'match-' + (activeGameId || 'global') + '-'; 
            
            const players = match.querySelectorAll('.playerInfo');
            players.forEach(playerInfo => {
                const playerNameEl = playerInfo.querySelector('.playerName'); if (!playerNameEl) return;
                const userKey = normalizeUsername(playerNameEl.textContent);
                
                if (playerInfo.dataset.currentUser !== userKey) {
                    playerInfo.dataset.currentUser = userKey;
                    delete playerNameEl.dataset.cerbRepState;
                }

                // Always apply reputation style & controls so recycled <offline> elements clear highlight & buttons
                if (cfg?.enableReputation) { 
                    applyReputationStyleMatch(playerNameEl, userKey); 
                    addReputationControlsToElement(playerInfo, 'match'); 
                }

                if (!userKey || isSystemUser(userKey)) return;

                applyDevBadge(playerNameEl, userKey);

                const { PLAYER_TAG_DEFS, createTagDotElement, updateTagDotElement } = _deps();
                const userTags = typeof CerberusData.getUserTags === 'function' ? CerberusData.getUserTags(userKey) : [];
                const existingSideDot = playerNameEl.querySelector('.cerb-user-tag-dot');
                if (userTags.length > 0) {
                    if (existingSideDot && typeof updateTagDotElement === 'function') {
                        updateTagDotElement(existingSideDot, userTags, PLAYER_TAG_DEFS);
                    } else if (!existingSideDot && typeof createTagDotElement === 'function') {
                        playerNameEl.appendChild(createTagDotElement(userTags, PLAYER_TAG_DEFS));
                    }
                } else if (existingSideDot) {
                    existingSideDot.remove();
                }
                identity += userKey + '-';
                if (searchTerm === '' || userKey.toLowerCase().includes(searchTerm)) matchesSearch = true;
                if (countryFilterEnabled && shouldHideMatch) {
                    let userCountry = globalUsers[userKey]?.country?.iso_code?.toUpperCase();
                    if (!userCountry) { const flagEl = playerInfo.querySelector('.playerFlag'); if (flagEl && flagEl.title) userCountry = COUNTRY_NAME_TO_CODE[flagEl.title]; }
                    if (CerberusData.isCountryAllowed(userCountry) || CerberusData.isPositive(userKey)) shouldHideMatch = false;
                }
            });

            if (match.dataset.cerbIdentity !== identity) { 
                match.removeAttribute('data-cerberus-processed'); 
                match.removeAttribute('data-country-blocked'); 
                match.style.display = ''; 
                match.dataset.cerbIdentity = identity; 
            }
            
            // [CERBERUS] CPU Guard: Only updates display if target style differs from current
            const shouldHide = (searchTerm !== '' && !matchesSearch) || (countryFilterEnabled && shouldHideMatch && players.length > 0);
            const targetDisplay = shouldHide ? 'none' : '';
            if (match.style.display !== targetDisplay) match.style.display = targetDisplay;
            match.dataset.countryBlocked = shouldHide ? "true" : "false";
            match.dataset.cerberusProcessed = "true";
        } catch (e) { }
    });

    if (cw && anyPingChanged) {
        const freshMap = buildActiveUsersMap(FCADE, cw, true);
        syncChatPingsFromUsers(cw, freshMap, globalUsers, FCADE, cfg);
    }
};

function reprocessUserMessages(userKey, hideNegative) {
    const { normalizeUsername, getActiveChannelWrapper, applyReputationStyleChat, applyReputationStyleList, applyReputationStyleMatch, ConfigManager } = _deps();

    const cw = getActiveChannelWrapper();
    const scope = cw || document;
    scope.querySelectorAll('.messageWrapper').forEach(wrapper => {
        if (wrapper.dataset.cerberusUser === userKey) {
            const msg = wrapper.querySelector('.message.chat'); if (msg) { const author = msg.querySelector('span.author'); if (author) applyReputationStyleChat(author, msg, userKey, hideNegative); }
            wrapper.style.display = ''; wrapper.removeAttribute('data-cerberus-hidden'); wrapper.removeAttribute('data-cerberus-processed');
            wrapper.removeAttribute('data-cerb-identity'); 
        }
    });
    scope.querySelectorAll('.userItem').forEach(item => {
        const name = item.querySelector('.playerName');
        if (name && normalizeUsername(name.textContent) === userKey) { applyReputationStyleList(name, item, userKey); item.style.display = ''; item.removeAttribute('data-country-blocked'); item.removeAttribute('data-cerberus-processed'); item.removeAttribute('data-cerb-identity'); }
    });
    scope.querySelectorAll('.matchesList .matchItem').forEach(match => {
        let hasUser = false;
        match.querySelectorAll('.playerName').forEach(name => { if (normalizeUsername(name.textContent) === userKey) { applyReputationStyleMatch(name, userKey); hasUser = true; } });
        if (hasUser) { match.style.display = ''; match.removeAttribute('data-country-blocked'); match.removeAttribute('data-cerberus-processed'); match.removeAttribute('data-cerb-identity'); }
    });
    document.querySelectorAll('.usersListToolbar').forEach(toolbar => {
        const vm = hookUsersListVm(toolbar);
        if (vm && typeof vm.rebuildUsersLists === 'function') {
            vm.rebuildUsersLists();
        }
    });
    if (ConfigManager.getRuntimeConfig() && window.CerberusFCADE && cw) {
        fullChatScanScoped(cw, window.CerberusFCADE, ConfigManager.getRuntimeConfig());
        const sidebarEl = cw.querySelector('.usersListWrapper');
        if (sidebarEl) {
            updateSidebarScope(sidebarEl, window.CerberusFCADE, ConfigManager.getRuntimeConfig());
            requestAnimationFrame(() => {
                const freshCfg = ConfigManager.getRuntimeConfig();
                if (freshCfg && window.CerberusFCADE) {
                    updateSidebarScope(sidebarEl, window.CerberusFCADE, freshCfg);
                }
            });
        }
    }
}

function setupChatMessageInterceptor(FCADE) {
    if (!FCADE) return;

    const hookCallbacks = (target) => {
        if (!target || target._cerbChatHooked) return;
        target._cerbChatHooked = true;
        const originalOnChatMessage = target.onChatMessage;

        target.onChatMessage = function(channelname, username, chat) {
            try {
                const { ConfigManager, CerberusData, normalizeUsername, playPopSound, getLocalUsername } = _deps();
                const config = ConfigManager.getRuntimeConfig();
                const queueCfg = config?.liveQueue;

                if (queueCfg?.enabled && queueCfg.keyword && window.CerberusState.liveMasterOn && chat) {
                    const userKey = normalizeUsername(username);
                    const streamerNick = (getLocalUsername(FCADE || window.CerberusFCADE) || queueCfg.streamerNick || '').toLowerCase();
                    const msgText = chat.trim().toLowerCase();

                    if (msgText === queueCfg.keyword.toLowerCase() && (!streamerNick || userKey.toLowerCase() !== streamerNick)) {
                        if (CerberusData.addQueue(userKey)) {
                            playPopSound();
                            if (!window.CerberusState.replyQueue) window.CerberusState.replyQueue = [];
                            window.CerberusState.replyQueue.push({ name: userKey, channelId: channelname || FCADE.activeChannelId });
                        }
                    }
                }
            } catch (e) {
                console.error('[Cerberus] Error in chat message interceptor:', e);
            }

            if (originalOnChatMessage) {
                originalOnChatMessage.apply(this, arguments);
            }
        };

        if (typeof target.onUserAwayStateChanges === 'function' && !target.onUserAwayStateChanges._cerbPatched) {
            const origAway = target.onUserAwayStateChanges;
            target.onUserAwayStateChanges = function(username, isAway, channelname) {
                if (!FCADE?.globalUsers || !username) return;
                const validKey = FCADE.globalUsers[username] ? username : (FCADE.globalUsers[username.toLowerCase()] ? username.toLowerCase() : null);
                if (!validKey) return;
                return origAway.call(this, validKey, isAway, channelname);
            };
            target.onUserAwayStateChanges._cerbPatched = true;
        }
    };

    if (FCADE.connectionCallbacks) hookCallbacks(FCADE.connectionCallbacks);
    if (FCADE.genericCallbacks) hookCallbacks(FCADE.genericCallbacks);

    const descConn = Object.getOwnPropertyDescriptor(FCADE, 'connectionCallbacks');
    const prevSetConn = descConn?.set;
    let currentConn = FCADE.connectionCallbacks;
    try {
        Object.defineProperty(FCADE, 'connectionCallbacks', {
            get() { return currentConn; },
            set(val) {
                currentConn = val;
                if (typeof prevSetConn === 'function') {
                    try { prevSetConn.call(FCADE, val); } catch (_) {}
                }
                hookCallbacks(val);
            },
            configurable: true,
            enumerable: true
        });
    } catch (e) {}

    const descGeneric = Object.getOwnPropertyDescriptor(FCADE, 'genericCallbacks');
    const prevSetGeneric = descGeneric?.set;
    let currentGeneric = FCADE.genericCallbacks;
    try {
        Object.defineProperty(FCADE, 'genericCallbacks', {
            get() { return currentGeneric; },
            set(val) {
                currentGeneric = val;
                if (typeof prevSetGeneric === 'function') {
                    try { prevSetGeneric.call(FCADE, val); } catch (_) {}
                }
                hookCallbacks(val);
            },
            configurable: true,
            enumerable: true
        });
    } catch (e) {}

    if (typeof FCADE.onNewNotification === 'function' && !FCADE.onNewNotification._cerbMentionPatched) {
        const origOnNewNotification = FCADE.onNewNotification;
        const wrappedOnNewNotification = function(notification) {
            try {
                if (notification && notification.type === 'mention') {
                    const { CerberusData, normalizeUsername } = _deps();
                    const rawUser = typeof notification.user === 'string'
                        ? notification.user
                        : (notification.user?.id || notification.user?.name);
                    if (rawUser) {
                        const userKey = normalizeUsername(rawUser);
                        if (userKey && CerberusData.isNegative(userKey)) return;
                    }
                }
            } catch (e) {}
            return origOnNewNotification.apply(this, arguments);
        };
        wrappedOnNewNotification._cerbMentionPatched = true;
        FCADE.onNewNotification = wrappedOnNewNotification;

        const patchChildListener = (vm) => {
            if (!vm) return;
            if (Array.isArray(vm._events?.['new-notification'])) {
                for (let i = 0; i < vm._events['new-notification'].length; i++) {
                    if (vm._events['new-notification'][i] === origOnNewNotification) {
                        vm._events['new-notification'][i] = wrappedOnNewNotification;
                    }
                }
            }
            if (vm.$listeners && vm.$listeners['new-notification'] === origOnNewNotification) {
                vm.$listeners['new-notification'] = wrappedOnNewNotification;
            }
            if (vm.$vnode?.componentOptions?.listeners && vm.$vnode.componentOptions.listeners['new-notification'] === origOnNewNotification) {
                vm.$vnode.componentOptions.listeners['new-notification'] = wrappedOnNewNotification;
            }
        };

        try {
            if (Array.isArray(FCADE.$children)) {
                FCADE.$children.forEach(patchChildListener);
            }
            if (Array.isArray(FCADE.channels) && typeof FCADE.getChannelComponentById === 'function') {
                FCADE.channels.forEach(ch => {
                    if (ch?.id) patchChildListener(FCADE.getChannelComponentById(ch.id));
                });
            }
        } catch (_) {}
    }
}

module.exports = { updateFilterShield, unfilterAllMessages, unfilterAllUsers, invalidateCountryFilterCache, attachMultiObservers, processCollectedWrappers, fullChatScanScoped, checkAndProcessWrapper, updateSidebarScope, reprocessUserMessages, setupChatMessageInterceptor, hookUsersListVm, flushAllUsersListRebuilds, flushEcoSuspendedViews };