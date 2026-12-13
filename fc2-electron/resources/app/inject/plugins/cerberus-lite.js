/**
 * ============================================================================
 * CERBERUS LITE
 * ============================================================================
 * Ultra-lightweight standalone enhancement plugin for Fightcade 2.
 * Zero external module dependencies. No configuration menus.
 * 
 * To modify settings, edit the CONFIG object below directly in this file.
 * ============================================================================
 */

const fs = require('fs');
const path = require('path');

// ============================================================================
// CONFIGURATION (Configurable directly in this file)
// ============================================================================
const CONFIG = {
    unlockThemes: true,         // Unlock Patreon color themes in options
    ecoMode: true,              // Throttle animations and GPU/CPU when window is blurred
    blockAnalytics: true,       // Block Google Analytics & Tag Manager scripts/requests
    showStatus: true,           // Show online/away/offline status indicator in chat
    showFlags: true,            // Show country flag next to user names in chat
    showRankLetter: true,       // Show rank letter badge in chat
    showPingText: true,         // Show connection type & ping (ms) as text in chat
    replaceSidebarPing: true,   // Replace graphical ping bars with text in user list
    challengePingAlert: true,   // Show compact warning badge on received challenges with Wi-Fi / VPN / high ping
    warnPingMs: 90,            // Ping threshold (ms) for challenge alert
    showChatButtons: true,      // Show Clear Chat and Pause Chat buttons in rooms
    hideNotices: true,          // Hide/collapse room notices (MOTD) (false: show with hide button, true: auto-collapsed, 'hidden': completely remove)
    showPlayerSearch: true,     // Fast real-time player filter in sidebar
    checkUpdates: true,         // Check for FightcadePlus updates every 24h and show compact top banner
    language: 'auto'            // 'auto', 'pt', 'en', or 'es'
};

const CURRENT_VERSION = '3.1.2';
const UPDATE_CHECK_URL = 'https://cerberus-br.github.io/FightcadePlus/version.json';
const UPDATE_HOME_URL = 'https://cerberus-br.github.io/FightcadePlus';
const UPDATE_CHECK_TTL_MS = 86400000;
const UPDATE_CACHE_KEY = 'cerb_lite_update_cache';
const UPDATE_DISMISSED_KEY = 'cerb_lite_dismissed_ver';

// ============================================================================
// PROTECTION FLAG: Prevent execution if full Cerberus (cerberus.js) is present
// ============================================================================
function isFullCerberusPresent() {
    const cerberusMainPath = path.join(__dirname, 'cerberus.js');
    return fs.existsSync(cerberusMainPath) || (typeof window !== 'undefined' && Boolean(window.CerberusState));
}

// ============================================================================
// HELPERS & UTILITIES
// ============================================================================
// Pre-compiled regular expressions for maximum performance
const RE_SPACES = /\s+/g;
const RE_PING_RANGE = /(\d+)\s*[~\-–—]\s*(\d+)/;
const RE_SINGLE_NUM = /(\d+)/;
const RE_THEME_CHECK = /theme|tema|cor/i;

function normalizeUsername(username) {
    return !username ? '' : username.replace(RE_SPACES, ' ').trim();
}

function isSystemUser(username) {
    return !username || username.trim().toLowerCase() === '<offline>';
}

function extractMinPing(title) {
    if (title === null || title === undefined) return null;
    if (typeof title === 'number') return title > 0 ? title : null;
    const str = String(title);
    const match = str.match(RE_PING_RANGE);
    if (match) {
        const v1 = parseInt(match[1], 10);
        const v2 = parseInt(match[2], 10);
        return Math.min(v1, v2);
    }
    const single = str.match(RE_SINGLE_NUM);
    return single ? parseInt(single[1], 10) : null;
}

function getMinPing(userFound) {
    if (!userFound) return null;
    let title = userFound.pingTitle || userFound.ping;
    if (!title && typeof userFound.querySelector === 'function') {
        const img = userFound.querySelector('img.ping');
        const pw = userFound.querySelector('.pingWrapper');
        title = (img && img.title) || (pw && pw.title) || (img && img.getAttribute('title')) || (pw && pw.getAttribute('title'));
    }
    return extractMinPing(title);
}

function getNetworkType(pingSrc, pingTitle, classList, userObj) {
    const src = (pingSrc || '').toLowerCase();
    const title = (pingTitle || '').toLowerCase();
    if (
        Boolean(userObj?.proxy) ||
        src.includes('relay') || src.includes('vpn') || src.includes('turn') ||
        title.includes('relay') || title.includes('vpn') || title.includes('proxy')
    ) {
        return 'vpn';
    }
    if (
        Boolean(userObj?.wlan) ||
        src.includes('wlan') || src.includes('wifi') ||
        title.includes('wifi') || title.includes('wi-fi') || title.includes('wireless') ||
        (classList && classList.contains && classList.contains('wifi'))
    ) {
        return 'wifi';
    }
    return 'cable';
}

function getPingColor(minPing, netType) {
    if (netType === 'vpn') return '#f87171';
    if (netType === 'wifi') return (minPing !== null && minPing > 90) ? '#f87171' : '#fbbf24';
    if (minPing !== null) {
        if (minPing < 60) return '#4ade80';
        if (minPing > 90) return '#f87171';
    }
    return '#94a3b8';
}

function getCleanAuthorText(authorEl) {
    if (!authorEl) return '';
    let text = '';
    for (let i = 0; i < authorEl.childNodes.length; i++) {
        const node = authorEl.childNodes[i];
        if (node.nodeType === 3) {
            text += node.textContent;
        }
    }
    text = text.trim();
    if (text) return text;
    return authorEl.innerText ? authorEl.innerText.split('\n')[0].trim() : '';
}

function createIconSpan(className, width, height, bgUrl, title, bgRepeat) {
    const el = document.createElement('span');
    el.className = className;
    const style = {
        width,
        height,
        display: 'inline-block',
        backgroundImage: `url('${bgUrl}')`,
        backgroundSize: 'contain',
        marginLeft: '5px',
        verticalAlign: 'middle'
    };
    if (bgRepeat) style.backgroundRepeat = bgRepeat;
    Object.assign(el.style, style);
    if (title) el.title = title;
    return el;
}

function createStatusElement(state) {
    const status = document.createElement('div');
    status.className = 'statusWrapper cerberus-injected-status';
    let color = '#f87171';
    let shadow = 'rgba(248, 113, 113, 0.3)';
    let title = getLocaleString('statusOffline');
    if (state === 'online') {
        color = '#4ade80';
        shadow = 'rgba(74, 222, 128, 0.3)';
        title = getLocaleString('statusOnline');
    } else if (state === 'away') {
        color = '#fbbf24';
        shadow = 'rgba(251, 191, 36, 0.3)';
        title = getLocaleString('statusAway');
    }
    status.title = title;
    Object.assign(status.style, {
        width: '8px',
        height: '8px',
        display: 'inline-block',
        borderRadius: '50%',
        backgroundColor: color,
        marginRight: '5px',
        flexShrink: '0',
        boxShadow: `0 0 2px ${shadow}`,
        verticalAlign: 'middle'
    });
    return status;
}

function getNetLabel(netType) {
    if (netType === 'wifi') return getLocaleString('netWifi');
    if (netType === 'vpn') return getLocaleString('netVpn');
    return getLocaleString('netCable');
}

function updatePingTextElement(txt, minPing, pingSrc, pingTitle, userObj, classList) {
    if (!txt) return;
    const netType = getNetworkType(pingSrc, pingTitle, classList, userObj);
    const color = getPingColor(minPing, netType);

    if (txt.style.color !== color) txt.style.color = color;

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
    const newText = (minPing !== null) ? `${minPing}ms` : '';
    if (numSpan.textContent !== newText) numSpan.textContent = newText;

    const netLabel = getNetLabel(netType);
    const tooltipText = `${netLabel} (${minPing !== null ? minPing : '?'}ms)`;
    if (txt.title !== tooltipText) txt.title = tooltipText;
}

function createPingTextElement(minPing, pingSrc, pingTitle, userObj) {
    const txt = document.createElement('span');
    txt.className = 'cerberus-ping-text cerberus-injected-pingtext';
    Object.assign(txt.style, {
        fontSize: '11px',
        fontWeight: '500',
        fontVariantNumeric: 'tabular-nums',
        marginLeft: '5px',
        verticalAlign: 'middle',
        display: 'inline-flex',
        alignItems: 'center'
    });
    updatePingTextElement(txt, minPing, pingSrc, pingTitle, userObj);
    return txt;
}

function getActiveUsersMap(FCADE, cw) {
    let resolvedId = FCADE?.activeChannelId || window.currentChannel;
    if (cw && FCADE?.$refs) {
        for (const refKey of Object.keys(FCADE.$refs)) {
            const refArr = FCADE.$refs[refKey];
            if (refArr?.[0]?.$el && (refArr[0].$el === cw || refArr[0].$el.contains(cw) || cw.contains(refArr[0].$el))) {
                resolvedId = refKey;
                break;
            }
        }
    }
    if (!resolvedId && cw) {
        const match = (cw.id || '').match(/channel-(\d+)/);
        if (match) resolvedId = parseInt(match[1], 10);
    }
    const usersList = FCADE?.$refs?.[resolvedId]?.[0]?.$refs?.usersList?.$children;
    const map = new Map();
    if (usersList && usersList.length > 0) {
        for (let i = 0; i < usersList.length; i++) {
            const child = usersList[i];
            if (child && child.user) {
                if (child.user.id) {
                    map.set(child.user.id, child);
                    map.set(normalizeUsername(child.user.id).toLowerCase(), child);
                }
                if (child.user.name) {
                    map.set(normalizeUsername(child.user.name).toLowerCase(), child);
                }
            }
        }
    }
    return map;
}

