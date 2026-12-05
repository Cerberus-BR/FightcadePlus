// cerberus/utils.js

const { Locales } = require('./locales.js');

function resolveLanguage(langPref) {
    const raw = String(langPref || 'auto').toLowerCase().trim();
    if (raw === 'pt' || raw === 'es' || raw === 'en') return raw;

    let detected = '';
    try {
        if (typeof navigator !== 'undefined') {
            detected = (Array.isArray(navigator.languages) && navigator.languages[0]) || navigator.language || '';
        }
    } catch (_) {}
    if (!detected) {
        try {
            detected = Intl.DateTimeFormat().resolvedOptions().locale || '';
        } catch (_) {}
    }
    const base = String(detected).toLowerCase().split(/[-_]/)[0];
    if (base === 'pt') return 'pt';
    if (base === 'es') return 'es';
    return 'en';
}

function getResolvedLanguage() {
    const { ConfigManager } = require('./config.js');
    return resolveLanguage(ConfigManager?.getSetting?.('language') || 'auto');
}

function t(keyPath, params) {
    const lang = getResolvedLanguage();
    const keys = keyPath.split('.');
    
    let result = Locales[lang];
    for (let k of keys) { 
        if (result === undefined) break; 
        result = result[k]; 
    }
    if (result === undefined && lang !== 'en' && Locales.en) {
        result = Locales.en;
        for (let k of keys) {
            if (result === undefined) break;
            result = result[k];
        }
    }
    let str = result !== undefined ? result : keyPath;
    if (params && typeof str === 'string') {
        for (const [pKey, pVal] of Object.entries(params)) {
            str = str.replace(new RegExp(`\\{${pKey}\\}`, 'g'), String(pVal));
        }
    }
    return str;
}

function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function isSafeHttpsUrl(url) {
    return typeof url === 'string' && /^https:\/\//i.test(url.trim());
}

function normalizeUsername(username) { 
    return !username ? '' : username.replace(/\s+/g, ' ').trim(); 
}

function isSystemUser(username) { 
    return !username || username.trim().toLowerCase() === '<offline>'; 
}