function lookupActiveUser(activeUsersMap, userKey) {
    if (!activeUsersMap || !userKey) return null;
    return activeUsersMap.get(userKey) || activeUsersMap.get(String(userKey).toLowerCase()) || null;
}

function lookupGlobalUser(globalUsers, userKey, userFound) {
    if (!userKey) return userFound?.user || null;
    if (globalUsers) {
        const found = globalUsers[userKey] || globalUsers[String(userKey).toLowerCase()];
        if (found) return found;
    }
    return userFound?.user || null;
}

function resolveUserPingInfo(userKey, activeUsersMap, globalUsers, FCADE) {
    const userFound = lookupActiveUser(activeUsersMap, userKey);
    const user = lookupGlobalUser(globalUsers, userKey, userFound);

    let pingTitle = userFound?.pingTitle || '';
    let pingSrc = (userFound?.pingSrc || '').toLowerCase();
    if (!pingTitle && user && FCADE?.global?.getPingTitle) {
        try { pingTitle = FCADE.global.getPingTitle(user) || ''; } catch (_) { }
    }
    if (!pingSrc && user && FCADE?.global?.getPingSrc) {
        try { pingSrc = (FCADE.global.getPingSrc(user) || '').toLowerCase(); } catch (_) { }
    }

    let minPingVal = extractMinPing(pingTitle);
    if (minPingVal === null && typeof user?.ping === 'number' && user.ping > 0) {
        minPingVal = Math.round(0.75 * user.ping);
    }
    return { user, userFound, minPingVal, pingSrc, pingTitle };
}

// ============================================================================
// STYLES INJECTION
// ============================================================================
function injectStyles() {
    if (document.getElementById('cerberus-lite-styles')) return;
    const style = document.createElement('style');
    style.id = 'cerberus-lite-styles';
    style.textContent = `
        /* Cerberus Lite - Eco Mode */
        body.cerb-eco-mode *,
        body.cerb-eco-mode *::before,
        body.cerb-eco-mode *::after {
            animation-play-state: paused !important;
            transition: none !important;
        }

        /* Cerberus Lite - Network Icons */
        .cerb-net-icon {
            display: inline-block;
            vertical-align: middle;
            width: 12px;
            height: 12px;
            margin-right: 3px;
            flex-shrink: 0;
            background-color: currentColor;
        }
        .cerb-net-cable {
            mask: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 2h6v3H9z"></path><rect x="5" y="5" width="14" height="11" rx="2"></rect><path d="M9 9h6"></path><path d="M12 16v6"></path></svg>') no-repeat center / contain;
            -webkit-mask: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 2h6v3H9z"></path><rect x="5" y="5" width="14" height="11" rx="2"></rect><path d="M9 9h6"></path><path d="M12 16v6"></path></svg>') no-repeat center / contain;
            background-color: currentColor;
        }
        .cerb-net-wifi {
            mask: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.55a11 11 0 0 1 14.08 0"></path><path d="M1.42 9a16 16 0 0 1 21.16 0"></path><path d="M8.53 16.11a6 6 0 0 1 6.95 0"></path><line x1="12" y1="20" x2="12.01" y2="20"></line></svg>') no-repeat center / contain;
            -webkit-mask: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.55a11 11 0 0 1 14.08 0"></path><path d="M1.42 9a16 16 0 0 1 21.16 0"></path><path d="M8.53 16.11a6 6 0 0 1 6.95 0"></path><line x1="12" y1="20" x2="12.01" y2="20"></line></svg>') no-repeat center / contain;
            background-color: currentColor;
        }
        .cerb-net-vpn {
            mask: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>') no-repeat center / contain;
            -webkit-mask: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>') no-repeat center / contain;
            background-color: currentColor;
        }

        /* Cerberus Lite - Chat Elements */
        .messageWrapper .cerberus-ping-text,
        .message.chat .cerberus-ping-text {
            margin-left: 5px !important;
        }

        /* Cerberus Lite - Sidebar Ping Text */
        body.cerb-hide-sidebar-ping .userItem .pingWrapper img.ping {
            display: none !important;
        }
        body.cerb-hide-sidebar-ping .userItem {
            padding-right: 2em !important;
        }

        /* Cerberus Lite - Chat Action Buttons (FABs) */
        .chatWrapper {
            position: relative;
        }
        .cerb-fabs-container {
            position: absolute;
            right: 12px;
            bottom: 58px;
            display: flex;
            flex-direction: column-reverse;
            z-index: 100;
            pointer-events: none;
        }
        .cerb-fab-btn {
            pointer-events: auto;
            position: static !important;
            width: 120px;
            text-align: center;
            text-transform: uppercase;
            padding: 4px 8px;
            margin-bottom: 5px;
            font-size: 10px;
            letter-spacing: 0.3px;
            cursor: pointer;
            transition: all 0.2s ease;
            box-shadow: 0 2px 6px rgba(0,0,0,0.25);
            border-radius: 4px;
            opacity: 0.6;
            box-sizing: border-box;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            height: 23px;
            line-height: 13px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            font-family: inherit;
            user-select: none;
            -webkit-user-select: none;
        }
        .cerb-fab-btn:hover {
            opacity: 1;
            transform: translateY(-1px);
            box-shadow: 0 3px 8px rgba(0,0,0,0.35);
        }
        .cerb-clear-chat-fab {
            background: rgba(20, 20, 26, 0.85);
            border: 1px solid rgba(255, 255, 255, 0.1);
            color: #94a3b8;
        }
        .cerb-clear-chat-fab:hover {
            background: rgba(35, 35, 48, 0.8);
            color: #fff;
            border-color: rgba(255, 255, 255, 0.25);
        }
        .cerb-mute-chat-fab {
            background: rgba(20, 20, 26, 0.45);
            border: 1px solid rgba(255, 255, 255, 0.1);
            color: #94a3b8;
        }
        .cerb-mute-chat-fab:hover {
            background: rgba(35, 35, 48, 0.8);
            color: #fff;
            border-color: rgba(255, 255, 255, 0.25);
        }
        .cerb-mute-chat-fab[data-muted="true"] {
            border-color: rgba(251, 191, 36, 0.5);
            color: #fbbf24;
            background: rgba(251, 191, 36, 0.15);
            opacity: 0.8;
        }
        .cerb-mute-chat-fab[data-muted="true"]:hover {
            border-color: rgba(251, 191, 36, 0.85);
            color: #fff;
            background: rgba(251, 191, 36, 0.28);
            opacity: 1;
        }

        /* Cerberus Lite - Room Notices (MOTD) Collapse / Hide */
        .messageWrapper.motd {
            position: relative !important;
        }
        .messageWrapper.motd.cerb-motd-dismissed .motd {
            display: none !important;
        }
        .messageWrapper.motd.cerb-motd-dismissed .cerb-motd-dismiss-btn {
            display: none !important;
        }
        .messageWrapper.motd.cerb-motd-dismissed .cerb-motd-collapsed-bar {
            display: flex !important;
        }
        .messageWrapper.motd:not(.cerb-motd-dismissed) .cerb-motd-collapsed-bar {
            display: none !important;
        }
        .messageWrapper.motd:not(.cerb-motd-dismissed) .cerb-motd-dismiss-btn {
            display: block !important;
        }
        .cerb-motd-dismiss-btn {
            position: absolute;
            top: 4px;
            right: 6px;
            background: rgba(0, 0, 0, 0.25);
            border: 1px solid var(--mainColor-light);
            color: var(--mainColor-lightest);
            font-size: 10px;
            font-weight: 500;
            padding: 2px 6px;
            border-radius: 3px;
            cursor: pointer;
            z-index: 10;
            opacity: 0.55;
            transition: all 0.2s ease;
            font-family: inherit;
        }
        .cerb-motd-dismiss-btn:hover {
            opacity: 1;
            background: rgba(239, 68, 68, 0.3);
            border-color: rgba(239, 68, 68, 0.45);
            color: #ffffff;
        }
        .cerb-motd-collapsed-bar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            background: rgba(10, 10, 14, 0.75);
            border: 1px solid rgba(255, 255, 255, 0.08);
            border-left: 2px solid var(--accentColor);
            padding: 3px 8px;
            border-radius: 4px;
            font-size: 10px;
            color: #71717a;
            margin: 2px 0;
            box-sizing: border-box;
        }
        .cerb-motd-expand-btn {
            background: transparent;
            border: none;
            color: var(--accentColor);
            font-size: 10px;
            font-weight: 500;
            text-decoration: underline;
            cursor: pointer;
            padding: 0 4px;
            transition: color 0.2s ease;
            font-family: inherit;
        }
        .cerb-motd-expand-btn:hover {
            color: #ffffff;
        }

        /* Cerberus Lite - Received Challenge Connection Alert */
        .challengeContent,
        .challengeWrapper {
            flex-wrap: wrap !important;
        }
        .cerb-lite-chal-alert {
            display: inline-flex;
            align-items: center;
            width: 100%;
            flex-basis: 100%;
            box-sizing: border-box;
            margin-top: 6px;
            padding: 4px 8px;
            border-radius: 4px;
            font-size: 11px;
            font-weight: 500;
            font-variant-numeric: tabular-nums;
            background: rgba(0, 0, 0, 0.32);
        }
        .cerb-lite-chal-alert > * + * {
            margin-left: 5px;
        }
        .cerb-lite-chal-alert.warning {
            border-left: 3px solid #fbbf24;
            color: #fde68a;
        }
        .cerb-lite-chal-alert.danger {
            border-left: 3px solid #f87171;
            color: #fecaca;
        }

        /* Cerberus Lite - Update Banner (outside .motd, immune to hideNotices) */
        .chatWrapper.cerb-has-update-banner .chatContent {
            top: 34px !important;
        }
        .cerb-lite-update-banner {
            position: absolute;
            top: 0;
            left: 0;
            right: 0;
            height: 34px;
            z-index: 15;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            padding: 0 12px;
            box-sizing: border-box;
            background: linear-gradient(90deg, rgba(245, 158, 11, 0.22), rgba(180, 83, 9, 0.16));
            border-bottom: 1px solid rgba(251, 191, 36, 0.35);
            color: #fde68a;
            font-size: 12px;
        }
        .cerb-lite-update-info {
            display: flex;
            align-items: center;
            gap: 8px;
            min-width: 0;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .cerb-lite-update-link {
            font-weight: 600;
            text-decoration: underline;
            cursor: pointer;
            flex-shrink: 0;
        }
        .cerb-lite-update-link.download {
            color: #4ade80;
        }
        .cerb-lite-update-link.details {
            color: #93c5fd;
        }
        .cerb-lite-update-close {
            background: transparent;
            border: none;
            color: #fde68a;
            opacity: 0.75;
            cursor: pointer;
            font-size: 13px;
            line-height: 1;
            padding: 2px 6px;
            flex-shrink: 0;
        }
        .cerb-lite-update-close:hover {
            opacity: 1;
            color: #ffffff;
        }
    `;
    document.head.appendChild(style);
}

// ============================================================================
// THEME UNLOCKER
// ============================================================================
// THEME MANAGER (cerberus_data.json persistence)
// ============================================================================
function findThemeSelects() {
    const selects = document.querySelectorAll('.frontendOptions select.selectValue, select.selectValue');
    const result = [];
    for (const sel of selects) {
        if (!sel || !sel.options || sel.options.length < 2) continue;
        const optionsValues = Array.from(sel.options).map(o => (o.value || '').toLowerCase());
        const hasTheme = optionsValues.includes('bretema') || optionsValues.includes('vaporwave');
        const parent = sel.closest('.option');
        const isTheme = parent && RE_THEME_CHECK.test(parent.textContent);
        if (hasTheme || isTheme) result.push(sel);
    }
    return result;
}

function loadSelectedTheme() {
    try {
        const dataPath = path.join(__dirname, 'cerberus_data.json');
        if (fs.existsSync(dataPath)) {
            const raw = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
            return raw?.selectedTheme || null;
        }
    } catch (_) { }
    return null;
}

function saveSelectedTheme(themeName) {
    if (!themeName) return;
    try {
        const dataPath = path.join(__dirname, 'cerberus_data.json');
        let raw = {};
        if (fs.existsSync(dataPath)) {
            try {
                raw = JSON.parse(fs.readFileSync(dataPath, 'utf8')) || {};
            } catch (_) {
                raw = {};
            }
        }
        raw.selectedTheme = themeName;
        raw.lastUpdated = new Date().toISOString();
        fs.writeFileSync(dataPath, JSON.stringify(raw, null, 2), 'utf8');
    } catch (e) {
        console.error('[Cerberus Lite] Error saving theme to cerberus_data.json:', e);
    }
}

function applyTheme(themeName, FCADE) {
    if (!themeName || themeName === 'default') return;
    if (!FCADE) return;

    unlockThemes(FCADE);

    const setThemeFn = FCADE.global?.setTheme || FCADE._data?.global?.setTheme;
    if (typeof setThemeFn === 'function') {
        try {
            setThemeFn.call(FCADE.global || FCADE._data?.global, themeName);
        } catch (_) { }
    }

    const themeSelects = findThemeSelects();
    themeSelects.forEach(select => {
        if (select.value !== themeName) {
            select.value = themeName;
        }
    });
}

function setupThemeListener(FCADE) {
    if (typeof document === 'undefined' || window._cerbLiteThemeListenerAttached) return;
    window._cerbLiteThemeListenerAttached = true;

    document.addEventListener('change', (e) => {
        const target = e.target;
        if (target && target.tagName === 'SELECT') {
            const themeSelects = findThemeSelects();
            if (themeSelects.includes(target) && target.value) {
                saveSelectedTheme(target.value);
                applyTheme(target.value, FCADE);
            }
        }
    }, true);
}

function unlockThemes(FCADE) {
    if (!CONFIG.unlockThemes) return;
    try {
        const localUser = FCADE.global?.localUser || FCADE._data?.global?.localUser;
        if (localUser) {
            if (!localUser.perks) localUser.perks = {};
            if (localUser.perks.themesAvailable !== true) {
                localUser.perks.themesAvailable = true;
            }
        }

        const selects = findThemeSelects();
        const savedTheme = loadSelectedTheme();

        for (const sel of selects) {
            sel.removeAttribute('disabled');
            sel.style.opacity = '1';
            sel.style.cursor = 'pointer';

            if (savedTheme && sel.value !== savedTheme) {
                sel.value = savedTheme;
            }

            const parent = sel.closest('.option');
            if (parent) {
                parent.removeAttribute('disabled');
                parent.querySelectorAll('.title').forEach(el => {
                    el.removeAttribute('disabled');
                    el.style.opacity = '1';
                });
                parent.querySelectorAll('.patronExclusive').forEach(el => {
                    el.style.display = 'none';
                });
            }
        }

        const themeTitle = document.querySelector('.frontendOptions .option .title[disabled]');
        if (themeTitle) {
            themeTitle.removeAttribute('disabled');
            themeTitle.style.opacity = '1';
        }
    } catch (_) { }
}

// ============================================================================
// ECO MODE
// ============================================================================
function isEcoSuspended() {
    return Boolean(CONFIG.ecoMode && (document.hidden || document.body.classList.contains('cerb-eco-mode')));
}

function flushEcoSuspendedViews(FCADE) {
    document.querySelectorAll('.chatContent[data-cerb-eco-dirty="true"]').forEach(chatContent => {
        delete chatContent.dataset.cerbEcoDirty;
        scanChat(chatContent, FCADE);
    });
    document.querySelectorAll('.usersListWrapper[data-cerb-eco-dirty="true"]').forEach(sidebar => {
        delete sidebar.dataset.cerbEcoDirty;
        scanSidebar(sidebar, FCADE);
    });
}

function setupEcoMode(FCADE) {
    if (!CONFIG.ecoMode) return;
    const enterEco = () => {
        if (CONFIG.ecoMode) document.body.classList.add('cerb-eco-mode');
    };
    const exitEco = () => {
        document.body.classList.remove('cerb-eco-mode');
        try {
            unlockThemes(FCADE);
            injectChatButtons(FCADE);
            injectSidebarSearch();
            attachObservers(FCADE);
            flushEcoSuspendedViews(FCADE);
            document.querySelectorAll('.messageWrapper.motd').forEach(processMotdWrapper);
        } catch (_) { }
    };

    window.addEventListener('blur', enterEco);
    window.addEventListener('focus', exitEco);
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) enterEco();
        else if (!document.hasFocus || document.hasFocus()) exitEco();
    });

    if (document.hidden || (typeof document.hasFocus === 'function' && !document.hasFocus())) {
        enterEco();
    }
}

// ============================================================================
// CHAT & SIDEBAR PROCESSORS
// ============================================================================
function syncChatPingsFromUsers(cw, FCADE) {
    if (!cw || !CONFIG.showPingText) return;
    const globalUsers = FCADE?.globalUsers || {};
    const activeUsersMap = getActiveUsersMap(FCADE, cw);

    cw.querySelectorAll('.messageWrapper').forEach(wrapper => {
        const msg = wrapper.querySelector('.message.chat');
        if (!msg) return;
        const author = msg.querySelector('span.author');
        if (!author) return;
        const userKey = wrapper.dataset.cerbLiteUser || normalizeUsername(getCleanAuthorText(author));
        if (!userKey || isSystemUser(userKey)) return;

        const { user, minPingVal, pingSrc, pingTitle } = resolveUserPingInfo(userKey, activeUsersMap, globalUsers, FCADE);
        const existingPing = author.querySelector('.cerberus-injected-pingtext');
        if (minPingVal !== null) {
            if (existingPing) {
                updatePingTextElement(existingPing, minPingVal, pingSrc, pingTitle, user);
            } else {
                author.appendChild(createPingTextElement(minPingVal, pingSrc, pingTitle, user));
            }
        } else if (existingPing) {
            existingPing.remove();
        }
    });
}