function getLocalUsername(FCADE) {
    let username = '';
    const inst = FCADE || (typeof window !== 'undefined' ? (window.CerberusFCADE || window.FCADE) : null);
    if (inst) {
        username = inst.global?.localUser?.name ||
                   inst._data?.global?.localUser?.name ||
                   inst.$data?.global?.localUser?.name ||
                   inst.localUser?.name ||
                   inst.user?.username ||
                   inst.user?.name ||
                   inst.username ||
                   inst.my_user?.username ||
                   inst.profile?.username || '';
    }
    if (!username && typeof document !== 'undefined') {
        const profileLink = document.querySelector('.channelInfo a[href*="/id/"]');
        if (profileLink) {
            const m = (profileLink.href || profileLink.getAttribute('href') || '').match(/\/id\/([^?#]+)/);
            if (m && m[1]) username = decodeURIComponent(m[1]).replace(/\/+$/, '').trim();
        }
        if (!username) {
            const userEl = document.querySelector('.userIdWrapper .userName, .settingsWrapper .userName, .settingsSection .userName, .mainToolbar .userName');
            if (userEl) username = userEl.textContent?.trim() || '';
        }
    }
    if (!username && typeof localStorage !== 'undefined') {
        try {
            const raw = localStorage.getItem('user') || localStorage.getItem('userData') || localStorage.getItem('profile') || localStorage.getItem('auth');
            if (raw) {
                const parsed = JSON.parse(raw);
                username = parsed?.username || parsed?.name || parsed?.user?.username || parsed?.user?.name || '';
            }
        } catch (e) { }
    }
    return username ? username.trim() : '';
}

function extractPingRange(title) {
    if (!title) return null;
    const match = String(title).match(/(\d+)\s*~\s*(\d+)/); 
    if (match) {
        return {
            min: parseInt(match[1], 10),
            max: parseInt(match[2], 10),
            text: `${match[1]}~${match[2]}ms`
        };
    }
    const single = String(title).match(/(\d+)/); 
    if (single) {
        const val = parseInt(single[1], 10);
        return {
            min: val,
            max: val,
            text: `${val}ms`
        };
    }
    return null;
}

function extractMinPing(title) {
    const range = extractPingRange(title);
    return range ? range.min : null;
}

function getMinPing(userFound) { 
    return extractMinPing(userFound?.pingTitle); 
}

let _popAudioCtx = null;
function playPopSound() {
    try {
        const AC = window.AudioContext || window.webkitAudioContext; 
        if (!AC) return;
        if (!_popAudioCtx) _popAudioCtx = new AC();
        const ctx = _popAudioCtx; 
        if (ctx.state === 'suspended') ctx.resume();
        const osc = ctx.createOscillator(); 
        const gain = ctx.createGain();
        osc.type = 'sine'; osc.frequency.setValueAtTime(880, ctx.currentTime); osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.1);
        gain.gain.setValueAtTime(0.3, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.1);
        osc.connect(gain); gain.connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + 0.1);
    } catch (e) { }
}

function playCustomSound(soundName, volume = 0.8) {
    try {
        if (!soundName || soundName === 'silent') return;
        if (typeof window === 'undefined') return;
        if (!window.cerberusAudioCache) window.cerberusAudioCache = new Map();

        const playBase64 = (dataUri) => {
            const audio = new window.Audio(dataUri);
            audio.volume = volume;
            audio.play().catch(() => {});
        };

        if (window.cerberusAudioCache.has(soundName)) {
            playBase64(window.cerberusAudioCache.get(soundName));
        } else {
            const fs = require('fs');
            const path = require('path');
            const audioPath = path.join(__dirname, `${soundName}.wav`);
            fs.readFile(audioPath, (err, data) => {
                if (!err && data) {
                    const base64Str = `data:audio/wav;base64,${data.toString('base64')}`;
                    window.cerberusAudioCache.set(soundName, base64Str);
                    playBase64(base64Str);
                }
            });
        }
    } catch (e) {
        console.warn('[Cerberus] Error playing custom sound:', e);
    }
}

function executeChatCommand(command) {
    const cw = getActiveChannelWrapper(); 
    const inputEl = cw ? cw.querySelector('.chatInput input.input') : null;
    if (!inputEl) return;
    const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
    nativeSetter.call(inputEl, command);
    inputEl.dispatchEvent(new Event('input', { bubbles: true }));
    inputEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
}

function getChannelWrapperById(channelId) {
    if (!channelId) return getActiveChannelWrapper();
    const fcade = typeof window !== 'undefined' ? window.CerberusFCADE : null;
    try {
        const comp = fcade?.getChannelComponentById?.(channelId);
        if (comp?.$el) return comp.$el;
    } catch (_) {}

    const cleanId = String(channelId).toLowerCase().replace(/^[#]/, '').replace(/-[0-9]+$/, '').trim();
    const all = document.querySelectorAll('.channelWrapper');
    for (const cw of all) {
        if (!cw.querySelector('.chatContent, .channelInfo')) continue;
        const romNameEl = cw.querySelector('.channelInfo .name[title="Rom name"]');
        if (romNameEl?.textContent?.trim().toLowerCase() === cleanId) return cw;
        const vmData = cw.__vue__?.data || cw.__vue__?.channel;
        if (vmData?.id?.toLowerCase() === cleanId || vmData?.gameid?.toLowerCase() === cleanId) return cw;
    }
    return null;
}

async function executeChatMacro(lines, targetChannel) {
    const cw = targetChannel ? getChannelWrapperById(targetChannel) : getActiveChannelWrapper(); 
    const inputEl = cw ? cw.querySelector('.chatInput input.input') : null;
    if (!inputEl || !lines || lines.length === 0) return;

    // [CERBERUS] Safety: Limit bot messages to a maximum of 3 paragraphs / lines
    const limitedLines = lines.slice(0, 3);

    const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
    const currentVal = inputEl.value;
    for (const line of limitedLines) {
        if (line === undefined || line === null) continue;
        nativeSetter.call(inputEl, line); 
        inputEl.dispatchEvent(new Event('input', { bubbles: true })); 
        inputEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, bubbles: true }));
        await new Promise(r => setTimeout(r, 250));
    }
    await new Promise(r => setTimeout(r, 50));
    nativeSetter.call(inputEl, currentVal); 
    inputEl.dispatchEvent(new Event('input', { bubbles: true }));
}