function processChallengeAlert(wrapper, globalUsers, activeUsersMap, FCADE) {
    const existing = wrapper.querySelector('.cerb-lite-chal-alert');
    if (!CONFIG.challengePingAlert) {
        if (existing) existing.remove();
        return;
    }

    const challengeEl = wrapper.querySelector('.challengeContent');
    const isIncoming = wrapper.classList.contains('challengeRequested') || Boolean(challengeEl);
    if (!isIncoming || !challengeEl) {
        if (existing) existing.remove();
        return;
    }

    const msgState = wrapper.__vue__?.data?.state;
    if (msgState && msgState !== 'active') {
        if (existing) existing.remove();
        return;
    }

    const nameEl = wrapper.querySelector('.challengeContent .name, .userInfo .name, .playerName, .name');
    const chalName = normalizeUsername(nameEl ? nameEl.textContent : '');
    const titleEl = wrapper.querySelector('.challengeWrapper .title, .challengeContent .title, .title');
    const chalIdentity = `chal-${getActiveGameKey(wrapper)}-${chalName}-${titleEl ? titleEl.textContent.replace(RE_SPACES, ' ').trim() : ''}`;

    const vmOpp = wrapper.__vue__?.data?.opponent || null;
    const info = chalName ? resolveUserPingInfo(chalName, activeUsersMap, globalUsers, FCADE) : { user: null, minPingVal: null, pingSrc: '', pingTitle: '' };
    const userObj = vmOpp || info.user;

    const pingImg = wrapper.querySelector('.challengeContent .pingWrapper img, .challengeContent .ping img, .ping img');
    const domPingSrc = (pingImg ? (pingImg.src || pingImg.getAttribute('src') || '') : '').toLowerCase();
    const domPingTitle = pingImg ? (pingImg.title || pingImg.getAttribute('title') || '') : (wrapper.querySelector('.pingWrapper')?.title || '');

    const pingSrc = domPingSrc || info.pingSrc;
    const pingTitle = domPingTitle || info.pingTitle;
    let minPingVal = extractMinPing(pingTitle);
    if (minPingVal === null) minPingVal = info.minPingVal;
    if (minPingVal === null && typeof vmOpp?.ping === 'number' && vmOpp.ping > 0) {
        minPingVal = Math.round(0.75 * vmOpp.ping);
    }

    const netType = getNetworkType(pingSrc, pingTitle, pingImg?.classList, userObj);
    const warnMs = typeof CONFIG.warnPingMs === 'number' && CONFIG.warnPingMs > 0 ? CONFIG.warnPingMs : 120;
    const isHighPing = minPingVal !== null && minPingVal >= warnMs;

    if (netType === 'cable' && !isHighPing) {
        if (existing) existing.remove();
        wrapper.dataset.cerbLiteIdentity = chalIdentity;
        wrapper.dataset.cerbLiteProcessed = "true";
        return;
    }

    let textKey = 'chalHighPing';
    let level = 'danger';
    if (netType === 'vpn') {
        textKey = 'chalVpn';
        level = 'danger';
    } else if (netType === 'wifi' && isHighPing) {
        textKey = 'chalWifiHighPing';
        level = 'danger';
    } else if (netType === 'wifi') {
        textKey = 'chalWifi';
        level = 'warning';
    }

    const pingText = minPingVal !== null ? `${minPingVal}ms` : '?';
    const msgText = getLocaleString(textKey).replace('{ping}', pingText);
    const alertEl = existing || document.createElement('div');
    const desiredClass = `cerb-lite-chal-alert ${level}`;
    if (alertEl.className !== desiredClass) alertEl.className = desiredClass;
    if (alertEl.textContent !== msgText) alertEl.textContent = msgText;
    if (!existing) challengeEl.appendChild(alertEl);

    wrapper.dataset.cerbLiteIdentity = chalIdentity;
    wrapper.dataset.cerbLiteProcessed = "true";
}

function processChatMessage(wrapper, globalUsers, activeUsersMap, FCADE) {
    if (!wrapper) return;
    const msg = wrapper.querySelector('.message.chat');
    if (!msg) {
        if (wrapper.classList.contains('challengeRequested') || wrapper.querySelector('.challengeContent')) {
            processChallengeAlert(wrapper, globalUsers, activeUsersMap, FCADE);
        } else {
            wrapper.querySelector('.cerb-lite-chal-alert')?.remove();
            wrapper.dataset.cerbLiteProcessed = "true";
        }
        return;
    }
    wrapper.querySelector('.cerb-lite-chal-alert')?.remove();
    const author = msg.querySelector('span.author');
    if (!author) {
        wrapper.dataset.cerbLiteProcessed = "true";
        return;
    }

    const cleanAuthor = getCleanAuthorText(author);
    const userKey = normalizeUsername(cleanAuthor);
    const timeEl = wrapper.querySelector('.time');
    const identity = `${wrapper.className || ''}-${getActiveGameKey(wrapper)}-${cleanAuthor}-${timeEl ? timeEl.textContent.trim() : ''}`;

    const isSameIdentity = (wrapper.dataset.cerbLiteIdentity === identity && wrapper.dataset.cerbLiteProcessed === "true");

    if (!userKey || isSystemUser(userKey)) {
        if (!isSameIdentity) {
            author.querySelectorAll('.cerberus-injected-flag, .cerberus-injected-rank, .cerberus-injected-pingtext').forEach(el => el.remove());
            const prevStatus = author.parentElement?.querySelector('.cerberus-injected-status');
            if (prevStatus) prevStatus.remove();
            wrapper.dataset.cerbLiteIdentity = identity;
            delete wrapper.dataset.cerbLiteUser;
        }
        wrapper.dataset.cerbLiteProcessed = "true";
        return;
    }

    const { user, userFound, minPingVal, pingSrc, pingTitle } = resolveUserPingInfo(userKey, activeUsersMap, globalUsers, FCADE);

    if (isSameIdentity) {
        // Refresh ping text & color dynamically on re-scans
        const existingPing = author.querySelector('.cerberus-injected-pingtext');
        if (CONFIG.showPingText && minPingVal !== null) {
            if (existingPing) {
                updatePingTextElement(existingPing, minPingVal, pingSrc, pingTitle, user);
            } else {
                author.appendChild(createPingTextElement(minPingVal, pingSrc, pingTitle, user));
            }
        } else if (existingPing) {
            existingPing.remove();
        }
        return;
    }

    // Clean up any previously injected elements (handles Vue 2 DOM node recycling)
    author.querySelectorAll('.cerberus-injected-flag, .cerberus-injected-rank, .cerberus-injected-pingtext').forEach(el => el.remove());
    const prevStatus = author.parentElement?.querySelector('.cerberus-injected-status');
    if (prevStatus) prevStatus.remove();

    let statusState = 'offline';
    if (user && user.away === false) statusState = 'online';
    else if (user && user.away === true) statusState = 'away';

    if (CONFIG.showStatus) {
        const statusEl = createStatusElement(statusState);
        author.parentElement.insertBefore(statusEl, author);
    }
    if (CONFIG.showFlags && user && user.country && user.country.iso_code) {
        const flagEl = createIconSpan('flagWrapper cerberus-injected-flag', '20px', '14px', `static/flags/${user.country.iso_code.toLowerCase()}.png`, user.country.full_name || '', 'no-repeat');
        author.appendChild(flagEl);
    }
    if (CONFIG.showRankLetter && userFound && userFound.rankSrc) {
        const rankEl = createIconSpan('rankWrapper cerberus-injected-rank', '15px', '15px', userFound.rankSrc, userFound.rankTitle || '');
        author.appendChild(rankEl);
    }
    if (CONFIG.showPingText && minPingVal !== null) {
        const pingTextEl = createPingTextElement(minPingVal, pingSrc, pingTitle, user);
        author.appendChild(pingTextEl);
    }

    wrapper.dataset.cerbLiteIdentity = identity;
    wrapper.dataset.cerbLiteUser = userKey;
    wrapper.dataset.cerbLiteProcessed = "true";
}

function getSidebarSearchTerm(sidebar) {
    const cw = sidebar?.closest?.('.channelWrapper');
    return (cw && typeof cw._cerbLiteSearchTerm === 'string') ? cw._cerbLiteSearchTerm : '';
}

function filterSidebarMatchItem(match, lowerTerm) {
    if (!match) return;
    let matches = !lowerTerm;
    if (!matches) {
        const names = match.querySelectorAll('.playerName');
        for (let i = 0; i < names.length; i++) {
            const name = (names[i]?.textContent || '').trim().toLowerCase();
            if (name.includes(lowerTerm)) {
                matches = true;
                break;
            }
        }
    }
    const targetDisplay = matches ? '' : 'none';
    if (match.style.display !== targetDisplay) match.style.display = targetDisplay;
}

function filterSidebarUsers(sidebar, term) {
    if (!sidebar) return;
    const cw = sidebar.closest?.('.channelWrapper');
    const lowerTerm = (term || '').toLowerCase().trim();
    if (cw) cw._cerbLiteSearchTerm = lowerTerm;
    const items = sidebar.querySelectorAll('.userItem');
    for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const playerNameEl = item.querySelector('.playerName');
        const name = (playerNameEl?.textContent || '').trim().toLowerCase();
        const matches = !lowerTerm || name.includes(lowerTerm);
        const targetDisplay = matches ? '' : 'none';
        if (item.style.display !== targetDisplay) item.style.display = targetDisplay;
    }
    const matchesList = sidebar.querySelectorAll('.matchesList .matchItem');
    for (let i = 0; i < matchesList.length; i++) {
        filterSidebarMatchItem(matchesList[i], lowerTerm);
    }
}

function processSidebarUser(item) {
    if (!item) return;

    const sidebarSearch = getSidebarSearchTerm(item);
    if (sidebarSearch) {
        const playerNameEl = item.querySelector('.playerName');
        const name = (playerNameEl?.textContent || '').trim().toLowerCase();
        const targetDisplay = name.includes(sidebarSearch) ? '' : 'none';
        if (item.style.display !== targetDisplay) item.style.display = targetDisplay;
    } else if (item.style.display === 'none') {
        item.style.display = '';
    }

    if (!CONFIG.replaceSidebarPing) return;
    const pingWrapper = item.querySelector('.pingWrapper');
    if (!pingWrapper) return;

    const img = pingWrapper.querySelector('img.ping');
    const rawTitle = (img && img.title) ? img.title : (pingWrapper.title || (img ? img.getAttribute('title') : null));
    const imgSrc = (img ? (img.src || img.getAttribute('src') || '') : '').toLowerCase();
    const userObj = item.__vue__?.user || null;

    // Cache check: skip DOM mutations if ping data hasn't changed
    const cacheKey = `${rawTitle || ''}|${imgSrc}|${userObj?.wlan ? 1 : 0}|${userObj?.proxy ? 1 : 0}`;
    if (item._cerbPingCache === cacheKey) return;
    item._cerbPingCache = cacheKey;

    const minPingVal = extractMinPing(rawTitle);
    if (minPingVal === null) return;

    const imgTitle = ((img ? img.title : '') || pingWrapper.title || '').toLowerCase();

    let txt = pingWrapper.querySelector('.cerberus-ping-text');
    if (!txt) {
        txt = document.createElement('span');
        txt.className = 'cerberus-ping-text';
        Object.assign(txt.style, {
            fontSize: '11px',
            fontWeight: '500',
            fontVariantNumeric: 'tabular-nums',
            marginLeft: 'auto',
            verticalAlign: 'middle',
            display: 'inline-flex',
            alignItems: 'center'
        });
        pingWrapper.appendChild(txt);
    }

    updatePingTextElement(txt, minPingVal, imgSrc, imgTitle, userObj, img?.classList);
}

function scanChat(chatContent, FCADE) {
    if (!chatContent) return;
    const cw = chatContent.closest('.channelWrapper');
    const globalUsers = FCADE?.globalUsers || {};
    const activeUsersMap = getActiveUsersMap(FCADE, cw);

    // Process room notices (MOTD)
    chatContent.querySelectorAll('.messageWrapper.motd').forEach(processMotdWrapper);

    const wrappers = chatContent.querySelectorAll('.messageWrapper');
    if (wrappers.length === 0) return;

    const wasAtBottom = chatContent.scrollHeight - (chatContent.scrollTop + chatContent.clientHeight) < 150;
    wrappers.forEach(wrapper => {
        if (wrapper.classList.contains('motd')) processMotdWrapper(wrapper);
        else processChatMessage(wrapper, globalUsers, activeUsersMap, FCADE);
    });
    if (wasAtBottom) {
        chatContent.scrollTop = chatContent.scrollHeight;
        setTimeout(() => { if (chatContent) chatContent.scrollTop = chatContent.scrollHeight; }, 50);
    }
}

function scanSidebar(sidebar, FCADE) {
    if (!sidebar) return;
    const items = sidebar.querySelectorAll('.userItem');
    items.forEach(processSidebarUser);
    const cw = sidebar.closest('.channelWrapper');
    const lowerTerm = (cw && cw._cerbLiteSearchTerm) ? cw._cerbLiteSearchTerm : '';
    sidebar.querySelectorAll('.matchesList .matchItem').forEach(match => filterSidebarMatchItem(match, lowerTerm));
    if (FCADE && cw) {
        syncChatPingsFromUsers(cw, FCADE);
    }
}

function injectSidebarSearch() {
    if (!CONFIG.showPlayerSearch) return;

    const channelWrappers = document.querySelectorAll('.channelWrapper');
    channelWrappers.forEach(cw => {
        const headerTitle = cw.querySelector('.usersOnlineTitle');
        if (!headerTitle || !headerTitle.parentNode) return;

        const sidebarParent = headerTitle.parentNode;
        let container = sidebarParent.querySelector('.cerb-player-search-container');
        if (container) return;

        container = document.createElement('div');
        container.className = 'cerb-player-search-container';
        Object.assign(container.style, {
            padding: '6px 12px',
            background: 'rgba(0, 0, 0, 0.15)',
            borderBottom: '1px solid rgba(255, 255, 255, 0.05)',
            flexShrink: '0',
            width: '100%',
            boxSizing: 'border-box',
            display: 'flex',
            alignItems: 'center',
            position: 'relative'
        });

        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'cerb-player-search-input';
        input.placeholder = getLocaleString('searchPlayer');
        Object.assign(input.style, {
            width: '100%',
            background: 'rgba(255, 255, 255, 0.05)',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            borderRadius: '4px',
            color: '#fff',
            padding: '4px 22px 4px 8px',
            fontSize: '11px',
            outline: 'none',
            boxSizing: 'border-box',
            transition: 'border-color 0.2s',
            fontFamily: 'inherit'
        });

        const clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.className = 'cerb-player-search-clear';
        clearBtn.textContent = '×';
        clearBtn.title = getLocaleString('clearSearch');
        Object.assign(clearBtn.style, {
            position: 'absolute',
            right: '18px',
            background: 'none',
            border: 'none',
            color: '#94a3b8',
            fontSize: '15px',
            lineHeight: '1',
            cursor: 'pointer',
            padding: '0',
            display: 'none',
            alignItems: 'center',
            justifyContent: 'center',
            width: '16px',
            height: '16px',
            outline: 'none'
        });

        const resetSearch = () => {
            input.value = '';
            clearBtn.style.display = 'none';
            cw._cerbLiteSearchTerm = '';
            const sidebar = cw.querySelector('.usersListWrapper');
            filterSidebarUsers(sidebar, '');
        };

        clearBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            resetSearch();
            input.focus();
        });

        input.addEventListener('focus', () => {
            input.style.borderColor = 'rgba(99, 102, 241, 0.6)';
        });
        input.addEventListener('blur', () => {
            input.style.borderColor = 'rgba(255, 255, 255, 0.1)';
        });
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && input.value) {
                resetSearch();
                input.blur();
            }
        });

        let debounceTimer = null;
        input.addEventListener('input', (e) => {
            const val = e.target.value.toLowerCase().trim();
            clearBtn.style.display = val ? 'flex' : 'none';
            cw._cerbLiteSearchTerm = val;
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(() => {
                const sidebar = cw.querySelector('.usersListWrapper');
                filterSidebarUsers(sidebar, val);
            }, 50);
        });

        container.appendChild(input);
        container.appendChild(clearBtn);
        headerTitle.parentNode.insertBefore(container, headerTitle.nextSibling);
    });
}

// ============================================================================
// CHAT ACTION BUTTONS (Clear Chat & Pause/Resume Chat)
// ============================================================================
function getLocaleString(key) {
    let lang = CONFIG.language || 'auto';
    if (lang === 'auto') {
        lang = (typeof navigator !== 'undefined' && (navigator.language || navigator.userLanguage) || 'en').toLowerCase();
    }
    const isPt = lang.startsWith('pt');
    const isEs = lang.startsWith('es');

    const strings = {
        clearChat: isPt ? 'Limpar Chat' : (isEs ? 'Limpiar Chat' : 'Clear Chat'),
        pauseChat: isPt ? 'Pausar Chat' : (isEs ? 'Pausar Chat' : 'Pause Chat'),
        resumeChat: isPt ? 'Retomar Chat' : (isEs ? 'Reanudar Chat' : 'Resume Chat'),
        hideMotd: isPt ? 'Ocultar Avisos' : (isEs ? 'Ocultar Avisos' : 'Hide Notice'),
        showMotd: isPt ? 'Mostrar' : (isEs ? 'Mostrar' : 'Show'),
        motdCollapsed: isPt ? 'Avisos da sala ocultados' : (isEs ? 'Avisos de la sala ocultados' : 'Room notices hidden'),
        searchPlayer: isPt ? 'Buscar jogador...' : (isEs ? 'Buscar jugador...' : 'Search player...'),
        clearSearch: isPt ? 'Limpar busca' : (isEs ? 'Limpiar búsqueda' : 'Clear search'),
        statusOnline: 'Online',
        statusAway: isPt ? 'Ausente' : (isEs ? 'Ausente' : 'Away'),
        statusOffline: 'Offline',
        netCable: isPt ? 'Cabo' : (isEs ? 'Cable' : 'Cable'),
        netWifi: 'Wi-Fi',
        netVpn: 'VPN',
        chalVpn: isPt ? 'Alerta: VPN / Relay ({ping})' : (isEs ? 'Alerta: VPN / Relay ({ping})' : 'Alert: VPN / Relay ({ping})'),
        chalWifi: isPt ? 'Conexão Wi-Fi ({ping})' : (isEs ? 'Conexión Wi-Fi ({ping})' : 'Wi-Fi connection ({ping})'),
        chalWifiHighPing: isPt ? 'Alerta: Wi-Fi + Ping alto ({ping})' : (isEs ? 'Alerta: Wi-Fi + Ping alto ({ping})' : 'Alert: Wi-Fi + High ping ({ping})'),
        chalHighPing: isPt ? 'Alerta: Ping alto ({ping})' : (isEs ? 'Alerta: Ping alto ({ping})' : 'Alert: High ping ({ping})'),
        updateAvailable: isPt ? 'Nova versão disponível:' : (isEs ? 'Nueva versión disponible:' : 'New version available:'),
        updateDownload: isPt ? 'Download' : (isEs ? 'Descargar' : 'Download'),
        updateDetails: isPt ? 'Detalhes' : (isEs ? 'Detalles' : 'Details'),
        updateDismiss: isPt ? 'Dispensar aviso desta versão' : (isEs ? 'Ocultar aviso de esta versión' : 'Dismiss notice for this version')
    };
    return strings[key] || key;
}