function getActiveChannelWrapper() {
    const fcade = typeof window !== 'undefined' ? window.CerberusFCADE : null;
    try {
        if (fcade?.activeChannelId && typeof fcade.getChannelComponentById === 'function') {
            const compEl = fcade.getChannelComponentById(fcade.activeChannelId)?.$el;
            if (compEl && compEl.style?.display !== 'none' && compEl.offsetParent !== null) {
                return compEl;
            }
        }
    } catch (_) {}

    const all = document.querySelectorAll('.channelWrapper');
    let firstRealRoom = null;
    for (const cw of all) {
        if (!cw.querySelector('.chatContent, .channelInfo')) continue;
        if (!firstRealRoom) firstRealRoom = cw;
        if (cw.style.display !== 'none' && cw.offsetParent !== null) {
            return cw;
        }
    }
    return firstRealRoom || null;
}

function isRankedChannel(cw) {
    const scope = cw || getActiveChannelWrapper() || document;
    return !!scope.querySelector('.channelInfo .rankedWrapper');
}

function getActiveGameId(FCADE, cw) {
    try {
        if (!isRankedChannel(cw)) return null;
        const scope = cw || getActiveChannelWrapper() || document;
        const romNameEl = scope.querySelector('.channelInfo .name[title="Rom name"]');
        if (romNameEl?.textContent?.trim()) return romNameEl.textContent.trim();
        const gameLink = scope.querySelector('.channelInfo a.link[href*="/game/"]');
        if (gameLink) { const match = gameLink.href.match(/\/game\/([^/]+)\//); if (match?.[1]) return match[1]; }
        if (FCADE && FCADE.activeChannelId) {
            const chan = FCADE.channels?.find(c => c.id === FCADE.activeChannelId);
            if (chan && chan.gameid) return chan.gameid;
            if (FCADE.activeChannelId.includes('-')) return FCADE.activeChannelId.split('-')[0];
            return FCADE.activeChannelId;
        }
        return null;
    } catch (e) { return null; }
}

function isNewerVersion(latest, current) {
    if (!latest || !current) return false;
    const l = latest.replace('v', '').split('.').map(Number); 
    const c = current.replace('v', '').split('.').map(Number);
    for (let i = 0; i < Math.max(l.length, c.length); i++) {
        const lVal = l[i] || 0; const cVal = c[i] || 0;
        if (lVal > cVal) return true; if (lVal < cVal) return false;
    } 
    return false;
}

async function checkForUpdates(force = false) {
    const { CerberusData } = require('./state.js');
    const now = Date.now();
    if (force || !CerberusData.lastUpdateCheck || (now - CerberusData.lastUpdateCheck > 86400000)) {
        try {
            const response = await fetch('https://cerberus-br.github.io/FightcadePlus/version.json');
            if (response.ok) {
                const data = await response.json();
                if (data && (data.latestVersion || Array.isArray(data.notices))) { 
                    if (typeof data.latestVersion === 'string' && /^v?\d+\.\d+\.\d+$/.test(data.latestVersion.trim())) {
                        CerberusData.latestVersion = data.latestVersion.trim();
                    }
                    CerberusData.downloadUrl = isSafeHttpsUrl(data.downloadUrl) ? data.downloadUrl.trim() : null;
                    CerberusData.remoteNotices = Array.isArray(data.notices) ? data.notices : [];
                    CerberusData.lastUpdateCheck = now; 
                    CerberusData.save(); 
                    return true;
                }
            }
        } catch (e) { }
        return false;
    }
    return true; // Already verified recently, treated as success
}

function resolveNoticeLocale(notice, currentLang = 'pt') {
    if (!notice) return null;
    const lang = String(currentLang || 'pt').toLowerCase();

    // If notice is restricted to a single specific language
    if (notice.lang && String(notice.lang).toLowerCase() !== lang) {
        return null;
    }

    let text = '';
    if (typeof notice.text === 'object' && notice.text !== null) {
        text = notice.text[lang] || notice.text['en'] || notice.text['pt'] || Object.values(notice.text)[0] || '';
    } else if (typeof notice.text === 'string') {
        text = notice.text;
    }

    if (!text) return null;

    let linkLabel = '';
    if (typeof notice.linkLabel === 'object' && notice.linkLabel !== null) {
        linkLabel = notice.linkLabel[lang] || notice.linkLabel['en'] || notice.linkLabel['pt'] || Object.values(notice.linkLabel)[0] || '';
    } else if (typeof notice.linkLabel === 'string') {
        linkLabel = notice.linkLabel;
    }

    return {
        id: notice.id || '',
        text,
        link: isSafeHttpsUrl(notice.link) ? notice.link.trim() : null,
        linkLabel: linkLabel || (lang === 'pt' ? 'Mais detalhes' : (lang === 'es' ? 'Más detalles' : 'More details')),
        style: notice.style || 'info'
    };
}

const connectToChannelWhenAvailable = (FCADE, autoJoinConfig) => {
    let attempts = 0;
    const checkInterval = setInterval(() => {
        attempts++; 
        if (attempts > 120) { clearInterval(checkInterval); return; }

        const channelEls = document.querySelectorAll('.channelsList .channelItem');
        if (FCADE && !FCADE.initializingApp) {
            try {
                const targetTitle = (autoJoinConfig?.channelId || '').trim();
                
                if (targetTitle) {
                    const searchLower = targetTitle.toLowerCase();

                    // 1. Try to find matching DOM .channelItem element by title, data-channel-id, or text
                    if (channelEls.length > 0) {
                        const targetEl = Array.from(channelEls).find(el => {
                            if (!el) return false;
                            const titleAttr = (el.getAttribute('title') || el.title || '').trim().toLowerCase();
                            const dataId = (el.dataset?.channelId || el.getAttribute('data-channel-id') || el.id || '').trim().toLowerCase();
                            const textContent = (el.textContent || '').trim().toLowerCase();

                            return titleAttr === searchLower ||
                                   dataId === searchLower ||
                                   (titleAttr && (titleAttr.includes(searchLower) || searchLower.includes(titleAttr))) ||
                                   (dataId && (dataId.includes(searchLower) || searchLower.includes(dataId))) ||
                                   (textContent && textContent === searchLower);
                        });

                        if (targetEl) {
                            clearInterval(checkInterval);
                            targetEl.click();
                            return;
                        }
                    }

                    // 2. Fallback: match channel object in FCADE.channels Vue store
                    if (Array.isArray(FCADE.channels) && FCADE.channels.length > 0) {
                        const targetCh = FCADE.channels.find(ch => {
                            if (!ch) return false;
                            const idStr = (ch.id || '').trim().toLowerCase();
                            const gameIdStr = (ch.gameid || ch.gameId || '').trim().toLowerCase();
                            const nameStr = (ch.name || ch.title || ch.description || '').trim().toLowerCase();

                            return idStr === searchLower ||
                                   gameIdStr === searchLower ||
                                   nameStr === searchLower ||
                                   (nameStr && (nameStr.includes(searchLower) || searchLower.includes(nameStr))) ||
                                   (idStr && (searchLower.includes(idStr) || idStr.includes(searchLower)));
                        });

                        if (targetCh && targetCh.id) {
                            clearInterval(checkInterval);
                            const domEl = Array.from(channelEls).find(el => {
                                const t = (el.getAttribute('title') || el.title || '').toLowerCase();
                                const d = (el.dataset?.channelId || el.id || '').toLowerCase();
                                return t.includes(targetCh.id.toLowerCase()) || d === targetCh.id.toLowerCase();
                            });
                            if (domEl) domEl.click();
                            else FCADE.selectChannel(targetCh.id);
                            return;
                        }
                    }

                    // Target specified but not found yet -> Keep polling until attempt 30 (15 seconds)
                    if (attempts < 30) {
                        return;
                    }
                }

                // Fallback: If no target specified or timeout reached (attempt >= 30)
                if (channelEls.length > 0) {
                    clearInterval(checkInterval);
                    const firstGameEl = Array.from(channelEls).find(el => {
                        const t = (el.getAttribute('title') || el.title || '').toLowerCase();
                        return t && !t.includes('lobby');
                    });
                    if (firstGameEl) {
                        firstGameEl.click();
                    } else if (Array.isArray(FCADE.channels)) {
                        const gameChannels = FCADE.channels.filter(ch => ch && ('gameid' in ch || 'gameId' in ch));
                        if (gameChannels.length > 0 && gameChannels[0] && gameChannels[0].id) {
                            FCADE.selectChannel(gameChannels[0].id);
                        }
                    }
                }
            } catch (err) {
                console.warn('[Cerberus] AutoJoin safe catch:', err);
            }
        }
    }, 500);
};

// [CERBERUS] BOM Audio Hijacking (Predictive Muting and Delegation via Suspended Promise)
window.cerberusActiveAudios = new Set();
window.cerberusAudioCache = new Map(); // [CERBERUS] RAM Cache for I/O optimization

function setupAudioSilencer() {
    if (window.cerbAudioHooked) return;
    window.cerbAudioHooked = true;
    
    const originalPlay = window.HTMLAudioElement.prototype.play;
    window.HTMLAudioElement.prototype.play = function() {
        const audioObj = this;
        const src = (audioObj.src || '').toLowerCase();

        // 1. Agnostic Shield: If not a challenge (e.g. DMs and Mentions), play immediately and exit.
        if (!src.includes('-challenge')) {
            return originalPlay.apply(audioObj, arguments);
        }
        
        // 2. Native challenge. Hold audio hostage before it reaches the sound card.
        window.cerberusActiveAudios.add(audioObj);
        
        // 3. Evaluation Window (400ms)
        setTimeout(() => {
            // Did chat.js validate this challenge? (If DOM rejected, it cleared this Set)
            if (window.cerberusActiveAudios.has(audioObj)) {
                window.cerberusActiveAudios.delete(audioObj);
                
                const { ConfigManager } = require('./config.js');
                const soundPref = ConfigManager.getSetting('chatUserInfo.challengeSound') || 'native';

                if (soundPref === 'native') {
                    // Legitimate challenge with native sound. Trigger the real function now.
                    try {
                        const playPromise = originalPlay.apply(audioObj);
                        if (playPromise !== undefined) playPromise.catch(() => {});
                    } catch(e) {}
                } else if (soundPref !== 'silent') {
                    // Legitimate challenge with custom sound via RAM injection (Base64).
                    playCustomSound(soundPref, 0.8);
                }
            }
        }, 400);
        
        // Return a fake promise instantly so we don't break Vue.js reactivity
        return Promise.resolve();
    };
}

function silenceRecentAudios() {
    // Clean approach: Since the audio was held hostage, simply clear the list.
    // setTimeout won't find the object and won't send anything to the sound card.
    window.cerberusActiveAudios.clear();
}

function blockAnalyticsAndTagManager() {
    if (window.cerbAnalyticsBlocked) return;
    window.cerbAnalyticsBlocked = true;

    // 1. Stub tracking globals
    window.ga = function() { };
    window.gtag = function() { };
    window.dataLayer = window.dataLayer || [];
    window.google_tag_manager = {};

    const isAnalyticsUrl = (url) => {
        if (!url || typeof url !== 'string') return false;
        const lower = url.toLowerCase();
        return lower.includes('google-analytics.com') ||
               lower.includes('googletagmanager.com') ||
               lower.includes('stats.g.doubleclick.net') ||
               lower.includes('google.com/analytics');
    };

    // 2. Intercept Fetch API
    if (window.fetch) {
        const origFetch = window.fetch;
        window.fetch = function(input, init) {
            const url = typeof input === 'string' ? input : (input && input.url ? input.url : '');
            if (isAnalyticsUrl(url)) {
                return Promise.resolve(new Response('', { status: 200, statusText: 'Blocked by Fightcade Plus' }));
            }
            return origFetch.apply(this, arguments);
        };
    }

    // 3. Intercept XMLHttpRequest
    if (window.XMLHttpRequest) {
        const origOpen = window.XMLHttpRequest.prototype.open;
        window.XMLHttpRequest.prototype.open = function(method, url) {
            if (isAnalyticsUrl(url)) {
                this.__blockedByCerberus = true;
            }
            return origOpen.apply(this, arguments);
        };

        const origSend = window.XMLHttpRequest.prototype.send;
        window.XMLHttpRequest.prototype.send = function() {
            if (this.__blockedByCerberus) {
                return;
            }
            return origSend.apply(this, arguments);
        };
    }

    // 4. Block dynamic script tag injections
    const origAppendChild = Element.prototype.appendChild;
    Element.prototype.appendChild = function(child) {
        if (child && child.tagName === 'SCRIPT' && child.src && isAnalyticsUrl(child.src)) {
            console.log('[Cerberus] Blocked Google Analytics / Tag Manager script:', child.src);
            return child;
        }
        return origAppendChild.apply(this, arguments);
    };

    const origInsertBefore = Element.prototype.insertBefore;
    Element.prototype.insertBefore = function(newNode, referenceNode) {
        if (newNode && newNode.tagName === 'SCRIPT' && newNode.src && isAnalyticsUrl(newNode.src)) {
            console.log('[Cerberus] Blocked Google Analytics / Tag Manager script:', newNode.src);
            return newNode;
        }
        return origInsertBefore.apply(this, arguments);
    };
}

function formatAllowedFts(ftCfg) {
    let list = [];
    if (ftCfg?.allowFt2 !== false) list.push('`ꜰᴛ2`');
    if (ftCfg?.allowFt3 !== false) list.push('`ꜰᴛ3`');
    if (ftCfg?.allowFt5 !== false) list.push('`ꜰᴛ5`');
    if (ftCfg?.allowFt10 !== false) list.push('`ꜰᴛ10`');
    if (ftCfg?.allowFt20 !== false) list.push('`ꜰᴛ20`');
    if (ftCfg?.allowCasual !== false) list.push('`ᴄᴀꜱᴜᴀʟ`');
    if (list.length === 0) {
        list = ['`ꜰᴛ2`', '`ꜰᴛ3`', '`ꜰᴛ5`', '`ꜰᴛ10`', '`ꜰᴛ20`', '`ᴄᴀꜱᴜᴀʟ`'];
    }
    return list.join(', ');
}

module.exports = {
    t, resolveLanguage, getResolvedLanguage, escapeHtml, isSafeHttpsUrl, normalizeUsername, isSystemUser, getLocalUsername, extractMinPing, getMinPing, extractPingRange,
    playPopSound, playCustomSound, executeChatCommand, executeChatMacro, getActiveChannelWrapper, getChannelWrapperById,
    isRankedChannel, getActiveGameId, isNewerVersion, checkForUpdates,
    resolveNoticeLocale, connectToChannelWhenAvailable, setupAudioSilencer,
    silenceRecentAudios, blockAnalyticsAndTagManager, formatAllowedFts
};