function executeChatCommand(command, targetWrapper) {
    let cw = targetWrapper ? (targetWrapper.closest('.channelWrapper') || targetWrapper) : null;
    if (!cw) {
        const all = document.querySelectorAll('.channelWrapper');
        for (const c of all) {
            if (c.style.display !== 'none') {
                cw = c;
                break;
            }
        }
    }
    const inputEl = cw ? cw.querySelector('.chatInput input.input') : document.querySelector('.channelWrapper:not([style*="display: none"]) .chatInput input.input');
    if (!inputEl) return;
    const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
    const oldVal = inputEl.value;
    if (nativeSetter) {
        nativeSetter.call(inputEl, command);
    } else {
        inputEl.value = command;
    }
    inputEl.dispatchEvent(new Event('input', { bubbles: true }));
    inputEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
    if (oldVal && oldVal !== command) {
        setTimeout(() => {
            if (nativeSetter) nativeSetter.call(inputEl, oldVal);
            else inputEl.value = oldVal;
            inputEl.dispatchEvent(new Event('input', { bubbles: true }));
        }, 50);
    }
}

function hookMuteCheckbox() {
    const checkbox = document.getElementById('chatMuted');
    if (checkbox && !checkbox._cerbLiteChangeAttached) {
        checkbox._cerbLiteChangeAttached = true;
        if (window._cerbLiteChatMuted !== undefined && checkbox.checked !== window._cerbLiteChatMuted) {
            checkbox.checked = window._cerbLiteChatMuted;
            checkbox.dispatchEvent(new Event('change', { bubbles: true }));
        }
        checkbox.addEventListener('change', () => {
            window._cerbLiteChatMuted = checkbox.checked;
            document.querySelectorAll('.cerb-mute-chat-fab').forEach(syncMuteFab);
        });
    }
}

function isChatMuted(FCADE) {
    const cb = document.getElementById('chatMuted');
    if (cb) return cb.checked;
    if (window._cerbLiteChatMuted !== undefined) return window._cerbLiteChatMuted;
    if (FCADE?.global && 'chatMuted' in FCADE.global) return FCADE.global.chatMuted;
    if (FCADE?._data?.global && 'chatMuted' in FCADE._data.global) return FCADE._data.global.chatMuted;
    return false;
}

function syncMuteFab(btn) {
    if (!btn) return;
    const muted = isChatMuted();
    const targetMuted = muted ? 'true' : 'false';
    const targetText = muted ? getLocaleString('resumeChat') : getLocaleString('pauseChat');
    if (btn.dataset.muted !== targetMuted) btn.dataset.muted = targetMuted;
    if (btn.textContent !== targetText) btn.textContent = targetText;
}

function toggleChatMute(FCADE) {
    hookMuteCheckbox();
    const cb = document.getElementById('chatMuted');
    if (cb) {
        cb.click();
        window._cerbLiteChatMuted = cb.checked;
    } else {
        const current = isChatMuted(FCADE);
        const next = !current;
        window._cerbLiteChatMuted = next;
        if (FCADE?.global && 'chatMuted' in FCADE.global) FCADE.global.chatMuted = next;
        if (FCADE?._data?.global && 'chatMuted' in FCADE._data.global) FCADE._data.global.chatMuted = next;
    }
    document.querySelectorAll('.cerb-mute-chat-fab').forEach(syncMuteFab);
}

function injectChatButtons(FCADE) {
    if (!CONFIG.showChatButtons) return;
    hookMuteCheckbox();

    const chatWrappers = document.querySelectorAll('.chatWrapper');
    chatWrappers.forEach(cw => {
        let fabsContainer = cw.querySelector('.cerb-fabs-container');
        if (!fabsContainer) {
            fabsContainer = document.createElement('div');
            fabsContainer.className = 'cerb-fabs-container';
            cw.appendChild(fabsContainer);
        }

        // 1. Clear Chat Button
        let clearBtn = fabsContainer.querySelector('.cerb-clear-chat-fab');
        if (!clearBtn) {
            clearBtn = document.createElement('button');
            clearBtn.type = 'button';
            clearBtn.className = 'cerb-clear-chat-fab cerb-fab-btn';
            clearBtn.textContent = getLocaleString('clearChat');
            clearBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                executeChatCommand('/clear', cw);
            });
            fabsContainer.appendChild(clearBtn);
        } else {
            clearBtn.textContent = getLocaleString('clearChat');
        }

        // 2. Pause / Resume Chat Button
        let muteBtn = fabsContainer.querySelector('.cerb-mute-chat-fab');
        if (!muteBtn) {
            muteBtn = document.createElement('button');
            muteBtn.type = 'button';
            muteBtn.className = 'cerb-mute-chat-fab cerb-fab-btn';
            syncMuteFab(muteBtn);
            muteBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                toggleChatMute(FCADE);
            });
            fabsContainer.appendChild(muteBtn);
        } else {
            syncMuteFab(muteBtn);
        }
    });
}

// ============================================================================
// ROOM NOTICES / MOTD CONTROLS (Hide / Collapse Room Notices)
// ============================================================================
const dismissedMotds = new Set();
const restoredMotds = new Set();

function getActiveGameKey(wrapper) {
    const cw = wrapper?.closest('.channelWrapper');
    if (!cw) return 'global';
    const romNameEl = cw.querySelector('.channelInfo .name[title="Rom name"]');
    if (romNameEl?.textContent?.trim()) return romNameEl.textContent.trim().toLowerCase();
    const titleEl = cw.querySelector('.channelInfo .name.title');
    if (titleEl?.textContent?.trim()) return titleEl.textContent.trim().toLowerCase();
    return 'global';
}

function processMotdWrapper(wrapper) {
    if (!wrapper || !wrapper.classList.contains('motd')) return;

    if (CONFIG.hideNotices === 'hidden') {
        wrapper.style.display = 'none';
        return;
    }
    if (wrapper.style.display === 'none') {
        wrapper.style.display = '';
    }

    const gameKey = getActiveGameKey(wrapper);

    let dismissBtn = wrapper.querySelector('.cerb-motd-dismiss-btn');
    let collapsedBar = wrapper.querySelector('.cerb-motd-collapsed-bar');

    if (!dismissBtn) {
        dismissBtn = document.createElement('button');
        dismissBtn.type = 'button';
        dismissBtn.className = 'cerb-motd-dismiss-btn';
        dismissBtn.textContent = getLocaleString('hideMotd');
        dismissBtn.title = getLocaleString('hideMotd');
        dismissBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            dismissedMotds.add(gameKey);
            restoredMotds.delete(gameKey);
            wrapper.classList.add('cerb-motd-dismissed');
        });
        wrapper.appendChild(dismissBtn);
    } else {
        dismissBtn.textContent = getLocaleString('hideMotd');
    }

    if (!collapsedBar) {
        collapsedBar = document.createElement('div');
        collapsedBar.className = 'cerb-motd-collapsed-bar';
        collapsedBar.innerHTML = `
            <span class="cerb-motd-collapsed-title">${getLocaleString('motdCollapsed')}</span>
            <button type="button" class="cerb-motd-expand-btn">${getLocaleString('showMotd')}</button>
        `;
        collapsedBar.querySelector('.cerb-motd-expand-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            dismissedMotds.delete(gameKey);
            restoredMotds.add(gameKey);
            wrapper.classList.remove('cerb-motd-dismissed');
        });
        wrapper.appendChild(collapsedBar);
    } else {
        const titleEl = collapsedBar.querySelector('.cerb-motd-collapsed-title');
        const expandBtn = collapsedBar.querySelector('.cerb-motd-expand-btn');
        if (titleEl) titleEl.textContent = getLocaleString('motdCollapsed');
        if (expandBtn) expandBtn.textContent = getLocaleString('showMotd');
    }

    const isDismissed = (CONFIG.hideNotices === true)
        ? !restoredMotds.has(gameKey)
        : dismissedMotds.has(gameKey);

    wrapper.classList.toggle('cerb-motd-dismissed', isDismissed);
}

// ============================================================================
// UPDATE CHECKER & COMPACT TOP BANNER (Independent from .motd / hideNotices)
// ============================================================================
const updateState = {
    latestVersion: null,
    downloadUrl: null,
    dismissedVersion: null,
    lastCheck: 0
};

function isNewerVersion(latest, current) {
    if (!latest || !current) return false;
    const l = String(latest).replace(/^v/i, '').split('.').map(Number);
    const c = String(current).replace(/^v/i, '').split('.').map(Number);
    for (let i = 0; i < Math.max(l.length, c.length); i++) {
        const lVal = l[i] || 0;
        const cVal = c[i] || 0;
        if (lVal > cVal) return true;
        if (lVal < cVal) return false;
    }
    return false;
}

function isSafeHttpsUrl(url) {
    if (typeof url !== 'string' || !url.trim()) return false;
    try {
        return new URL(url.trim()).protocol === 'https:';
    } catch (_) {
        return false;
    }
}

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function loadUpdateCache() {
    try {
        if (typeof localStorage === 'undefined') return;
        const dismissed = localStorage.getItem(UPDATE_DISMISSED_KEY);
        if (dismissed) updateState.dismissedVersion = dismissed;
        const raw = localStorage.getItem(UPDATE_CACHE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') {
                if (typeof parsed.latestVersion === 'string') updateState.latestVersion = parsed.latestVersion;
                if (isSafeHttpsUrl(parsed.downloadUrl)) updateState.downloadUrl = parsed.downloadUrl.trim();
                if (typeof parsed.lastCheck === 'number') updateState.lastCheck = parsed.lastCheck;
            }
        }
    } catch (_) { }
}

function saveUpdateCache() {
    try {
        if (typeof localStorage === 'undefined') return;
        localStorage.setItem(UPDATE_CACHE_KEY, JSON.stringify({
            latestVersion: updateState.latestVersion,
            downloadUrl: updateState.downloadUrl,
            lastCheck: updateState.lastCheck
        }));
    } catch (_) { }
}

function dismissUpdateVersion(ver) {
    if (!ver) return;
    updateState.dismissedVersion = ver;
    try {
        if (typeof localStorage !== 'undefined') {
            localStorage.setItem(UPDATE_DISMISSED_KEY, ver);
        }
    } catch (_) { }
}

function hasActiveUpdate() {
    return Boolean(
        CONFIG.checkUpdates &&
        updateState.latestVersion &&
        isNewerVersion(updateState.latestVersion, CURRENT_VERSION) &&
        updateState.dismissedVersion !== updateState.latestVersion
    );
}

function injectUpdateBanners() {
    const active = hasActiveUpdate();
    const chatWrappers = document.querySelectorAll('.chatWrapper');

    if (!active) {
        document.querySelectorAll('.cerb-lite-update-banner').forEach(el => el.remove());
        chatWrappers.forEach(cw => cw.classList.remove('cerb-has-update-banner'));
        return;
    }

    const dlUrl = isSafeHttpsUrl(updateState.downloadUrl) ? updateState.downloadUrl.trim() : UPDATE_HOME_URL;
    const safeVer = escapeHtml(updateState.latestVersion);
    const safeDlUrl = escapeHtml(dlUrl);
    const safeHomeUrl = escapeHtml(UPDATE_HOME_URL);

    chatWrappers.forEach(cw => {
        cw.classList.add('cerb-has-update-banner');
        let banner = cw.querySelector('.cerb-lite-update-banner');
        if (banner && banner.dataset.version === updateState.latestVersion) return;

        if (!banner) {
            banner = document.createElement('div');
            banner.className = 'cerb-lite-update-banner';
            cw.insertBefore(banner, cw.firstChild);
        }
        banner.dataset.version = updateState.latestVersion;
        banner.innerHTML = `
            <div class="cerb-lite-update-info">
                <span>\u2B06\uFE0F <b>${escapeHtml(getLocaleString('updateAvailable'))} v${safeVer}</b></span>
                <a class="cerb-lite-update-link download" href="${safeDlUrl}" target="_blank" rel="noopener noreferrer">${escapeHtml(getLocaleString('updateDownload'))}</a>
                <a class="cerb-lite-update-link details" href="${safeHomeUrl}" target="_blank" rel="noopener noreferrer">${escapeHtml(getLocaleString('updateDetails'))}</a>
            </div>
            <button type="button" class="cerb-lite-update-close" title="${escapeHtml(getLocaleString('updateDismiss'))}" aria-label="${escapeHtml(getLocaleString('updateDismiss'))}">\u2715</button>
        `;
        const closeBtn = banner.querySelector('.cerb-lite-update-close');
        if (closeBtn) {
            closeBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                dismissUpdateVersion(updateState.latestVersion);
                injectUpdateBanners();
            });
        }
    });
}

async function checkForUpdates() {
    if (!CONFIG.checkUpdates) return;
    loadUpdateCache();
    if (hasActiveUpdate()) injectUpdateBanners();

    const now = Date.now();
    if (updateState.lastCheck && (now - updateState.lastCheck) < UPDATE_CHECK_TTL_MS) {
        return;
    }

    try {
        const res = await fetch(UPDATE_CHECK_URL);
        if (!res || !res.ok) return;
        const data = await res.json();
        if (data && typeof data.latestVersion === 'string' && /^v?\d+\.\d+\.\d+$/.test(data.latestVersion.trim())) {
            updateState.latestVersion = data.latestVersion.trim();
            updateState.downloadUrl = isSafeHttpsUrl(data.downloadUrl) ? data.downloadUrl.trim() : null;
            updateState.lastCheck = now;
            saveUpdateCache();
            injectUpdateBanners();
        }
    } catch (_) { }
}

// ============================================================================
// MUTATION OBSERVERS (Ultra-fast, batched DOM watching)
// ============================================================================
function attachObservers(FCADE) {
    injectChatButtons(FCADE);
    injectUpdateBanners();
    injectSidebarSearch();
    document.querySelectorAll('.messageWrapper.motd').forEach(processMotdWrapper);

    // 1. Observe Chat Content
    document.querySelectorAll('.chatContent:not([data-cerb-lite-observed])').forEach(chatContent => {
        chatContent.dataset.cerbLiteObserved = "true";
        const cw = chatContent.closest('.channelWrapper');

        scanChat(chatContent, FCADE);
        injectChatButtons(FCADE);

        const pendingWrappers = new Set();
        let chatTimer = null;

        const observer = new MutationObserver((mutations) => {
            if (isEcoSuspended()) {
                chatContent.dataset.cerbEcoDirty = "true";
                clearTimeout(chatTimer);
                pendingWrappers.clear();
                return;
            }
            let hasChanges = false;
            for (let i = 0; i < mutations.length; i++) {
                const mut = mutations[i];
                if (mut.type === 'childList') {
                    for (let j = 0; j < mut.addedNodes.length; j++) {
                        const node = mut.addedNodes[j];
                        if (node.nodeType === 1) {
                            if (node.classList?.contains('cerberus-injected-status') ||
                                node.classList?.contains('cerberus-injected-flag') ||
                                node.classList?.contains('cerberus-injected-rank') ||
                                node.classList?.contains('cerberus-injected-pingtext') ||
                                node.classList?.contains('cerb-lite-chal-alert') ||
                                node.classList?.contains('cerb-motd-dismiss-btn') ||
                                node.classList?.contains('cerb-motd-collapsed-bar')) continue;

                            if (node.classList?.contains('messageWrapper')) {
                                if (node.classList.contains('motd')) processMotdWrapper(node);
                                else pendingWrappers.add(node);
                                hasChanges = true;
                            } else {
                                const w = node.closest('.messageWrapper');
                                if (w) {
                                    if (w.classList.contains('motd')) processMotdWrapper(w);
                                    else pendingWrappers.add(w);
                                    hasChanges = true;
                                }
                            }
                        }
                    }
                }
            }

            if (hasChanges) {
                clearTimeout(chatTimer);
                chatTimer = setTimeout(() => {
                    if (isEcoSuspended()) {
                        chatContent.dataset.cerbEcoDirty = "true";
                        pendingWrappers.clear();
                        return;
                    }
                    const globalUsers = FCADE?.globalUsers || {};
                    const activeUsersMap = getActiveUsersMap(FCADE, cw);
                    const wasAtBottom = chatContent.scrollHeight - (chatContent.scrollTop + chatContent.clientHeight) < 150;

                    pendingWrappers.forEach(w => {
                        if (w.classList.contains('motd')) processMotdWrapper(w);
                        else processChatMessage(w, globalUsers, activeUsersMap, FCADE);
                    });
                    pendingWrappers.clear();

                    if (wasAtBottom) {
                        chatContent.scrollTop = chatContent.scrollHeight;
                        setTimeout(() => { if (chatContent) chatContent.scrollTop = chatContent.scrollHeight; }, 50);
                    }
                }, 100);
            }
        });

        observer.observe(chatContent, { childList: true, subtree: true });
    });

    function isCerberusLiteNode(node) {
        if (!node || node.nodeType !== 1) return false;
        const cls = typeof node.className === 'string' ? node.className : (node.className?.baseVal || '');
        if (cls.includes('cerb-') || cls.includes('cerberus-')) return true;
        return Boolean(node.closest?.('.cerberus-ping-text, .cerb-player-search-container, .cerb-fabs-container'));
    }

    // 2. Observe Sidebar User List
    document.querySelectorAll('.usersListWrapper:not([data-cerb-lite-observed])').forEach(sidebar => {
        sidebar.dataset.cerbLiteObserved = "true";
        const cw = sidebar.closest('.channelWrapper');

        scanSidebar(sidebar, FCADE);

        const pendingItems = new Set();
        const pendingMatches = new Set();
        let sidebarTimer = null;

        const observer = new MutationObserver((mutations) => {
            if (isEcoSuspended()) {
                sidebar.dataset.cerbEcoDirty = "true";
                clearTimeout(sidebarTimer);
                pendingItems.clear();
                pendingMatches.clear();
                return;
            }
            let hasChanges = false;
            for (let i = 0; i < mutations.length; i++) {
                const mut = mutations[i];
                const target = mut.target;
                if (!target || target.nodeType !== 1) continue;

                if (mut.type === 'attributes') {
                    // Only react to native Fightcade ping image updates
                    if (target.classList?.contains('ping')) {
                        const item = target.closest('.userItem');
                        if (item) {
                            pendingItems.add(item);
                            hasChanges = true;
                        }
                    }
                    continue;
                }

                if (isCerberusLiteNode(target)) continue;

                if (mut.type === 'childList') {
                    for (let j = 0; j < mut.addedNodes.length; j++) {
                        const node = mut.addedNodes[j];
                        if (node.nodeType === 1 && !isCerberusLiteNode(node)) {
                            if (node.classList?.contains('userItem')) {
                                pendingItems.add(node);
                                hasChanges = true;
                            } else if (node.classList?.contains('matchItem')) {
                                pendingMatches.add(node);
                                hasChanges = true;
                            } else {
                                const item = node.closest('.userItem');
                                if (item) {
                                    pendingItems.add(item);
                                    hasChanges = true;
                                } else {
                                    const match = node.closest('.matchItem');
                                    if (match) {
                                        pendingMatches.add(match);
                                        hasChanges = true;
                                    }
                                }
                            }
                        }
                    }
                }
            }

            if (hasChanges) {
                clearTimeout(sidebarTimer);
                sidebarTimer = setTimeout(() => {
                    if (isEcoSuspended()) {
                        sidebar.dataset.cerbEcoDirty = "true";
                        pendingItems.clear();
                        pendingMatches.clear();
                        return;
                    }
                    pendingItems.forEach(item => processSidebarUser(item));
                    pendingItems.clear();
                    if (pendingMatches.size > 0) {
                        const lowerTerm = (cw && cw._cerbLiteSearchTerm) ? cw._cerbLiteSearchTerm : '';
                        pendingMatches.forEach(match => filterSidebarMatchItem(match, lowerTerm));
                        pendingMatches.clear();
                    }
                    if (cw) syncChatPingsFromUsers(cw, FCADE);
                }, 100);
            }
        });

        observer.observe(sidebar, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'title'] });
    });
}

function applyNativeCrashGuards(FCADE) {
    const vueTargets = [
        FCADE?.constructor,
        FCADE?.constructor?.super,
        typeof window !== 'undefined' ? window.Vue : null
    ].filter(Boolean);

    for (const V of vueTargets) {
        if (typeof V.set === 'function' && !V._cerbSetPatched) {
            const origSet = V.set;
            V.set = function (target, key, val) {
                if (!target || typeof target !== 'object') return val;
                return origSet.call(this, target, key, val);
            };
            V._cerbSetPatched = true;
        }
    }

    if (FCADE && typeof FCADE.onUserAwayStateChanges === 'function' && !FCADE.onUserAwayStateChanges._cerbPatched) {
        const origOnUserAway = FCADE.onUserAwayStateChanges;
        FCADE.onUserAwayStateChanges = function (username, isAway, channelname) {
            if (!this.globalUsers || !username) return;
            const validKey = this.globalUsers[username] ? username : (this.globalUsers[username.toLowerCase()] ? username.toLowerCase() : null);
            if (!validKey) return;
            return origOnUserAway.call(this, validKey, isAway, channelname);
        };
        FCADE.onUserAwayStateChanges._cerbPatched = true;
    }
}

function clearAllChannelSearches() {
    document.querySelectorAll('.channelWrapper').forEach(cw => {
        cw._cerbLiteSearchTerm = '';
        const input = cw.querySelector('.cerb-player-search-input');
        const clearBtn = cw.querySelector('.cerb-player-search-clear');
        if (input && input.value) input.value = '';
        if (clearBtn) clearBtn.style.display = 'none';
        const sidebar = cw.querySelector('.usersListWrapper');
        if (sidebar) filterSidebarUsers(sidebar, '');
    });
}

function blockAnalyticsAndTagManager() {
    if (!CONFIG.blockAnalytics || window.cerbAnalyticsBlocked) return;
    window.cerbAnalyticsBlocked = true;

    window.ga = function () { };
    window.gtag = function () { };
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

    if (window.fetch) {
        const origFetch = window.fetch;
        window.fetch = function (input) {
            const url = typeof input === 'string' ? input : (input && input.url ? input.url : '');
            if (isAnalyticsUrl(url)) {
                return Promise.resolve(new Response('', { status: 200, statusText: 'Blocked by Cerberus Lite' }));
            }
            return origFetch.apply(this, arguments);
        };
    }

    if (window.XMLHttpRequest) {
        const origOpen = window.XMLHttpRequest.prototype.open;
        window.XMLHttpRequest.prototype.open = function (method, url) {
            if (isAnalyticsUrl(url)) this.__blockedByCerberus = true;
            return origOpen.apply(this, arguments);
        };
        const origSend = window.XMLHttpRequest.prototype.send;
        window.XMLHttpRequest.prototype.send = function () {
            if (this.__blockedByCerberus) return;
            return origSend.apply(this, arguments);
        };
    }

    const origAppendChild = Element.prototype.appendChild;
    Element.prototype.appendChild = function (child) {
        if (child && child.tagName === 'SCRIPT' && child.src && isAnalyticsUrl(child.src)) {
            return child;
        }
        return origAppendChild.apply(this, arguments);
    };

    const origInsertBefore = Element.prototype.insertBefore;
    Element.prototype.insertBefore = function (newNode) {
        if (newNode && newNode.tagName === 'SCRIPT' && newNode.src && isAnalyticsUrl(newNode.src)) {
            return newNode;
        }
        return origInsertBefore.apply(this, arguments);
    };
}

function runLightWatchdog(FCADE) {
    if (isEcoSuspended()) return;
    try {
        if (CONFIG.unlockThemes && document.querySelector('.frontendOptions select.selectValue[disabled], .frontendOptions .option[disabled]')) {
            unlockThemes(FCADE);
        }
        if (CONFIG.showChatButtons && document.querySelectorAll('.chatWrapper').length > document.querySelectorAll('.cerb-fabs-container').length) {
            injectChatButtons(FCADE);
        }
        if (hasActiveUpdate() && document.querySelectorAll('.chatWrapper').length > document.querySelectorAll('.cerb-lite-update-banner').length) {
            injectUpdateBanners();
        }
        if (CONFIG.showPlayerSearch && document.querySelectorAll('.channelWrapper').length > document.querySelectorAll('.cerb-player-search-container').length) {
            injectSidebarSearch();
        }
        if (document.querySelector('.chatContent:not([data-cerb-lite-observed]), .usersListWrapper:not([data-cerb-lite-observed])')) {
            attachObservers(FCADE);
        }
        const motds = document.querySelectorAll('.messageWrapper.motd');
        for (let i = 0; i < motds.length; i++) {
            const m = motds[i];
            if (CONFIG.hideNotices === 'hidden') {
                if (m.style.display !== 'none') processMotdWrapper(m);
            } else if (!m.querySelector('.cerb-motd-dismiss-btn')) {
                processMotdWrapper(m);
            }
        }
    } catch (_) { }
}

// ============================================================================
// INITIALIZATION
// ============================================================================
function initCerberusLite(FCADE) {
    console.log('[Cerberus Lite] Initializing performance edition...');

    blockAnalyticsAndTagManager();
    applyNativeCrashGuards(FCADE);
    injectStyles();

    if (CONFIG.replaceSidebarPing) {
        document.body.classList.add('cerb-hide-sidebar-ping');
    }

    setupEcoMode(FCADE);
    unlockThemes(FCADE);
    setupThemeListener(FCADE);

    // Apply saved theme from cerberus_data.json
    const savedTheme = loadSelectedTheme();
    if (savedTheme) {
        setTimeout(() => applyTheme(savedTheme, FCADE), 400);
        setTimeout(() => applyTheme(savedTheme, FCADE), 1200);
    }

    injectChatButtons(FCADE);
    loadUpdateCache();
    injectUpdateBanners();
    injectSidebarSearch();
    attachObservers(FCADE);
    setTimeout(() => { checkForUpdates(); }, 2500);

    // Immediate UI refresh when clicking channel tabs
    if (!window._cerbLiteChannelClickListener) {
        window._cerbLiteChannelClickListener = true;
        document.addEventListener('click', (e) => {
            if (e.target && e.target.closest && e.target.closest('.channelItem')) {
                setTimeout(() => {
                    clearAllChannelSearches();
                    injectChatButtons(FCADE);
                    injectUpdateBanners();
                    injectSidebarSearch();
                    attachObservers(FCADE);
                    document.querySelectorAll('.messageWrapper.motd').forEach(processMotdWrapper);
                }, 120);
            }
        }, true);
    }

    // Light watchdog pass: skips DOM work when Eco Mode is active or views are already wired
    setInterval(() => runLightWatchdog(FCADE), 4000);

    console.log('[Cerberus Lite] Running cleanly with maximum performance.');
}

module.exports = (FCADE) => {
    try {
        if (isFullCerberusPresent()) {
            console.log('[Cerberus Lite] Inactive: "cerberus.js" or full Cerberus detected.');
            return;
        }
        if (window._cerberusLiteActive) return;
        window._cerberusLiteActive = true;

        initCerberusLite(FCADE);
    } catch (e) {
        console.error('[Cerberus Lite] Fatal error:', e);
    }
};
