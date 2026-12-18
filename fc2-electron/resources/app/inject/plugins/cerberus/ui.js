// cerberus/ui.js

const { t, isNewerVersion, escapeHtml, isSafeHttpsUrl, executeChatCommand, normalizeUsername, isSystemUser, getActiveChannelWrapper, getActiveGameId, executeChatMacro } = require('./utils.js');
const { AVAILABLE_COUNTRIES, CURRENT_VERSION, COUNTRY_NAME_TO_CODE } = require('./constants.js');

function createIconSpan(className, width, height, bgUrl, title, bgRepeat) {
    const el = document.createElement('span'); el.className = className;
    const style = { width, height, display: 'inline-block', backgroundImage: `url('${bgUrl}')`, backgroundSize: 'contain', marginLeft: '5px', verticalAlign: 'middle' };
    if (bgRepeat) style.backgroundRepeat = bgRepeat; Object.assign(el.style, style); el.title = title; return el;
}

function createFlagElement(country) { return createIconSpan('flagWrapper cerberus-injected-flag', '20px', '14px', `static/flags/${country.iso_code.toLowerCase()}.png`, country.full_name, 'no-repeat'); }
function createPingElement(src, title) { return createIconSpan('pingWrapper cerberus-injected-pingbar', '15px', '15px', src, title); }
function createRankElement(src, title) { return createIconSpan('rankWrapper cerberus-injected-rank', '15px', '15px', src, title); }
function resolvePingNetType({ pingSrc = '', pingTitle = '', userObj = null, isWifiClass = false } = {}) {
    const src = String(pingSrc || '').toLowerCase();
    const title = String(pingTitle || '').toLowerCase();
    if (
        Boolean(userObj?.proxy) ||
        src.includes('relay') || src.includes('vpn') || src.includes('turn') ||
        title.includes('relay') || title.includes('vpn') || title.includes('proxy')
    ) {
        return 'vpn';
    }
    if (
        Boolean(userObj?.wlan) ||
        isWifiClass ||
        src.includes('wlan') || src.includes('wifi') ||
        title.includes('wifi') || title.includes('wi-fi') || title.includes('wireless')
    ) {
        return 'wifi';
    }
    if (userObj?.connection) {
        const conn = String(userObj.connection).toLowerCase().trim();
        if (conn === 'cable' || conn === 'wifi' || conn === 'vpn') return conn;
    }
    return 'cable';
}

function getPingVisualInfo(minPing, netType = 'cable') {
    if (netType === 'vpn') return '#f87171';
    if (netType === 'wifi') return (minPing !== null && minPing > 90) ? '#f87171' : '#fbbf24';
    if (minPing !== null && minPing < 60) return '#4ade80';
    if (minPing !== null && minPing > 90) return '#f87171';
    return '#94a3b8';
}

function updatePingTextElement(el, minPing, netType = 'cable', color = null, tooltipText = null, pingRangeText = null) {
    if (!el) return;
    const resolvedNetType = netType || 'cable';
    const resolvedColor = color || getPingVisualInfo(minPing, resolvedNetType);

    if (el.style.color !== resolvedColor) el.style.color = resolvedColor;

    const netLabel = (typeof t === 'function' ? t(`settings.connectionTypes.${resolvedNetType}`) : null) || (resolvedNetType === 'cable' ? 'Cable' : (resolvedNetType === 'wifi' ? 'Wi-Fi' : 'VPN'));
    const pingHover = pingRangeText || (minPing !== null ? `${minPing}ms` : '');
    const desiredTitle = tooltipText || (pingHover ? `${netLabel} (${pingHover})` : netLabel);
    if (el.title !== desiredTitle) el.title = desiredTitle;

    let netIcon = el.querySelector('.cerb-net-icon');
    if (!netIcon) {
        netIcon = document.createElement('span');
        el.insertBefore(netIcon, el.firstChild);
    }
    const netClass = `cerb-net-icon cerb-net-${resolvedNetType}`;
    if (netIcon.className !== netClass) netIcon.className = netClass;
    if (netIcon.style.backgroundColor !== resolvedColor) netIcon.style.backgroundColor = resolvedColor;

    let numSpan = el.querySelector('.cerb-ping-num');
    if (!numSpan) {
        numSpan = document.createElement('span');
        numSpan.className = 'cerb-ping-num';
        el.appendChild(numSpan);
    }
    const desiredText = minPing !== null ? `${minPing}ms` : '';
    if (numSpan.textContent !== desiredText) numSpan.textContent = desiredText;
}

function createPingTextElement(minPing, netType = 'cable', color = null, tooltipText = null, pingRangeText = null) {
    const text = document.createElement('span');
    text.className = 'cerberus-ping-text cerberus-injected-pingtext';
    Object.assign(text.style, {
        fontSize: '11px',
        fontWeight: '500',
        fontVariantNumeric: 'tabular-nums',
        marginLeft: '5px',
        verticalAlign: 'middle',
        display: 'inline-flex',
        alignItems: 'center'
    });
    updatePingTextElement(text, minPing, netType, color, tooltipText, pingRangeText);
    return text;
}
function createStatusElement(state) {
    const status = document.createElement('div'); status.className = `statusWrapper cerberus-injected-status`;
    let color = '#f87171'; let shadow = 'rgba(248, 113, 113, 0.3)'; let title = t('status.offline');
    if (state === 'online') { color = '#4ade80'; shadow = 'rgba(74, 222, 128, 0.3)'; title = t('status.online'); } else if (state === 'away') { color = '#fbbf24'; shadow = 'rgba(251, 191, 36, 0.3)'; title = t('status.away'); }
    status.title = title;
    Object.assign(status.style, { width: '8px', height: '8px', display: 'inline-block', borderRadius: '50%', backgroundColor: color, marginRight: '5px', flexShrink: '0', boxShadow: `0 0 2px ${shadow}`, verticalAlign: 'middle' });
    return status;
}
function getRankBadgeIcon(numericRank) {
    return '';
}

function getRankBadgeText(numericRank) {
    const icon = getRankBadgeIcon(numericRank);
    return t('settings.rankBadgeFormat', { icon, rank: numericRank });
}

function getTagDotMeta(tags, tagDefs) {
    if (!Array.isArray(tags) || tags.length === 0) return null;
    const toneMap = {};
    (tagDefs || []).forEach(d => { toneMap[d.id] = d.tone; });
    let bestTone = 'info';
    for (const id of tags) {
        const tone = toneMap[id] || 'warning';
        if (tone === 'danger') { bestTone = 'danger'; break; }
        if (tone === 'warning') bestTone = 'warning';
        else if (tone === 'positive' && bestTone === 'info') bestTone = 'positive';
    }
    const labels = tags.map(id => (typeof t === 'function' ? t(`profile.tags.${id}`) : null) || id);
    const prefix = (typeof t === 'function' ? t('profile.tagsTitle') : null) || 'Marcações';
    return { tone: bestTone, title: `${prefix}: ${labels.join(', ')}` };
}

function updateTagDotElement(dot, tags, tagDefs) {
    const meta = getTagDotMeta(tags, tagDefs);
    if (!dot || !meta) return false;
    const cls = `cerb-user-tag-dot ${meta.tone}`;
    if (dot.className !== cls) dot.className = cls;
    if (dot.title !== meta.title) dot.title = meta.title;
    const countText = String(tags.length);
    if (dot.dataset.tagCount !== countText) dot.dataset.tagCount = countText;
    if (dot.textContent !== '') dot.textContent = '';
    return true;
}

function createTagDotElement(tags, tagDefs) {
    const dot = document.createElement('span');
    updateTagDotElement(dot, tags, tagDefs);
    return dot;
}

const GUARD_SHIELD_SVG = '<svg viewBox="0 0 24 24" width="9" height="9" fill="#0f172a" stroke="#38bdf8" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>';
const RUNAHEAD_FF_SVG = '<svg viewBox="0 0 24 24" width="9" height="9" fill="none" stroke="#fbbf24" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="13 17 18 12 13 7"/><polyline points="6 17 11 12 6 7"/></svg>';

function syncGuardAvatarIndicator(avatarWrap, hasGuard, hasRunahead = false) {
    if (!avatarWrap) return;
    const mode = hasGuard ? 'guard' : (hasRunahead ? 'runahead' : null);
    const existing = avatarWrap.querySelector('.cerb-guard-avatar-badge');
    if (mode === 'guard') {
        if (!avatarWrap.classList.contains('cerb-guard-avatar')) avatarWrap.classList.add('cerb-guard-avatar');
        if (avatarWrap.classList.contains('cerb-ra-avatar')) avatarWrap.classList.remove('cerb-ra-avatar');
        const badge = existing || document.createElement('span');
        if (badge.dataset?.mode !== 'guard') {
            badge.className = 'cerb-guard-avatar-badge';
            badge.title = 'FBNeo Guard';
            badge.innerHTML = GUARD_SHIELD_SVG;
            if (badge.dataset) badge.dataset.mode = 'guard';
        }
        if (!existing) avatarWrap.appendChild(badge);
    } else if (mode === 'runahead') {
        if (avatarWrap.classList.contains('cerb-guard-avatar')) avatarWrap.classList.remove('cerb-guard-avatar');
        if (!avatarWrap.classList.contains('cerb-ra-avatar')) avatarWrap.classList.add('cerb-ra-avatar');
        const badge = existing || document.createElement('span');
        if (badge.dataset?.mode !== 'runahead') {
            badge.className = 'cerb-guard-avatar-badge ra';
            badge.title = 'Runahead';
            badge.innerHTML = RUNAHEAD_FF_SVG;
            if (badge.dataset) badge.dataset.mode = 'runahead';
        }
        if (!existing) avatarWrap.appendChild(badge);
    } else {
        if (avatarWrap.classList.contains('cerb-guard-avatar')) avatarWrap.classList.remove('cerb-guard-avatar');
        if (avatarWrap.classList.contains('cerb-ra-avatar')) avatarWrap.classList.remove('cerb-ra-avatar');
        if (existing) existing.remove();
    }
}

function createRankBadge(numericRank) {
    const badge = document.createElement('span'); badge.className = 'cerb-rank-badge';
    Object.assign(badge.style, { fontSize: '12px', fontWeight: '500', color: '#fbbf24', fontVariantNumeric: 'tabular-nums', backgroundColor: 'transparent', border: 'none', padding: '0', marginRight: '5px', verticalAlign: 'middle', display: 'inline-block', flexShrink: '0', whiteSpace: 'nowrap' });
    badge.textContent = getRankBadgeText(numericRank);
    badge.title = t('settings.rankBadgeTitle', { rank: numericRank });
    return badge;
}

function createPositionDeltaElement(delta, t) {
    if (!delta || delta.status === 'initial' || !delta.text) return null;
    const badge = document.createElement('span');
    badge.className = `cerb-pos-delta cerb-pos-${delta.status}`;
    badge.textContent = delta.text;
    if (delta.status === 'up') {
        badge.title = t ? t('elo.posDeltaUp', { diff: delta.diff, prev: delta.previousPos, curr: delta.currentPos }) : `Subiu ${delta.diff} posições`;
    } else if (delta.status === 'down') {
        badge.title = t ? t('elo.posDeltaDown', { diff: Math.abs(delta.diff), prev: delta.previousPos, curr: delta.currentPos }) : `Caiu ${Math.abs(delta.diff)} posições`;
    } else {
        badge.title = t ? t('elo.posDeltaSame', { curr: delta.currentPos }) : 'Mesma posição';
    }
    return badge;
}

function injectStyles() {
    if (document.getElementById('cerberusStyles')) return;
    const style = document.createElement('style'); style.id = 'cerberusStyles';
    style.textContent = `
        :root {
            --cerb-surface: rgba(18, 22, 31, 0.98);
            --cerb-surface-panel: rgba(22, 27, 38, 0.98);
            --cerb-surface-subtle: rgba(255, 255, 255, 0.03);
            --cerb-border: rgba(255, 255, 255, 0.1);
            --cerb-border-subtle: rgba(255, 255, 255, 0.07);
            --cerb-text-muted: #94a3b8;
            --cerb-ease: cubic-bezier(0.22, 1, 0.36, 1);
        }
        .cerb-section-children.cerb-disabled { opacity: 0.55; pointer-events: none; user-select: none; }
        /* [CERBERUS] Eco Mode: Low GPU / CPU consumption when window loses focus */
        body.cerb-eco-mode *,
        body.cerb-eco-mode *::before,
        body.cerb-eco-mode *::after {
            animation-play-state: paused !important;
            transition: none !important;
        }
        body.cerb-eco-mode .cerb-sync-btn.syncing {
            animation: none !important;
            box-shadow: none !important;
        }
        body.cerb-eco-mode .cerb-sync-btn.syncing .cerb-spin-icon {
            animation: none !important;
        }
        body.cerb-eco-mode .usersListWrapper .userItem:not([data-cerberus-processed="true"]),
        body.cerb-eco-mode .matchesList .matchItem:not([data-cerberus-processed="true"]),
        body.cerb-eco-mode .chatContent .messageWrapper:not([data-cerberus-processed="true"]) {
            animation: none !important;
        }
        body.cerb-filters-active .usersListWrapper .userItem:not([data-cerberus-processed="true"]) {
            animation: none !important;
        }
        @keyframes cerbAntiFlash { 0%, 99% { opacity: 0; max-height: 0px; padding: 0px; margin: 0px; overflow: hidden; } 100% { opacity: 1; max-height: 500px; } }
        .usersListWrapper .userItem:not([data-cerberus-processed="true"]), .matchesList .matchItem:not([data-cerberus-processed="true"]), .chatContent .messageWrapper:not([data-cerberus-processed="true"]) { animation: cerbAntiFlash 0.35s forwards; }
        .cerb-pos-delta { font-size: 10px; font-weight: 600; font-variant-numeric: tabular-nums; padding: 1px 4px; border-radius: 4px; margin-right: 4px; display: inline-block; vertical-align: middle; line-height: 1.2; cursor: default; user-select: none; letter-spacing: 0.2px; }
        .cerb-pos-delta.cerb-pos-up { color: #4ade80; background: rgba(74, 222, 128, 0.12); border: 1px solid rgba(74, 222, 128, 0.25); }
        .cerb-pos-delta.cerb-pos-down { color: #f87171; background: rgba(248, 113, 113, 0.12); border: 1px solid rgba(248, 113, 113, 0.25); }
        .cerb-pos-delta.cerb-pos-same { color: #94a3b8; background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(255, 255, 255, 0.1); }
        #settingsTab textarea::selection, #settingsTab input::selection { background: var(--accentColor, rgba(100, 149, 237, 0.5)); color: var(--mainColor-darker, #fff); }
        #settingsTab textarea::-moz-selection, #settingsTab input::-moz-selection { background: var(--accentColor, rgba(100, 149, 237, 0.5)); color: var(--mainColor-darker, #fff); }
        @keyframes cerbSpin { 100% { transform: rotate(360deg); } }
        @keyframes cerbPulseGlow { 0%, 100% { border-color: rgba(250, 204, 21, 0.3); } 50% { border-color: rgba(250, 204, 21, 0.6); } }
        .cerb-sync-btn { transition: width 0.3s ease, border-radius 0.3s ease, background 0.2s ease, padding 0.3s ease; margin-left: 8px; }
        .cerb-sync-btn.syncing { width: auto !important; min-width: 28px; border-radius: 14px !important; background: rgba(250, 204, 21, 0.08) !important; border: 1px solid rgba(250, 204, 21, 0.3) !important; padding: 0 10px !important; cursor: pointer !important; opacity: 1 !important; animation: cerbPulseGlow 2.5s ease-in-out infinite; }
        .cerb-sync-btn.syncing .cerb-spin-icon { display: inline-block; width: 12px; height: 12px; border: 2px solid rgba(250, 204, 21, 0.25); border-top-color: #facc15; border-radius: 50%; animation: cerbSpin 0.7s linear infinite; vertical-align: middle; flex-shrink: 0; }
        .cerb-sync-btn .cerb-sync-progress { font-size: 11px; color: #facc15; font-weight: 600; font-variant-numeric: tabular-nums; vertical-align: middle; letter-spacing: 0.3px; white-space: nowrap; margin-left: 5px; }
        .cerb-sync-btn:hover:not(.syncing) { background: rgba(255,255,255,0.1) !important; }
        .cerb-sync-btn.syncing:hover { background: rgba(239, 68, 68, 0.12) !important; border-color: rgba(239, 68, 68, 0.4) !important; animation: none; }
        .cerb-sync-btn.syncing:hover .cerb-spin-icon { border-top-color: #f87171; border-color: rgba(239, 68, 68, 0.25); }
        @keyframes cerbBlockPulse { 0% { background-color: rgba(239, 68, 68, 0.25); box-shadow: inset 3px 0 0px #ef4444; } 50% { background-color: rgba(239, 68, 68, 0.05); box-shadow: inset 3px 0 0px #ef4444; } 100% { background-color: transparent; box-shadow: none; } }
        .cerberus-anim-block-pulse { animation: cerbBlockPulse 2s ease-in-out 2 forwards !important; }
        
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
            transition: opacity 0.18s var(--cerb-ease), transform 0.18s var(--cerb-ease), background-color 0.18s var(--cerb-ease), border-color 0.18s var(--cerb-ease), color 0.18s var(--cerb-ease), box-shadow 0.18s var(--cerb-ease);
            box-shadow: 0 2px 6px rgba(0,0,0,0.25);
            border-radius: 4px;
            opacity: 0.6;
            box-sizing: border-box;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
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
        .cerb-queue-fab {
            background: rgba(20, 20, 26, 0.45);
            border: 1px solid var(--accentColor, rgba(99, 102, 241, 0.25));
            color: var(--accentColor, #a5b4fc);
        }
        .cerb-queue-fab:hover {
            background: rgba(99, 102, 241, 0.2);
            color: #fff;
            border-color: var(--accentColor, #818cf8);
        }
        .cerb-queue-fab[data-live="true"] {
            border-color: rgba(74, 222, 128, 0.5);
            color: #4ade80;
            background: rgba(74, 222, 128, 0.12);
            opacity: 0.8;
        }
        .cerb-queue-fab[data-live="true"]:hover {
            border-color: rgba(74, 222, 128, 0.85);
            color: #fff;
            background: rgba(74, 222, 128, 0.22);
            opacity: 1;
        }
        .cerb-sim-fab {
            background: rgba(20, 20, 26, 0.45);
            border: 1px solid var(--accentColor, rgba(99, 102, 241, 0.25));
            color: var(--accentColor, #a5b4fc);
        }
        .cerb-sim-fab:hover {
            background: rgba(99, 102, 241, 0.2);
            color: #fff;
            border-color: var(--accentColor, #818cf8);
        }
        
        .q-live-btn { border: 1px solid rgba(255,255,255,0.1); border-radius: 4px; padding: 5px 10px; font-size: 11px; font-weight: bold; cursor: pointer; transition: background-color 0.18s var(--cerb-ease), border-color 0.18s var(--cerb-ease), color 0.18s var(--cerb-ease); color: white; }
        .q-live-btn.on { background: rgba(34, 197, 94, 0.2); border-color: rgba(34, 197, 94, 0.5); }
        .q-live-btn.on:hover { background: rgba(34, 197, 94, 0.3); }
        .q-live-btn.off { background: rgba(239, 68, 68, 0.2); border-color: rgba(239, 68, 68, 0.5); }
        .q-live-btn.off:hover { background: rgba(239, 68, 68, 0.3); }
        .cerb-motd-update-notice { background: rgba(245, 158, 11, 0.12); border-left: 3px solid #f59e0b; padding: 10px 15px; margin-top: 15px; border-radius: 6px; color: #fef3c7; font-size: 13px; display: inline-block; width: calc(100% - 10px); box-sizing: border-box; line-height: 1.4; }
        .chatWrapper.cerb-has-update-banner .chatContent { top: 34px !important; }
        .cerb-update-banner { position: absolute; top: 0; left: 0; right: 0; height: 34px; z-index: 15; display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 0 12px; box-sizing: border-box; background: linear-gradient(90deg, rgba(245, 158, 11, 0.22), rgba(180, 83, 9, 0.16)); border-bottom: 1px solid rgba(251, 191, 36, 0.35); color: #fde68a; font-size: 12px; }
        .cerb-update-info { display: flex; align-items: center; gap: 8px; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .cerb-update-link { font-weight: 600; text-decoration: underline; cursor: pointer; flex-shrink: 0; }
        .cerb-update-link.download { color: #4ade80; }
        .cerb-update-link.details { color: #93c5fd; }
        .cerb-update-close { background: transparent; border: none; color: #fde68a; opacity: 0.75; cursor: pointer; font-size: 13px; line-height: 1; padding: 2px 6px; flex-shrink: 0; }
        .cerb-update-close:hover { opacity: 1; color: #ffffff; }
        .cerb-motd-remote-notice { padding: 10px 15px; margin-top: 10px; border-radius: 4px; font-size: 13px; display: inline-block; width: calc(100% - 10px); box-sizing: border-box; line-height: 1.4; word-break: break-word; }
        .cerb-motd-remote-notice.info { background: rgba(56, 189, 248, 0.15); border-left: 4px solid #38bdf8; color: #bae6fd; }
        .cerb-motd-remote-notice.warning { background: rgba(251, 191, 36, 0.15); border-left: 4px solid #fbbf24; color: #fef08a; }
        .cerb-motd-remote-notice.success { background: rgba(74, 222, 128, 0.15); border-left: 4px solid #4ade80; color: #bbf7d0; }
        .cerb-motd-remote-notice a { color: #a3bffa; text-decoration: underline; margin-left: 10px; font-weight: bold; }
        .cerb-motd-remote-notice a:hover { color: #ffffff; }
        .messageWrapper.motd { position: relative !important; }
        .messageWrapper.motd.cerb-motd-dismissed .motd { display: none !important; }
        .messageWrapper.motd.cerb-motd-dismissed .cerb-motd-dismiss-btn { display: none !important; }
        .messageWrapper.motd.cerb-motd-dismissed .cerb-motd-collapsed-bar { display: flex !important; }
        .messageWrapper.motd:not(.cerb-motd-dismissed) .cerb-motd-collapsed-bar { display: none !important; }
        .messageWrapper.motd:not(.cerb-motd-dismissed) .cerb-motd-dismiss-btn { display: block !important; }
        .cerb-motd-dismiss-btn {
            position: absolute;
            top: 4px;
            right: 6px;
            background: rgba(0, 0, 0, 0.25);
            border: 1px solid rgba(255, 255, 255, 0.08);
            color: #9ca3af;
            font-size: 10px;
            font-weight: 500;
            padding: 2px 6px;
            border-radius: 3px;
            cursor: pointer;
            z-index: 10;
            opacity: 0.55;
            transition: opacity 0.18s var(--cerb-ease), background-color 0.18s var(--cerb-ease), border-color 0.18s var(--cerb-ease), color 0.18s var(--cerb-ease);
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
            border-left: 2px solid var(--accentColor, rgba(99, 102, 241, 0.4));
            padding: 3px 8px;
            border-radius: 4px;
            font-size: 10px;
            color: #71717a;
            margin: 2px 0;
        }
        .cerb-motd-expand-btn {
            background: transparent;
            border: none;
            color: var(--accentColor, #818cf8);
            font-size: 10px;
            font-weight: 500;
            text-decoration: underline;
            cursor: pointer;
            padding: 0 4px;
            transition: color 0.2s ease;
        }
        .cerb-motd-expand-btn:hover {
            color: #ffffff;
        }
        
        #cerberusSimulatorWindow {
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            width: 490px;
            max-width: calc(100vw - 16px);
            max-height: calc(100vh - 24px);
            background: var(--cerb-surface-panel);
            border: 1px solid var(--cerb-border);
            border-radius: 12px;
            box-shadow: 0 16px 36px rgba(0, 0, 0, 0.6);
            z-index: 100001;
            display: flex;
            flex-direction: column;
            overflow: hidden;
            color: #f1f5f9;
            font-family: inherit;
        }
        .sim-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 10px 16px;
            background: rgba(255, 255, 255, 0.07);
            border-bottom: 1px solid rgba(255, 255, 255, 0.12);
            cursor: move;
            user-select: none;
        }
        .sim-title { font-weight: bold; font-size: 13px; color: #fff; }
        .sim-close { background: none; border: none; font-size: 20px; color: #cbd5e1; cursor: pointer; line-height: 1; }
        .sim-close:hover { color: #f87171; }
        .sim-body { padding: 14px; max-height: 80vh; overflow-y: auto; }
        .sim-controls-grid { display: flex; align-items: center; margin-bottom: 12px; }
        .sim-player-box { flex: 1; background: rgba(255, 255, 255, 0.05); padding: 8px 10px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.1); }
        .sim-box-title { font-size: 11px; font-weight: bold; color: #cbd5e1; margin-bottom: 6px; }
        .sim-input-row { display: flex; margin-bottom: 6px; }
        .sim-input-row .sim-select { margin-right: 6px; }
        .sim-select, .sim-input {
            background: rgba(16, 22, 32, 0.7);
            border: 1px solid rgba(255, 255, 255, 0.18);
            color: #fff;
            padding: 4px 6px;
            border-radius: 4px;
            font-size: 11px;
            box-sizing: border-box;
        }
        .sim-select { flex: 1.2; width: 60%; }
        .sim-input { width: 40%; text-align: center; }
        .sim-btn-secondary {
            width: 100%;
            background: rgba(99, 102, 241, 0.25);
            border: 1px solid rgba(99, 102, 241, 0.45);
            color: #c7d2fe;
            font-size: 10px;
            font-weight: 600;
            padding: 3px 6px;
            border-radius: 4px;
            cursor: pointer;
            transition: background-color 0.18s var(--cerb-ease), color 0.18s var(--cerb-ease), border-color 0.18s var(--cerb-ease);
        }
        .sim-btn-secondary:hover { background: rgba(99, 102, 241, 0.45); color: #fff; }
        .sim-vs-box { display: flex; flex-direction: column; align-items: center; justify-content: center; margin: 0 8px; padding: 0 4px; }
        .sim-vs-badge { font-size: 10px; font-weight: 700; letter-spacing: 0.5px; color: #fbbf24; background: rgba(251, 191, 36, 0.15); padding: 2px 6px; border-radius: 4px; border: 1px solid rgba(251, 191, 36, 0.3); margin-bottom: 4px; }
        .sim-ft-select-wrap { display: flex; flex-direction: column; align-items: center; font-size: 10px; color: #cbd5e1; }
        .sim-select-compact { background: rgba(16, 22, 32, 0.7); border: 1px solid rgba(255, 255, 255, 0.18); color: #fff; border-radius: 4px; font-size: 10px; padding: 2px 4px; margin-top: 2px; }
        .sim-elo-source, .sim-note { font-size: 12px; color: #cbd5e1; line-height: 1.4; margin-top: 6px; }
        .sim-note { margin: 0 0 10px; }
        .sim-summary-card { margin-bottom: 12px; padding: 8px 12px; border-radius: 6px; font-size: 11px; line-height: 1.4; }
        .sim-summary-card.high_reward { background: rgba(74, 222, 128, 0.15); border-left: 3px solid #4ade80; color: #bbf7d0; }
        .sim-summary-card.balanced { background: rgba(251, 191, 36, 0.15); border-left: 3px solid #fbbf24; color: #fef08a; }
        .sim-summary-card.high_risk { background: rgba(248, 113, 113, 0.15); border-left: 3px solid #f87171; color: #fecaca; }
        .sim-summary-card.unranked { background: rgba(255, 255, 255, 0.08); border-left: 3px solid #94a3b8; color: #cbd5e1; }
        .sim-table-wrap { max-height: 220px; overflow-y: auto; background: rgba(16, 22, 32, 0.55); border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 6px; }
        .sim-table { width: 100%; border-collapse: collapse; font-size: 11px; text-align: left; font-variant-numeric: tabular-nums; }
        .sim-table th { background: rgba(255, 255, 255, 0.08); padding: 6px 8px; color: #94a3b8; font-size: 10px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid rgba(255, 255, 255, 0.12); position: sticky; top: 0; }
        .sim-table td { padding: 5px 8px; border-bottom: 1px solid rgba(255, 255, 255, 0.04); }
        .sim-table tr { transition: background 0.15s ease; }
        
        /* Escala de 4 tonalidades de Verde (Ganho de pontos) */
        .sim-row.gain-4 { color: #4ade80; font-weight: 700; }
        .sim-row.gain-3 { color: #86efac; font-weight: 600; }
        .sim-row.gain-2 { color: #a7f3d0; font-weight: 500; }
        .sim-row.gain-1 { color: #cbfadb; font-weight: 500; }
        
        /* Neutro (Saldo Zero) */
        .sim-row.neutral { color: #94a3b8; }
        
        /* Escala de 4 tonalidades de Vermelho (Perda de pontos) */
        .sim-row.loss-1 { color: #fee2e2; font-weight: 500; }
        .sim-row.loss-2 { color: #fecaca; font-weight: 500; }
        .sim-row.loss-3 { color: #fca5a5; font-weight: 600; }
        .sim-row.loss-4 { color: #f87171; font-weight: 700; }

        .sim-row.gain-4:hover { background: rgba(74, 222, 128, 0.14); }
        .sim-row.gain-3:hover { background: rgba(134, 239, 172, 0.12); }
        .sim-row.gain-2:hover { background: rgba(167, 243, 208, 0.10); }
        .sim-row.gain-1:hover { background: rgba(203, 250, 219, 0.08); }
        .sim-row.neutral:hover { background: rgba(255, 255, 255, 0.06); }
        .sim-row.loss-1:hover { background: rgba(254, 226, 226, 0.08); }
        .sim-row.loss-2:hover { background: rgba(254, 202, 202, 0.10); }
        .sim-row.loss-3:hover { background: rgba(252, 165, 165, 0.12); }
        .sim-row.loss-4:hover { background: rgba(248, 113, 113, 0.14); }
        
        body.cerb-hide-sidebar-ping .userItem .pingWrapper img.ping { display: none !important; }
        
        .cerberus-ping-text {
            font-size: 11px;
            font-weight: 500;
            font-variant-numeric: tabular-nums;
            margin-left: auto;
            vertical-align: middle;
            display: inline-flex;
            align-items: center;
        }
        .userItem .cerberus-ping-text {
            margin-left: auto;
        }
        .message.chat .cerberus-ping-text,
        .author .cerberus-ping-text,
        .cerberus-injected-pingtext {
            margin-left: 5px !important;
        }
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
        .challengeContent,
        .challengeContainer,
        .challengeWrapper,
        .requestChallenge,
        .message.challenge,
        .message.challengeSent,
        .message.challengeReceived {
            flex-wrap: wrap !important;
        }
        .challengeContainer {
            display: flex !important;
            flex-wrap: wrap !important;
            width: 100% !important;
            box-sizing: border-box !important;
        }

        .cerb-challenge-elo-hint {
            display: block !important;
            font-size: 11px;
            padding: 6px 10px;
            margin: 6px 0 0 0 !important;
            width: 100% !important;
            flex-basis: 100% !important;
            box-sizing: border-box !important;
            border-radius: 4px;
            background: rgba(0, 0, 0, 0.35);
            border-left: 3px solid #38bdf8;
            color: #ececec;
            line-height: 1.45;
            overflow-wrap: break-word;
            word-break: break-word;
            user-select: text;
        }
        .cerb-challenge-elo-hint.high_risk { border-left-color: #ef4444; color: #fca5a5; }
        .cerb-challenge-elo-hint.high_reward { border-left-color: #22c55e; color: #86efac; }
        .cerb-challenge-elo-hint.balanced { border-left-color: #f59e0b; color: #fde68a; }
        .cerb-challenge-elo-hint.unranked { border-left-color: #888888; color: #cccccc; }

        .cerb-endgame-elo-box {
            margin-top: 6px;
            padding: 6px 10px;
            box-sizing: border-box;
            width: 100%;
            background: rgba(0, 0, 0, 0.25);
            border: 1px solid rgba(255, 255, 255, 0.12);
            border-radius: 6px;
            font-size: 11px;
            color: #ddd;
            line-height: 1.4;
            overflow-wrap: break-word;
            word-break: break-word;
            user-select: text;
        }
        .cerb-endgame-result-row {
            display: flex;
            flex-direction: column;
            font-weight: 500;
        }
        .cerb-endgame-player {
            display: flex;
            align-items: center;
            font-size: 11px;
            overflow-wrap: break-word;
        }
        .cerb-endgame-player + .cerb-endgame-player {
            margin-top: 3px;
        }
        .cerb-endgame-player > * + * {
            margin-left: 6px;
        }
        .cerb-endgame-delta { font-variant-numeric: tabular-nums; }
        .cerb-endgame-delta.gain { color: #4ade80; font-weight: 600; }
        .cerb-endgame-delta.loss { color: #f87171; font-weight: 600; }
        .cerb-endgame-warning-row {
            display: flex;
            align-items: center;
            margin-top: 6px;
            padding: 6px 10px;
            width: fit-content;
            max-width: 440px;
            box-sizing: border-box;
            border: 1px dotted rgba(251, 191, 36, 0.65);
            background: rgba(251, 191, 36, 0.08);
            border-radius: 6px;
            color: #fbbf24;
        }
        .cerb-warning-icon {
            font-size: 22px;
            flex-shrink: 0;
            line-height: 1;
            user-select: none;
            margin-right: 10px;
        }
        .cerb-warning-text {
            font-size: 11px;
            font-weight: 500;
            line-height: 1.35;
            overflow-wrap: break-word;
        }
        .cerb-endgame-motivation-row { margin-top: 5px; font-size: 11px; line-height: 1.35; padding-top: 4px; border-top: 1px solid rgba(255, 255, 255, 0.08); font-weight: 500; overflow-wrap: break-word; }
        .cerb-endgame-motivation-row.win { color: #4ade80; }
        .cerb-endgame-motivation-row.profit { color: #38bdf8; }
        .cerb-endgame-motivation-row.defeat { color: #f87171; }
        .cerb-rank-badge { flex-shrink: 0; white-space: nowrap; }

        .chatContent { padding-bottom: 20px !important; }
        .chatContent.blur-all .message .line .blocksContainer { filter: blur(5px); transition: filter 0.2s ease; user-select: none; }
        .chatContent.blur-all:hover .message .line .blocksContainer { filter: blur(0); user-select: text; }
        .userItem { position: relative; }
        body.cerb-hide-sidebar-ping .userItem { padding-right: 2em !important; }
        .playerInfo { position: relative; }
        .userItem .flagWrapper { transition: opacity 0.15s ease, visibility 0.15s ease; }
        .userItem:hover .flagWrapper { opacity: 0 !important; visibility: hidden !important; }
        .playerInfo .rank, .playerInfo img.rank, .playerInfo .playerRank, .playerInfo .rankImg, .playerInfo img[src*="rank"], .playerInfo .cerb-rank-badge, .playerInfo .cerberus-injected-rank { transition: opacity 0.15s ease, visibility 0.15s ease; }
        .playerInfo:hover .rank, .playerInfo:hover img.rank, .playerInfo:hover .playerRank, .playerInfo:hover .rankImg, .playerInfo:hover img[src*="rank"], .playerInfo:hover .cerb-rank-badge, .playerInfo:hover .cerberus-injected-rank { opacity: 0 !important; visibility: hidden !important; }

        .cerb-flag-trigger {
            display: none;
            position: absolute;
            top: 50%;
            transform: translateY(-50%);
            width: 16px;
            height: 16px;
            mask: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>') no-repeat center / contain;
            -webkit-mask: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>') no-repeat center / contain;
            background-color: #94a3b8;
            cursor: pointer;
            z-index: 5;
            user-select: none;
            transition: transform 0.15s ease, background-color 0.15s ease;
        }

        .playerInfo .cerb-flag-trigger { left: 2px; }

        .userItem:hover .cerb-flag-trigger, .playerInfo:hover .cerb-flag-trigger { display: block; }
        .cerb-flag-trigger:hover {
            mask: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="black" stroke="black" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>') no-repeat center / contain;
            -webkit-mask: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="black" stroke="black" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>') no-repeat center / contain;
            background-color: var(--accentColor, #38bdf8);
            transform: translateY(-50%) scale(1.25);
        }
        .cerb-flag-trigger.cerb-self-profile-trigger {
            mask: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>') no-repeat center / contain;
            -webkit-mask: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>') no-repeat center / contain;
            background-color: #fbbf24;
        }
        .cerb-flag-trigger.cerb-self-profile-trigger:hover {
            mask: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="black" stroke="black" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>') no-repeat center / contain;
            -webkit-mask: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="black" stroke="black" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>') no-repeat center / contain;
            background-color: #fde047;
            transform: translateY(-50%) scale(1.25);
        }

        .cerb-profile-card {
            position: fixed;
            z-index: 100000;
            width: 280px;
            background: rgba(18, 18, 24, 0.98);
            border: 1px solid rgba(255, 255, 255, 0.12);
            border-radius: 8px;
            box-shadow: 0 8px 24px rgba(0, 0, 0, 0.55);
            padding: 12px;
            box-sizing: border-box;
            display: none;
            flex-direction: column;
            font-family: inherit;
            color: #fff;
        }
        .cerb-profile-card > * + * { margin-top: 8px; }
        .cerb-profile-card.visible {
            display: flex !important;
            animation: cerbProfileFadeIn 0.15s ease-out;
        }
        @keyframes cerbProfileFadeIn {
            from { opacity: 0; transform: translateY(-4px); }
            to { opacity: 1; transform: translateY(0); }
        }
        .cerb-profile-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            border-bottom: 1px solid rgba(255, 255, 255, 0.08);
            padding-bottom: 6px;
        }
        .cerb-profile-name { font-weight: 700; font-size: 14px; color: #fbbf24; }
        .cerb-profile-tag { font-size: 10px; color: #aaa; background: rgba(255,255,255,0.06); padding: 2px 6px; border-radius: 4px; text-transform: uppercase; }
        .cerb-profile-info-row { font-size: 12px; color: #e0e0e0; display: flex; align-items: center; }
        .cerb-profile-info-row > * + * { margin-left: 6px; }
        .cerb-profile-history { font-size: 11px; color: #aaa; background: rgba(0,0,0,0.25); padding: 6px 8px; border-radius: 4px; border: 1px solid rgba(255,255,255,0.05); }
        .cerb-profile-history strong { color: #fff; }
        .cerb-profile-actions { display: flex; flex-direction: column; margin-top: 4px; }
        .cerb-profile-actions > * + * { margin-top: 6px; }
        .cerb-profile-btn {
            background: rgba(251, 191, 36, 0.12);
            border: 1px solid rgba(251, 191, 36, 0.35);
            color: #fbbf24;
            padding: 6px 10px;
            border-radius: 6px;
            font-size: 12px;
            font-weight: 600;
            cursor: pointer;
            transition: background 0.15s ease, border-color 0.15s ease;
            text-align: center;
        }
        .cerb-profile-btn:hover:not(:disabled) {
            background: rgba(251, 191, 36, 0.2);
            border-color: rgba(251, 191, 36, 0.5);
        }
        .cerb-profile-btn:disabled { opacity: 0.6; cursor: not-allowed; }
        .cerb-profile-btn-secondary {
            background: rgba(255, 255, 255, 0.05);
            border: 1px solid rgba(255, 255, 255, 0.12);
            color: #ccc;
            font-weight: 500;
        }
        .cerb-profile-btn-secondary:hover {
            background: rgba(255, 255, 255, 0.12);
            color: #fff;
            border-color: rgba(255, 255, 255, 0.25);
        }

        
        /* Player Profile Card Styles */
        #cerbPlayerProfileCard {
            position: fixed;
            z-index: 100000;
            width: 320px;
            background: var(--cerb-surface);
            border: 1px solid var(--cerb-border);
            border-radius: 10px;
            box-shadow: 0 14px 34px rgba(0, 0, 0, 0.72);
            padding: 16px;
            box-sizing: border-box;
            display: none;
            flex-direction: column;
            font-family: inherit;
            color: #e2e8f0;
        }
        #cerbPlayerProfileCard > * + * {
            margin-top: 13px;
        }
        #cerbPlayerProfileCard.visible {
            display: flex !important;
            animation: cerbProfileFadeIn 0.15s ease-out;
        }
        .cerb-card-header {
            display: flex;
            align-items: center;
            position: relative;
            padding-bottom: 12px;
            border-bottom: 1px solid rgba(255, 255, 255, 0.07);
        }
        .cerb-card-ava-wrap {
            position: relative;
            width: 46px;
            height: 46px;
            margin-right: 12px;
            flex-shrink: 0;
        }
        .cerb-card-ava {
            width: 46px;
            height: 46px;
            border-radius: 50%;
            object-fit: cover;
            background: #1e293b;
            border: 1px solid rgba(255, 255, 255, 0.14);
        }
        .cerb-card-status-dot {
            position: absolute;
            bottom: 0;
            right: 0;
            width: 10px;
            height: 10px;
            border-radius: 50%;
            border: 2px solid #12161f;
        }
        .cerb-card-status-dot.online { background-color: #4ade80; }
        .cerb-card-status-dot.away { background-color: #fbbf24; }
        .cerb-card-status-dot.playing { background-color: #f87171; }
        .cerb-card-title-col {
            flex: 1;
            min-width: 0;
            display: flex;
            flex-direction: column;
            padding-right: 18px;
        }
        .cerb-card-name-row {
            display: flex;
            align-items: center;
        }
        .cerb-card-name-row > * + * {
            margin-left: 6px;
        }
        .cerb-card-name {
            font-weight: 700;
            font-size: 15px;
            color: #f8fafc;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .cerb-card-flag {
            width: 16px;
            height: 11px;
            border-radius: 2px;
            vertical-align: middle;
            flex-shrink: 0;
        }
        .cerb-card-meta-row {
            display: flex;
            align-items: center;
            font-size: 11.5px;
            color: #94a3b8;
            margin-top: 3px;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .cerb-card-meta-row > * + * {
            margin-left: 5px;
        }
        .cerb-card-created-row {
            display: flex;
            align-items: center;
            font-size: 10.5px;
            color: var(--cerb-text-muted);
            margin-top: 4px;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .cerb-created-check-btn {
            display: inline-flex;
            align-items: center;
            padding: 2px 7px;
            border-radius: 4px;
            background: rgba(255, 255, 255, 0.05);
            border: 1px solid rgba(255, 255, 255, 0.12);
            color: var(--cerb-text-muted);
            font-size: 10px;
            font-weight: 500;
            cursor: pointer;
            font-family: inherit;
            transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
        }
        .cerb-created-check-btn > * + * {
            margin-left: 4px;
        }
        .cerb-created-check-btn:hover:not(:disabled) {
            background: rgba(99, 102, 241, 0.16);
            border-color: rgba(99, 102, 241, 0.45);
            color: #e0e7ff;
        }
        .cerb-created-check-btn:disabled {
            opacity: 0.75;
            cursor: default;
        }
        .cerb-created-check-btn.error {
            border-color: rgba(248, 113, 113, 0.4);
            color: #fca5a5;
        }
        .cerb-created-check-btn svg {
            width: 11px;
            height: 11px;
            flex-shrink: 0;
        }
        .cerb-card-status-badge {
            display: inline-flex;
            align-items: center;
            font-size: 11.5px;
            font-weight: 500;
        }
        .cerb-card-status-badge.online { color: #4ade80; }
        .cerb-card-status-badge.away { color: #fbbf24; }
        .cerb-card-status-badge.playing { color: #f87171; }
        .cerb-card-close {
            position: absolute;
            top: -4px;
            right: -4px;
            width: 24px;
            height: 24px;
            border-radius: 5px;
            background: transparent;
            border: none;
            color: #64748b;
            cursor: pointer;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 0;
            transition: color 0.15s ease, background 0.15s ease;
        }
        .cerb-card-close:hover {
            color: #f8fafc;
            background: rgba(255, 255, 255, 0.08);
        }
        .cerb-close-icon {
            width: 14px;
            height: 14px;
        }

        .cerb-card-stats-grid {
            display: flex;
        }
        .cerb-card-stat-box {
            flex: 1;
            min-width: 0;
            background: var(--cerb-surface-subtle);
            border: 1px solid var(--cerb-border-subtle);
            border-radius: 7px;
            padding: 10px 12px;
            display: flex;
            flex-direction: column;
        }
        .cerb-card-stat-box + .cerb-card-stat-box {
            margin-left: 10px;
        }
        .cerb-card-stat-box > * + * {
            margin-top: 5px;
        }
        .cerb-card-stat-label {
            font-size: 10.5px;
            color: var(--cerb-text-muted);
            letter-spacing: 0.02em;
            font-weight: 600;
        }
        .cerb-card-stat-val {
            font-size: 13px;
            font-weight: 600;
            color: #f1f5f9;
            display: flex;
            align-items: center;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .cerb-card-stat-sub {
            font-size: 11px;
            font-weight: 500;
            color: #94a3b8;
            line-height: 1.2;
            margin-top: 3px !important;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .cerb-card-rank-native {
            width: 18px;
            height: 18px;
            object-fit: contain;
            flex-shrink: 0;
            vertical-align: middle;
        }
        .cerb-card-rank-badge {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 18px;
            height: 18px;
            border-radius: 4px;
            font-size: 11px;
            font-weight: 700;
            line-height: 1;
            margin-right: 6px;
            flex-shrink: 0;
        }
        .cerb-card-rank-badge.rank-s { background: rgba(168, 85, 247, 0.15); color: #c084fc; border: 1px solid rgba(168, 85, 247, 0.3); }
        .cerb-card-rank-badge.rank-a { background: rgba(59, 130, 246, 0.15); color: #60a5fa; border: 1px solid rgba(59, 130, 246, 0.3); }
        .cerb-card-rank-badge.rank-b { background: rgba(245, 158, 11, 0.15); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.3); }
        .cerb-card-rank-badge.rank-c { background: rgba(20, 184, 166, 0.15); color: #2dd4bf; border: 1px solid rgba(20, 184, 166, 0.3); }
        .cerb-card-rank-badge.rank-d { background: rgba(148, 163, 184, 0.15); color: #94a3b8; border: 1px solid rgba(148, 163, 184, 0.3); }
        .cerb-card-rank-badge.rank-e { background: rgba(100, 116, 139, 0.15); color: #64748b; border: 1px solid rgba(100, 116, 139, 0.3); }

        .cerb-ping-indicator {
            display: inline-flex;
            align-items: center;
        }
        .cerb-ping-indicator.good { color: #4ade80; }
        .cerb-ping-indicator.neutral { color: #94a3b8; }
        .cerb-ping-indicator.medium { color: #fbbf24; }
        .cerb-ping-indicator.bad { color: #f87171; }

        .cerb-net-icon-svg {
            width: 13px;
            height: 13px;
            vertical-align: middle;
            margin-right: 4px;
            flex-shrink: 0;
        }

        .cerb-card-h2h-sec {
            background: rgba(0, 0, 0, 0.28);
            border: 1px solid rgba(255, 255, 255, 0.07);
            border-radius: 7px;
            padding: 12px 13px;
            display: flex;
            flex-direction: column;
        }
        .cerb-card-h2h-sec > * + * {
            margin-top: 9px;
        }
        #cerbH2hContent {
            display: flex;
            flex-direction: column;
        }
        #cerbH2hContent > * + * {
            margin-top: 8px;
        }
        .cerb-card-h2h-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
        }
        .cerb-card-h2h-title {
            font-size: 10px;
            font-weight: 700;
            color: #94a3b8;
            text-transform: uppercase;
            letter-spacing: 0.05em;
        }
        .cerb-rivalry-tag {
            font-size: 10px;
            font-weight: 600;
            padding: 2px 8px;
            border-radius: 4px;
            display: inline-flex;
            align-items: center;
            line-height: 1.3;
        }
        .cerb-rivalry-tag.victim {
            background: rgba(74, 222, 128, 0.12);
            color: #4ade80;
            border: 1px solid rgba(74, 222, 128, 0.25);
        }
        .cerb-rivalry-tag.rival {
            background: rgba(251, 191, 36, 0.12);
            color: #fbbf24;
            border: 1px solid rgba(251, 191, 36, 0.25);
        }
        .cerb-rivalry-tag.nemesis {
            background: rgba(248, 113, 113, 0.12);
            color: #f87171;
            border: 1px solid rgba(248, 113, 113, 0.25);
        }
        .cerb-rivalry-tag.new, .cerb-rivalry-tag.favorable, .cerb-rivalry-tag.unfavorable {
            background: rgba(255, 255, 255, 0.05);
            color: #94a3b8;
            border: 1px solid rgba(255, 255, 255, 0.1);
        }
        .cerb-rivalry-tag.favorable {
            color: #86efac;
            border-color: rgba(74, 222, 128, 0.25);
        }
        .cerb-rivalry-tag.unfavorable {
            color: #fca5a5;
            border-color: rgba(248, 113, 113, 0.25);
        }
        .cerb-h2h-score-row {
            display: flex;
            align-items: baseline;
            justify-content: space-between;
            font-size: 12px;
            white-space: nowrap;
        }
        .cerb-h2h-score-row > * + * {
            margin-left: 8px;
        }
        .cerb-h2h-score-val {
            font-size: 13px;
            font-weight: 700;
            color: #f8fafc;
            display: inline-flex;
            align-items: baseline;
            min-width: 0;
            flex: 1;
            overflow: hidden;
        }
        .cerb-h2h-player {
            font-size: 11.5px;
            font-weight: 600;
        }
        .cerb-h2h-player.me {
            color: #86efac;
            flex-shrink: 0;
            margin-right: 5px;
        }
        .cerb-h2h-player.opp {
            color: #fca5a5;
            margin-left: 5px;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            min-width: 0;
        }
        .cerb-h2h-num {
            font-variant-numeric: tabular-nums;
            flex-shrink: 0;
        }
        .cerb-h2h-vs {
            font-size: 11px;
            font-weight: 500;
            color: var(--cerb-text-muted);
            margin: 0 5px;
            flex-shrink: 0;
        }
        .cerb-h2h-pct {
            font-size: 11.5px;
            font-weight: 600;
            color: #94a3b8;
            flex-shrink: 0;
        }
        .cerb-h2h-detail {
            font-size: 11px;
            color: #94a3b8;
            flex-shrink: 0;
        }
        .cerb-win-bar {
            height: 4px;
            background: rgba(248, 113, 113, 0.35);
            border-radius: 2px;
            overflow: hidden;
        }
        .cerb-win-bar-fill {
            height: 100%;
            background: #4ade80;
            border-radius: 2px;
            transition: width 0.3s ease;
        }
        .cerb-h2h-quits-line {
            display: flex;
            align-items: center;
            font-size: 10.5px;
            color: #fbbf24;
            opacity: 0.92;
            padding-top: 7px;
            border-top: 1px solid rgba(255, 255, 255, 0.05);
        }
        .cerb-alert-icon {
            width: 13px;
            height: 13px;
            flex-shrink: 0;
            margin-right: 5px;
        }
        .cerb-quit-badge {
            display: flex;
            align-items: center;
            font-size: 11px;
            font-weight: 500;
            padding: 5px 8px;
            border-radius: 6px;
            margin-top: 8px;
            border: 1px solid transparent;
            line-height: 1.3;
        }
        .cerb-quit-badge.puller {
            background: rgba(239, 68, 68, 0.12);
            border-color: rgba(239, 68, 68, 0.35);
            color: #f87171;
        }
        .cerb-quit-badge.warning {
            background: rgba(245, 158, 11, 0.12);
            border-color: rgba(245, 158, 11, 0.3);
            color: #fbbf24;
        }
        .cerb-quit-badge.clean {
            background: rgba(34, 197, 94, 0.1);
            border-color: rgba(34, 197, 94, 0.25);
            color: #4ade80;
        }
        .cerb-quit-icon {
            width: 14px;
            height: 14px;
            flex-shrink: 0;
            margin-right: 6px;
        }
        .cerb-challenge-quit-hint {
            display: flex;
            align-items: center;
            margin-top: 6px;
            padding: 4px 8px;
            border-radius: 4px;
            font-size: 10.5px;
            font-weight: 500;
            border: 1px solid transparent;
            line-height: 1.3;
        }
        .cerb-challenge-quit-hint.puller {
            background: rgba(239, 68, 68, 0.15);
            border-color: rgba(239, 68, 68, 0.4);
            color: #f87171;
        }
        .cerb-challenge-quit-hint.warning {
            background: rgba(245, 158, 11, 0.12);
            border-color: rgba(245, 158, 11, 0.35);
            color: #fbbf24;
        }
        .cerb-challenge-quit-hint.clean {
            background: rgba(34, 197, 94, 0.1);
            border-color: rgba(34, 197, 94, 0.25);
            color: #4ade80;
        }

        .cerb-h2h-idle {
            display: flex;
            justify-content: center;
            padding: 3px 0;
        }
        .cerb-h2h-action-btn {
            width: 100%;
            height: 32px;
            background: rgba(255, 255, 255, 0.05);
            border: 1px dashed rgba(255, 255, 255, 0.18);
            border-radius: 6px;
            color: #cbd5e1;
            font-size: 11.5px;
            font-weight: 600;
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
            font-family: inherit;
        }
        .cerb-h2h-action-btn > * + * {
            margin-left: 6px;
        }
        .cerb-h2h-action-btn:hover {
            background: rgba(251, 191, 36, 0.1);
            border-color: rgba(251, 191, 36, 0.45);
            color: #fef08a;
        }
        .cerb-h2h-search-icon {
            width: 13px;
            height: 13px;
        }
        .cerb-h2h-refresh-btn {
            background: transparent;
            border: none;
            color: #64748b;
            cursor: pointer;
            padding: 2px 4px;
            margin-left: 6px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            border-radius: 3px;
            transition: color 0.15s ease, background 0.15s ease;
        }
        .cerb-h2h-refresh-btn svg {
            width: 12px;
            height: 12px;
        }
        .cerb-h2h-refresh-btn:hover {
            color: #f8fafc;
            background: rgba(255, 255, 255, 0.08);
        }
        .cerb-h2h-blocked-box {
            background: rgba(245, 158, 11, 0.06);
            border: 1px solid rgba(245, 158, 11, 0.22);
            border-radius: 6px;
            padding: 8px 10px;
            display: flex;
            flex-direction: column;
        }
        .cerb-h2h-blocked-box > * + * {
            margin-top: 5px;
        }
        .cerb-h2h-blocked-title {
            font-size: 11px;
            font-weight: 700;
            color: #fbbf24;
            display: flex;
            align-items: center;
        }
        .cerb-h2h-blocked-title > * + * {
            margin-left: 5px;
        }
        .cerb-h2h-blocked-desc {
            font-size: 10.5px;
            color: #94a3b8;
            line-height: 1.35;
        }
        .cerb-h2h-retry-btn {
            align-self: flex-start;
            margin-top: 5px;
            background: rgba(255, 255, 255, 0.08);
            border: 1px solid rgba(255, 255, 255, 0.14);
            border-radius: 4px;
            color: #f1f5f9;
            font-size: 10px;
            font-weight: 600;
            padding: 3px 8px;
            cursor: pointer;
            font-family: inherit;
            transition: background 0.15s ease;
        }
        .cerb-h2h-retry-btn:hover {
            background: rgba(255, 255, 255, 0.16);
            color: #fff;
        }
        .cerb-h2h-loading {
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 11px;
            color: #94a3b8;
            padding: 6px 0;
        }
        .cerb-h2h-loading > * + * {
            margin-left: 6px;
        }
        .cerb-spinner-mini {
            width: 12px;
            height: 12px;
            border: 2px solid rgba(255, 255, 255, 0.15);
            border-top-color: #fbbf24;
            border-radius: 50%;
            animation: cerbSpin 0.7s linear infinite;
        }

        /* Action Buttons: Pure Icon Row */
        .cerb-card-actions {
            display: flex;
            align-items: center;
        }
        .cerb-card-actions > * + * {
            margin-left: 8px;
        }
        .cerb-card-btn {
            flex: 1;
            min-width: 0;
            height: 34px;
            padding: 0;
            border-radius: 6px;
            cursor: pointer;
            border: 1px solid rgba(255, 255, 255, 0.1);
            background: rgba(255, 255, 255, 0.05);
            color: #94a3b8;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
        }
        .cerb-card-btn:hover:not(:disabled) {
            background: rgba(255, 255, 255, 0.12);
            color: #fff;
            border-color: rgba(255, 255, 255, 0.22);
        }
        .cerb-card-btn:disabled {
            opacity: 0.4;
            cursor: not-allowed;
        }
        .cerb-card-btn.primary {
            color: #fbbf24;
            background: rgba(251, 191, 36, 0.1);
            border-color: rgba(251, 191, 36, 0.25);
        }
        .cerb-card-btn.primary:disabled {
            color: #94a3b8;
            background: rgba(255, 255, 255, 0.04);
            border-color: rgba(255, 255, 255, 0.08);
        }
        .cerb-card-btn.primary:hover:not(:disabled) {
            color: #fff;
            background: rgba(251, 191, 36, 0.22);
            border-color: rgba(251, 191, 36, 0.5);
        }
        .cerb-card-btn.spectate {
            color: #f87171;
            background: rgba(248, 113, 113, 0.1);
            border-color: rgba(248, 113, 113, 0.25);
        }
        .cerb-card-btn.spectate:hover {
            color: #fff;
            background: rgba(248, 113, 113, 0.22);
            border-color: rgba(248, 113, 113, 0.5);
        }
        .cerb-card-btn.pos:hover {
            color: #4ade80;
            border-color: rgba(74, 222, 128, 0.35);
        }
        .cerb-card-btn.pos.active {
            color: #4ade80;
            background: rgba(74, 222, 128, 0.15);
            border-color: rgba(74, 222, 128, 0.4);
        }
        .cerb-card-btn.neg:hover {
            color: #f87171;
            border-color: rgba(248, 113, 113, 0.35);
        }
        .cerb-card-btn.neg.active {
            color: #f87171;
            background: rgba(248, 113, 113, 0.15);
            border-color: rgba(248, 113, 113, 0.4);
        }
        .cerb-card-btn.queue:hover {
            color: #38bdf8;
            border-color: rgba(56, 189, 248, 0.35);
        }
        .cerb-card-btn.queue.active {
            color: #38bdf8;
            background: rgba(56, 189, 248, 0.15);
            border-color: rgba(56, 189, 248, 0.4);
        }
        .cerb-btn-icon {
            width: 16px;
            height: 16px;
            flex-shrink: 0;
        }

        .cerb-card-note-sec {
            display: flex;
            flex-direction: column;
        }
        .cerb-card-note-sec > * + * {
            margin-top: 6px;
        }
        .cerb-card-note-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            font-size: 10.5px;
            font-weight: 600;
            color: var(--cerb-text-muted);
        }
        .cerb-card-note-title {
            letter-spacing: 0.02em;
        }
        .cerb-card-note-input {
            width: 100%;
            box-sizing: border-box;
            background: rgba(0, 0, 0, 0.28);
            border: 1px solid rgba(255, 255, 255, 0.07);
            border-radius: 6px;
            padding: 8px 10px;
            color: #e2e8f0;
            font-size: 11.5px;
            font-family: inherit;
            resize: none;
            outline: none;
            min-height: 38px;
            transition: border-color 0.15s ease, background 0.15s ease;
        }
        .cerb-card-note-input:focus {
            border-color: rgba(251, 191, 36, 0.4);
            background: rgba(0, 0, 0, 0.38);
        }
        .cerb-card-note-footer {
            display: flex;
            justify-content: flex-end;
            font-size: 10px;
            color: #4ade80;
            min-height: 12px;
        }
        .cerb-card-tags-grid {
            display: flex;
            flex-wrap: wrap;
            margin: 6px -5px -5px 0;
        }
        .cerb-tag-chip {
            display: inline-flex;
            align-items: center;
            margin: 0 5px 5px 0;
            padding: 3px 8px;
            border-radius: 999px;
            font-size: 10.5px;
            font-weight: 500;
            font-family: inherit;
            cursor: pointer;
            background: rgba(255, 255, 255, 0.04);
            border: 1px solid rgba(255, 255, 255, 0.1);
            color: #94a3b8;
            transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
        }
        .cerb-tag-chip:hover {
            background: rgba(255, 255, 255, 0.09);
            color: #e2e8f0;
        }
        .cerb-tag-chip.active.danger {
            background: rgba(248, 113, 113, 0.16);
            border-color: rgba(248, 113, 113, 0.55);
            color: #fca5a5;
        }
        .cerb-tag-chip.active.warning {
            background: rgba(251, 191, 36, 0.16);
            border-color: rgba(251, 191, 36, 0.55);
            color: #fde68a;
        }
        .cerb-tag-chip.active.positive {
            background: rgba(74, 222, 128, 0.16);
            border-color: rgba(74, 222, 128, 0.55);
            color: #86efac;
        }
        .cerb-tag-chip.active.info {
            background: rgba(56, 189, 248, 0.16);
            border-color: rgba(56, 189, 248, 0.55);
            color: #7dd3fc;
        }
        .cerb-card-ft-summary {
            font-size: 10px;
            font-weight: 600;
            color: #64748b;
            margin-left: 6px;
        }
        .cerb-card-ft-summary.active {
            color: #7dd3fc;
        }
        .cerb-card-ft-clear {
            margin-left: auto;
            background: transparent;
            border: none;
            padding: 0;
            font-size: 10px;
            font-family: inherit;
            color: #94a3b8;
            cursor: pointer;
            text-decoration: underline;
        }
        .cerb-card-ft-clear:hover {
            color: #f8fafc;
        }
        .cerb-challenge-tags-row {
            display: flex;
            flex-wrap: wrap;
            width: 100%;
            flex-basis: 100%;
            margin: 5px -4px -4px 0;
        }
        .cerb-challenge-tag-pill {
            display: inline-flex;
            align-items: center;
            margin: 0 4px 4px 0;
            padding: 1px 7px;
            border-radius: 999px;
            font-size: 10px;
            font-weight: 600;
            line-height: 1.4;
        }
        .cerb-challenge-tag-pill.danger {
            background: rgba(248, 113, 113, 0.16);
            border: 1px solid rgba(248, 113, 113, 0.45);
            color: #fca5a5;
        }
        .cerb-challenge-tag-pill.warning {
            background: rgba(251, 191, 36, 0.16);
            border: 1px solid rgba(251, 191, 36, 0.45);
            color: #fde68a;
        }
        .cerb-challenge-tag-pill.positive {
            background: rgba(74, 222, 128, 0.16);
            border: 1px solid rgba(74, 222, 128, 0.45);
            color: #86efac;
        }
        .cerb-challenge-tag-pill.info {
            background: rgba(56, 189, 248, 0.16);
            border: 1px solid rgba(56, 189, 248, 0.45);
            color: #7dd3fc;
        }
        .cerb-user-tag-dot {
            display: inline-block;
            position: relative;
            top: -4px;
            margin-left: -1px;
            font-size: 9px;
            font-weight: 700;
            line-height: 0;
            font-variant-numeric: tabular-nums;
            vertical-align: baseline;
            flex-shrink: 0;
            user-select: none;
            -webkit-user-select: none;
        }
        .cerb-user-tag-dot::after {
            content: attr(data-tag-count);
        }
        .userItem .nameAndGame .playerName {
            padding-top: 2px;
            margin-top: -2px;
        }
        .userItem .cerb-user-tag-dot,
        .matchItem .cerb-user-tag-dot {
            opacity: 0;
            pointer-events: none;
            transition: opacity 0.12s ease;
        }
        .userItem:hover .cerb-user-tag-dot,
        .matchItem:hover .cerb-user-tag-dot {
            opacity: 1;
            pointer-events: auto;
        }
        .cerb-user-tag-dot.danger { color: #f87171; }
        .cerb-user-tag-dot.warning { color: #fbbf24; }
        .cerb-user-tag-dot.positive { color: #4ade80; }
        .cerb-user-tag-dot.info { color: #38bdf8; }
        .userItem .avatarWrapper.cerb-guard-avatar,
        .message.chat .avatarWrapper.cerb-guard-avatar,
        .userItem .avatarWrapper.cerb-ra-avatar,
        .message.chat .avatarWrapper.cerb-ra-avatar {
            position: relative;
        }
        .userItem .avatarWrapper.cerb-guard-avatar .image,
        .message.chat .avatarWrapper.cerb-guard-avatar .avatar,
        .cerb-card-ava-wrap.cerb-guard-avatar .cerb-card-ava {
            box-shadow: 0 0 0 2px #38bdf8, 0 0 6px rgba(56, 189, 248, 0.35);
        }
        .cerb-guard-avatar-badge {
            position: absolute;
            width: 11px;
            height: 11px;
            border-radius: 50%;
            background: #0f172a;
            border: 1px solid #38bdf8;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            pointer-events: auto;
            z-index: 3;
            box-sizing: border-box;
        }
        .cerb-guard-avatar-badge.ra {
            border-color: #fbbf24;
        }
        .userItem .avatarWrapper.cerb-guard-avatar .cerb-guard-avatar-badge,
        .userItem .avatarWrapper.cerb-ra-avatar .cerb-guard-avatar-badge {
            right: -2px;
            bottom: -2px;
        }
        .message.chat .avatarWrapper.cerb-guard-avatar .cerb-guard-avatar-badge,
        .message.chat .avatarWrapper.cerb-ra-avatar .cerb-guard-avatar-badge {
            left: 21px;
            bottom: -2px;
        }
        .cerb-card-ava-wrap.cerb-guard-avatar .cerb-guard-avatar-badge,
        .cerb-card-ava-wrap.cerb-ra-avatar .cerb-guard-avatar-badge {
            top: -3px;
            right: -3px;
            width: 14px;
            height: 14px;
        }
        .cerb-card-ava-wrap.cerb-guard-avatar .cerb-guard-avatar-badge svg,
        .cerb-card-ava-wrap.cerb-ra-avatar .cerb-guard-avatar-badge svg {
            width: 10px;
            height: 10px;
        }
        .cerb-exp-badge {
            font-weight: 600;
        }
        .cerb-exp-badge.novice { color: #fbbf24; }
        .cerb-exp-badge.casual { color: #38bdf8; }
        .cerb-exp-badge.veteran { color: #4ade80; }

        .cerb-chat-trigger {
            width: 15px;
            height: 15px;
            mask: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>') no-repeat center / contain;
            -webkit-mask: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>') no-repeat center / contain;
            background-color: #94a3b8;
            cursor: pointer;
            margin: 0 4px;
            display: inline-block;
            opacity: 0.8;
            transition: transform 0.15s ease, opacity 0.15s ease, background-color 0.15s ease;
            user-select: none;
            vertical-align: middle;
        }

        .cerb-chat-trigger:hover {
            opacity: 1;
            mask: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="black" stroke="black" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>') no-repeat center / contain;
            -webkit-mask: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="black" stroke="black" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>') no-repeat center / contain;
            background-color: var(--accentColor, #38bdf8);
            transform: scale(1.25);
        }
        
        .cerb-update-btn { display: inline-flex; align-items: center; justify-content: center; margin-top: 20px; padding: 10px 20px; background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 8px; color: #f1f5f9; text-decoration: none; font-weight: 600; transition: background-color 0.18s var(--cerb-ease), border-color 0.18s var(--cerb-ease), color 0.18s var(--cerb-ease), transform 0.18s var(--cerb-ease); font-size: 13px; }
        .cerb-update-btn:hover { background: rgba(255, 255, 255, 0.1); border-color: rgba(255, 255, 255, 0.2); color: #ffffff; transform: translateY(-1px); }

        #cerberusPanel {
            position: fixed;
            width: 480px;
            max-width: calc(100vw - 16px);
            max-height: min(85vh, calc(100vh - 24px));
            background: var(--cerb-surface-panel);
            border: 1px solid var(--cerb-border);
            border-radius: 10px;
            z-index: 10000;
            color: #f1f5f9;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
            box-shadow: 0 16px 40px rgba(0, 0, 0, 0.55);
            display: none;
            overflow: hidden;
            flex-direction: column;
        }
        @media (max-width: 768px) { #cerberusPanel { width: 95%; max-height: 90vh; } }
        
        #cerberusPanel .header, #cerberusQueueWindow .q-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 12px 18px;
            background: rgba(255, 255, 255, 0.04);
            border-bottom: 1px solid rgba(255, 255, 255, 0.08);
            cursor: move;
            user-select: none;
        }
        #cerberusPanel .header .title, #cerberusQueueWindow .q-title {
            display: flex;
            align-items: center;
            font-size: 14px;
            font-weight: 600;
            color: #ffffff;
            letter-spacing: 0.3px;
        }
        #cerberusPanel .header .title > * + *, #cerberusQueueWindow .q-title > * + * {
            margin-left: 8px;
        }
        #cerberusPanel .closeBtn, #cerberusQueueWindow .q-close {
            background: transparent;
            border: none;
            color: #94a3b8;
            font-size: 20px;
            cursor: pointer;
            width: 28px;
            height: 28px;
            display: flex;
            align-items: center;
            justify-content: center;
            border-radius: 6px;
            transition: background-color 0.15s var(--cerb-ease), color 0.15s var(--cerb-ease);
        }
        #cerberusPanel .closeBtn:hover, #cerberusQueueWindow .q-close:hover {
            background: rgba(239, 68, 68, 0.2);
            color: #f87171;
        }
        
        #cerberusPanel .tabs {
            display: flex;
            flex-wrap: wrap;
            background: rgba(14, 18, 26, 0.5);
            padding: 4px 8px;
            border-bottom: 1px solid rgba(255, 255, 255, 0.06);
        }
        #cerberusPanel .tab {
            margin: 2px;
            padding: 6px 9px;
            white-space: nowrap;
            background: transparent;
            border: none;
            border-radius: 6px;
            color: #94a3b8;
            cursor: pointer;
            font-size: 12px;
            font-weight: 500;
            transition: background-color 0.15s var(--cerb-ease), color 0.15s var(--cerb-ease), box-shadow 0.15s var(--cerb-ease);
        }
        #cerberusPanel .tab:hover:not(.disabled) {
            color: #f1f5f9;
            background: rgba(255, 255, 255, 0.04);
        }
        #cerberusPanel button:focus-visible, #cerberusPanel input:focus-visible, #cerberusPanel select:focus-visible, #cerberusPanel textarea:focus-visible,
        #cerberusQueueWindow button:focus-visible, #cerberusQueueWindow input:focus-visible {
            outline: 2px solid #38bdf8;
            outline-offset: 2px;
        }
        #cerberusPanel .tab.active {
            color: #ffffff;
            background: rgba(255, 255, 255, 0.09);
            font-weight: 600;
            box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
        }
        #cerberusPanel .tab.disabled {
            opacity: 0.35;
            cursor: not-allowed;
        }
        
        #cerberusPanel .content {
            flex: 1;
            overflow-y: auto;
            padding: 16px;
        }
        
        .cerb-settings-card {
            background: rgba(255, 255, 255, 0.03);
            border: 1px solid rgba(255, 255, 255, 0.07);
            border-radius: 10px;
            overflow: hidden;
            margin-bottom: 16px;
        }
        .cerb-skin-subtitle {
            font-size: 12px;
            color: #94a3b8;
            line-height: 1.4;
            margin-bottom: 12px;
        }
        .cerb-skin-live-box {
            position: sticky;
            top: 0;
            z-index: 3;
            background: #0d121d;
            border: 1px solid rgba(255, 255, 255, 0.1);
            border-radius: 6px;
            padding: 10px 12px;
            margin-bottom: 14px;
        }
        .cerb-skin-live-label {
            font-size: 11px;
            font-weight: 700;
            letter-spacing: 0.5px;
            text-transform: uppercase;
            color: #38bdf8;
            margin-bottom: 8px;
        }
        .cerb-skin-live-row {
            display: flex;
            flex-direction: column;
            align-items: flex-start;
        }
        .cerb-skin-live-bar {
            position: relative;
            width: 100%;
            flex: none;
            height: 36px;
            border-radius: 6px;
            overflow: hidden;
            background: #0d111a;
            border: 1px solid rgba(255, 255, 255, 0.08);
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 0 10px;
            background-size: 100% 100%;
            background-position: center;
            background-repeat: no-repeat;
        }
        .cerb-skin-live-ranks {
            display: flex;
            align-items: center;
        }
        .cerb-skin-live-ranks img {
            width: 22px;
            height: 22px;
            object-fit: contain;
        }
        .cerb-skin-live-ranks img + img {
            margin-left: 4px;
        }
        .cerb-skin-live-font {
            max-height: 20px;
            max-width: 145px;
            object-fit: contain;
            margin-left: 8px;
        }
        .cerb-skin-live-spec {
            width: 92px;
            height: 34px;
            margin-left: 0;
            margin-top: 6px;
            border-radius: 6px;
            border: 1px solid rgba(255, 255, 255, 0.08);
            object-fit: cover;
            background: #0d111a;
        }
        .cerb-skin-section {
            margin-bottom: 16px;
        }
        .cerb-skin-section-title {
            font-size: 12px;
            font-weight: 600;
            color: #cbd5e1;
            margin-bottom: 8px;
        }
        .cerb-skin-grid {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            grid-gap: 8px;
        }
        .cerb-skin-card {
            width: 100%;
            text-align: left;
            font-family: inherit;
            color: inherit;
            background: rgba(255, 255, 255, 0.03);
            border: 1px solid rgba(255, 255, 255, 0.08);
            border-radius: 6px;
            padding: 8px;
            cursor: pointer;
            transition: border-color 0.15s var(--cerb-ease), background-color 0.15s var(--cerb-ease);
        }
        .cerb-skin-card:hover {
            background: rgba(255, 255, 255, 0.06);
            border-color: rgba(255, 255, 255, 0.2);
        }
        .cerb-skin-card.active {
            background: rgba(56, 189, 248, 0.1);
            border-color: #38bdf8;
            box-shadow: 0 0 0 1px rgba(56, 189, 248, 0.35);
        }
        .cerb-skin-card-name {
            font-size: 12px;
            font-weight: 600;
            color: #f1f5f9;
            margin-top: 6px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .cerb-skin-rank-strip {
            display: flex;
            align-items: center;
            justify-content: space-between;
            background: rgba(8, 11, 18, 0.75);
            border-radius: 6px;
            padding: 6px;
            min-height: 34px;
        }
        .cerb-skin-rank-strip img {
            width: 20px;
            height: 20px;
            object-fit: contain;
        }
        .cerb-skin-bg-thumb {
            display: flex;
            flex-direction: column;
            align-items: flex-start;
            background: rgba(8, 11, 18, 0.75);
            border-radius: 6px;
            padding: 6px;
            height: auto;
        }
        .cerb-skin-bg-main {
            width: 100%;
            flex: none;
            height: 22px;
            object-fit: cover;
            border-radius: 4px;
        }
        .cerb-skin-bg-spec {
            width: 58px;
            height: 22px;
            margin-left: 0;
            margin-top: 4px;
            object-fit: cover;
            border-radius: 4px;
        }
        .cerb-skin-font-slot {
            height: 34px;
            border-radius: 6px;
            border: 1px dashed rgba(148, 163, 184, 0.32);
            background: rgba(8, 11, 18, 0.55);
            display: flex;
            align-items: center;
            justify-content: center;
            overflow: hidden;
            padding: 2px 6px;
        }
        .cerb-skin-font-slot img {
            max-width: 100%;
            max-height: 28px;
            object-fit: contain;
        }
        .cerb-skin-font-placeholder {
            font-size: 10px;
            color: #94a3b8;
            letter-spacing: 0.2px;
        }
        .cerb-skin-actions {
            position: sticky;
            bottom: 0;
            z-index: 3;
            background: var(--cerb-surface-panel);
            display: flex;
            margin-top: 8px;
            padding: 10px 0 4px;
            border-top: 1px solid rgba(255, 255, 255, 0.08);
        }
        .cerb-skin-btn {
            flex: 1;
            padding: 9px 12px;
            border-radius: 6px;
            border: 1px solid rgba(255, 255, 255, 0.14);
            font-size: 12px;
            font-weight: 600;
            cursor: pointer;
            transition: background-color 0.15s var(--cerb-ease), border-color 0.15s var(--cerb-ease);
        }
        .cerb-skin-btn-primary {
            background: #0284c7;
            border-color: #0284c7;
            color: #ffffff;
            margin-right: 8px;
        }
        .cerb-skin-btn-primary:hover {
            background: #0369a1;
            border-color: #0369a1;
        }
        .cerb-skin-btn-secondary {
            background: rgba(255, 255, 255, 0.05);
            color: #cbd5e1;
        }
        .cerb-skin-btn-secondary:hover {
            background: rgba(255, 255, 255, 0.1);
        }
        .cerb-settings-card .cerb-card-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 10px 14px;
            background: rgba(255, 255, 255, 0.03);
            border-bottom: 1px solid rgba(255, 255, 255, 0.05);
        }
        .cerb-card-title {
            margin: 0;
            font-size: 12px;
            color: #818cf8;
            letter-spacing: 0.3px;
            font-weight: 600;
        }
        
        .modern-toggle {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 9px 14px;
            background: transparent;
            border: none;
            border-bottom: 1px solid rgba(255, 255, 255, 0.04);
            transition: background 0.15s ease;
        }
        .cerb-settings-card .modern-toggle:last-child {
            border-bottom: none;
        }
        .modern-toggle:hover {
            background: rgba(255, 255, 255, 0.02);
        }
        .modern-toggle span {
            font-size: 13px;
            color: #e2e8f0;
        }
        .cerb-label-with-help {
            display: inline-flex;
            align-items: center;
            min-width: 0;
        }
        .cerb-help-btn,
        .modern-toggle span.cerb-help-btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 15px;
            height: 15px;
            margin-left: 6px;
            border-radius: 50%;
            border: 1px solid rgba(148, 163, 184, 0.35);
            background: rgba(255, 255, 255, 0.05);
            color: #94a3b8;
            font-size: 10px;
            font-weight: 700;
            line-height: 1;
            padding: 0;
            flex-shrink: 0;
            cursor: pointer;
            opacity: 0.48;
            transition: opacity 0.15s ease, background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
        }
        .modern-toggle:hover .cerb-help-btn,
        .cerb-card-header:hover .cerb-help-btn,
        .cerb-help-btn:hover,
        .cerb-help-btn.is-open,
        .modern-toggle span.cerb-help-btn:hover,
        .modern-toggle span.cerb-help-btn.is-open {
            opacity: 1;
            color: #e0e7ff;
            border-color: rgba(129, 140, 248, 0.65);
            background: rgba(99, 102, 241, 0.22);
        }
        .cerb-disabled .cerb-help-btn {
            pointer-events: auto;
        }
        #cerbHelpPopover {
            position: fixed;
            z-index: 100001;
            max-width: 265px;
            padding: 8px 11px;
            border-radius: 8px;
            background: rgba(13, 17, 26, 0.96);
            border: 1px solid rgba(129, 140, 248, 0.45);
            box-shadow: 0 10px 26px rgba(0, 0, 0, 0.65);
            color: #e2e8f0;
            font-size: 11.5px;
            line-height: 1.45;
            pointer-events: auto;
            display: none;
            backdrop-filter: blur(8px);
        }
        @keyframes cerbGearPulse {
            0% { box-shadow: 0 0 0 0 rgba(56, 189, 248, 0.65); }
            70% { box-shadow: 0 0 0 8px rgba(56, 189, 248, 0); }
            100% { box-shadow: 0 0 0 0 rgba(56, 189, 248, 0); }
        }
        .cerb-settings-btn.cerb-onboarding-pulse {
            opacity: 1 !important;
            border-radius: 50%;
            color: #38bdf8;
            animation: cerbGearPulse 1.8s infinite;
        }
        #cerbOnboardingHint {
            position: fixed;
            z-index: 99998;
            width: 248px;
            padding: 10px 12px;
            border-radius: 10px;
            background: rgba(13, 17, 26, 0.97);
            border: 1px solid rgba(56, 189, 248, 0.55);
            box-shadow: 0 12px 30px rgba(0, 0, 0, 0.72);
            color: #e2e8f0;
            font-size: 12px;
            line-height: 1.4;
            backdrop-filter: blur(8px);
        }
        #cerbOnboardingHint .cerb-onboarding-arrow {
            position: absolute;
            top: -6px;
            width: 10px;
            height: 10px;
            background: rgba(13, 17, 26, 0.97);
            border-left: 1px solid rgba(56, 189, 248, 0.55);
            border-top: 1px solid rgba(56, 189, 248, 0.55);
            transform: rotate(45deg);
        }
        #cerbOnboardingHint .cerb-onboarding-title {
            font-weight: 700;
            font-size: 12.5px;
            color: #38bdf8;
            margin-bottom: 4px;
        }
        #cerbOnboardingHint .cerb-onboarding-body {
            color: #cbd5e1;
            font-size: 11.5px;
            margin-bottom: 8px;
        }
        #cerbOnboardingHint .cerb-onboarding-actions {
            display: flex;
            justify-content: flex-end;
        }
        #cerbOnboardingHint .cerb-onboarding-ok {
            background: linear-gradient(135deg, #0284c7, #6366f1);
            color: #ffffff;
            border: none;
            border-radius: 6px;
            padding: 4px 10px;
            font-size: 11px;
            font-weight: 600;
            cursor: pointer;
        }
        #cerbOnboardingHint .cerb-onboarding-ok:hover {
            filter: brightness(1.1);
        }
        
        .switch {
            position: relative;
            display: inline-block;
            width: 36px;
            height: 20px;
            flex-shrink: 0;
        }
        .switch input { opacity: 0; width: 0; height: 0; }
        .slider {
            position: absolute;
            cursor: pointer;
            top: 0; left: 0; right: 0; bottom: 0;
            background-color: rgba(255, 255, 255, 0.15);
            transition: .25s ease;
            border-radius: 20px;
            border: 1px solid rgba(255, 255, 255, 0.1);
        }
        .slider:before {
            position: absolute;
            content: "";
            height: 14px;
            width: 14px;
            left: 2px;
            bottom: 2px;
            background-color: #ffffff;
            transition: .25s ease;
            border-radius: 50%;
            box-shadow: 0 1px 3px rgba(0,0,0,0.4);
        }
        input:checked + .slider {
            background-color: var(--accentColor, #6366f1);
            border-color: var(--accentColor, #6366f1);
        }
        .cerb-section-children input:checked + .slider,
        .modern-toggle input:checked + .slider {
            box-shadow: none;
        }
        input:checked + .slider:before {
            transform: translateX(16px);
            background-color: #ffffff;
        }
        
        .search-bar {
            width: 100%;
            padding: 8px 12px;
            background: rgba(14, 18, 26, 0.65);
            border: 1px solid rgba(255, 255, 255, 0.12);
            border-radius: 6px;
            color: #f8fafc;
            margin-bottom: 12px;
            font-size: 13px;
            outline: none;
            box-sizing: border-box;
            transition: border-color 0.15s ease, box-shadow 0.15s ease;
        }
        .search-bar:focus {
            border-color: var(--accentColor, #818cf8);
            box-shadow: 0 0 0 2px var(--accentColor, rgba(99, 102, 241, 0.2));
        }
        #cerberusPanel input:focus,
        #cerberusPanel select:focus,
        #cerberusPanel textarea:focus {
            border-color: #818cf8 !important;
            box-shadow: 0 0 0 2px rgba(129, 140, 248, 0.25) !important;
        }
        #cerberusQueueWindow { position: fixed; right: 20px; bottom: 72px; width: 400px; max-width: calc(100vw - 16px); max-height: min(580px, calc(100vh - 24px)); background: var(--cerb-surface-panel); border: 1px solid var(--cerb-border); border-radius: 10px; z-index: 10000; color: #f1f5f9; font-family: inherit; box-shadow: 0 12px 28px rgba(0, 0, 0, 0.55); display: flex; flex-direction: column; overflow: hidden; }
        #cerbQueueCount { color: var(--accentColor, #a5b4fc); margin-left: 5px; font-size: 12px; }
        .q-tabs { display: flex; padding: 6px 10px; background: rgba(14, 18, 26, 0.65); border-bottom: 1px solid rgba(255,255,255,0.07); }
        .q-tab { flex: 1; display: flex; align-items: center; justify-content: center; padding: 6px 8px; background: transparent; border: none; border-radius: 6px; color: #94a3b8; font-size: 12px; font-weight: 600; cursor: pointer; transition: background-color 0.15s var(--cerb-ease), color 0.15s var(--cerb-ease); }
        .q-tab + .q-tab { margin-left: 6px; }
        .q-tab:hover { color: #f1f5f9; background: rgba(255,255,255,0.04); }
        .q-tab.active { color: #ffffff; background: rgba(255,255,255,0.09); box-shadow: 0 1px 3px rgba(0,0,0,0.2); }
        .q-tab-pill { margin-left: 6px; padding: 1px 6px; border-radius: 4px; font-size: 10px; font-weight: 700; background: rgba(56, 189, 248, 0.15); color: #7dd3fc; font-variant-numeric: tabular-nums; }
        .q-tab-pane { flex: 1; display: flex; flex-direction: column; min-height: 0; overflow: hidden; }
        .q-score-pane { overflow-y: auto; padding: 10px 12px; }
        .q-mini-ribbon { display: flex; align-items: center; justify-content: space-between; padding: 6px 10px; background: rgba(10, 14, 22, 0.55); border-bottom: 1px solid rgba(255,255,255,0.06); font-size: 11px; color: #cbd5e1; }
        .q-mini-king { display: flex; align-items: center; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 245px; font-weight: 600; color: #fde68a; }
        .q-mini-score { font-weight: 700; color: #38bdf8; font-variant-numeric: tabular-nums; white-space: nowrap; }
        .q-score-hero { background: rgba(10, 14, 22, 0.72); border: 1px solid rgba(255,255,255,0.09); border-radius: 6px; padding: 12px; text-align: center; }
        .q-score-players { display: flex; align-items: center; justify-content: space-between; font-variant-numeric: tabular-nums; }
        .q-score-p { flex: 1; min-width: 0; }
        .q-score-pname { font-size: 11px; font-weight: 600; color: #cbd5e1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .q-score-pval { font-size: 26px; font-weight: 800; color: #ffffff; line-height: 1.15; margin-top: 2px; }
        .q-score-mid { padding: 0 8px; display: flex; flex-direction: column; align-items: center; }
        .q-vs-badge { font-size: 11px; font-weight: 800; letter-spacing: 0.4px; color: #38bdf8; background: rgba(56, 189, 248, 0.14); border: 1px solid rgba(56, 189, 248, 0.35); border-radius: 4px; padding: 2px 7px; }
        .q-ft-progress { height: 3px; width: 100%; background: rgba(255,255,255,0.08); border-radius: 4px; overflow: hidden; margin-top: 8px; }
        .q-ft-progress-fill { height: 100%; width: 0%; background: #38bdf8; transition: width 0.2s var(--cerb-ease); }
        .q-status-pill { margin-top: 8px; display: inline-block; padding: 2px 8px; border-radius: 4px; font-size: 10px; font-weight: 700; letter-spacing: 0.3px; background: rgba(148, 163, 184, 0.14); color: #e2e8f0; }
        .q-status-pill.mp { background: rgba(251, 146, 60, 0.2); border: 1px solid rgba(251, 146, 60, 0.45); color: #fdba74; }
        .q-status-pill.win { background: rgba(74, 222, 128, 0.2); border: 1px solid rgba(74, 222, 128, 0.45); color: #86efac; }
        .q-section { border-top: 1px solid rgba(255,255,255,0.08); padding: 10px 0 2px; margin-top: 10px; }
        .q-section-title { display: flex; justify-content: space-between; align-items: center; font-size: 11px; font-weight: 600; color: #cbd5e1; margin-bottom: 7px; }
        .q-section-meta { font-size: 11px; color: #94a3b8; font-variant-numeric: tabular-nums; }
        .q-ft-pills { display: flex; align-items: center; flex-wrap: wrap; }
        .q-ft-btn { background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); color: #cbd5e1; border-radius: 4px; padding: 4px 7px; font-size: 11px; font-weight: 600; cursor: pointer; margin-right: 4px; margin-bottom: 4px; }
        .q-ft-btn:hover { background: rgba(255,255,255,0.11); color: #fff; }
        .q-ft-btn.active { background: rgba(56, 189, 248, 0.2); border-color: #38bdf8; color: #7dd3fc; }
        .q-ft-custom { width: 46px; padding: 3px 5px; background: rgba(14, 18, 26, 0.75); border: 1px solid rgba(255,255,255,0.14); border-radius: 4px; color: #fff; font-size: 11px; font-weight: 700; text-align: center; outline: none; margin-bottom: 4px; -moz-appearance: textfield; }
        .q-ft-custom::-webkit-inner-spin-button, .q-ft-custom::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
        .q-king-row { display: flex; align-items: center; justify-content: space-between; font-size: 12px; color: #fde68a; }
        .q-king-actions { display: flex; align-items: center; }
        .q-add-box { display: flex; padding: 10px; background: rgba(14, 18, 26, 0.5); border-bottom: 1px solid rgba(255,255,255,0.06); }
        .q-add-box input { flex: 1; padding: 6px 10px; background: rgba(14, 18, 26, 0.65); border: 1px solid rgba(255,255,255,0.14); border-radius: 6px; color: #fff; font-size: 12px; outline: none; margin-right: 8px; }
        .q-add-box input:focus { border-color: var(--accentColor, #818cf8); }
        .q-add-box button { background: var(--accentColor, #6366f1); color: #ffffff; border: none; padding: 6px 12px; border-radius: 6px; cursor: pointer; font-size: 12px; font-weight: 600; transition: filter 0.18s var(--cerb-ease); }
        .q-add-box button:hover { filter: brightness(1.1); }
        .q-list { flex: 1; overflow-y: auto; padding: 10px; display: flex; flex-direction: column; }
        .q-list .q-item + .q-item { margin-top: 6px; }
        .q-empty { text-align: center; color: #94a3b8; font-size: 12px; padding: 22px 12px; line-height: 1.45; }
        .q-item { display: flex; justify-content: space-between; align-items: center; background: var(--cerb-surface-subtle); padding: 8px 12px; border-radius: 6px; border: 1px solid rgba(255,255,255,0.06); border-left: 3px solid transparent; transition: border-color 0.15s var(--cerb-ease), opacity 0.15s var(--cerb-ease); }
        .q-item.playing { border-color: rgba(34, 211, 238, 0.3); border-left-color: #22d3ee; background: rgba(34, 211, 238, 0.09); }
        .q-item.played { opacity: 0.68; }
        .q-playing-tag { display: inline-flex; align-items: center; margin-left: 6px; padding: 1px 6px; font-size: 10px; font-weight: 700; color: #67e8f9; background: rgba(34, 211, 238, 0.16); border: 1px solid rgba(34, 211, 238, 0.35); border-radius: 4px; vertical-align: middle; }
        .q-playing-dot { width: 6px; height: 6px; border-radius: 50%; background: #22d3ee; margin-right: 5px; }
        .q-king-bar { display: flex; align-items: center; justify-content: space-between; padding: 6px 10px; background: rgba(250, 204, 21, 0.08); border-top: 1px solid rgba(250, 204, 21, 0.2); font-size: 11px; color: #fde68a; }
        .q-king-info { display: flex; align-items: center; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
        .q-king-streak { margin-left: 6px; padding: 1px 6px; border-radius: 4px; background: rgba(251, 146, 60, 0.2); color: #fdba74; font-weight: 700; font-size: 10px; }
        .q-king-reset { background: transparent; border: 1px solid rgba(253, 224, 71, 0.3); color: #fde047; border-radius: 4px; padding: 2px 6px; font-size: 10px; cursor: pointer; margin-left: 6px; }
        .q-king-reset:hover { background: rgba(253, 224, 71, 0.16); }
        .q-name { font-size: 13px; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 210px; }
        .q-name.played { text-decoration: line-through; color: var(--cerb-text-muted); }
        .q-controls { display: flex; }
        .q-controls button + button { margin-left: 4px; }
        .q-controls button { background: transparent; border: 1px solid rgba(255,255,255,0.1); border-radius: 4px; cursor: pointer; font-size: 11px; padding: 4px; transition: background-color 0.15s var(--cerb-ease), border-color 0.15s var(--cerb-ease), color 0.15s var(--cerb-ease), transform 0.15s var(--cerb-ease); color: #ccc; }
        .q-controls button:hover:not(:disabled) { background: rgba(255,255,255,0.1); transform: scale(1.1); }
        .q-controls button:disabled { opacity: 0.3; cursor: not-allowed; }
        .q-controls button.danger:hover { background: rgba(239,68,68,0.2); border-color: #ef4444; color: #f87171; }
        .q-footer { padding: 10px; background: rgba(0,0,0,0.3); text-align: right; border-top: 1px solid rgba(255,255,255,0.05); display: flex; justify-content: space-between; align-items: center; }
        .q-obs-box { border-top: 1px solid rgba(255,255,255,0.07); background: rgba(10, 14, 22, 0.55); }
        .q-obs-toggle { width: 100%; display: flex; align-items: center; justify-content: space-between; padding: 7px 10px; background: transparent; border: none; color: #cbd5e1; font-size: 11px; font-weight: 600; cursor: pointer; text-align: left; }
        .q-obs-toggle:hover { background: rgba(255,255,255,0.04); }
        .q-obs-badge { font-size: 11px; font-weight: 700; color: #38bdf8; background: rgba(56, 189, 248, 0.12); border: 1px solid rgba(56, 189, 248, 0.3); border-radius: 4px; padding: 1px 6px; font-variant-numeric: tabular-nums; }
        .q-obs-body { padding: 6px 10px 10px; display: none; border-top: 1px solid rgba(255,255,255,0.05); }
        .q-obs-body.open { display: block; }
        .q-obs-summary { display: flex; justify-content: space-between; align-items: center; font-size: 11px; color: #94a3b8; margin-bottom: 6px; font-variant-numeric: tabular-nums; }
        .q-obs-summary strong { color: #f8fafc; font-size: 12px; }
        .q-obs-inputs { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; }
        .q-obs-side { display: flex; align-items: center; background: rgba(14, 18, 26, 0.7); border: 1px solid rgba(255,255,255,0.1); border-radius: 6px; padding: 2px 4px; }
        .q-obs-side-lbl { font-size: 10px; font-weight: 700; color: #94a3b8; margin: 0 4px; max-width: 68px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .q-names-row { display: flex; align-items: center; justify-content: space-between; }
        .q-name-input { flex: 1; min-width: 0; padding: 5px 8px; background: rgba(14, 18, 26, 0.72); border: 1px solid rgba(255,255,255,0.12); border-radius: 6px; color: #f1f5f9; font-size: 11px; font-weight: 600; outline: none; transition: border-color 0.15s var(--cerb-ease), background-color 0.15s var(--cerb-ease); }
        .q-name-input::placeholder { color: #94a3b8; font-weight: 500; }
        .q-name-input:focus { border-color: #38bdf8; }
        .q-name-input.is-custom { border-color: rgba(56, 189, 248, 0.55); background: rgba(56, 189, 248, 0.1); color: #ffffff; }
        .q-obs-step { background: rgba(255,255,255,0.06); border: none; color: #e2e8f0; width: 20px; height: 22px; border-radius: 4px; cursor: pointer; font-size: 12px; font-weight: 700; line-height: 1; }
        .q-obs-step:hover { background: rgba(56, 189, 248, 0.25); color: #fff; }
        .q-obs-num { width: 32px; background: transparent; border: none; color: #fff; text-align: center; font-size: 12px; font-weight: 700; outline: none; font-variant-numeric: tabular-nums; -moz-appearance: textfield; }
        .q-obs-num::-webkit-inner-spin-button, .q-obs-num::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
        .q-obs-vs { font-size: 11px; color: #94a3b8; font-weight: 700; margin: 0 4px; }
        .q-obs-actions { display: flex; align-items: center; }
        .q-obs-act-btn { background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.1); color: #cbd5e1; border-radius: 4px; padding: 4px 7px; font-size: 11px; font-weight: 600; cursor: pointer; }
        .q-obs-act-btn:hover { background: rgba(255,255,255,0.12); color: #fff; }
        .q-obs-act-btn + .q-obs-act-btn { margin-left: 5px; }
        .q-obs-resume-btn { flex: 1; background: rgba(56, 189, 248, 0.16); border-color: rgba(56, 189, 248, 0.4); color: #7dd3fc; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .q-obs-resume-btn:hover { background: rgba(56, 189, 248, 0.28); color: #fff; }
        .q-obs-warn { margin-top: 5px; font-size: 10px; color: #fbbf24; line-height: 1.3; }
        .q-overlay-badge { font-size: 10px; font-weight: 700; padding: 1px 6px; border-radius: 4px; background: rgba(148,163,184,0.16); color: #94a3b8; text-transform: uppercase; letter-spacing: 0.04em; }
        .q-overlay-badge.online { background: rgba(16,185,129,0.18); color: #34d399; border: 1px solid rgba(16,185,129,0.35); }
        .q-overlay-row { display: flex; align-items: center; margin-top: 6px; }
        .q-overlay-row > * + * { margin-left: 5px; }
        .q-overlay-url { flex: 1; min-width: 0; padding: 4px 7px; background: rgba(14, 18, 26, 0.78); border: 1px solid rgba(255,255,255,0.12); border-radius: 5px; color: #7dd3fc; font-size: 11px; font-family: monospace; outline: none; }
        .q-overlay-label-clear { padding: 4px 8px; }
        .q-clear-btn { background: transparent; border: 1px solid rgba(239,68,68,0.4); color: #f87171; padding: 5px 10px; border-radius: 4px; font-size: 11px; font-weight: 500; cursor: pointer; transition: background-color 0.15s var(--cerb-ease), border-color 0.15s var(--cerb-ease); }
        .q-clear-btn:hover { background: rgba(239,68,68,0.2); }
        #cerberusPanel .content::-webkit-scrollbar, .q-list::-webkit-scrollbar { width: 6px; }
        #cerberusPanel .content::-webkit-scrollbar-thumb, .q-list::-webkit-scrollbar-thumb { background: rgba(255, 255, 255, 0.2); border-radius: 4px; }
        #cerberusPanel .content::-webkit-scrollbar-track, .q-list::-webkit-scrollbar-track { background: transparent; }

        /* [CERBERUS] Toast Notification System */
        .cerb-toast-container {
            position: fixed;
            bottom: 24px;
            right: 24px;
            display: flex;
            flex-direction: column;
            z-index: 100002;
            pointer-events: none;
        }
        .cerb-toast + .cerb-toast {
            margin-top: 10px;
        }
        .cerb-toast {
            pointer-events: auto;
            position: relative;
            display: flex;
            align-items: flex-start;
            background: linear-gradient(135deg, rgba(16, 22, 34, 0.96) 0%, rgba(11, 15, 24, 0.96) 100%);
            border: 1px solid rgba(255, 255, 255, 0.11);
            border-left: 3px solid #ef4444;
            box-shadow: 0 12px 28px rgba(0, 0, 0, 0.48), 0 0 0 1px rgba(255, 255, 255, 0.03) inset;
            color: #f1f5f9;
            padding: 12px 14px 14px 13px;
            border-radius: 10px;
            font-size: 12px;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
            backdrop-filter: blur(10px);
            -webkit-backdrop-filter: blur(10px);
            animation: cerbToastIn 0.28s cubic-bezier(0.16, 1, 0.3, 1) forwards;
            transition: opacity 0.22s ease, transform 0.22s ease, border-color 0.2s ease, box-shadow 0.2s ease;
            min-width: 296px;
            max-width: 368px;
            overflow: hidden;
            user-select: none;
        }
        .cerb-toast.is-clickable {
            cursor: pointer;
        }
        .cerb-toast.is-clickable:hover {
            border-color: rgba(255, 255, 255, 0.22);
            box-shadow: 0 14px 32px rgba(0, 0, 0, 0.56);
        }
        .cerb-toast.cerb-toast-update {
            animation: cerbToastUpdate 0.28s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .cerb-toast.cerb-toast-out {
            opacity: 0;
            transform: translateX(35px) scale(0.96);
        }
        .cerb-toast-icon-wrap {
            width: 34px;
            height: 34px;
            border-radius: 9px;
            display: flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
            margin-right: 12px;
            margin-top: 1px;
            background: rgba(239, 68, 68, 0.12);
            border: 1px solid rgba(239, 68, 68, 0.28);
        }
        .cerb-toast-content {
            display: flex;
            flex-direction: column;
            justify-content: center;
            min-width: 0;
            flex: 1;
            padding-right: 22px;
        }
        .cerb-toast-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            margin: 0 0 3px 0;
        }
        .cerb-toast-user {
            font-size: 13px;
            font-weight: 600;
            color: #f8fafc;
            line-height: 1.3;
            letter-spacing: 0.1px;
            word-break: break-word;
            margin: 0;
            min-width: 0;
        }
        .cerb-toast-badge {
            flex-shrink: 0;
            font-size: 11px;
            font-weight: 700;
            line-height: 1;
            padding: 3px 7px;
            border-radius: 999px;
            letter-spacing: 0.2px;
            border: 1px solid transparent;
        }
        .cerb-toast-badge.tone-up, .cerb-notif-badge.tone-up {
            color: #4ade80;
            background: rgba(34, 197, 94, 0.14);
            border-color: rgba(74, 222, 128, 0.35);
        }
        .cerb-toast-badge.tone-down, .cerb-notif-badge.tone-down {
            color: #fb7185;
            background: rgba(244, 63, 94, 0.14);
            border-color: rgba(251, 113, 133, 0.35);
        }
        .cerb-toast-badge.tone-info, .cerb-notif-badge.tone-info {
            color: #38bdf8;
            background: rgba(56, 189, 248, 0.14);
            border-color: rgba(56, 189, 248, 0.32);
        }
        .cerb-toast-badge.tone-warn, .cerb-notif-badge.tone-warn {
            color: #fbbf24;
            background: rgba(251, 191, 36, 0.14);
            border-color: rgba(251, 191, 36, 0.32);
        }
        .cerb-toast-badge.tone-neutral, .cerb-notif-badge.tone-neutral {
            color: #cbd5e1;
            background: rgba(148, 163, 184, 0.14);
            border-color: rgba(148, 163, 184, 0.28);
        }
        .cerb-toast-desc {
            font-size: 12px;
            font-weight: 400;
            color: #94a3b8;
            line-height: 1.38;
            word-break: break-word;
            margin: 0;
        }
        .cerb-toast-desc strong {
            color: #e2e8f0;
            font-weight: 600;
        }
        .cerb-toast-meta {
            display: flex;
            flex-wrap: wrap;
            gap: 5px;
            margin-top: 7px;
        }
        .cerb-toast-chip {
            font-size: 10.5px;
            font-weight: 600;
            color: #cbd5e1;
            background: rgba(255, 255, 255, 0.06);
            border: 1px solid rgba(255, 255, 255, 0.09);
            padding: 2px 7px;
            border-radius: 5px;
            line-height: 1.25;
        }
        .cerb-toast-close {
            position: absolute;
            top: 8px;
            right: 8px;
            width: 22px;
            height: 22px;
            display: flex;
            align-items: center;
            justify-content: center;
            background: transparent;
            border: none;
            color: #64748b;
            font-size: 16px;
            line-height: 1;
            cursor: pointer;
            padding: 0;
            border-radius: 5px;
            transition: color 0.15s, background 0.15s;
        }
        .cerb-toast-close:hover {
            color: #f1f5f9;
            background: rgba(255, 255, 255, 0.1);
        }
        .cerb-toast-progress {
            position: absolute;
            bottom: 0;
            left: 0;
            height: 2px;
            background: linear-gradient(90deg, #ef4444, #f87171);
            width: 100%;
            border-radius: 0 0 10px 10px;
            animation: cerbToastBar 7.5s linear forwards;
        }
        @keyframes cerbToastBar {
            from { width: 100%; }
            to { width: 0%; }
        }
        @keyframes cerbToastIn {
            from { opacity: 0; transform: translateX(28px) scale(0.96); }
            to { opacity: 1; transform: translateX(0) scale(1); }
        }
        @keyframes cerbToastUpdate {
            0% { transform: scale(0.985); }
            50% { transform: scale(1.012); }
            100% { transform: scale(1); }
        }
        /* Favorito / Verde */
        .cerb-toast.cerb-toast-fav { border-left-color: #22c55e; }
        .cerb-toast.cerb-toast-fav .cerb-toast-icon-wrap {
            background: rgba(74, 222, 128, 0.12);
            border-color: rgba(74, 222, 128, 0.25);
        }
        .cerb-toast.cerb-toast-fav .cerb-toast-progress {
            background: linear-gradient(90deg, #16a34a, #4ade80);
        }
        /* Sincronização / Azul / Ciano */
        .cerb-toast.cerb-toast-sync { border-left-color: #38bdf8; }
        .cerb-toast.cerb-toast-sync .cerb-toast-icon-wrap {
            background: rgba(56, 189, 248, 0.12);
            border-color: rgba(56, 189, 248, 0.25);
        }
        .cerb-toast.cerb-toast-sync .cerb-toast-progress {
            background: linear-gradient(90deg, #0284c7, #38bdf8);
        }
        /* Sucesso / Verde */
        .cerb-toast.cerb-toast-success { border-left-color: #22c55e; }
        .cerb-toast.cerb-toast-success .cerb-toast-icon-wrap {
            background: rgba(74, 222, 128, 0.12);
            border-color: rgba(74, 222, 128, 0.25);
        }
        .cerb-toast.cerb-toast-success .cerb-toast-progress {
            background: linear-gradient(90deg, #16a34a, #4ade80);
        }
        /* Subida de Ranking / Esmeralda */
        .cerb-toast.cerb-toast-rank-up {
            border-left-color: #22c55e;
            background: linear-gradient(135deg, rgba(16, 30, 26, 0.96) 0%, rgba(11, 17, 24, 0.96) 100%);
        }
        .cerb-toast.cerb-toast-rank-up .cerb-toast-icon-wrap {
            background: rgba(34, 197, 94, 0.15);
            border-color: rgba(74, 222, 128, 0.35);
        }
        .cerb-toast.cerb-toast-rank-up .cerb-toast-progress {
            background: linear-gradient(90deg, #16a34a, #4ade80);
        }
        /* Queda de Ranking / Coral */
        .cerb-toast.cerb-toast-rank-down {
            border-left-color: #f43f5e;
            background: linear-gradient(135deg, rgba(32, 16, 22, 0.96) 0%, rgba(14, 15, 22, 0.96) 100%);
        }
        .cerb-toast.cerb-toast-rank-down .cerb-toast-icon-wrap {
            background: rgba(244, 63, 94, 0.15);
            border-color: rgba(251, 113, 133, 0.35);
        }
        .cerb-toast.cerb-toast-rank-down .cerb-toast-progress {
            background: linear-gradient(90deg, #e11d48, #fb7185);
        }
        /* Erro / Vermelho */
        .cerb-toast.cerb-toast-error { border-left-color: #ef4444; }
        /* Aviso / Amarelo */
        .cerb-toast.cerb-toast-warn { border-left-color: #fbbf24; }
        .cerb-toast.cerb-toast-warn .cerb-toast-icon-wrap {
            background: rgba(251, 191, 36, 0.12);
            border-color: rgba(251, 191, 36, 0.25);
        }
        .cerb-toast.cerb-toast-warn .cerb-toast-progress {
            background: linear-gradient(90deg, #d97706, #fbbf24);
        }
        .cerb-notif-badge {
            display: inline-block;
            margin-left: 6px;
            padding: 1px 6px;
            border-radius: 999px;
            font-size: 10px;
            font-weight: 700;
            line-height: 1.3;
            border: 1px solid transparent;
            vertical-align: middle;
        }
        /* [CERBERUS] Native Notifications Drawer History Integration */
        .notificationsSection.cerb-has-notifications {
            display: flex !important;
            flex-direction: column !important;
        }
        .notificationsSection.cerb-has-notifications > * {
            flex-shrink: 0;
        }
        .notificationsSection.cerb-has-notifications .notifications-empty {
            display: none !important;
        }
        .notificationsButton .notificationsIndicator.cerb-indicator-active {
            display: flex !important;
        }
        #cerbNativeNotifToolbar {
            order: -1;
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 0 2rem .65rem;
            margin-bottom: .35rem;
            border-bottom: 1px solid var(--mainColor-light);
            font-size: .72rem;
            font-weight: 700;
            letter-spacing: .04em;
            color: var(--mainColor-lighter);
            text-transform: uppercase;
            user-select: none;
        }
        #cerbNativeNotifToolbar .cerb-notif-clear-all {
            background: transparent;
            border: 0;
            padding: 2px 4px;
            color: var(--mainColor-lighter);
            font-family: inherit;
            font-size: .72rem;
            font-weight: 700;
            text-transform: uppercase;
            cursor: pointer;
            transition: color .2s ease-out;
        }
        #cerbNativeNotifToolbar .cerb-notif-clear-all:hover {
            color: var(--errorColor);
            text-shadow: 0 0 12px var(--errorColor);
        }
        .notificationsSection.cerb-has-notifications > .notification-challenge,
        .notificationsSection.cerb-has-notifications > .notification-mention {
            position: relative;
            padding: .55rem 2rem .95rem;
            margin-bottom: .4rem;
            border-bottom: 1px solid var(--mainColor-light) !important;
            transition: background-color .15s ease-out;
        }
        .notificationsSection.cerb-has-notifications > .cerb-is-last-notif {
            border-bottom: 0 !important;
        }
        .notificationsSection > .notification-challenge .header,
        .notificationsSection > .notification-mention .header {
            padding-right: 4.1rem;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            margin-bottom: .45rem;
            transition: color .2s ease-out;
        }
        .notificationsSection > .cerb-native-notif.is-clickable {
            cursor: pointer;
        }
        .notificationsSection > .cerb-native-notif.is-clickable:hover {
            background-color: rgba(255, 255, 255, 0.03);
        }
        .notificationsSection > .cerb-native-notif .header:hover {
            color: #fff;
        }
        .notificationsSection > .cerb-native-notif.cerb-notif-reject .header {
            color: var(--errorColor, #f87171);
        }
        .notificationsSection > .cerb-native-notif.cerb-notif-fav .header {
            color: #4ade80;
        }
        .notificationsSection > .cerb-native-notif.cerb-notif-success .header,
        .notificationsSection > .cerb-native-notif.cerb-notif-rank-up .header,
        .notificationsSection > .cerb-native-notif.cerb-notif-info .header {
            color: #4ade80;
        }
        .notificationsSection > .cerb-native-notif.cerb-notif-warn .header {
            color: var(--accentColor, #fbbf24);
        }
        .notificationsSection > .cerb-native-notif.cerb-notif-error .header,
        .notificationsSection > .cerb-native-notif.cerb-notif-rank-down .header {
            color: #fb7185;
        }
        .notificationsSection > .cerb-native-notif.notification-challenge .content {
            display: flex;
            flex-flow: row nowrap;
            align-items: center;
            justify-content: space-between;
        }
        .notificationsSection > .cerb-native-notif.notification-challenge .content > * + * {
            margin-left: .5rem;
        }
        .notificationsSection > .cerb-native-notif.notification-challenge .content .challenger {
            display: flex;
            flex-flow: row nowrap;
            align-items: center;
            min-width: 0;
            overflow: hidden;
        }
        .notificationsSection > .cerb-native-notif.notification-challenge .content .challenger .flag {
            width: 17px;
            height: 17px;
            flex-shrink: 0;
            background-size: 21px 15px;
            background-position: 50%;
            background-repeat: no-repeat;
            border-radius: 8px;
            border: 1px solid #351b30;
            margin-right: .5rem;
        }
        .notificationsSection > .cerb-native-notif.notification-challenge .content .challenger .name {
            text-transform: none;
            color: #fff;
            margin-right: .5rem;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .notificationsSection > .cerb-native-notif.notification-challenge .content .challenger img {
            width: 1rem;
            height: 1rem;
            flex-shrink: 0;
            margin-right: .5rem;
        }
        .notificationsSection > .cerb-native-notif.notification-mention .content.cerb-notif-mention-desc {
            text-transform: none;
            font-weight: 400;
            font-size: .82rem;
            color: rgba(255, 255, 255, 0.9);
            line-height: 1.35;
            min-width: 0;
            word-break: break-word;
        }
        .cerb-native-row-actions {
            position: absolute;
            top: .5rem;
            right: 2rem;
            display: flex;
            flex-flow: row nowrap;
            align-items: center;
            z-index: 2;
        }
        .notifications-empty .cerb-native-row-actions {
            display: none !important;
        }
        .cerb-native-row-actions .cerb-notif-time {
            font-size: .72rem;
            font-weight: 600;
            color: var(--mainColor-lighter);
            text-transform: none;
            margin-right: .45rem;
            white-space: nowrap;
        }
        .cerb-native-row-actions .cerb-notif-dismiss {
            background: transparent;
            border: 0;
            padding: 0 3px;
            color: var(--mainColor-lighter);
            font-size: 1rem;
            line-height: 1;
            cursor: pointer;
            transition: color .2s ease-out;
        }
        .cerb-native-row-actions .cerb-notif-dismiss:hover {
            color: var(--errorColor);
            text-shadow: 0 0 12px var(--errorColor);
        }
        @media (prefers-reduced-motion: reduce) {
            #cerberusPanel, #cerberusQueueWindow, #cerberusSimulatorWindow, #cerbPlayerProfileCard,
            .cerb-toast, .cerb-fab-btn, .cerb-sync-btn, .cerb-card-btn,
            .cerb-h2h-action-btn, .cerb-win-bar-fill, .slider, .slider:before {
                transition-duration: 0.01ms !important;
                animation-duration: 0.01ms !important;
                animation-iteration-count: 1 !important;
            }
        }
    `;
    document.head.appendChild(style);
}

const MAX_NATIVE_NOTIFICATIONS = 35;

function formatNativeNotifTime(ts) {
    const d = new Date(ts || Date.now());
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
}

function getScopedVueAttribute(el) {
    if (!el || !el.attributes) return '';
    for (let i = 0; i < el.attributes.length; i++) {
        const name = el.attributes[i].name;
        if (name && name.startsWith('data-v-')) return name;
    }
    return '';
}

function resolveNotificationUserSnapshot(username, channelHint, channelIdHint, explicitUserObj) {
    const { normalizeUsername } = require('./utils.js');
    const fcade = (typeof window !== 'undefined' && window.CerberusFCADE) ? window.CerberusFCADE : null;
    const normKey = normalizeUsername(username);
    const lowerKey = normKey.toLowerCase();

    let userObj = (explicitUserObj && typeof explicitUserObj === 'object') ? explicitUserObj : null;
    if (!userObj && fcade && fcade.globalUsers && lowerKey) {
        userObj = fcade.globalUsers[normKey] || fcade.globalUsers[lowerKey] || null;
        if (!userObj) {
            for (const u of Object.values(fcade.globalUsers)) {
                if (!u) continue;
                const candidate = (u.name || u.id || '').toLowerCase();
                if (candidate === lowerKey) {
                    userObj = u;
                    break;
                }
            }
        }
    }

    let channelId = channelIdHint || '';
    let channelName = channelHint || '';
    if (fcade && Array.isArray(fcade.channels)) {
        const matched = fcade.channels.find(c =>
            c && ((channelId && c.id === channelId) || (channelHint && (c.id === channelHint || c.name === channelHint)))
        ) || (!channelHint && !channelId && fcade.activeChannelId ? fcade.channels.find(c => c && c.id === fcade.activeChannelId) : null);
        if (matched) {
            channelId = matched.id || channelId;
            channelName = matched.name || channelName;
        }
    }
    if (!channelName && typeof document !== 'undefined') {
        const activeName = document.querySelector('.channelItem.active .channelItemName');
        if (activeName && activeName.textContent) {
            channelName = activeName.textContent.trim();
        }
    }

    const isoCode = userObj?.country?.iso_code ? String(userObj.country.iso_code).toLowerCase() : '';
    const countryName = userObj?.country?.full_name || '';

    let rankSrc = '';
    const rankVal = (userObj?.channelRank && channelId) ? userObj.channelRank[channelId] : undefined;
    if (typeof rankVal === 'number' && !isNaN(rankVal)) {
        rankSrc = `static/ranks/rank${rankVal}.png`;
    }

    let pingSrc = '';
    let pingTitle = '';
    if (userObj && (typeof userObj.ping === 'number' || typeof userObj.vping === 'number')) {
        try {
            pingSrc = fcade?.global?.getPingSrc
                ? fcade.global.getPingSrc(userObj)
                : (userObj.wlan ? `static/ping/wlan_${userObj.vping || 0}.png` : `static/ping/connection_${userObj.vping || 0}.png`);
            pingTitle = fcade?.global?.getPingTitle
                ? fcade.global.getPingTitle(userObj)
                : (typeof userObj.ping === 'number' ? `Estimated ping: ${Math.round(0.75 * userObj.ping)}~${userObj.ping} ms` : '');
        } catch (_) { }
    }

    return {
        displayName: userObj?.name || normKey || 'Player',
        userKey: normKey || userObj?.name || '',
        channelId,
        channelName,
        isoCode,
        countryName,
        rankSrc,
        pingSrc,
        pingTitle
    };
}

function setNativeNotificationIndicator(active) {
    if (typeof document === 'undefined') return;
    const wrapper = document.querySelector('.notificationsWrapper');
    if (active && wrapper && wrapper.classList.contains('active')) return;

    try {
        const parentVm = wrapper && wrapper.__vue__ && wrapper.__vue__.$parent;
        if (parentVm && typeof parentVm.showNotificationsIndicator === 'boolean') {
            parentVm.showNotificationsIndicator = Boolean(active);
        }
    } catch (_) { }

    const indicator = document.querySelector('.notificationsButton .notificationsIndicator');
    if (indicator) {
        indicator.classList.toggle('cerb-indicator-active', Boolean(active));
    }
}

let _nativeNotifSeq = 0;

function getNativeNotifVm() {
    if (typeof document === 'undefined') return null;
    const wrapper = document.querySelector('.notificationsWrapper');
    return (wrapper && wrapper.__vue__) ? wrapper.__vue__ : null;
}

function getNativeNotificationElements(section) {
    if (!section) return [];
    return Array.from(section.children || []).filter(el =>
        el &&
        el.classList &&
        (el.classList.contains('notification-challenge') || el.classList.contains('notification-mention')) &&
        !el.classList.contains('cerb-native-notif')
    );
}

function hookNativeNotificationsVm() {
    const notifVm = getNativeNotifVm();
    if (!notifVm) return null;

    if (Array.isArray(notifVm.notifications) && notifVm.notifications.length > 0) {
        const now = Date.now();
        for (let i = 0; i < notifVm.notifications.length; i++) {
            const item = notifVm.notifications[i];
            if (item && typeof item === 'object' && typeof item._cerbTs !== 'number') {
                item._cerbTs = now - (i + 1) * 1000;
                item._cerbSeq = -100000 - i;
            }
        }
    }

    if (!notifVm._cerbNotifHooked && typeof notifVm.onNewNotification === 'function') {
        notifVm._cerbNotifHooked = true;
        const origOnNewNotification = notifVm.onNewNotification;
        notifVm.onNewNotification = function () {
            const prevLen = Array.isArray(this.notifications) ? this.notifications.length : 0;
            const res = origOnNewNotification.apply(this, arguments);
            try {
                if (Array.isArray(this.notifications) && this.notifications.length > prevLen && this.notifications[0]) {
                    this.notifications[0]._cerbTs = Date.now();
                    this.notifications[0]._cerbSeq = ++_nativeNotifSeq;
                }
            } catch (_) { }
            setTimeout(syncNativeNotificationsSection, 0);
            return res;
        };
    }

    return notifVm;
}

function ensureRowDismissActions(row, timeText, dismissLabel, onDismiss) {
    let actionsEl = Array.from(row.children || []).find(ch => ch && ch.classList && ch.classList.contains('cerb-native-row-actions'));
    if (!actionsEl) {
        actionsEl = document.createElement('div');
        actionsEl.className = 'cerb-native-row-actions';
        actionsEl.innerHTML = `<span class="cerb-notif-time"></span><button type="button" class="cerb-notif-dismiss" title="${escapeHtml(dismissLabel)}">×</button>`;
        actionsEl.addEventListener('click', (e) => e.stopPropagation());
        const btn = actionsEl.querySelector('.cerb-notif-dismiss');
        if (btn) {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                e.preventDefault();
                if (typeof row._cerbOnDismiss === 'function') row._cerbOnDismiss(e);
            });
        }
        row.appendChild(actionsEl);
    }
    row._cerbOnDismiss = onDismiss;
    const timeEl = actionsEl.querySelector('.cerb-notif-time');
    if (timeEl && timeEl.textContent !== timeText) {
        timeEl.textContent = timeText;
    }
}

function buildCerberusNotifElement(item, scopeAttrHtml, viewProfileTip, dismissLabel) {
    const el = document.createElement('div');
    el.setAttribute('data-cerb-notif-id', item.id);

    if (item.layout === 'challenge') {
        const snap = item.snapshot || {};
        const kindClass = item.kind === 'favorite' ? 'cerb-notif-fav' : (item.kind === 'filter' ? 'cerb-notif-warn' : 'cerb-notif-reject');
        const clickableClass = item.userKey ? ' is-clickable' : '';
        el.className = `notification-challenge cerb-native-notif ${kindClass}${clickableClass}`;
        if (item.userKey) el.title = viewProfileTip;

        const flagHtml = snap.isoCode
            ? `<div${scopeAttrHtml} title="${escapeHtml(snap.countryName || snap.isoCode.toUpperCase())}" class="flag" style="background-image: url(&quot;static/flags/${escapeHtml(snap.isoCode)}.png&quot;);"></div>`
            : '';
        const rankHtml = snap.rankSrc ? `<img${scopeAttrHtml} src="${escapeHtml(snap.rankSrc)}">` : '';
        const pingHtml = snap.pingSrc
            ? `<img${scopeAttrHtml} src="${escapeHtml(snap.pingSrc)}" title="${escapeHtml(snap.pingTitle || '')}">`
            : '';

        el.innerHTML = `
            <div${scopeAttrHtml} class="header" title="${escapeHtml(item.headerTitle || item.title)}">${escapeHtml(item.title)}</div>
            <div${scopeAttrHtml} class="content">
                <div${scopeAttrHtml} class="challenger">
                    ${flagHtml}
                    <div${scopeAttrHtml} class="name">${escapeHtml(snap.displayName || item.userKey || 'Player')}</div>
                    ${rankHtml}
                    ${pingHtml}
                </div>
            </div>
        `;
        if (item.userKey) {
            el.addEventListener('click', (e) => {
                if (e.target && e.target.closest('.cerb-native-row-actions')) return;
                e.stopPropagation();
                openPlayerProfileCard(item.userKey, el, 'notif');
            });
        }
    } else {
        const levelClass = item.kind === 'error'
            ? 'cerb-notif-error'
            : (item.kind === 'rank-down'
                ? 'cerb-notif-rank-down'
                : (item.kind === 'rank-up'
                    ? 'cerb-notif-rank-up'
                    : (item.kind === 'warn' ? 'cerb-notif-warn' : 'cerb-notif-success')));
        const badgeTone = ['up', 'down', 'info', 'warn', 'neutral'].includes(item.badgeTone) ? item.badgeTone : 'neutral';
        const badgeHtml = item.badge
            ? `<span${scopeAttrHtml} class="cerb-notif-badge tone-${badgeTone}">${escapeHtml(item.badge)}</span>`
            : '';
        const chipsText = Array.isArray(item.chips) && item.chips.length > 0
            ? ` · ${item.chips.join(' · ')}`
            : '';
        el.className = `notification-mention cerb-native-notif ${levelClass}`;
        el.innerHTML = `
            <div${scopeAttrHtml} class="header" title="${escapeHtml(item.headerTitle || item.title)}">${escapeHtml(item.title)}${badgeHtml}</div>
            <div${scopeAttrHtml} class="content cerb-notif-mention-desc">${escapeHtml((item.desc || '') + chipsText)}</div>
        `;
    }

    ensureRowDismissActions(el, formatNativeNotifTime(item.timestamp), dismissLabel, () => {
        if (window.CerberusState && Array.isArray(window.CerberusState.notificationHistory)) {
            window.CerberusState.notificationHistory = window.CerberusState.notificationHistory.filter(n => n.id !== item.id);
        }
        syncNativeNotificationsSection();
    });

    return el;
}

function syncNativeNotificationsSection() {
    if (typeof document === 'undefined') return;
    const section = document.querySelector('.notificationsSection');
    if (!section) return;

    const notifVm = hookNativeNotificationsVm();
    const state = window.CerberusState || (window.CerberusState = {});
    const history = Array.isArray(state.notificationHistory) ? state.notificationHistory : [];
    const nativeEls = getNativeNotificationElements(section);
    const nativeDataList = (notifVm && Array.isArray(notifVm.notifications)) ? notifVm.notifications : [];
    const totalCount = history.length + nativeEls.length;

    const legacyGroup = section.querySelector('#cerbNativeNotificationsGroup');
    if (legacyGroup) legacyGroup.remove();

    Array.from(section.children || []).forEach(ch => {
        if (!ch || !ch.classList) return;
        const isNotifRow = ch.classList.contains('notification-challenge') ||
            ch.classList.contains('notification-mention') ||
            ch.classList.contains('cerb-native-notif');
        if (!isNotifRow && ch.id !== 'cerbNativeNotifToolbar') {
            ch.querySelectorAll('.cerb-native-row-actions').forEach(a => a.remove());
            ch.removeAttribute('data-cerb-native-ts');
            ch.style.order = '';
            ch.classList.remove('cerb-is-last-notif');
        }
    });

    section.classList.toggle('cerb-has-notifications', totalCount > 0);

    let toolbar = section.querySelector('#cerbNativeNotifToolbar');
    if (totalCount === 0) {
        if (toolbar) toolbar.remove();
        Array.from(section.children || []).forEach(ch => {
            if (ch && ch.classList && ch.classList.contains('cerb-native-notif')) ch.remove();
        });
        return;
    }

    const scopeAttr = getScopedVueAttribute(section);
    const scopeAttrHtml = scopeAttr ? ` ${scopeAttr}=""` : '';
    const dismissLabel = t('notifications.dismiss') || 'Remover';
    const viewProfileTip = t('notifications.viewProfile') || 'Clique para ver perfil';
    const sectionTitle = t('notifications.allTitle') || t('notifications.sectionTitle') || 'Notificações';
    const clearLabel = t('notifications.clearAll') || 'Limpar';

    if (!toolbar) {
        toolbar = document.createElement('div');
        toolbar.id = 'cerbNativeNotifToolbar';
        toolbar.innerHTML = `<span class="cerb-notif-title"></span><button type="button" class="cerb-notif-clear-all"></button>`;
        const clearBtn = toolbar.querySelector('.cerb-notif-clear-all');
        if (clearBtn) {
            clearBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                if (window.CerberusState) window.CerberusState.notificationHistory = [];
                const liveVm = getNativeNotifVm();
                if (liveVm && Array.isArray(liveVm.notifications) && liveVm.notifications.length > 0) {
                    liveVm.notifications.splice(0, liveVm.notifications.length);
                }
                setNativeNotificationIndicator(false);
                syncNativeNotificationsSection();
            });
        }
        section.prepend(toolbar);
    }
    const titleSpan = toolbar.querySelector('.cerb-notif-title');
    if (titleSpan) titleSpan.textContent = `${sectionTitle} (${totalCount})`;
    const clearBtn = toolbar.querySelector('.cerb-notif-clear-all');
    if (clearBtn) clearBtn.textContent = clearLabel;

    // Reconcile Cerberus custom notification elements directly inside .notificationsSection
    const existingById = new Map();
    Array.from(section.children || []).forEach(ch => {
        if (ch && ch.classList && ch.classList.contains('cerb-native-notif')) {
            const nid = ch.getAttribute('data-cerb-notif-id');
            if (nid) existingById.set(nid, ch);
            else ch.remove();
        }
    });

    const activeIds = new Set(history.map(item => item.id));
    for (const [nid, node] of existingById.entries()) {
        if (!activeIds.has(nid)) {
            node.remove();
            existingById.delete(nid);
        }
    }

    const orderedItems = [];
    const fallbackBaseTs = Date.now() - 1000;

    for (let i = 0; i < nativeEls.length; i++) {
        const row = nativeEls[i];
        const dataItem = nativeDataList[i];
        let ts = dataItem && typeof dataItem._cerbTs === 'number' ? dataItem._cerbTs : 0;
        let seq = dataItem && typeof dataItem._cerbSeq === 'number' ? dataItem._cerbSeq : (-100000 - i);
        if (!ts) {
            ts = parseInt(row.dataset.cerbNativeTs || '0', 10);
            if (!ts) {
                ts = fallbackBaseTs - i * 1000;
                row.dataset.cerbNativeTs = String(ts);
            }
        }
        ensureRowDismissActions(row, formatNativeNotifTime(ts), dismissLabel, () => {
            const liveVm = getNativeNotifVm();
            const liveIdx = getNativeNotificationElements(section).indexOf(row);
            if (liveVm && Array.isArray(liveVm.notifications) && liveIdx !== -1) {
                liveVm.notifications.splice(liveIdx, 1);
            } else {
                row.remove();
            }
            setTimeout(syncNativeNotificationsSection, 0);
        });
        orderedItems.push({ el: row, ts, seq });
    }

    for (const entry of history) {
        let el = existingById.get(entry.id);
        if (!el) {
            el = buildCerberusNotifElement(entry, scopeAttrHtml, viewProfileTip, dismissLabel);
            section.appendChild(el);
        } else {
            ensureRowDismissActions(el, formatNativeNotifTime(entry.timestamp), dismissLabel, () => {
                if (window.CerberusState && Array.isArray(window.CerberusState.notificationHistory)) {
                    window.CerberusState.notificationHistory = window.CerberusState.notificationHistory.filter(n => n.id !== entry.id);
                }
                syncNativeNotificationsSection();
            });
        }
        orderedItems.push({ el, ts: entry.timestamp || 0, seq: entry.seq || 0 });
    }

    orderedItems.sort((a, b) => (b.ts - a.ts) || (b.seq - a.seq));
    for (let i = 0; i < orderedItems.length; i++) {
        const el = orderedItems[i].el;
        el.style.order = String(i);
        el.classList.toggle('cerb-is-last-notif', i === orderedItems.length - 1);
    }
}

function isCerberusNotificationMutation(mut) {
    if (mut.type === 'attributes') {
        const el = mut.target;
        const section = el && (el.classList?.contains('notificationsSection') ? el : el.closest?.('.notificationsSection'));
        if (!el || !section || el === section || el.parentElement !== section) return true;
        if (el.id === 'cerbNativeNotifToolbar' || el.classList?.contains('cerb-native-notif')) return true;
        const norm = (cls) => String(cls || '').replace(/\bcerb-is-last-notif\b/g, '').replace(/\s+/g, ' ').trim();
        return norm(mut.oldValue) === norm(el.className);
    }
    const targetEl = mut.target && mut.target.nodeType === 1 ? mut.target : mut.target?.parentElement;
    if (targetEl && (
        targetEl.id === 'cerbNativeNotifToolbar' ||
        Boolean(targetEl.closest('#cerbNativeNotifToolbar')) ||
        targetEl.classList?.contains('cerb-native-notif') ||
        Boolean(targetEl.closest('.cerb-native-notif')) ||
        targetEl.classList?.contains('cerb-native-row-actions') ||
        Boolean(targetEl.closest('.cerb-native-row-actions'))
    )) {
        return true;
    }
    if (mut.type === 'childList') {
        const changedNodes = [...mut.addedNodes, ...mut.removedNodes];
        if (changedNodes.length > 0 && changedNodes.every(n => n && n.nodeType === 1 && (
            n.id === 'cerbNativeNotifToolbar' ||
            n.id === 'cerbNativeNotificationsGroup' ||
            n.classList?.contains('cerb-native-notif') ||
            n.classList?.contains('cerb-native-row-actions')
        ))) {
            return true;
        }
    }
    return false;
}

function bindNativeNotificationsUI() {
    if (typeof document === 'undefined') return;

    hookNativeNotificationsVm();

    const notifBtn = document.querySelector('.notificationsButton');
    if (notifBtn && !notifBtn.dataset.cerbNotifBound) {
        notifBtn.dataset.cerbNotifBound = 'true';
        notifBtn.addEventListener('click', () => {
            setNativeNotificationIndicator(false);
            setTimeout(syncNativeNotificationsSection, 0);
        });
    }

    const section = document.querySelector('.notificationsSection');
    if (section && !section.dataset.cerbNotifObserver) {
        section.dataset.cerbNotifObserver = 'true';
        const observer = new MutationObserver((mutations) => {
            if (mutations.every(isCerberusNotificationMutation)) return;
            syncNativeNotificationsSection();
        });
        observer.observe(section, { childList: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true, subtree: true });
    }

    syncNativeNotificationsSection();
}

function recordNativeNotification(payload) {
    try {
        if (typeof window === 'undefined') return;
        const state = window.CerberusState || (window.CerberusState = {});
        if (!Array.isArray(state.notificationHistory)) state.notificationHistory = [];

        const entry = {
            id: `cn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            timestamp: Date.now(),
            seq: ++_nativeNotifSeq,
            ...payload
        };

        state.notificationHistory.unshift(entry);
        if (state.notificationHistory.length > MAX_NATIVE_NOTIFICATIONS) {
            state.notificationHistory.length = MAX_NATIVE_NOTIFICATIONS;
        }

        bindNativeNotificationsUI();
        setNativeNotificationIndicator(true);
    } catch (e) {
        console.warn('[Cerberus] Error recording native notification:', e);
    }
}

function attachToastLifecycle(toast, container, duration) {
    let remainingMs = duration > 0 ? duration : 0;
    let startedAt = 0;

    const dismiss = () => {
        if (toast.dataset.dismissed) return;
        toast.dataset.dismissed = "true";
        if (toast._dismissTimeout) {
            clearTimeout(toast._dismissTimeout);
            toast._dismissTimeout = null;
        }
        toast.classList.add('cerb-toast-out');
        setTimeout(() => {
            if (toast.parentNode === container) container.removeChild(toast);
        }, 250);
    };

    const scheduleTimer = (ms) => {
        if (toast._dismissTimeout) {
            clearTimeout(toast._dismissTimeout);
            toast._dismissTimeout = null;
        }
        if (ms > 0) {
            startedAt = Date.now();
            toast._dismissTimeout = setTimeout(dismiss, ms);
        }
    };

    const resetTimer = (newDuration) => {
        remainingMs = newDuration > 0 ? newDuration : 0;
        const oldBar = toast.querySelector('.cerb-toast-progress');
        if (oldBar) oldBar.remove();
        if (remainingMs > 0) {
            const newBar = document.createElement('div');
            newBar.className = 'cerb-toast-progress';
            newBar.style.animation = `cerbToastBar ${remainingMs}ms linear forwards`;
            toast.appendChild(newBar);
            scheduleTimer(remainingMs);
        } else if (toast._dismissTimeout) {
            clearTimeout(toast._dismissTimeout);
            toast._dismissTimeout = null;
        }
    };

    toast.addEventListener('mouseenter', () => {
        if (toast.dataset.dismissed || remainingMs <= 0) return;
        if (toast._dismissTimeout) {
            clearTimeout(toast._dismissTimeout);
            toast._dismissTimeout = null;
            remainingMs = Math.max(400, remainingMs - (Date.now() - startedAt));
        }
        const bar = toast.querySelector('.cerb-toast-progress');
        if (bar) bar.style.animationPlayState = 'paused';
    });

    toast.addEventListener('mouseleave', () => {
        if (toast.dataset.dismissed || remainingMs <= 0) return;
        const bar = toast.querySelector('.cerb-toast-progress');
        if (bar) bar.style.animationPlayState = 'running';
        scheduleTimer(remainingMs);
    });

    toast._dismissFn = dismiss;
    toast._resetTimerFn = resetTimer;

    const closeBtn = toast.querySelector('.cerb-toast-close');
    if (closeBtn) {
        closeBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            dismiss();
        });
    }

    if (remainingMs > 0) scheduleTimer(remainingMs);
    return { dismiss, resetTimer };
}

function enforceToastStackLimit(container, maxCount = 4) {
    while (container.children.length > maxCount) {
        const oldest = container.firstChild;
        if (oldest && oldest.parentNode === container) container.removeChild(oldest);
        else break;
    }
}

function showAutoRejectToast(username, reason, meta = {}) {
    try {
        if (typeof document === 'undefined' || !document.body) return;
        injectStyles();
        let container = document.getElementById('cerbToastContainer');
        if (!container) {
            container = document.createElement('div');
            container.id = 'cerbToastContainer';
            container.className = 'cerb-toast-container';
            document.body.appendChild(container);
        }

        const reasonMap = {
            'ft': t('autoReject.reasonFt'),
            'country': t('autoReject.reasonCountry'),
            'rank': t('autoReject.reasonRank'),
            'ping': t('autoReject.reasonPing'),
            'reputation': t('autoReject.reasonReputation'),
            'rep': t('autoReject.reasonReputation')
        };
        let reasonText = reasonMap[reason] || reason || t('autoReject.toastTitle');
        if (reason === 'ft' && meta?.customFtSummary) {
            reasonText = `${reasonText} (${meta.customFtSummary})`;
        }
        const displayUser = username || 'Player';
        const safeUser = escapeHtml(displayUser);
        const safeReason = escapeHtml(reasonText);

        const snap = resolveNotificationUserSnapshot(displayUser, meta?.channel, meta?.channelId, meta?.userObj);
        let formatBadge = '';
        let formatSuffix = '';
        if (meta && meta.ranked !== undefined && meta.ranked !== null) {
            const ftNum = parseInt(meta.ranked, 10);
            formatBadge = !isNaN(ftNum) && ftNum > 0 ? `FT${ftNum}` : 'Casual';
            formatSuffix = ` · ${formatBadge}`;
        }
        const isFilteredOnly = meta?.filteredOnly === true;
        const channelSuffix = snap.channelName ? ` · #${snap.channelName}` : '';
        const headerBase = isFilteredOnly
            ? (t('notifications.filteredHeader', { reason: reasonText }) || `${t('autoReject.filteredLabel')} · ${reasonText}`)
            : (t('notifications.autoRejectHeader', { reason: reasonText }) || `${t('autoReject.toastTitle')} · ${reasonText}`);
        const descText = isFilteredOnly
            ? `${escapeHtml(t('autoReject.filteredLabel'))} · ${safeReason}`
            : safeReason;
        const iconStroke = isFilteredOnly ? '#fbbf24' : '#ef4444';

        recordNativeNotification({
            layout: 'challenge',
            kind: isFilteredOnly ? 'filter' : 'reject',
            title: `🛡️ ${headerBase}${formatSuffix}${channelSuffix}`,
            headerTitle: `${snap.displayName} — ${headerBase}${formatSuffix}${channelSuffix}`,
            userKey: snap.userKey || displayUser,
            snapshot: snap
        });

        const badgeLabel = formatBadge || (isFilteredOnly ? (t('autoReject.filteredLabel') || 'Filtered') : '');
        const badgeTone = isFilteredOnly ? 'warn' : 'down';
        const badgeHtml = badgeLabel ? `<span class="cerb-toast-badge tone-${badgeTone}">${escapeHtml(badgeLabel)}</span>` : '';

        const toast = document.createElement('div');
        toast.className = (isFilteredOnly ? 'cerb-toast cerb-toast-warn' : 'cerb-toast') + ' is-clickable';
        toast.innerHTML = `
            <div class="cerb-toast-icon-wrap">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="${iconStroke}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
                    <line x1="9.5" y1="9.5" x2="14.5" y2="14.5"/>
                    <line x1="14.5" y1="9.5" x2="9.5" y2="14.5"/>
                </svg>
            </div>
            <div class="cerb-toast-content">
                <div class="cerb-toast-header">
                    <div class="cerb-toast-user">${safeUser}</div>
                    ${badgeHtml}
                </div>
                <div class="cerb-toast-desc">${descText}</div>
            </div>
            <button class="cerb-toast-close" title="${escapeHtml(t('ui.close') || 'Close')}">×</button>
            <div class="cerb-toast-progress" style="animation: cerbToastBar 7500ms linear forwards;"></div>
        `;

        toast.addEventListener('click', (e) => {
            if (e.target && e.target.closest('.cerb-toast-close')) return;
            if (typeof openPlayerProfileCard === 'function') {
                openPlayerProfileCard(snap.userKey || displayUser, toast, 'toast');
            }
        });

        attachToastLifecycle(toast, container, 7500);
        container.appendChild(toast);
        enforceToastStackLimit(container, 4);
    } catch (e) {
        console.warn('[Cerberus] Error showing auto-reject toast:', e);
    }
}

function showFavoritePlayerToast(username, channelName, meta = {}) {
    try {
        if (typeof document === 'undefined' || !document.body) return;
        injectStyles();
        let container = document.getElementById('cerbToastContainer');
        if (!container) {
            container = document.createElement('div');
            container.id = 'cerbToastContainer';
            container.className = 'cerb-toast-container';
            document.body.appendChild(container);
        }

        const displayUser = username || 'Player';
        const safeUser = escapeHtml(displayUser);
        const channelText = channelName ? ` • <strong>${escapeHtml(channelName)}</strong>` : '';

        const snap = resolveNotificationUserSnapshot(displayUser, channelName, meta?.channelId, meta?.userObj);
        const headerText = snap.channelName
            ? (t('notifications.favoriteHeader', { channel: snap.channelName }) || `${t('favoriteJoin.toastTitle')} · #${snap.channelName}`)
            : (t('notifications.favoriteHeaderNoChan') || t('favoriteJoin.toastTitle'));
        recordNativeNotification({
            layout: 'challenge',
            kind: 'favorite',
            title: `★ ${headerText}`,
            headerTitle: `${snap.displayName} — ${headerText}`,
            userKey: snap.userKey || displayUser,
            snapshot: snap
        });

        const favBadge = snap.channelName ? `#${snap.channelName}` : '★';
        const toast = document.createElement('div');
        toast.className = 'cerb-toast cerb-toast-fav is-clickable';
        toast.innerHTML = `
            <div class="cerb-toast-icon-wrap">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="#4ade80" stroke="#4ade80" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">
                    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
                </svg>
            </div>
            <div class="cerb-toast-content">
                <div class="cerb-toast-header">
                    <div class="cerb-toast-user">${safeUser}</div>
                    <span class="cerb-toast-badge tone-up">${escapeHtml(favBadge)}</span>
                </div>
                <div class="cerb-toast-desc">${t('favoriteJoin.toastJoined')}${channelText}</div>
            </div>
            <button class="cerb-toast-close" title="${escapeHtml(t('ui.close') || 'Close')}">×</button>
            <div class="cerb-toast-progress" style="animation: cerbToastBar 7500ms linear forwards;"></div>
        `;

        toast.addEventListener('click', (e) => {
            if (e.target && e.target.closest('.cerb-toast-close')) return;
            if (typeof openPlayerProfileCard === 'function') {
                openPlayerProfileCard(snap.userKey || displayUser, toast, 'toast');
            }
        });

        attachToastLifecycle(toast, container, 7500);
        container.appendChild(toast);
        enforceToastStackLimit(container, 4);
    } catch (e) {
        console.warn('[Cerberus] Error showing favorite player toast:', e);
    }
}

function showSyncToast({ id, title, desc, type = 'sync', duration = 5000, badge = null, badgeTone = 'neutral', chips = null, onClick = null, silentHistory = false }) {
    try {
        if (typeof document === 'undefined' || !document.body) return null;
        injectStyles();

        if (type !== 'sync' && !silentHistory && (title || desc)) {
            const symbolMap = { success: '✓', 'rank-up': '▲', 'rank-down': '▼', warn: '⚠', error: '✕' };
            const prefix = symbolMap[type] ? `${symbolMap[type]} ` : '';
            recordNativeNotification({
                layout: 'mention',
                kind: type,
                title: `${prefix}${title || 'Cerberus'}`,
                headerTitle: `${title || 'Cerberus'}: ${desc || ''}`,
                desc: desc || '',
                badge: badge || null,
                badgeTone: badgeTone || 'neutral',
                chips: Array.isArray(chips) ? chips.filter(Boolean) : null
            });
        }
        let container = document.getElementById('cerbToastContainer');
        if (!container) {
            container = document.createElement('div');
            container.id = 'cerbToastContainer';
            container.className = 'cerb-toast-container';
            document.body.appendChild(container);
        }

        const iconMap = {
            'sync': '<svg style="animation: cerbSpin 1s linear infinite;" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg>',
            'success': '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#4ade80" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
            'rank-up': '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#4ade80" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>',
            'rank-down': '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fb7185" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 18 13.5 8.5 8.5 13.5 1 6"/><polyline points="17 18 23 18 23 12"/></svg>',
            'warn': '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
            'error': '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#ef4444" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>'
        };

        const classMap = {
            'sync': 'cerb-toast-sync',
            'success': 'cerb-toast-success',
            'rank-up': 'cerb-toast-rank-up',
            'rank-down': 'cerb-toast-rank-down',
            'warn': 'cerb-toast-warn',
            'error': 'cerb-toast-error'
        };
        const iconHtml = iconMap[type] || iconMap.sync;
        const toastClass = classMap[type] || '';
        const safeTone = ['up', 'down', 'info', 'warn', 'neutral'].includes(badgeTone) ? badgeTone : 'neutral';
        const badgeHtml = badge ? `<span class="cerb-toast-badge tone-${safeTone}">${escapeHtml(badge)}</span>` : '';
        const chipList = Array.isArray(chips) ? chips.filter(Boolean) : [];
        const metaHtml = chipList.length > 0
            ? `<div class="cerb-toast-meta">${chipList.map(c => `<span class="cerb-toast-chip">${escapeHtml(c)}</span>`).join('')}</div>`
            : '';

        const targetId = id ? `cerbToast_${id}` : null;
        let toast = targetId ? document.getElementById(targetId) : null;

        if (toast && !toast.dataset.dismissed) {
            const wasSync = toast.classList.contains('cerb-toast-sync');
            toast.className = `cerb-toast ${toastClass}${typeof onClick === 'function' ? ' is-clickable' : ''}`.trim();
            if (wasSync && type !== 'sync') {
                toast.classList.remove('cerb-toast-update');
                void toast.offsetWidth;
                toast.classList.add('cerb-toast-update');
            }
            const iconWrap = toast.querySelector('.cerb-toast-icon-wrap');
            if (iconWrap) iconWrap.innerHTML = iconHtml;
            const headerEl = toast.querySelector('.cerb-toast-header');
            if (headerEl) headerEl.innerHTML = `<div class="cerb-toast-user">${escapeHtml(title || '')}</div>${badgeHtml}`;
            const descEl = toast.querySelector('.cerb-toast-desc');
            if (descEl) descEl.textContent = desc || '';

            const contentEl = toast.querySelector('.cerb-toast-content');
            const oldMeta = toast.querySelector('.cerb-toast-meta');
            if (oldMeta) oldMeta.remove();
            if (contentEl && metaHtml) contentEl.insertAdjacentHTML('beforeend', metaHtml);

            toast._cerbOnClick = typeof onClick === 'function' ? onClick : null;
            if (typeof toast._resetTimerFn === 'function') toast._resetTimerFn(duration);
            return toast;
        }

        toast = document.createElement('div');
        if (targetId) toast.id = targetId;
        toast.className = `cerb-toast ${toastClass}${typeof onClick === 'function' ? ' is-clickable' : ''}`.trim();
        toast._cerbOnClick = typeof onClick === 'function' ? onClick : null;
        toast.innerHTML = `
            <div class="cerb-toast-icon-wrap">
                ${iconHtml}
            </div>
            <div class="cerb-toast-content">
                <div class="cerb-toast-header">
                    <div class="cerb-toast-user">${escapeHtml(title || '')}</div>
                    ${badgeHtml}
                </div>
                <div class="cerb-toast-desc">${escapeHtml(desc || '')}</div>
                ${metaHtml}
            </div>
            <button class="cerb-toast-close" title="${escapeHtml(t('ui.close') || 'Close')}">×</button>
            ${duration > 0 ? `<div class="cerb-toast-progress" style="animation: cerbToastBar ${duration}ms linear forwards;"></div>` : ''}
        `;

        toast.addEventListener('click', (e) => {
            if (e.target && e.target.closest('.cerb-toast-close')) return;
            if (typeof toast._cerbOnClick === 'function') toast._cerbOnClick(e);
        });

        attachToastLifecycle(toast, container, duration);
        container.appendChild(toast);
        enforceToastStackLimit(container, 4);

        return toast;
    } catch (e) {
        console.warn('[Cerberus] Error showing sync toast:', e);
        return null;
    }
}

if (typeof document !== 'undefined') {
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        const panel = document.getElementById('cerberusPanel');
        if (panel && panel.style.display !== 'none') {
            panel.style.display = 'none';
        }
    });
}

function createControlPanel() {
    const { ConfigManager } = require('./config.js');
    if (document.getElementById('cerberusPanel')) return;
    const panel = document.createElement('div'); panel.id = 'cerberusPanel';
    panel.style.display = 'none';
    panel.innerHTML = `<div class="header" id="cerberusHeader"><div class="title"><span>${t('panelTitle')}</span></div><button type="button" class="closeBtn" id="cerbPanelCloseBtn" aria-label="Close">×</button></div><div class="tabs" role="tablist"><button type="button" role="tab" aria-selected="false" class="tab" data-tab="countries" id="countriesTabBtn">${t('tabs.countries')}</button><button type="button" role="tab" aria-selected="true" class="tab active" data-tab="settings">${t('tabs.settings')}</button><button type="button" role="tab" aria-selected="false" class="tab" data-tab="streamers">${t('tabs.streamers')}</button><button type="button" role="tab" aria-selected="false" class="tab" data-tab="appearance">${t('tabs.appearance')}</button><button type="button" role="tab" aria-selected="false" class="tab" data-tab="about">${t('tabs.about')}</button></div><div class="content"><div id="countriesTab" class="tab-content" style="display:none;"></div><div id="settingsTab" class="tab-content" style="display:block;"></div><div id="streamersTab" class="tab-content" style="display:none;"></div><div id="appearanceTab" class="tab-content" style="display:none;"></div><div id="aboutTab" class="tab-content" style="display:none;"></div></div>`;
    const targetParent = document.getElementById('app') || document.body;
    targetParent.appendChild(panel); makeDraggable(panel, 'cerberusHeader');

    document.getElementById('cerbPanelCloseBtn').addEventListener('click', () => { hideHelpPopover(); panel.style.display = 'none'; });
    if (!window._cerbEscBound) {
        window._cerbEscBound = true;
        document.addEventListener('keydown', (e) => {
            if (e.key !== 'Escape') return;
            hideHelpPopover();
            const qWin = document.getElementById('cerberusQueueWindow');
            if (qWin && qWin.style.display !== 'none') { qWin.style.display = 'none'; return; }
            const cPan = document.getElementById('cerberusPanel');
            if (cPan && cPan.style.display !== 'none') { cPan.style.display = 'none'; }
        });
    }

    panel.querySelectorAll('.tab').forEach(tab => {
        tab.addEventListener('click', () => {
            if (tab.classList.contains('disabled')) return;
            hideHelpPopover();
            panel.querySelectorAll('.tab').forEach(tb => {
                tb.classList.remove('active');
                tb.setAttribute('aria-selected', 'false');
            });
            panel.querySelectorAll('.tab-content').forEach(c => c.style.display = 'none');
            tab.classList.add('active');
            tab.setAttribute('aria-selected', 'true');
            document.getElementById(tab.dataset.tab + 'Tab').style.display = 'block';
            if (tab.dataset.tab === 'countries') updateCountryList();
            if (tab.dataset.tab === 'streamers') refreshStreamersTabStatus();
            if (tab.dataset.tab === 'appearance') createAppearanceTab();
            requestAnimationFrame(() => clampFloatingWindow(panel));
        });
    });
    createCountriesTab(); createSettingsTab(); createStreamersTab(); createAppearanceTab(); createAboutTab(); updateCountryTabVisibility(ConfigManager.getSetting('countryFilter.enabled') === true);
    bindHelpPopoverEvents(panel);
}

const FLOATING_WINDOW_IDS = ['cerberusPanel', 'cerberusQueueWindow', 'cerberusSimulatorWindow'];

function clampFloatingWindow(element, { centerIfUnpositioned = false } = {}) {
    if (!element || element.style.display === 'none') return;
    const PAD = 8;
    const vw = window.innerWidth || document.documentElement.clientWidth || 800;
    const vh = window.innerHeight || document.documentElement.clientHeight || 600;
    const rect = element.getBoundingClientRect();
    const w = rect.width || element.offsetWidth || 400;
    const h = rect.height || element.offsetHeight || 300;
    const maxX = Math.max(PAD, vw - w - PAD);
    const maxY = Math.max(PAD, vh - h - PAD);

    let x = rect.left;
    let y = rect.top;
    if (centerIfUnpositioned && !element.dataset.cerbPositioned) {
        x = (vw - w) / 2;
        y = (vh - h) / 2;
    }

    const clampedX = Math.round(Math.max(PAD, Math.min(x, maxX)));
    const clampedY = Math.round(Math.max(PAD, Math.min(y, maxY)));

    element.style.top = '0';
    element.style.left = '0';
    element.style.right = 'auto';
    element.style.bottom = 'auto';
    element.style.transform = `translate3d(${clampedX}px, ${clampedY}px, 0)`;
    element.dataset.cerbPositioned = '1';
}

function bindFloatingWindowResizeGuard() {
    if (window._cerbFloatingResizeBound) return;
    window._cerbFloatingResizeBound = true;
    let rafId = null;
    window.addEventListener('resize', () => {
        if (rafId) return;
        rafId = requestAnimationFrame(() => {
            rafId = null;
            FLOATING_WINDOW_IDS.forEach(id => {
                const el = document.getElementById(id);
                if (el && el.style.display !== 'none') clampFloatingWindow(el);
            });
        });
    });
}

function makeDraggable(element, headerId) {
    const header = document.getElementById(headerId); if (!header) return;
    bindFloatingWindowResizeGuard();
    const PAD = 8;
    let isDragging = false; let currentX, currentY, initialX, initialY, xOffset = 0, yOffset = 0;
    const setTranslate = (x, y) => {
        element.style.top = '0';
        element.style.left = '0';
        element.style.right = 'auto';
        element.style.bottom = 'auto';
        element.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        element.dataset.cerbPositioned = '1';
    };
    header.addEventListener("mousedown", (e) => {
        if ((e.target === header || header.contains(e.target)) && e.target.tagName !== 'BUTTON') {
            const rect = element.getBoundingClientRect();
            xOffset = rect.left; yOffset = rect.top;
            initialX = e.clientX - xOffset; initialY = e.clientY - yOffset;
            isDragging = true;
            const drag = (ev) => {
                if (!isDragging) return;
                ev.preventDefault();
                const w = element.offsetWidth || rect.width || 400;
                const h = element.offsetHeight || rect.height || 300;
                const maxX = Math.max(PAD, window.innerWidth - w - PAD);
                const maxY = Math.max(PAD, window.innerHeight - h - PAD);
                currentX = Math.round(Math.max(PAD, Math.min(ev.clientX - initialX, maxX)));
                currentY = Math.round(Math.max(PAD, Math.min(ev.clientY - initialY, maxY)));
                xOffset = currentX; yOffset = currentY;
                setTranslate(currentX, currentY);
            };
            const dragEnd = () => {
                isDragging = false;
                document.removeEventListener("mouseup", dragEnd);
                document.removeEventListener("mousemove", drag);
                window.removeEventListener("blur", dragEnd);
            };
            document.addEventListener("mouseup", dragEnd);
            document.addEventListener("mousemove", drag);
            window.addEventListener("blur", dragEnd);
        }
    });
}

function updateCountryTabVisibility(enabled) {
    const btn = document.getElementById('countriesTabBtn');
    if (btn) { if (enabled) btn.classList.remove('disabled'); else { btn.classList.add('disabled'); if (btn.classList.contains('active')) { const settingsTab = document.querySelector('.tab[data-tab="settings"]'); if (settingsTab) settingsTab.click(); } } }
}

function createCountriesTab() {
    const { CerberusData, PLAYER_TAG_DEFS } = require('./state.js');
    const tab = document.getElementById('countriesTab');
    tab.innerHTML = `<div style="background: rgba(255, 165, 0, 0.1); border: 1px solid rgba(255, 165, 0, 0.3); border-radius: 8px; padding: 10px; margin-bottom: 15px; font-size: 13px; text-align: center; color: #ffdca5; line-height: 1.4;">${t('countries.alert')}</div><input type="text" id="countrySearch" class="search-bar" placeholder="${t('countries.search')}"><div style="display: flex; margin-bottom: 15px;"><button id="allowAllBtn" style="flex: 1; padding: 10px; margin-right: 10px; background: rgba(74, 222, 128, 0.12); border: 1px solid rgba(74, 222, 128, 0.3); border-radius: 8px; color: #4ade80; cursor: pointer; font-weight: 600;">${t('countries.allowAll')}</button><button id="clearAllBtn" style="flex: 1; padding: 10px; background: rgba(248, 113, 113, 0.12); border: 1px solid rgba(248, 113, 113, 0.3); border-radius: 8px; color: #f87171; cursor: pointer; font-weight: 600;">${t('countries.clearAll')}</button></div><div id="countriesContainer"></div>`;
    document.getElementById('allowAllBtn').addEventListener('click', () => { CerberusData.allowAllCountries(); updateCountryList(); });
    document.getElementById('clearAllBtn').addEventListener('click', () => { CerberusData.blockAllCountries(); updateCountryList(); });
    document.getElementById('countrySearch').addEventListener('input', (e) => updateCountryList(e.target.value));
    updateCountryList();
}

function updateCountryList(filterText = '') {
    const { CerberusData, PLAYER_TAG_DEFS } = require('./state.js');
    const container = document.getElementById('countriesContainer'); if (!container) return; container.innerHTML = '';
    const filter = filterText.toLowerCase();
    Object.entries(AVAILABLE_COUNTRIES).forEach(([code, name]) => {
        if (!name.toLowerCase().includes(filter) && !code.toLowerCase().includes(filter)) return;
        const isAllowed = CerberusData.isCountryAllowed(code); const div = document.createElement('div');
        Object.assign(div.style, { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px', marginBottom: '8px', background: 'rgba(255, 255, 255, 0.03)', borderRadius: '8px', borderLeft: `4px solid ${isAllowed ? '#4ade80' : '#4b5563'}`, transition: 'background 0.2s' });
        div.onmouseenter = () => div.style.background = 'rgba(255, 255, 255, 0.06)'; div.onmouseleave = () => div.style.background = 'rgba(255, 255, 255, 0.03)';

        let flagContent = code === 'XX'
            ? `<svg width="18" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="opacity: ${isAllowed ? 0.8 : 0.4}; margin-right: 12px;"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>`
            : `<span style="width:24px; height:16px; margin-right:12px; background-image: url('static/flags/${code.toLowerCase()}.png'); background-size: contain; background-repeat: no-repeat; opacity: ${isAllowed ? 1 : 0.5}"></span>`;

        div.innerHTML = `<div style="display:flex; align-items:center;">${flagContent}<span style="font-size:14px; color:${isAllowed ? '#fff' : '#888'}">${name} <small style="opacity:0.5">(${code})</small></span></div>`;
        const toggle = createModernToggle(isAllowed, () => { if (isAllowed) CerberusData.blockCountry(code); else CerberusData.unblockCountry(code); updateCountryList(filterText); });
        div.appendChild(toggle); container.appendChild(div);
    });
}

function createModernToggle(checked, onChange) {
    const label = document.createElement('label'); label.className = 'switch'; const input = document.createElement('input');
    input.type = 'checkbox'; input.checked = checked; input.addEventListener('change', onChange);
    const span = document.createElement('span'); span.className = 'slider'; label.appendChild(input); label.appendChild(span); return label;
}

let cerbHelpPopoverState = { activeBtn: null, pinned: false, showTimer: null, hideTimer: null };

function renderHelpIcon(settingKey) {
    const helpId = String(settingKey || '').replace(/\./g, '_');
    const lookup = 'settingsHelp.' + helpId;
    const text = t(lookup);
    if (!text || text === lookup) return '';
    return `<span role="button" tabindex="0" class="cerb-help-btn" data-help-key="${escapeHtml(helpId)}" aria-label="Help">?</span>`;
}

function wrapLabelWithHelp(label, settingKey) {
    return `<span class="cerb-label-with-help"><span>${label}</span>${renderHelpIcon(settingKey)}</span>`;
}

function hideHelpPopover() {
    clearTimeout(cerbHelpPopoverState.showTimer);
    clearTimeout(cerbHelpPopoverState.hideTimer);
    cerbHelpPopoverState.showTimer = null;
    cerbHelpPopoverState.hideTimer = null;
    if (cerbHelpPopoverState.activeBtn) {
        cerbHelpPopoverState.activeBtn.classList.remove('is-open');
        cerbHelpPopoverState.activeBtn = null;
    }
    cerbHelpPopoverState.pinned = false;
    const pop = document.getElementById('cerbHelpPopover');
    if (pop) pop.style.display = 'none';
}

function showHelpPopover(btn, { pinned = false } = {}) {
    if (!btn || !btn.dataset || !btn.dataset.helpKey) return;
    const text = t('settingsHelp.' + btn.dataset.helpKey);
    if (!text || text === 'settingsHelp.' + btn.dataset.helpKey) return;

    clearTimeout(cerbHelpPopoverState.hideTimer);
    let pop = document.getElementById('cerbHelpPopover');
    if (!pop) {
        pop = document.createElement('div');
        pop.id = 'cerbHelpPopover';
        pop.addEventListener('mouseenter', () => clearTimeout(cerbHelpPopoverState.hideTimer));
        pop.addEventListener('mouseleave', () => {
            if (!cerbHelpPopoverState.pinned) {
                clearTimeout(cerbHelpPopoverState.hideTimer);
                cerbHelpPopoverState.hideTimer = setTimeout(hideHelpPopover, 140);
            }
        });
        document.body.appendChild(pop);
    }

    if (cerbHelpPopoverState.activeBtn && cerbHelpPopoverState.activeBtn !== btn) {
        cerbHelpPopoverState.activeBtn.classList.remove('is-open');
    }
    cerbHelpPopoverState.activeBtn = btn;
    cerbHelpPopoverState.pinned = Boolean(pinned);
    btn.classList.add('is-open');

    pop.textContent = text;
    pop.style.display = 'block';
    pop.style.visibility = 'hidden';

    const btnRect = btn.getBoundingClientRect();
    const popRect = pop.getBoundingClientRect();
    const vw = window.innerWidth || document.documentElement.clientWidth || 800;
    const vh = window.innerHeight || document.documentElement.clientHeight || 600;

    let top = btnRect.top - popRect.height - 8;
    if (top < 8) top = Math.min(vh - popRect.height - 8, btnRect.bottom + 8);
    let left = btnRect.left + (btnRect.width / 2) - (popRect.width / 2);
    left = Math.max(8, Math.min(left, vw - popRect.width - 8));

    pop.style.top = `${Math.round(top)}px`;
    pop.style.left = `${Math.round(left)}px`;
    pop.style.visibility = 'visible';
}

function bindHelpPopoverEvents(panel) {
    if (!panel || panel.dataset.cerbHelpBound === '1') return;
    panel.dataset.cerbHelpBound = '1';

    panel.addEventListener('mousedown', (e) => {
        const btn = e.target.closest('.cerb-help-btn');
        if (!btn) return;
        e.preventDefault();
        e.stopPropagation();
    });

    panel.addEventListener('click', (e) => {
        const btn = e.target.closest('.cerb-help-btn');
        if (!btn) return;
        e.preventDefault();
        e.stopPropagation();
        if (cerbHelpPopoverState.pinned && cerbHelpPopoverState.activeBtn === btn) {
            hideHelpPopover();
        } else {
            showHelpPopover(btn, { pinned: true });
        }
    });

    panel.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        const btn = e.target.closest('.cerb-help-btn');
        if (!btn) return;
        e.preventDefault();
        e.stopPropagation();
        if (cerbHelpPopoverState.pinned && cerbHelpPopoverState.activeBtn === btn) {
            hideHelpPopover();
        } else {
            showHelpPopover(btn, { pinned: true });
        }
    });

    panel.addEventListener('mouseover', (e) => {
        const btn = e.target.closest('.cerb-help-btn');
        if (!btn || cerbHelpPopoverState.pinned) return;
        clearTimeout(cerbHelpPopoverState.hideTimer);
        clearTimeout(cerbHelpPopoverState.showTimer);
        cerbHelpPopoverState.showTimer = setTimeout(() => showHelpPopover(btn, { pinned: false }), 120);
    });

    panel.addEventListener('mouseout', (e) => {
        const btn = e.target.closest('.cerb-help-btn');
        if (!btn || cerbHelpPopoverState.pinned) return;
        const related = e.relatedTarget;
        if (related && (related.closest?.('#cerbHelpPopover') || related === btn)) return;
        clearTimeout(cerbHelpPopoverState.showTimer);
        clearTimeout(cerbHelpPopoverState.hideTimer);
        cerbHelpPopoverState.hideTimer = setTimeout(hideHelpPopover, 140);
    });

    const contentEl = panel.querySelector('.content');
    if (contentEl) {
        contentEl.addEventListener('scroll', () => hideHelpPopover(), { passive: true });
    }

    if (!window._cerbHelpDocBound) {
        window._cerbHelpDocBound = true;
        document.addEventListener('click', (e) => {
            if (!cerbHelpPopoverState.activeBtn) return;
            if (e.target.closest?.('.cerb-help-btn') || e.target.closest?.('#cerbHelpPopover')) return;
            hideHelpPopover();
        });
    }
}

function dismissSettingsOnboardingHint() {
    const { ConfigManager } = require('./config.js');
    if (ConfigManager.getSetting('onboarding.settingsHintDismissed') !== true) {
        ConfigManager.updateSetting('onboarding.settingsHintDismissed', true);
    }
    document.querySelectorAll('.cerb-settings-btn.cerb-onboarding-pulse').forEach(btn => {
        btn.classList.remove('cerb-onboarding-pulse');
    });
    const hint = document.getElementById('cerbOnboardingHint');
    if (hint) hint.remove();
}

function syncSettingsOnboardingHint() {
    const { ConfigManager } = require('./config.js');
    const { getActiveChannelWrapper } = require('./utils.js');

    if (ConfigManager.getSetting('onboarding.settingsHintDismissed') === true) {
        document.querySelectorAll('.cerb-settings-btn.cerb-onboarding-pulse').forEach(btn => btn.classList.remove('cerb-onboarding-pulse'));
        const old = document.getElementById('cerbOnboardingHint');
        if (old) old.remove();
        return;
    }

    document.querySelectorAll('.cerb-settings-btn.cerb-onboarding-pulse').forEach(btn => btn.classList.remove('cerb-onboarding-pulse'));
    const cw = getActiveChannelWrapper();
    const btn = cw ? cw.querySelector('.usersOnlineTitle .cerb-settings-btn') : null;
    const rect = btn ? btn.getBoundingClientRect() : null;
    if (!btn || !rect || rect.width === 0 || rect.height === 0) {
        const hint = document.getElementById('cerbOnboardingHint');
        if (hint) hint.style.display = 'none';
        return;
    }

    btn.classList.add('cerb-onboarding-pulse');

    let hint = document.getElementById('cerbOnboardingHint');
    if (!hint) {
        hint = document.createElement('div');
        hint.id = 'cerbOnboardingHint';
        hint.innerHTML = `<div class="cerb-onboarding-arrow"></div><div class="cerb-onboarding-title"></div><div class="cerb-onboarding-body"></div><div class="cerb-onboarding-actions"><button type="button" class="cerb-onboarding-ok"></button></div>`;
        hint.querySelector('.cerb-onboarding-ok').addEventListener('click', (e) => {
            e.stopPropagation();
            dismissSettingsOnboardingHint();
        });
        document.body.appendChild(hint);
    }

    hint.querySelector('.cerb-onboarding-title').textContent = t('onboarding.settingsHintTitle');
    hint.querySelector('.cerb-onboarding-body').textContent = t('onboarding.settingsHintBody');
    hint.querySelector('.cerb-onboarding-ok').textContent = t('onboarding.settingsHintOk');
    hint.style.display = 'block';

    const boxW = hint.offsetWidth || 248;
    const boxH = hint.offsetHeight || 110;
    const vw = window.innerWidth || document.documentElement.clientWidth || 800;
    const vh = window.innerHeight || document.documentElement.clientHeight || 600;
    const top = Math.round(Math.max(8, Math.min(vh - boxH - 8, rect.bottom + 10)));
    const left = Math.round(Math.max(8, Math.min(rect.right - boxW + 8, vw - boxW - 8)));
    hint.style.top = `${top}px`;
    hint.style.left = `${left}px`;

    const arrow = hint.querySelector('.cerb-onboarding-arrow');
    if (arrow) {
        const arrowLeft = Math.round(Math.max(12, Math.min(boxW - 22, (rect.left + rect.width / 2) - left - 5)));
        arrow.style.left = `${arrowLeft}px`;
    }

    if (!window._cerbOnboardingResizeBound) {
        window._cerbOnboardingResizeBound = true;
        window.addEventListener('resize', () => {
            if (ConfigManager.getSetting('onboarding.settingsHintDismissed') !== true) {
                syncSettingsOnboardingHint();
            }
        });
    }
}

function createSettingsTab() {
    const { ConfigManager } = require('./config.js');
    const tab = document.getElementById('settingsTab');

    const createSection = (title, items) => `
        <div class="cerb-settings-card">
            <div class="cerb-card-header"><h4 class="cerb-card-title">${title}</h4></div>
            <div>${items}</div>
        </div>
    `;

    const createMasterSection = (masterKey, title, childrenId, items) => {
        const enabled = ConfigManager.getSetting(masterKey) === true;
        const headerToggle = `<label class="switch"><input type="checkbox" data-setting="${masterKey}" data-master-for="${childrenId}" ${enabled ? 'checked' : ''}><span class="slider"></span></label>`;
        const header = `<div class="cerb-card-header"><h4 class="cerb-card-title">${wrapLabelWithHelp(title, masterKey)}</h4>${headerToggle}</div>`;
        return `<div class="cerb-settings-card">${header}<div id="${childrenId}" class="cerb-section-children ${enabled ? '' : 'cerb-disabled'}">${items}</div></div>`;
    };

    const settingToggle = (key, label) => {
        const val = ConfigManager.getSetting(key) === true;
        return `<label class="modern-toggle" style="cursor: pointer; user-select: none;">${wrapLabelWithHelp(label, key)}<span class="switch"><input type="checkbox" data-setting="${key}" ${val ? 'checked' : ''}><span class="slider"></span></span></label>`;
    };

    const settingInput = (key, label, type = "text") => {
        let val = ConfigManager.getSetting(key) ?? '';
        if (type === 'textarea') {
            const displayVal = String(val).replace(/\\n/g, '\n');
            return `<div class="modern-toggle" style="flex-direction: column; align-items: stretch;"><span style="margin-bottom: 6px;">${wrapLabelWithHelp(label, key)}</span><textarea data-setting="${key}" rows="3" style="background: rgba(14, 18, 26, 0.65); color: #f8fafc; border: 1px solid rgba(255,255,255,0.12); padding: 6px 8px; border-radius: 6px; outline: none; width: 100%; box-sizing: border-box; resize: vertical; font-family: inherit; font-size: 12px; line-height: 1.4;">${escapeHtml(displayVal)}</textarea></div>`;
        }
        return `<div class="modern-toggle">${wrapLabelWithHelp(label, key)}<input type="${type}" ${type === 'number' ? 'min="1"' : ''} data-setting="${key}" value="${escapeHtml(val)}" style="background: rgba(14, 18, 26, 0.65); color: #f8fafc; border: 1px solid rgba(255,255,255,0.12); padding: 4px 8px; border-radius: 6px; outline: none; width: 90px; text-align: center; font-size: 12px;"></div>`;
    };

    const settingSelect = (key, label, options) => {
        const currentVal = ConfigManager.getSetting(key) || options[0].value;
        const optsHtml = options.map(opt => `<option value="${opt.value}" ${currentVal == opt.value ? 'selected' : ''}>${opt.text}</option>`).join('');
        return `<div class="modern-toggle">${wrapLabelWithHelp(label, key)}<select data-setting="${key}" style="background: rgba(14, 18, 26, 0.65); color: #f8fafc; border: 1px solid rgba(255,255,255,0.12); padding: 4px 8px; border-radius: 6px; outline: none; font-size: 12px; cursor: pointer;">${optsHtml}</select></div>`;
    };

    const blurToggle = () => {
        const isAll = ConfigManager.getSetting('chatUserInfo.blurMode') === 'all';
        return `<label class="modern-toggle" style="cursor: pointer; user-select: none;">${wrapLabelWithHelp(t('settings.blurMode'), 'chatUserInfo.blurMode')}<span class="switch"><input type="checkbox" data-setting="chatUserInfo.blurMode" data-blur-toggle="true" ${isAll ? 'checked' : ''}><span class="slider"></span></span></label>`;
    };

    const selectedLang = ConfigManager.getSetting('language') || 'auto';
    const langSelect = `
        <div class="cerb-settings-card">
            <div class="modern-toggle" style="padding: 10px 14px;">
                <span style="font-weight: 600; color: #fff;">${wrapLabelWithHelp(t('settings.language'), 'language')}</span>
                <select id="cerbLangSelect" data-setting="language" style="background: rgba(14, 18, 26, 0.65); color: #f8fafc; border: 1px solid rgba(255,255,255,0.14); padding: 5px 10px; border-radius: 6px; outline: none; font-size: 12px; cursor: pointer;">
                    <option value="auto" ${selectedLang === 'auto' ? 'selected' : ''}>🌐 ${t('settings.languageAuto') || 'Auto'}</option>
                    <option value="en" ${selectedLang === 'en' ? 'selected' : ''}>🇺🇸 English</option>
                    <option value="pt" ${selectedLang === 'pt' ? 'selected' : ''}>🇧🇷 Português</option>
                    <option value="es" ${selectedLang === 'es' ? 'selected' : ''}>🇪🇸 Español</option>
                </select>
            </div>
        </div>
    `;

    // [CERBERUS] Custom Audio Block with Test Player
    const soundPref = ConfigManager.getSetting('chatUserInfo.challengeSound') || 'native';
    const isAudioDisabled = soundPref === 'native' || soundPref === 'silent';
    const customAudioSelect = `
        <div class="modern-toggle" style="flex-direction: column; align-items: stretch;">
            <span style="margin-bottom: 6px;">${wrapLabelWithHelp(t('settings.challengeSound'), 'chatUserInfo.challengeSound')}</span>
            <div style="display: flex; width: 100%;">
                <select id="cerbAudioSelect" data-setting="chatUserInfo.challengeSound" style="flex: 1; margin-right: 6px; background: rgba(14, 18, 26, 0.65); color: #f8fafc; border: 1px solid rgba(255,255,255,0.12); padding: 5px 8px; border-radius: 6px; outline: none; font-size: 12px;">
                    <option value="native" ${soundPref === 'native' ? 'selected' : ''}>${t('settings.soundNative')}</option>
                    <option value="custom1" ${soundPref === 'custom1' ? 'selected' : ''}>${t('settings.soundCustom1')}</option>
                    <option value="custom2" ${soundPref === 'custom2' ? 'selected' : ''}>${t('settings.soundCustom2')}</option>
                    <option value="custom3" ${soundPref === 'custom3' ? 'selected' : ''}>${t('settings.soundCustom3')}</option>
                    <option value="custom4" ${soundPref === 'custom4' ? 'selected' : ''}>${t('settings.soundCustom4')}</option>
                    <option value="custom5" ${soundPref === 'custom5' ? 'selected' : ''}>${t('settings.soundCustom5')}</option>
                    <option value="custom6" ${soundPref === 'custom6' ? 'selected' : ''}>${t('settings.soundCustom6')}</option>
                    <option value="custom7" ${soundPref === 'custom7' ? 'selected' : ''}>${t('settings.soundCustom7')}</option>
                    <option value="custom8" ${soundPref === 'custom8' ? 'selected' : ''}>${t('settings.soundCustom8')}</option>
					<option value="custom9" ${soundPref === 'custom9' ? 'selected' : ''}>${t('settings.soundCustom9')}</option>
					<option value="custom10" ${soundPref === 'custom10' ? 'selected' : ''}>${t('settings.soundCustom10')}</option>
					<option value="custom11" ${soundPref === 'custom11' ? 'selected' : ''}>${t('settings.soundCustom11')}</option>
					<option value="custom12" ${soundPref === 'custom12' ? 'selected' : ''}>${t('settings.soundCustom12')}</option>
					<option value="custom13" ${soundPref === 'custom13' ? 'selected' : ''}>${t('settings.soundCustom13')}</option>
					<option value="custom14" ${soundPref === 'custom14' ? 'selected' : ''}>${t('settings.soundCustom14')}</option>
					<option value="custom15" ${soundPref === 'custom15' ? 'selected' : ''}>${t('settings.soundCustom15')}</option>
					<option value="custom16" ${soundPref === 'custom16' ? 'selected' : ''}>${t('settings.soundCustom16')}</option>
					<option value="custom17" ${soundPref === 'custom17' ? 'selected' : ''}>${t('settings.soundCustom17')}</option>
					<option value="custom18" ${soundPref === 'custom18' ? 'selected' : ''}>${t('settings.soundCustom18')}</option>
					<option value="custom19" ${soundPref === 'custom19' ? 'selected' : ''}>${t('settings.soundCustom19')}</option>
					<option value="custom20" ${soundPref === 'custom20' ? 'selected' : ''}>${t('settings.soundCustom20')}</option>
                    <option value="silent" ${soundPref === 'silent' ? 'selected' : ''}>${t('settings.soundSilent')}</option>
                </select>
                <button id="cerbAudioPlayBtn" ${isAudioDisabled ? 'disabled' : ''} class="q-live-btn on" style="padding: 4px 10px; display: flex; align-items: center; justify-content: center; ${isAudioDisabled ? 'opacity: 0.3; cursor: not-allowed;' : 'cursor: pointer;'}">▶</button>
            </div>
        </div>
    `;

    const autoJoinBlock = createMasterSection('autoJoin.enabled', t('settings.autoJoin'), 'cerbAutoJoinChildren',
        `<div class="modern-toggle" style="flex-direction: column; align-items: stretch; padding: 10px 14px;">
            <div style="display: flex; width: 100%;">
                <input type="text" data-setting="autoJoin.channelId" value="${(ConfigManager.getSetting('autoJoin.channelId') || '').replace(/"/g, '&quot;')}" placeholder="e.g. The King of Fighters 2002 (NGM-2650)" style="flex: 1; margin-right: 6px; background: rgba(14, 18, 26, 0.65); color: #f8fafc; border: 1px solid rgba(255,255,255,0.12); padding: 6px 8px; border-radius: 6px; outline: none; font-size: 12px;">
                <button id="cerbCaptureRoomBtn" style="background: var(--accentColor, #6366f1); color: #ffffff; border: none; padding: 6px 12px; border-radius: 6px; cursor: pointer; font-size: 11px; font-weight: 600; transition: filter 0.18s var(--cerb-ease);">${t('settings.autoJoinCapture')}</button>
            </div>
        </div>`
    );

    tab.innerHTML = langSelect +
        autoJoinBlock +
        createMasterSection('rankings.masterEnabled', t('settings.rankingsApi'), 'cerbRankingsChildren',
            settingToggle('rankings.enableElo', t('settings.enableElo')) +
            settingSelect('rankings.defaultFt', t('settings.defaultFt'), [
                { value: 2, text: "FT2" },
                { value: 3, text: "FT3" },
                { value: 5, text: "FT5" },
                { value: 10, text: "FT10" },
                { value: 20, text: "FT20" }
            ]) +
            settingToggle('rankings.enableSimulator', t('settings.enableSimulator')) +
            settingToggle('rankings.autoSync', t('settings.autoSyncRankings')) +
            settingSelect('rankings.limit', t('settings.rankLimit'), [
                { value: "100", text: t('settings.syncLimitOptions.num100') },
                { value: "300", text: t('settings.syncLimitOptions.num300') },
                { value: "500", text: t('settings.syncLimitOptions.num500') },
                { value: "900", text: t('settings.syncLimitOptions.num900') },
                { value: "rankA", text: t('settings.syncLimitOptions.rankA') },
                { value: "rankB", text: t('settings.syncLimitOptions.rankB') },
                { value: "rankC", text: t('settings.syncLimitOptions.rankC') }
            ]) +
            `<div style="font-size: 11px; color: #fbbf24; opacity: 0.9; margin: 4px 14px 10px 14px; line-height: 1.35;">${t('settings.rankLimitNotice')}</div>` +
            settingToggle('chatUserInfo.showNumericRanks', t('settings.showNumericRanks')) +
            settingSelect('rankings.minRankToAccept', t('settings.minRankToAccept'), [
                { value: 0, text: t('settings.rankOptions.r0') },
                { value: 1, text: t('settings.rankOptions.r1') },
                { value: 2, text: t('settings.rankOptions.r2') },
                { value: 3, text: t('settings.rankOptions.r3') },
                { value: 4, text: t('settings.rankOptions.r4') },
                { value: 5, text: t('settings.rankOptions.r5') },
                { value: 6, text: t('settings.rankOptions.r6') }
            ]) +
            settingToggle('rankings.autoRejectBelowMin', t('settings.autoRejectRank')) +
            `<div style="padding: 10px 14px;"><button id="cerbClearRankingsBtn" style="width: 100%; padding: 7px 12px; font-size: 11px; font-weight: 600; background: rgba(239, 68, 68, 0.12); border: 1px solid rgba(239, 68, 68, 0.35); color: #fca5a5; border-radius: 6px; cursor: pointer; transition: background-color 0.18s var(--cerb-ease), border-color 0.18s var(--cerb-ease), color 0.18s var(--cerb-ease);">${t('settings.clearRankingsBtn')}</button></div>`) +
        createSection(t('settings.filters'),
            settingToggle('countryFilter.enabled', t('settings.enableFilter')) +
            settingToggle('countryFilter.autoReject', t('settings.autoRejectCountry')) +
            settingToggle('pingFilter.enabled', t('settings.pingFilter')) +
            settingInput('pingFilter.maxPingMs', t('settings.maxPingMs'), 'number') +
            settingToggle('pingFilter.autoReject', t('settings.autoRejectPing')) +
            settingToggle('pingFilter.hideHighPing', t('settings.hideHighPing')) +
            settingToggle('countryFilter.autoRejectToast', t('autoReject.toastToggle')) +
            settingToggle('countryFilter.autoRejectNotify', t('autoReject.notifyToggle'))) +
        createMasterSection('ftFilter.enabled', t('settings.ftFilter'), 'cerbFtFilterChildren',
            settingToggle('ftFilter.autoReject', t('settings.autoRejectFt')) +
            `<div class="modern-toggle" style="flex-direction: column; align-items: stretch; padding: 10px 14px;">
                <span style="font-size: 11px; font-weight: 600; color: #cbd5e1; margin-bottom: 8px;">${wrapLabelWithHelp(t('settings.ftAllowList'), 'ftFilter.allowList')}</span>
                <div style="display: grid; grid-template-columns: repeat(3, 1fr); grid-gap: 8px; gap: 8px;">
                    <label style="display: flex; align-items: center; font-size: 11px; cursor: pointer; color: #f8fafc;">
                        <input type="checkbox" data-setting="ftFilter.allowFt2" style="margin-right: 6px;" ${ConfigManager.getSetting('ftFilter.allowFt2') !== false ? 'checked' : ''}> FT2
                    </label>
                    <label style="display: flex; align-items: center; font-size: 11px; cursor: pointer; color: #f8fafc;">
                        <input type="checkbox" data-setting="ftFilter.allowFt3" style="margin-right: 6px;" ${ConfigManager.getSetting('ftFilter.allowFt3') !== false ? 'checked' : ''}> FT3
                    </label>
                    <label style="display: flex; align-items: center; font-size: 11px; cursor: pointer; color: #f8fafc;">
                        <input type="checkbox" data-setting="ftFilter.allowFt5" style="margin-right: 6px;" ${ConfigManager.getSetting('ftFilter.allowFt5') !== false ? 'checked' : ''}> FT5
                    </label>
                    <label style="display: flex; align-items: center; font-size: 11px; cursor: pointer; color: #f8fafc;">
                        <input type="checkbox" data-setting="ftFilter.allowFt10" style="margin-right: 6px;" ${ConfigManager.getSetting('ftFilter.allowFt10') !== false ? 'checked' : ''}> FT10
                    </label>
                    <label style="display: flex; align-items: center; font-size: 11px; cursor: pointer; color: #f8fafc;">
                        <input type="checkbox" data-setting="ftFilter.allowFt20" style="margin-right: 6px;" ${ConfigManager.getSetting('ftFilter.allowFt20') !== false ? 'checked' : ''}> FT20
                    </label>
                    <label style="display: flex; align-items: center; font-size: 11px; cursor: pointer; color: #f8fafc;">
                        <input type="checkbox" data-setting="ftFilter.allowCasual" style="margin-right: 6px;" ${ConfigManager.getSetting('ftFilter.allowCasual') !== false ? 'checked' : ''}> ${t('settings.ftCasual')}
                    </label>
                </div>
            </div>`) +
        createMasterSection('chatUserInfo.masterEnabled', t('settings.chatVisual'), 'cerbChatVisualChildren',
            settingToggle('chatUserInfo.enableStatus', t('settings.showStatus')) +
            settingToggle('chatUserInfo.enableFlag', t('settings.showFlags')) +
            settingToggle('chatUserInfo.enableRank', t('settings.showRanks')) +
            settingToggle('chatUserInfo.enablePingText', t('settings.showPingText')) +
            settingToggle('chatUserInfo.replacePingBarWithText', t('settings.replacePingBar')) +
            customAudioSelect) +
        createMasterSection('chatUserInfo.enableReputation', t('settings.reputation'), 'cerbReputationChildren',
            settingToggle('chatUserInfo.hideNegativeMessages', t('settings.hideNeg')) +
            settingToggle('chatUserInfo.autoRejectNegative', t('settings.autoRejectNeg')) +
            settingToggle('chatUserInfo.notifyFavoriteJoin', t('settings.notifyFavoriteJoin')) +
            settingSelect('chatUserInfo.favoriteJoinSound', t('settings.favoriteJoinSound'), [
                { value: 'pop', text: t('settings.favSoundPop') },
                { value: 'custom20', text: t('settings.favSoundMsn') },
                { value: 'custom19', text: t('settings.favSoundCoin') },
                { value: 'silent', text: t('settings.favSoundSilent') }
            ])) +
        createSection(t('settings.privacy'), settingToggle('chatUserInfo.unlockColorThemes', t('settings.unlockThemes'))) +
        createSection(t('settings.performance'),
            settingToggle('performance.lowPowerOnBlur', t('settings.lowPowerOnBlur')) +
            `<div style="font-size: 11px; color: #94a3b8; opacity: 0.85; margin: 4px 14px 10px 14px; line-height: 1.35;">${t('settings.lowPowerDesc')}</div>`);

    tab.querySelectorAll('input[data-setting], select[data-setting], textarea[data-setting]').forEach(input => {
        const handleSettingChange = (e) => {
            const key = e.target.getAttribute('data-setting'); let val = e.target.value;
            if (e.target.dataset.blurToggle) val = e.target.checked ? 'all' : 'none';
            else if (e.target.type === 'checkbox') val = e.target.checked;
            else if (key === 'rankings.limit') val = isNaN(Number(e.target.value)) ? e.target.value : parseInt(e.target.value, 10);
            else if (e.target.type === 'number') {
                val = parseInt(e.target.value, 10);
                if (isNaN(val) || val < 1) return;
            }
            else if (key === 'rankings.minRankToAccept' || key === 'rankings.defaultFt') {
                val = parseInt(e.target.value, 10);
                if (isNaN(val)) return;
            }
            else if (e.target.tagName === 'TEXTAREA') val = e.target.value.split(String.fromCharCode(10)).slice(0, 3).join(String.fromCharCode(92) + 'n');

            if (key?.startsWith('ftFilter.allow') && val === false) {
                const ftCheckboxes = Array.from(tab.querySelectorAll('input[data-setting^="ftFilter.allow"]'));
                const checkedCount = ftCheckboxes.filter(cb => cb.checked).length;
                if (checkedCount === 0) {
                    e.target.checked = true;
                    return;
                }
            }

            if (key === 'language') {
                ConfigManager.updateSetting('language', val);
                const panel = document.getElementById('cerberusPanel');
                if (panel) {
                    const oldTop = panel.style.top; const oldLeft = panel.style.left; const oldTransform = panel.style.transform;
                    const activeTab = panel.querySelector('.tab.active')?.dataset.tab || 'settings';
                    panel.remove(); createControlPanel();
                    const newPanel = document.getElementById('cerberusPanel');
                    newPanel.style.top = oldTop; newPanel.style.left = oldLeft; newPanel.style.transform = oldTransform;
                    if (oldTransform) newPanel.dataset.cerbPositioned = '1';
                    newPanel.style.display = 'flex';
                    const newTabBtn = newPanel.querySelector(`.tab[data-tab="${activeTab}"]`); if (newTabBtn) newTabBtn.click();
                    clampFloatingWindow(newPanel, { centerIfUnpositioned: !oldTransform });
                }
                hideProfilePopups();
                if (window.CerberusState) window.CerberusState.lastUIRenderSignature = '';
                const queuePanel = document.getElementById('cerberusQueueWindow');
                if (queuePanel) {
                    const wasQueueOpen = queuePanel.style.display === 'flex';
                    queuePanel.remove();
                    if (ConfigManager.getSetting('liveQueue.enabled')) {
                        createQueuePanel();
                        const newQ = document.getElementById('cerberusQueueWindow');
                        if (newQ && wasQueueOpen) { newQ.style.display = 'flex'; renderQueueList(); clampFloatingWindow(newQ); }
                    }
                }
                const simPanel = document.getElementById('cerberusSimulatorWindow');
                if (simPanel) {
                    const wasSimOpen = simPanel.style.display === 'flex';
                    simPanel.remove();
                    if (ConfigManager.getSetting('rankings.enableSimulator') === true) {
                        createSimulatorPanel();
                        const newSim = document.getElementById('cerberusSimulatorWindow');
                        if (newSim && wasSimOpen) { newSim.style.display = 'flex'; clampFloatingWindow(newSim, { centerIfUnpositioned: true }); }
                    }
                }
                document.querySelectorAll('.cerb-player-search-input').forEach(inp => { inp.placeholder = t('sidebar.search'); });
                document.querySelectorAll('.cerb-player-search-clear').forEach(btn => { btn.title = t('sidebar.clearSearch') || 'Clear search'; });
                document.querySelectorAll('.cerb-settings-btn').forEach(btn => { btn.title = t('btnTitle'); });
                if (document.getElementById('cerbOnboardingHint')) syncSettingsOnboardingHint();
                const { RankCache } = require('./api.js');
                const activeGid = window.CerberusFCADE ? getActiveGameId(window.CerberusFCADE) : null;
                const remSyncMs = activeGid ? (1800000 - (Date.now() - (RankCache.data[activeGid]?.lastUpdate || 0))) : 0;
                document.querySelectorAll('.cerb-sync-btn').forEach(btn => {
                    const isLockedBtn = remSyncMs > 0 || btn.style.cursor === 'not-allowed';
                    setSyncBtnState(btn, isLockedBtn, remSyncMs > 0 ? remSyncMs : 0);
                });
                document.querySelectorAll('.cerb-clear-chat-fab').forEach(btn => { btn.textContent = t('motd.clearChat'); });
                document.querySelectorAll('.cerb-mute-chat-fab').forEach(syncMuteFab);
                document.querySelectorAll('.cerb-queue-fab').forEach(syncQueueFab);
                document.querySelectorAll('.cerb-sim-fab').forEach(btn => { btn.textContent = t('elo.simFab') || 'Simulador FT'; });
                document.querySelectorAll('.channelWrapper .chatWrapper').forEach(cwChat => updateMotdNotices(cwChat));
                return;
            }

            ConfigManager.updateSetting(key, val);
            if (key === 'countryFilter.enabled') updateCountryTabVisibility(val);
            const masterFor = e.target.dataset.masterFor;
            if (masterFor) { const children = document.getElementById(masterFor); if (children) children.classList.toggle('cerb-disabled', !e.target.checked); }
        };
        input.addEventListener('change', handleSettingChange);
        if (input.type === 'text' || input.type === 'number' || input.tagName === 'TEXTAREA') {
            let inputDebounce = null;
            input.addEventListener('input', (e) => {
                clearTimeout(inputDebounce);
                inputDebounce = setTimeout(() => handleSettingChange(e), 500);
            });
        }
    });

    tab.querySelectorAll('textarea[data-setting]').forEach(textarea => {
        textarea.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                const lines = textarea.value.split('\n');
                if (lines.length >= 3) {
                    e.preventDefault();
                }
            }
        });
        textarea.addEventListener('input', (e) => {
            const lines = e.target.value.split('\n');
            if (lines.length > 3) {
                e.target.value = lines.slice(0, 3).join('\n');
            }
        });
    });

    // Initial sync for AutoSync Rankings disabled/locked state if Rank A, B, or C is selected
    const currentRankLimit = ConfigManager.getSetting('rankings.limit');
    if (currentRankLimit === 'rankA' || currentRankLimit === 'rankB' || currentRankLimit === 'rankC') {
        const autoSyncCheckbox = tab.querySelector('input[data-setting="rankings.autoSync"]');
        if (autoSyncCheckbox) {
            autoSyncCheckbox.checked = false;
            autoSyncCheckbox.disabled = true;
            const toggleParent = autoSyncCheckbox.closest('.modern-toggle');
            if (toggleParent) {
                toggleParent.style.opacity = '0.45';
                toggleParent.style.pointerEvents = 'none';
                toggleParent.title = t('settings.autoSyncDisabledNotice') || 'Sincronização automática desativada para limites por Rank (A, B ou C)';
            }
        }
    }

    // [CERBERUS] Preventative Audio Play/Pause Logic
    const audioSelect = document.getElementById('cerbAudioSelect');
    const audioPlayBtn = document.getElementById('cerbAudioPlayBtn');
    if (audioSelect && audioPlayBtn) {
        audioSelect.addEventListener('change', (e) => {
            const val = e.target.value;
            if (val === 'native' || val === 'silent') {
                audioPlayBtn.disabled = true;
                audioPlayBtn.style.opacity = '0.3';
                audioPlayBtn.style.cursor = 'not-allowed';
            } else {
                audioPlayBtn.disabled = false;
                audioPlayBtn.style.opacity = '1';
                audioPlayBtn.style.cursor = 'pointer';
            }
        });

        audioPlayBtn.addEventListener('click', () => {
            const val = audioSelect.value;
            if (val === 'native' || val === 'silent') return;

            try {
                const fs = require('fs');
                const path = require('path');
                const audioPath = path.join(__dirname, `${val}.wav`);

                fs.readFile(audioPath, (err, data) => {
                    if (!err && data) {
                        const base64Str = `data:audio/wav;base64,${data.toString('base64')}`;
                        const customAudio = new window.Audio(base64Str);
                        customAudio.volume = 0.8;
                        customAudio.play().catch(() => { });
                    } else {
                        console.error("[Cerberus] Ficheiro de áudio não encontrado:", audioPath);
                    }
                });
            } catch (e) { }
        });
    }

    const clearRankingsBtn = document.getElementById('cerbClearRankingsBtn');
    if (clearRankingsBtn) {
        clearRankingsBtn.addEventListener('click', () => {
            const { RankCache } = require('./api.js');
            const { getActiveChannelWrapper } = require('./utils.js');
            const { fullChatScanScoped, updateSidebarScope } = require('./chat.js');
            if (confirm(t('settings.confirmClearRankings'))) {
                RankCache.clearRankings();
                alert(t('settings.rankingsClearedNotice'));
                const cw = getActiveChannelWrapper();
                if (cw && window.CerberusFCADE && ConfigManager.getRuntimeConfig()) {
                    fullChatScanScoped(cw, window.CerberusFCADE, ConfigManager.getRuntimeConfig());
                    updateSidebarScope(cw.querySelector('.usersListWrapper'), window.CerberusFCADE, ConfigManager.getRuntimeConfig());
                }
            }
        });
    }

    const captureBtn = document.getElementById('cerbCaptureRoomBtn');
    if (captureBtn) {
        captureBtn.addEventListener('click', () => {
            const activeId = window.CerberusFCADE?.activeChannelId;
            const activeEl = document.querySelector('.channelItem.active');
            const valToSave = activeId || activeEl?.title || '';
            if (valToSave) {
                const input = document.querySelector('input[data-setting="autoJoin.channelId"]');
                if (input) {
                    input.value = valToSave;
                    input.dispatchEvent(new Event('change'));
                }
            }
        });
    }

}

function refreshStreamersTabStatus() {
    const statusBadge = document.getElementById('cerbStreamersObsStatus');
    const urlInput = document.getElementById('cerbStreamersObsUrl');
    const copyBtn = document.getElementById('cerbStreamersObsCopyBtn');
    const previewBtn = document.getElementById('cerbStreamersObsPreviewBtn');
    const frameUrlInput = document.getElementById('cerbStreamersFrameUrl');
    const frameCopyBtn = document.getElementById('cerbStreamersFrameCopyBtn');
    const framePreviewBtn = document.getElementById('cerbStreamersFramePreviewBtn');
    if (!statusBadge && !urlInput && !frameUrlInput) return;

    let running = false;
    let url = '';
    let frameUrl = '';
    try {
        const { ConfigManager } = require('./config.js');
        if (ConfigManager.getSetting('liveQueue.enabled') === true && ConfigManager.getSetting('liveQueue.obsOverlayEnabled') === true) {
            const ObsOverlay = require('./obs_overlay.js');
            running = ObsOverlay.isRunning();
            url = running ? ObsOverlay.getUrl() : '';
            frameUrl = running ? ObsOverlay.getFrameUrl() : '';
        }
    } catch (_) {}

    if (statusBadge) {
        statusBadge.textContent = running ? 'Online' : t('queue.obsOffline');
        statusBadge.classList.toggle('online', running);
    }
    if (urlInput && document.activeElement !== urlInput) urlInput.value = url;
    if (copyBtn) copyBtn.disabled = !running;
    if (previewBtn) previewBtn.disabled = !running;
    if (frameUrlInput && document.activeElement !== frameUrlInput) frameUrlInput.value = frameUrl;
    if (frameCopyBtn) frameCopyBtn.disabled = !running;
    if (framePreviewBtn) framePreviewBtn.disabled = !running;
}

function createStreamersTab() {
    const { ConfigManager } = require('./config.js');
    const tab = document.getElementById('streamersTab');
    if (!tab) return;

    const liveEnabled = ConfigManager.getSetting('liveQueue.enabled') === true;

    const createMasterSection = (masterKey, title, childrenId, items) => {
        const enabled = ConfigManager.getSetting(masterKey) === true;
        const headerToggle = `<label class="switch"><input type="checkbox" data-setting="${masterKey}" data-master-for="${childrenId}" ${enabled ? 'checked' : ''}><span class="slider"></span></label>`;
        const header = `<div class="cerb-card-header"><h4 class="cerb-card-title">${wrapLabelWithHelp(title, masterKey)}</h4>${headerToggle}</div>`;
        return `<div class="cerb-settings-card">${header}<div id="${childrenId}" class="cerb-section-children ${enabled ? '' : 'cerb-disabled'}">${items}</div></div>`;
    };

    const createCard = (title, items, { liveDep = false, headerExtra = '' } = {}) => {
        const header = `<div class="cerb-card-header"><h4 class="cerb-card-title">${title}</h4>${headerExtra}</div>`;
        const depAttr = liveDep ? ' data-live-dep="true"' : '';
        const disCls = (liveDep && !liveEnabled) ? ' cerb-disabled' : '';
        return `<div class="cerb-settings-card">${header}<div${depAttr} class="cerb-section-children${disCls}">${items}</div></div>`;
    };

    const settingToggle = (key, label) => {
        const val = ConfigManager.getSetting(key) === true;
        return `<label class="modern-toggle" style="cursor: pointer; user-select: none;">${wrapLabelWithHelp(label, key)}<span class="switch"><input type="checkbox" data-setting="${key}" ${val ? 'checked' : ''}><span class="slider"></span></span></label>`;
    };

    const settingInput = (key, label, type = 'text', extraAttrs = '') => {
        const val = ConfigManager.getSetting(key) ?? '';
        if (type === 'textarea') {
            const displayVal = String(val).replace(/\\n/g, '\n');
            return `<div class="modern-toggle" style="flex-direction: column; align-items: stretch;"><span style="margin-bottom: 6px;">${wrapLabelWithHelp(label, key)}</span><textarea data-setting="${key}" rows="3" style="background: rgba(14, 18, 26, 0.65); color: #f8fafc; border: 1px solid rgba(255,255,255,0.12); padding: 6px 8px; border-radius: 6px; outline: none; width: 100%; box-sizing: border-box; resize: vertical; font-family: inherit; font-size: 12px; line-height: 1.4;">${escapeHtml(displayVal)}</textarea></div>`;
        }
        const numAttrs = type === 'number' ? (extraAttrs || 'min="1"') : extraAttrs;
        const widthPx = type === 'number' ? '90px' : '155px';
        const align = type === 'number' ? 'center' : 'left';
        return `<div class="modern-toggle">${wrapLabelWithHelp(label, key)}<input type="${type}" ${numAttrs} data-setting="${key}" value="${escapeHtml(val)}" style="background: rgba(14, 18, 26, 0.65); color: #f8fafc; border: 1px solid rgba(255,255,255,0.12); padding: 4px 8px; border-radius: 6px; outline: none; width: ${widthPx}; text-align: ${align}; font-size: 12px;"></div>`;
    };

    const settingSelect = (key, label, options) => {
        const currentVal = ConfigManager.getSetting(key) || options[0].value;
        const optsHtml = options.map(opt => `<option value="${opt.value}" ${currentVal == opt.value ? 'selected' : ''}>${opt.text}</option>`).join('');
        return `<div class="modern-toggle">${wrapLabelWithHelp(label, key)}<select data-setting="${key}" style="background: rgba(14, 18, 26, 0.65); color: #f8fafc; border: 1px solid rgba(255,255,255,0.12); padding: 4px 8px; border-radius: 6px; outline: none; font-size: 12px; cursor: pointer;">${optsHtml}</select></div>`;
    };

    const blurToggle = () => {
        const isAll = ConfigManager.getSetting('chatUserInfo.blurMode') === 'all';
        return `<label class="modern-toggle" style="cursor: pointer; user-select: none;">${wrapLabelWithHelp(t('settings.blurMode'), 'chatUserInfo.blurMode')}<span class="switch"><input type="checkbox" data-setting="chatUserInfo.blurMode" data-blur-toggle="true" ${isAll ? 'checked' : ''}><span class="slider"></span></span></label>`;
    };

    const obsUrlRow = `
        <div class="modern-toggle" style="flex-direction: column; align-items: stretch;">
            <div class="q-overlay-row" style="margin-top: 0;">
                <input type="text" readonly class="q-overlay-url" id="cerbStreamersObsUrl" value="">
                <button type="button" class="q-obs-act-btn" id="cerbStreamersObsCopyBtn">${t('queue.obsCopyUrl')}</button>
                <button type="button" class="q-obs-act-btn" id="cerbStreamersObsPreviewBtn">${t('queue.obsPreviewBtn')}</button>
            </div>
            <div class="q-overlay-row" style="margin-top: 6px;">
                <input type="text" readonly class="q-overlay-url" id="cerbStreamersFrameUrl" value="">
                <button type="button" class="q-obs-act-btn" id="cerbStreamersFrameCopyBtn">${t('queue.obsCopyUrl')}</button>
                <button type="button" class="q-obs-act-btn" id="cerbStreamersFramePreviewBtn">${t('queue.obsPreviewBtn')}</button>
            </div>
        </div>
    `;

    const midMode = ConfigManager.getSetting('liveQueue.obsFrameMiddleMode') || 'queue';
    const customSub = ConfigManager.getSetting('liveQueue.obsFrameCustomSubMode') || 'text';
    const frameCustomGroup = `
        <div id="cerbFrameCustomGroup" style="display:${midMode === 'custom' ? 'block' : 'none'}; border-top: 1px solid rgba(255,255,255,0.06); margin-top: 4px; padding-top: 4px;">
            ${settingSelect('liveQueue.obsFrameCustomSubMode', t('settings.frameCustomSubMode'), [
                { value: 'text', text: t('settings.frameSubText') },
                { value: 'image', text: t('settings.frameSubImage') },
                { value: 'cutout', text: t('settings.frameSubCutout') }
            ])}
            ${settingInput('liveQueue.obsFrameCustomHeader', t('settings.frameCustomHeader'))}
            ${settingInput('liveQueue.obsFrameCustomPill', t('settings.frameCustomPill'))}
            <div id="cerbFrameCustomTextRow" style="display:${customSub === 'text' ? 'block' : 'none'};">
                ${settingInput('liveQueue.obsFrameCustomText', t('settings.frameCustomText'), 'textarea')}
            </div>
            <div id="cerbFrameCustomBannerRow" class="modern-toggle" style="display:${customSub === 'image' ? 'flex' : 'none'};">
                ${wrapLabelWithHelp(t('settings.frameSubImage'), 'liveQueue.obsFrameBanner')}
                <div style="display:flex;">
                    <input type="file" id="cerbFrameBannerFile" accept="image/*" style="display:none;">
                    <button type="button" class="q-obs-act-btn" id="cerbFrameChooseBannerBtn">${t('settings.frameChooseBanner')}</button>
                    <button type="button" class="q-obs-act-btn" id="cerbFrameRemoveBannerBtn" style="margin-left:6px;">${t('settings.frameRemoveBanner')}</button>
                </div>
            </div>
        </div>
    `;

    const frameAssetsRow = `
        <div class="modern-toggle" style="justify-content: flex-end; flex-wrap: wrap;">
            <input type="file" id="cerbFrameLogoFile" accept="image/*" style="display:none;">
            <button type="button" class="q-obs-act-btn" id="cerbFrameChooseLogoBtn" style="margin:2px 0 2px 6px;">${t('settings.frameChooseLogo')}</button>
            <button type="button" class="q-obs-act-btn" id="cerbFrameResetLogoBtn" style="margin:2px 0 2px 6px;">${t('settings.frameResetLogo')}</button>
            <button type="button" class="q-obs-act-btn" id="cerbFrameOpenAssetsBtn" style="margin:2px 0 2px 6px;">${t('settings.frameOpenAssetsDir')}</button>
        </div>
    `;

    tab.innerHTML =
        createMasterSection('liveQueue.enabled', t('settings.liveQueue'), 'cerbLiveQueueChildren',
            settingInput('liveQueue.keyword', t('settings.queueKeyword')) +
            settingInput('liveQueue.limit', t('settings.queueLimit'), 'number') +
            settingToggle('liveQueue.autoReply', t('settings.queueReply')) +
            settingToggle('liveQueue.promoEnabled', t('settings.queuePromoEnable')) +
            settingInput('liveQueue.promoMessage', t('settings.queuePromo'), 'textarea')) +
        createCard(t('settings.streamersScoreCard'),
            settingToggle('liveQueue.streamScoreEnabled', t('settings.queueStreamScore')) +
            settingToggle('liveQueue.autoResetOffsetOnNewMatch', t('settings.queueAutoResetOffset')) +
            settingToggle('liveQueue.winnerStaysEnabled', t('settings.queueWinnerStays')) +
            settingToggle('liveQueue.exportQueueTxt', t('settings.queueExportTxt')),
            { liveDep: true }) +
        createCard(t('settings.streamersObsCard'),
            settingToggle('liveQueue.obsOverlayEnabled', t('settings.queueObsOverlay')) +
            settingSelect('liveQueue.obsOverlayTheme', t('settings.queueObsOverlayTheme'), [
                { value: 'arcade_cyber', text: t('settings.obsThemeArcadeCyber') },
                { value: 'evo_broadcast', text: t('settings.obsThemeEvoBroadcast') },
                { value: 'retro_crt', text: t('settings.obsThemeRetroCrt') }
            ]) +
            settingInput('liveQueue.obsOverlayPort', t('settings.queueObsOverlayPort'), 'number', 'min="1024" max="65530"') +
            settingToggle('liveQueue.obsOverlayShowSubbar', t('settings.queueObsOverlaySubbar')) +
            settingToggle('liveQueue.obsOverlayAutoHide', t('settings.queueObsOverlayAutoHide')) +
            obsUrlRow,
            { liveDep: true, headerExtra: `<span class="q-overlay-badge" id="cerbStreamersObsStatus">${t('queue.obsOffline')}</span>` }) +
        createCard(t('settings.streamersFrameCard'),
            settingSelect('liveQueue.obsFrameCamRatio', t('settings.frameCamRatio'), [
                { value: '16:9', text: '16:9 (520×292)' },
                { value: '4:3', text: '4:3 (520×390)' }
            ]) +
            settingSelect('liveQueue.obsFrameMiddleMode', t('settings.frameMiddleMode'), [
                { value: 'queue', text: t('settings.frameModeQueue') },
                { value: 'chat', text: t('settings.frameModeChat') },
                { value: 'custom', text: t('settings.frameModeCustom') }
            ]) +
            frameCustomGroup +
            settingInput('liveQueue.obsFrameCamName', t('settings.frameCamName')) +
            settingInput('liveQueue.obsFrameBrandTitle', t('settings.frameBrandTitle')) +
            settingInput('liveQueue.obsFrameBrandSub', t('settings.frameBrandSub')) +
            settingInput('liveQueue.obsFrameSocial1', t('settings.frameSocial1')) +
            settingInput('liveQueue.obsFrameSocial2', t('settings.frameSocial2')) +
            settingInput('liveQueue.obsFrameSocial3', t('settings.frameSocial3')) +
            settingInput('liveQueue.obsFrameFooterText', t('settings.frameFooterText')) +
            settingToggle('liveQueue.obsFrameHideLogo', t('settings.frameHideLogo')) +
            frameAssetsRow,
            { liveDep: true }) +
        createCard(t('settings.streamersPrivacyCard'), blurToggle());

    tab.querySelectorAll('input[data-setting], select[data-setting], textarea[data-setting]').forEach(input => {
        const handleChange = (e) => {
            const key = e.target.getAttribute('data-setting');
            let val = e.target.value;
            if (e.target.dataset.blurToggle) val = e.target.checked ? 'all' : 'none';
            else if (e.target.type === 'checkbox') val = e.target.checked;
            else if (e.target.type === 'number') {
                val = parseInt(e.target.value, 10);
                if (key === 'liveQueue.obsOverlayPort') {
                    if (isNaN(val) || val < 1024 || val > 65530) return;
                } else if (isNaN(val) || val < 1) {
                    return;
                }
            } else if (e.target.tagName === 'TEXTAREA') {
                if (key === 'liveQueue.promoMessage') {
                    val = e.target.value.split(String.fromCharCode(10)).slice(0, 3).join(String.fromCharCode(92) + 'n');
                } else {
                    val = e.target.value.split(String.fromCharCode(10)).slice(0, 6).join('\n');
                }
            }

            ConfigManager.updateSetting(key, val);

            if (key === 'liveQueue.obsFrameMiddleMode') {
                const grp = document.getElementById('cerbFrameCustomGroup');
                if (grp) grp.style.display = val === 'custom' ? 'block' : 'none';
            }
            if (key === 'liveQueue.obsFrameCustomSubMode') {
                const txtRow = document.getElementById('cerbFrameCustomTextRow');
                const imgRow = document.getElementById('cerbFrameCustomBannerRow');
                if (txtRow) txtRow.style.display = val === 'text' ? 'block' : 'none';
                if (imgRow) imgRow.style.display = val === 'image' ? 'flex' : 'none';
            }

            if (key === 'liveQueue.enabled') {
                const children = document.getElementById('cerbLiveQueueChildren');
                if (children) children.classList.toggle('cerb-disabled', !val);
                tab.querySelectorAll('[data-live-dep="true"]').forEach(el => {
                    el.classList.toggle('cerb-disabled', !val);
                });
            }
            if (key === 'liveQueue.enabled' || key === 'liveQueue.obsOverlayEnabled' || key === 'liveQueue.obsOverlayPort') {
                setTimeout(refreshStreamersTabStatus, 180);
            }
        };

        input.addEventListener('change', handleChange);
        if (input.type === 'text' || input.type === 'number' || input.tagName === 'TEXTAREA') {
            let inputDebounce = null;
            input.addEventListener('input', (e) => {
                clearTimeout(inputDebounce);
                inputDebounce = setTimeout(() => handleChange(e), 500);
            });
        }
    });

    tab.querySelectorAll('textarea[data-setting="liveQueue.promoMessage"]').forEach(textarea => {
        textarea.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && textarea.value.split('\n').length >= 3) {
                e.preventDefault();
            }
        });
        textarea.addEventListener('input', (e) => {
            const lines = e.target.value.split('\n');
            if (lines.length > 3) e.target.value = lines.slice(0, 3).join('\n');
        });
    });

    const wireUrlControls = (inputId, copyId, previewId, urlGetter, copiedText, origText) => {
        const inp = document.getElementById(inputId);
        const cBtn = document.getElementById(copyId);
        const pBtn = document.getElementById(previewId);
        if (inp) inp.addEventListener('click', () => { if (inp.value) inp.select(); });
        if (cBtn) {
            cBtn.addEventListener('click', () => {
                let u = '';
                try { u = urlGetter(); } catch (_) {}
                if (!u) return;
                try {
                    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(u);
                    else { inp?.select(); document.execCommand('copy'); }
                } catch (_) {}
                cBtn.textContent = copiedText;
                setTimeout(() => { cBtn.textContent = origText; }, 1400);
            });
        }
        if (pBtn) {
            pBtn.addEventListener('click', () => {
                let u = '';
                try { u = urlGetter(); } catch (_) {}
                if (!u) return;
                const previewUrl = `${u}?preview=1`;
                try {
                    const { shell } = require('electron');
                    if (shell && typeof shell.openExternal === 'function') {
                        shell.openExternal(previewUrl);
                        return;
                    }
                } catch (_) {}
                window.open(previewUrl, '_blank');
            });
        }
    };

    wireUrlControls('cerbStreamersObsUrl', 'cerbStreamersObsCopyBtn', 'cerbStreamersObsPreviewBtn', () => require('./obs_overlay.js').getUrl(), t('queue.obsCopied'), t('queue.obsCopyUrl'));
    wireUrlControls('cerbStreamersFrameUrl', 'cerbStreamersFrameCopyBtn', 'cerbStreamersFramePreviewBtn', () => require('./obs_overlay.js').getFrameUrl(), t('queue.obsCopied'), t('queue.obsCopyUrl'));

    const bindAssetUpload = (btnId, inputId, kind) => {
        const btn = document.getElementById(btnId);
        const inp = document.getElementById(inputId);
        if (!btn || !inp) return;
        btn.addEventListener('click', () => inp.click());
        inp.addEventListener('change', (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const pathMod = require('path');
            const ext = pathMod.extname(file.name || '') || '.png';
            const reader = new FileReader();
            reader.onload = () => {
                try {
                    const buf = Buffer.from(reader.result);
                    require('./obs_overlay.js').saveCustomAsset(kind, buf, ext);
                } catch (_) {}
            };
            reader.readAsArrayBuffer(file);
            inp.value = '';
        });
    };

    bindAssetUpload('cerbFrameChooseLogoBtn', 'cerbFrameLogoFile', 'logo');
    bindAssetUpload('cerbFrameChooseBannerBtn', 'cerbFrameBannerFile', 'banner');
    document.getElementById('cerbFrameResetLogoBtn')?.addEventListener('click', () => {
        try { require('./obs_overlay.js').deleteCustomAsset('logo'); } catch (_) {}
    });
    document.getElementById('cerbFrameRemoveBannerBtn')?.addEventListener('click', () => {
        try { require('./obs_overlay.js').deleteCustomAsset('banner'); } catch (_) {}
    });
    document.getElementById('cerbFrameOpenAssetsBtn')?.addEventListener('click', () => {
        try {
            const fs = require('fs');
            const dir = require('./obs_overlay.js').resolveAssetsDir();
            fs.mkdirSync(dir, { recursive: true });
            const { shell } = require('electron');
            if (shell && typeof shell.openPath === 'function') shell.openPath(dir);
        } catch (_) {}
    });

    refreshStreamersTabStatus();
}

function createAppearanceTab() {
    const { ConfigManager } = require('./config.js');
    const { listAvailableModels, fileToDataUrl, applyFbneoSkin } = require('./fbneo_skin.js');
    const tab = document.getElementById('appearanceTab');
    if (!tab) return;

    const models = listAvailableModels();
    const saved = ConfigManager.getSetting('fbneoUi') || {};
    const selection = {
        rank: models.ranks.some(r => r.id === saved.rank) ? saved.rank : (models.ranks[0]?.id || 'original'),
        background: models.backgrounds.some(b => b.id === saved.background) ? saved.background : (models.backgrounds[0]?.id || 'original'),
        font: models.fonts.some(f => f.id === saved.font) ? saved.font : (models.fonts[0]?.id || 'original')
    };

    const renderLivePreview = () => {
        const liveBar = document.getElementById('cerbSkinLiveBar');
        const liveSpec = document.getElementById('cerbSkinLiveSpec');
        const liveRanks = document.getElementById('cerbSkinLiveRanks');
        const liveFont = document.getElementById('cerbSkinLiveFont');
        if (!liveBar || !liveSpec || !liveRanks) return;

        const bgModel = models.backgrounds.find(b => b.id === selection.background);
        const bgUrl = bgModel ? fileToDataUrl(bgModel.backgroundPath) : '';
        const specUrl = bgModel ? fileToDataUrl(bgModel.spectatorsPath) : '';

        liveBar.style.backgroundImage = bgUrl ? `url("${bgUrl}")` : 'none';
        if (specUrl) {
            liveSpec.src = specUrl;
            liveSpec.style.display = 'block';
        } else {
            liveSpec.style.display = 'none';
        }

        const rkModel = models.ranks.find(r => r.id === selection.rank);
        const rankImgs = (rkModel ? rkModel.icons : [])
            .map(p => fileToDataUrl(p))
            .filter(Boolean)
            .map(url => `<img src="${url}" alt="">`)
            .join('');
        liveRanks.innerHTML = rankImgs;

        if (liveFont) {
            const fModel = models.fonts.find(f => f.id === selection.font);
            const fUrl = (fModel && fModel.previewPath) ? fileToDataUrl(fModel.previewPath) : '';
            if (fUrl) {
                liveFont.src = fUrl;
                liveFont.style.display = 'block';
            } else {
                liveFont.style.display = 'none';
            }
        }
    };

    const rankCardsHtml = models.ranks.length
        ? models.ranks.map(r => {
            const imgs = r.icons.map(p => fileToDataUrl(p)).filter(Boolean).map(u => `<img src="${u}" alt="">`).join('');
            const isSel = r.id === selection.rank;
            return `<button type="button" class="cerb-skin-card${isSel ? ' active' : ''}" aria-pressed="${isSel}" data-skin-type="rank" data-skin-id="${escapeHtml(r.id)}"><div class="cerb-skin-rank-strip">${imgs}</div><div class="cerb-skin-card-name" title="${escapeHtml(r.label)}">${escapeHtml(r.label)}</div></button>`;
        }).join('')
        : `<div class="cerb-skin-subtitle">${t('fbneoUi.emptyList')}</div>`;

    const bgCardsHtml = models.backgrounds.length
        ? models.backgrounds.map(b => {
            const bgUrl = fileToDataUrl(b.backgroundPath);
            const spUrl = fileToDataUrl(b.spectatorsPath);
            const isSel = b.id === selection.background;
            return `<button type="button" class="cerb-skin-card${isSel ? ' active' : ''}" aria-pressed="${isSel}" data-skin-type="background" data-skin-id="${escapeHtml(b.id)}"><div class="cerb-skin-bg-thumb">${bgUrl ? `<img class="cerb-skin-bg-main" src="${bgUrl}" alt="">` : ''}${spUrl ? `<img class="cerb-skin-bg-spec" src="${spUrl}" alt="">` : ''}</div><div class="cerb-skin-card-name" title="${escapeHtml(b.label)}">${escapeHtml(b.label)}</div></button>`;
        }).join('')
        : `<div class="cerb-skin-subtitle">${t('fbneoUi.emptyList')}</div>`;

    const fontCardsHtml = models.fonts.length
        ? models.fonts.map(f => {
            const prevUrl = f.previewPath ? fileToDataUrl(f.previewPath) : '';
            const isSel = f.id === selection.font;
            const slotContent = prevUrl
                ? `<img src="${prevUrl}" alt="${escapeHtml(f.label)}">`
                : `<span class="cerb-skin-font-placeholder">${t('fbneoUi.fontPlaceholder')}</span>`;
            return `<button type="button" class="cerb-skin-card${isSel ? ' active' : ''}" aria-pressed="${isSel}" data-skin-type="font" data-skin-id="${escapeHtml(f.id)}"><div class="cerb-skin-font-slot">${slotContent}</div><div class="cerb-skin-card-name" title="${escapeHtml(f.label)}">${escapeHtml(f.label)}</div></button>`;
        }).join('')
        : `<div class="cerb-skin-subtitle">${t('fbneoUi.emptyList')}</div>`;

    tab.innerHTML = `
        <div class="cerb-skin-subtitle">${t('fbneoUi.subtitle')}</div>
        <div class="cerb-skin-live-box">
            <div class="cerb-skin-live-label">${t('fbneoUi.livePreview')}</div>
            <div class="cerb-skin-live-row">
                <div class="cerb-skin-live-bar" id="cerbSkinLiveBar">
                    <div class="cerb-skin-live-ranks" id="cerbSkinLiveRanks"></div>
                    <img class="cerb-skin-live-font" id="cerbSkinLiveFont" alt="">
                </div>
                <img class="cerb-skin-live-spec" id="cerbSkinLiveSpec" alt="">
            </div>
        </div>
        <div class="cerb-skin-section">
            <div class="cerb-skin-section-title">${t('fbneoUi.ranksTitle')} (${models.ranks.length})</div>
            <div class="cerb-skin-grid">${rankCardsHtml}</div>
        </div>
        <div class="cerb-skin-section">
            <div class="cerb-skin-section-title">${t('fbneoUi.backgroundsTitle')} (${models.backgrounds.length})</div>
            <div class="cerb-skin-grid">${bgCardsHtml}</div>
        </div>
        <div class="cerb-skin-section">
            <div class="cerb-skin-section-title">${t('fbneoUi.fontsTitle')} (${models.fonts.length})</div>
            <div class="cerb-skin-grid">${fontCardsHtml}</div>
        </div>
        <div class="cerb-skin-actions">
            <button type="button" class="cerb-skin-btn cerb-skin-btn-primary" id="cerbSkinApplyBtn">${t('fbneoUi.applyBtn')}</button>
            <button type="button" class="cerb-skin-btn cerb-skin-btn-secondary" id="cerbSkinResetBtn">${t('fbneoUi.resetBtn')}</button>
        </div>
    `;

    renderLivePreview();

    tab.querySelectorAll('.cerb-skin-card[data-skin-type]').forEach(card => {
        card.addEventListener('click', () => {
            const type = card.dataset.skinType;
            const id = card.dataset.skinId;
            if (!type || !id) return;
            selection[type] = id;
            tab.querySelectorAll(`.cerb-skin-card[data-skin-type="${type}"]`).forEach(c => {
                c.classList.remove('active');
                c.setAttribute('aria-pressed', 'false');
            });
            card.classList.add('active');
            card.setAttribute('aria-pressed', 'true');
            ConfigManager.updateSetting('fbneoUi', { ...selection });
            renderLivePreview();
        });
    });

    const handleApply = (selToApply) => {
        const res = applyFbneoSkin(selToApply);
        if (res.ok) {
            showSyncToast({
                id: 'cerb-fbneo-skin',
                title: t('fbneoUi.appliedTitle'),
                desc: t('fbneoUi.appliedDesc').replace('{count}', String(res.copiedCount)),
                type: 'success',
                duration: 4000
            });
        } else {
            const desc = res.reason === 'locked' ? t('fbneoUi.errorLocked') : t('fbneoUi.errorDirNotFound');
            showSyncToast({
                id: 'cerb-fbneo-skin-err',
                title: t('fbneoUi.errorTitle'),
                desc,
                type: 'error',
                duration: 5000
            });
        }
    };

    const applyBtn = document.getElementById('cerbSkinApplyBtn');
    if (applyBtn) applyBtn.addEventListener('click', () => handleApply(selection));

    const resetBtn = document.getElementById('cerbSkinResetBtn');
    if (resetBtn) {
        resetBtn.addEventListener('click', () => {
            selection.rank = 'original';
            selection.background = 'original';
            selection.font = 'original';
            ['rank', 'background', 'font'].forEach(type => {
                tab.querySelectorAll(`.cerb-skin-card[data-skin-type="${type}"]`).forEach(c => {
                    const isOrig = c.dataset.skinId === 'original';
                    c.classList.toggle('active', isOrig);
                    c.setAttribute('aria-pressed', String(isOrig));
                });
            });
            ConfigManager.updateSetting('fbneoUi', { ...selection });
            renderLivePreview();
            handleApply(selection);
        });
    }
}

function createAboutTab() {
    const { CerberusData, PLAYER_TAG_DEFS } = require('./state.js');
    const { isNewerVersion, checkForUpdates } = require('./utils.js');
    const { CURRENT_VERSION } = require('./constants.js');

    const renderUpdateAlert = () => {
        const safeVer = escapeHtml(CerberusData.latestVersion || '');
        const downloadLink = isSafeHttpsUrl(CerberusData.downloadUrl)
            ? ` <a href="${escapeHtml(CerberusData.downloadUrl.trim())}" target="_blank" rel="noopener noreferrer" style="color: #4ade80; text-decoration: underline; margin-left: 5px;">Download</a>`
            : '';
        return `<div style="background: rgba(255, 165, 0, 0.2); border: 1px solid rgba(255, 165, 0, 0.5); padding: 10px; border-radius: 8px; margin-top: 15px; color: #ffdca5; font-weight: bold; text-align: center;">${t('about.updateAvailable')} ${safeVer}${downloadLink}</div>`;
    };

    let updateHtml = '';
    if (isNewerVersion(CerberusData.latestVersion, CURRENT_VERSION)) {
        updateHtml = renderUpdateAlert();
    }

    let logoHtml = `<div style="font-size: 24px; font-weight: 700; letter-spacing: 0.5px; color: #818cf8; margin-bottom: 10px;">Fightcade+</div>`;
    try {
        const fs = require('fs');
        const path = require('path');
        const logoPath = path.join(__dirname, 'logo.png');
        if (fs.existsSync(logoPath)) {
            const logoData = fs.readFileSync(logoPath);
            const base64Logo = `data:image/png;base64,${logoData.toString('base64')}`;
            logoHtml = `<img src="${base64Logo}" alt="Fightcade Plus Logo" style="width: 80px; height: 80px; margin-bottom: 10px; object-fit: contain;" />`;
        }
    } catch (e) {
        console.error("[Cerberus] Falha ao carregar logo.png em base64:", e);
    }

    document.getElementById('aboutTab').innerHTML = `
        <div style="text-align: center; padding: 10px 20px;">
            ${logoHtml}
            <h2 style="margin: 0; color: #f8fafc; font-size: 20px; font-weight: 700;">${t('about.title')}</h2>
            <div style="font-size: 12px; color: #94a3b8; margin-top: 4px; margin-bottom: 12px;">
                ${t('about.subtitle')} | <a href="https://cerberus-br.github.io/FightcadePlus" target="_blank" rel="noopener noreferrer" style="color: #818cf8; text-decoration: underline;">${t('about.projectPage')}</a>
            </div>
            <p style="opacity: 0.8; margin-top: 8px; font-weight: 500; font-size: 13px; line-height: 1.4;">
                ${t('about.desc')}
            </p>
            
            <div id="cerbUpdateContainer">
                ${updateHtml}
            </div>
            
            <button id="cerbManualUpdateBtn" class="cerb-update-btn" style="margin-top: 25px; width: calc(100% - 40px); display: block; margin-left: auto; margin-right: auto; box-sizing: border-box; cursor: pointer; border: none; outline: none; text-align: center; justify-content: center; align-items: center;">
                ${t('about.updateBtn')}
            </button>
        </div>
    `;

    document.getElementById('cerbManualUpdateBtn').addEventListener('click', async () => {
        const btn = document.getElementById('cerbManualUpdateBtn');
        btn.disabled = true;
        btn.textContent = '...';

        const success = await checkForUpdates(true);
        btn.disabled = false;
        btn.textContent = t('about.updateBtn');

        const updateContainer = document.getElementById('cerbUpdateContainer');
        if (success) {
            injectUpdateBanners();
            if (isNewerVersion(CerberusData.latestVersion, CURRENT_VERSION)) {
                updateContainer.innerHTML = renderUpdateAlert();
            } else {
                updateContainer.innerHTML = `<div style="background: rgba(0, 170, 0, 0.15); border: 1px solid rgba(0, 170, 0, 0.4); padding: 10px; border-radius: 8px; margin-top: 15px; color: #a5ffd0; font-weight: bold; text-align: center;">${t('about.upToDate')}</div>`;
            }
        } else {
            updateContainer.innerHTML = `<div style="background: rgba(255, 0, 0, 0.15); border: 1px solid rgba(255, 0, 0, 0.4); padding: 10px; border-radius: 8px; margin-top: 15px; color: #ffa5a5; font-weight: bold; text-align: center;">${t('about.updateError')}</div>`;
        }
    });
}

function createQueuePanel() {
    const { CerberusData, PLAYER_TAG_DEFS } = require('./state.js');
    const { ConfigManager } = require('./config.js');
    if (ConfigManager.getSetting('liveQueue.enabled') !== true) return;
    const ObsScore = require('./stream_score.js');
    const getObsOverlay = () => (
        ConfigManager.getSetting('liveQueue.enabled') === true &&
        ConfigManager.getSetting('liveQueue.obsOverlayEnabled') === true
    ) ? require('./obs_overlay.js') : null;
    if (document.getElementById('cerberusQueueWindow')) return;
    if (window._cerbObsUnsub) { window._cerbObsUnsub(); window._cerbObsUnsub = null; }
    const panel = document.createElement('div'); panel.id = 'cerberusQueueWindow'; panel.style.display = 'none';
    const activeQTab = window.CerberusState.queueActiveTab === 'score' ? 'score' : 'queue';

    const crownSvg = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right:5px;flex-shrink:0;" aria-hidden="true"><path d="M2 18h20l-2-11-5 4-3-6-3 6-5-4z"/><path d="M4 21h16"/></svg>';

    panel.innerHTML = `
        <div class="q-header" id="cerberusQueueHeader">
            <span class="q-title">${t('queue.title')} <small id="cerbQueueCount">(0)</small></span>
            <button type="button" class="q-close" id="cerbQueueCloseBtn" aria-label="Close">×</button>
        </div>
        <div class="q-tabs" id="cerbQTabs" role="tablist">
            <button type="button" role="tab" aria-selected="${activeQTab === 'queue'}" class="q-tab${activeQTab === 'queue' ? ' active' : ''}" data-qtab="queue">${t('queue.tabQueue')}</button>
            <button type="button" role="tab" aria-selected="${activeQTab === 'score'}" class="q-tab${activeQTab === 'score' ? ' active' : ''}" data-qtab="score" id="cerbQTabScoreBtn">${t('queue.tabScore')} <span class="q-tab-pill" id="cerbObsHeaderBadge">0 × 0</span></button>
        </div>
        <div class="q-tab-pane" id="cerbQPaneQueue" style="display:${activeQTab === 'queue' ? 'flex' : 'none'};">
            <div class="q-mini-ribbon" id="cerbQMiniRibbon">
                <span class="q-mini-king" id="cerbQMiniKing">${crownSvg}<span>${t('queue.kingNone')}</span></span>
                <span class="q-mini-score" id="cerbQMiniScore">0 × 0</span>
            </div>
            <div class="q-add-box"><input type="text" id="cerbQueueInput" placeholder="${t('queue.inputPh')}"><button type="button" id="cerbQueueAddBtn">${t('queue.addBtn')}</button></div>
            <div class="q-list" id="cerbQueueList"></div>
        </div>
        <div class="q-tab-pane q-score-pane" id="cerbQPaneScore" style="display:${activeQTab === 'score' ? 'block' : 'none'};">
            <div class="q-score-hero" id="cerbScoreHero">
                <div class="q-score-players">
                    <div class="q-score-p"><div class="q-score-pname" id="cerbHeroP1Name">P1</div><div class="q-score-pval" id="cerbHeroP1Val">0</div></div>
                    <div class="q-score-mid"><span class="q-vs-badge" id="cerbHeroVsBadge">VS</span></div>
                    <div class="q-score-p"><div class="q-score-pname" id="cerbHeroP2Name">P2</div><div class="q-score-pval" id="cerbHeroP2Val">0</div></div>
                </div>
                <div class="q-ft-progress" id="cerbFtProgress" style="display:none;"><div class="q-ft-progress-fill" id="cerbFtProgressFill"></div></div>
                <div class="q-status-pill" id="cerbHeroStatus" style="display:none;"></div>
            </div>
            <div class="q-section" id="cerbNamesBox">
                <div class="q-section-title">
                    <span>${t('queue.namesLabel')}</span>
                    <button type="button" class="q-ft-btn" id="cerbNamesAutoBtn">${t('queue.ftAuto')}</button>
                </div>
                <div class="q-names-row">
                    <input type="text" maxlength="40" class="q-name-input" id="cerbP1NameInput" placeholder="Auto (P1)">
                    <span class="q-obs-vs">×</span>
                    <input type="text" maxlength="40" class="q-name-input" id="cerbP2NameInput" placeholder="Auto (P2)">
                </div>
            </div>
            <div class="q-section" id="cerbFtBox">
                <div class="q-section-title"><span>${t('queue.ftTargetLabel')}</span><span class="q-section-meta" id="cerbFtDetectedInfo"></span></div>
                <div class="q-ft-pills">
                    <button type="button" class="q-ft-btn" data-ft="auto">${t('queue.ftAuto')}</button>
                    <button type="button" class="q-ft-btn" data-ft="3">FT3</button>
                    <button type="button" class="q-ft-btn" data-ft="5">FT5</button>
                    <button type="button" class="q-ft-btn" data-ft="10">FT10</button>
                    <button type="button" class="q-ft-btn" data-ft="20">FT20</button>
                    <button type="button" class="q-ft-btn" data-ft="30">FT30</button>
                    <input type="number" min="0" max="99" class="q-ft-custom" id="cerbFtCustomInput" placeholder="FT" title="${t('queue.ftTargetLabel')}">
                </div>
            </div>
            <div class="q-section" id="cerbObsBox">
                <div class="q-section-title"><span>${t('queue.obsOffsetLabel')}</span><span class="q-section-meta" id="cerbObsBreakdown">${t('queue.obsRawLabel')} 0×0 + ${t('queue.obsOffsetLabel')} 0×0</span></div>
                <div class="q-obs-inputs">
                    <div class="q-obs-side"><span class="q-obs-side-lbl" id="cerbObsP1Name">P1</span><button type="button" class="q-obs-step" id="cerbObsP1Dec">-</button><input type="number" min="0" max="999" class="q-obs-num" id="cerbObsP1Input" value="0"><button type="button" class="q-obs-step" id="cerbObsP1Inc">+</button></div>
                    <span class="q-obs-vs">×</span>
                    <div class="q-obs-side"><span class="q-obs-side-lbl" id="cerbObsP2Name">P2</span><button type="button" class="q-obs-step" id="cerbObsP2Dec">-</button><input type="number" min="0" max="999" class="q-obs-num" id="cerbObsP2Input" value="0"><button type="button" class="q-obs-step" id="cerbObsP2Inc">+</button></div>
                </div>
                <div class="q-obs-actions">
                    <button type="button" class="q-obs-act-btn" id="cerbObsSwapBtn" title="${t('queue.obsSwapBtn')}">⇄</button>
                    <button type="button" class="q-obs-act-btn" id="cerbObsResetBtn" title="${t('queue.obsResetBtn')}">↺ ${t('queue.obsResetBtn')}</button>
                    <button type="button" class="q-obs-act-btn q-obs-resume-btn" id="cerbObsResumeBtn" style="display:none;"></button>
                </div>
                <div class="q-obs-warn" id="cerbObsMissingWarn" style="display:none;">${t('queue.obsFolderMissing')}</div>
            </div>
            <div class="q-section q-king-row" id="cerbKingBar">
                <span class="q-king-info" id="cerbKingInfo">${crownSvg}<span>${t('queue.kingNone')}</span></span>
                <div class="q-king-actions">
                    <button type="button" class="q-king-reset" id="cerbKingIncBtn">+1</button>
                    <button type="button" class="q-king-reset" id="cerbKingResetBtn" title="${t('queue.resetStreak')}">↺</button>
                </div>
            </div>
            <div class="q-section" id="cerbObsOverlaySection">
                <div class="q-section-title">
                    <span>${t('queue.obsOverlaySection')}</span>
                    <span class="q-overlay-badge" id="cerbObsOverlayStatus">${t('queue.obsOffline')}</span>
                </div>
                <div class="q-overlay-row">
                    <input type="text" readonly class="q-overlay-url" id="cerbObsUrlInput" value="">
                    <button type="button" class="q-obs-act-btn" id="cerbObsCopyBtn">${t('queue.obsCopyUrl')}</button>
                    <button type="button" class="q-obs-act-btn" id="cerbObsPreviewBtn">${t('queue.obsPreviewBtn')}</button>
                </div>
                <div class="q-overlay-row">
                    <input type="text" maxlength="16" class="q-name-input" id="cerbObsLabelInput" placeholder="${t('queue.obsLabelPh')}">
                    <button type="button" class="q-obs-act-btn q-overlay-label-clear" id="cerbObsLabelClearBtn" title="${t('queue.obsResetBtn')}">×</button>
                </div>
            </div>
        </div>
        <div class="q-footer" style="display:flex; justify-content:space-between;">
            <button type="button" id="cerbLiveMasterBtn" class="q-live-btn off">${t('sync.liveOff')}</button>
            <button type="button" id="cerbQueueClearBtn" class="q-clear-btn">${t('queue.clearBtn')}</button>
        </div>`;
    const targetParent = document.getElementById('app') || document.body;
    targetParent.appendChild(panel); makeDraggable(panel, 'cerberusQueueHeader');

    document.getElementById('cerbQueueCloseBtn').addEventListener('click', () => panel.style.display = 'none');

    const masterBtn = document.getElementById('cerbLiveMasterBtn');
    if (window.CerberusState.liveMasterOn) { masterBtn.className = 'q-live-btn on'; masterBtn.innerHTML = t('sync.liveOn'); }
    masterBtn.addEventListener('click', (e) => {
        const { ConfigManager } = require('./config.js');
        const btn = e.currentTarget;
        if (btn.classList.contains('off')) {
            window.CerberusState.liveMasterOn = true; btn.className = 'q-live-btn on'; btn.innerHTML = t('sync.liveOn');

            document.querySelectorAll('.cerb-queue-fab').forEach(syncQueueFab);

            const triggerPromo = () => {
                if (ConfigManager.getSetting('liveQueue.enabled') !== true || !window.CerberusState.liveMasterOn || !ConfigManager.getSetting('liveQueue.promoEnabled')) return;
                const msg = ConfigManager.getSetting('liveQueue.promoMessage');
                if (!msg || msg.trim() === '') return;

                const now = Date.now();
                if (!window.CerberusState.lastPromoTime || (now - window.CerberusState.lastPromoTime > 5000)) {
                    window.CerberusState.lastPromoTime = now;
                    executeChatMacro(msg.split(/\\n|\n/));
                }
            };

            triggerPromo();

            if (window.CerberusState.promoBotInterval) clearInterval(window.CerberusState.promoBotInterval);
            window.CerberusState.promoBotInterval = setInterval(triggerPromo, 600000);
        }
        else {
            window.CerberusState.liveMasterOn = false; btn.className = 'q-live-btn off'; btn.innerHTML = t('sync.liveOff');

            document.querySelectorAll('.cerb-queue-fab').forEach(syncQueueFab);

            if (window.CerberusState.promoBotInterval) { clearInterval(window.CerberusState.promoBotInterval); window.CerberusState.promoBotInterval = null; }
        }
    });

    document.getElementById('cerbQueueAddBtn').addEventListener('click', () => { const input = document.getElementById('cerbQueueInput'); CerberusData.addQueue(input.value); input.value = ''; });
    document.getElementById('cerbQueueInput').addEventListener('keypress', (e) => { if (e.key === 'Enter') { CerberusData.addQueue(e.target.value); e.target.value = ''; } });
    document.getElementById('cerbQueueClearBtn').addEventListener('click', () => { if (CerberusData.liveQueue.length === 0 || confirm(t('sync.confirmClear'))) CerberusData.clearQueue(); });

    const obsBox = document.getElementById('cerbObsBox');
    const namesBox = document.getElementById('cerbNamesBox');
    const namesAutoBtn = document.getElementById('cerbNamesAutoBtn');
    const p1NameInput = document.getElementById('cerbP1NameInput');
    const p2NameInput = document.getElementById('cerbP2NameInput');
    const ftBox = document.getElementById('cerbFtBox');
    const scoreHero = document.getElementById('cerbScoreHero');
    const kingBar = document.getElementById('cerbKingBar');
    const kingInfo = document.getElementById('cerbKingInfo');
    const kingIncBtn = document.getElementById('cerbKingIncBtn');
    const kingResetBtn = document.getElementById('cerbKingResetBtn');
    const tabScoreBtn = document.getElementById('cerbQTabScoreBtn');
    const miniRibbon = document.getElementById('cerbQMiniRibbon');
    const miniKing = document.getElementById('cerbQMiniKing');
    const miniScore = document.getElementById('cerbQMiniScore');
    const heroP1Name = document.getElementById('cerbHeroP1Name');
    const heroP1Val = document.getElementById('cerbHeroP1Val');
    const heroP2Name = document.getElementById('cerbHeroP2Name');
    const heroP2Val = document.getElementById('cerbHeroP2Val');
    const heroVsBadge = document.getElementById('cerbHeroVsBadge');
    const heroStatus = document.getElementById('cerbHeroStatus');
    const ftProgress = document.getElementById('cerbFtProgress');
    const ftProgressFill = document.getElementById('cerbFtProgressFill');
    const ftDetectedInfo = document.getElementById('cerbFtDetectedInfo');
    const ftCustomInput = document.getElementById('cerbFtCustomInput');
    const obsHeaderBadge = document.getElementById('cerbObsHeaderBadge');
    const obsBreakdown = document.getElementById('cerbObsBreakdown');
    const obsP1Name = document.getElementById('cerbObsP1Name');
    const obsP2Name = document.getElementById('cerbObsP2Name');
    const obsP1Input = document.getElementById('cerbObsP1Input');
    const obsP2Input = document.getElementById('cerbObsP2Input');
    const obsResumeBtn = document.getElementById('cerbObsResumeBtn');
    const obsMissingWarn = document.getElementById('cerbObsMissingWarn');
    const obsOverlaySection = document.getElementById('cerbObsOverlaySection');
    const obsOverlayStatus = document.getElementById('cerbObsOverlayStatus');
    const obsUrlInput = document.getElementById('cerbObsUrlInput');
    const obsCopyBtn = document.getElementById('cerbObsCopyBtn');
    const obsPreviewBtn = document.getElementById('cerbObsPreviewBtn');
    const obsLabelInput = document.getElementById('cerbObsLabelInput');
    const obsLabelClearBtn = document.getElementById('cerbObsLabelClearBtn');
    let lastRenderedPlayersKey = '';

    const switchQTab = (tabName) => {
        window.CerberusState.queueActiveTab = tabName;
        panel.querySelectorAll('.q-tab[data-qtab]').forEach(btn => {
            const isSel = btn.dataset.qtab === tabName;
            btn.classList.toggle('active', isSel);
            btn.setAttribute('aria-selected', String(isSel));
        });
        const pQ = document.getElementById('cerbQPaneQueue');
        const pS = document.getElementById('cerbQPaneScore');
        if (pQ) pQ.style.display = tabName === 'queue' ? 'flex' : 'none';
        if (pS) pS.style.display = tabName === 'score' ? 'block' : 'none';
        if (tabName === 'score') ObsScore.syncNow();
        requestAnimationFrame(() => clampFloatingWindow(panel));
    };

    panel.querySelectorAll('.q-tab[data-qtab]').forEach(btn => {
        btn.addEventListener('click', () => switchQTab(btn.dataset.qtab));
    });

    const renderObsState = (st) => {
        if (!st || !document.getElementById('cerberusQueueWindow')) return;

        const scoreEnabled = st.streamScoreEnabled === true;
        const kingEnabled = st.winnerStaysEnabled === true;
        const overlayEnabled = ConfigManager.getSetting('liveQueue.obsOverlayEnabled') === true;
        if (tabScoreBtn) tabScoreBtn.style.display = (scoreEnabled || kingEnabled || overlayEnabled) ? 'flex' : 'none';
        if (!scoreEnabled && !kingEnabled && !overlayEnabled && window.CerberusState.queueActiveTab === 'score') switchQTab('queue');
        if (miniRibbon) miniRibbon.style.display = (scoreEnabled || kingEnabled) ? 'flex' : 'none';

        if (scoreHero) scoreHero.style.display = scoreEnabled ? 'block' : 'none';
        if (namesBox) namesBox.style.display = scoreEnabled ? 'block' : 'none';
        if (ftBox) ftBox.style.display = scoreEnabled ? 'block' : 'none';
        if (obsBox) obsBox.style.display = scoreEnabled ? 'block' : 'none';
        if (kingBar) kingBar.style.display = kingEnabled ? 'flex' : 'none';

        if (miniKing) {
            miniKing.style.display = kingEnabled ? 'inline-flex' : 'none';
            miniKing.innerHTML = st.kingName
                ? `${crownSvg}<span>${escapeHtml(st.kingName)} · ${st.kingStreak}W</span>`
                : `${crownSvg}<span>${t('queue.kingNone')}</span>`;
        }
        if (miniScore) {
            miniScore.style.display = scoreEnabled ? 'inline-block' : 'none';
            miniScore.textContent = `${st.totalP1} × ${st.totalP2}` + (st.effectiveFt > 0 ? ` (${st.vsDisplay})` : '');
        }

        if (kingInfo) {
            if (st.kingName) {
                kingInfo.innerHTML = `${crownSvg}<span>${escapeHtml(st.kingName)}</span><span class="q-king-streak">${st.kingStreak}W</span>`;
            } else {
                kingInfo.innerHTML = `${crownSvg}<span>${t('queue.kingNone')}</span>`;
            }
        }

        obsHeaderBadge.textContent = `${st.totalP1} × ${st.totalP2}`;
        if (heroP1Name) heroP1Name.textContent = st.p1Name || 'P1';
        if (heroP2Name) heroP2Name.textContent = st.p2Name || 'P2';
        if (heroP1Val) heroP1Val.textContent = String(st.totalP1);
        if (heroP2Val) heroP2Val.textContent = String(st.totalP2);
        if (heroVsBadge) heroVsBadge.textContent = st.vsDisplay || 'VS';

        if (ftProgress && ftProgressFill) {
            if (st.effectiveFt > 0) {
                const pct = Math.min(100, Math.round((Math.max(st.totalP1, st.totalP2) / st.effectiveFt) * 100));
                ftProgress.style.display = 'block';
                ftProgressFill.style.width = `${pct}%`;
            } else {
                ftProgress.style.display = 'none';
            }
        }

        if (heroStatus) {
            if (st.winnerSide) {
                const wName = st.winnerSide === 'p1' ? (st.p1Name || 'P1') : (st.p2Name || 'P2');
                heroStatus.className = 'q-status-pill win';
                heroStatus.textContent = t('queue.setWinnerFmt').replace('{name}', wName);
                heroStatus.style.display = 'inline-block';
            } else if (st.matchPointSide) {
                const mpTarget = st.matchPointSide === 'both' ? `${st.p1Name} & ${st.p2Name}` : (st.matchPointSide === 'p1' ? st.p1Name : st.p2Name);
                heroStatus.className = 'q-status-pill mp';
                heroStatus.textContent = `${t('queue.matchPoint')} · ${mpTarget}`;
                heroStatus.style.display = 'inline-block';
            } else if (st.effectiveFt > 0) {
                const left = Math.max(1, st.effectiveFt - Math.max(st.totalP1, st.totalP2));
                heroStatus.className = 'q-status-pill';
                heroStatus.textContent = t('queue.winsLeftFmt').replace('{n}', String(left));
                heroStatus.style.display = 'inline-block';
            } else {
                heroStatus.style.display = 'none';
            }
        }

        if (ftDetectedInfo) {
            ftDetectedInfo.textContent = st.detectedFt > 0 ? `vs.txt: FT${st.detectedFt}` : (st.rawVsText || 'VS');
        }
        panel.querySelectorAll('.q-ft-btn[data-ft]').forEach(btn => {
            const val = btn.dataset.ft;
            const isActive = (val === 'auto' && st.manualFt === null) || (val !== 'auto' && st.manualFt === parseInt(val, 10));
            btn.classList.toggle('active', isActive);
        });
        if (ftCustomInput && document.activeElement !== ftCustomInput) {
            ftCustomInput.value = st.manualFt !== null ? String(st.manualFt) : '';
        }

        if (p1NameInput) {
            p1NameInput.placeholder = t('queue.namesPh').replace('{name}', st.rawP1Name || 'P1');
            if (document.activeElement !== p1NameInput) p1NameInput.value = st.manualP1Name || '';
            p1NameInput.classList.toggle('is-custom', Boolean(st.manualP1Name));
        }
        if (p2NameInput) {
            p2NameInput.placeholder = t('queue.namesPh').replace('{name}', st.rawP2Name || 'P2');
            if (document.activeElement !== p2NameInput) p2NameInput.value = st.manualP2Name || '';
            p2NameInput.classList.toggle('is-custom', Boolean(st.manualP2Name));
        }
        if (namesAutoBtn) {
            namesAutoBtn.classList.toggle('active', !st.manualP1Name && !st.manualP2Name);
        }

        obsBreakdown.textContent = `${t('queue.obsRawLabel')} ${st.rawP1}×${st.rawP2} + ${t('queue.obsOffsetLabel')} ${st.offsetP1}×${st.offsetP2}`;
        obsP1Name.textContent = st.p1Name || 'P1';
        obsP1Name.title = st.p1Name || 'P1';
        obsP2Name.textContent = st.p2Name || 'P2';
        obsP2Name.title = st.p2Name || 'P2';
        if (document.activeElement !== obsP1Input) obsP1Input.value = String(st.offsetP1);
        if (document.activeElement !== obsP2Input) obsP2Input.value = String(st.offsetP2);

        const canResume = st.rawP1 === 0 && st.rawP2 === 0 && st.offsetP1 === 0 && st.offsetP2 === 0 && st.lastResumeCandidate && (st.lastResumeCandidate.p1 > 0 || st.lastResumeCandidate.p2 > 0);
        if (canResume) {
            obsResumeBtn.textContent = '▶ ' + t('queue.obsResumeBtn').replace('{p1}', st.lastResumeCandidate.p1).replace('{p2}', st.lastResumeCandidate.p2);
            obsResumeBtn.style.display = 'inline-block';
        } else {
            obsResumeBtn.style.display = 'none';
        }
        obsMissingWarn.style.display = st.dirExists ? 'none' : 'block';

        if (obsOverlaySection) {
            obsOverlaySection.style.display = overlayEnabled ? 'block' : 'none';
            const ov = overlayEnabled ? getObsOverlay() : null;
            const running = Boolean(ov && ov.isRunning());
            const url = running ? ov.getUrl() : '';
            if (obsOverlayStatus) {
                obsOverlayStatus.textContent = running ? 'Online' : t('queue.obsOffline');
                obsOverlayStatus.classList.toggle('online', running);
            }
            if (obsUrlInput && document.activeElement !== obsUrlInput) {
                obsUrlInput.value = url;
            }
            if (obsCopyBtn) obsCopyBtn.disabled = !running;
            if (obsPreviewBtn) obsPreviewBtn.disabled = !running;
            if (obsLabelInput && document.activeElement !== obsLabelInput) {
                const customLbl = ConfigManager.getSetting('liveQueue.obsOverlayCustomLabel') || '';
                obsLabelInput.value = customLbl;
                obsLabelInput.classList.toggle('is-custom', Boolean(customLbl));
            }
        }

        const playersKey = `${st.rawP1Name || ''}|${st.rawP2Name || ''}|${st.p1Name || ''}|${st.p2Name || ''}|${st.winnerStaysEnabled}`;
        if (lastRenderedPlayersKey && lastRenderedPlayersKey !== playersKey) {
            renderQueueList();
        }
        lastRenderedPlayersKey = playersKey;
    };

    let nameDebounceP1 = null;
    let nameDebounceP2 = null;
    if (p1NameInput) {
        p1NameInput.addEventListener('input', () => {
            if (nameDebounceP1) clearTimeout(nameDebounceP1);
            nameDebounceP1 = setTimeout(() => ObsScore.setManualName('p1', p1NameInput.value), 300);
        });
        p1NameInput.addEventListener('change', () => {
            if (nameDebounceP1) { clearTimeout(nameDebounceP1); nameDebounceP1 = null; }
            ObsScore.setManualName('p1', p1NameInput.value);
        });
    }
    if (p2NameInput) {
        p2NameInput.addEventListener('input', () => {
            if (nameDebounceP2) clearTimeout(nameDebounceP2);
            nameDebounceP2 = setTimeout(() => ObsScore.setManualName('p2', p2NameInput.value), 300);
        });
        p2NameInput.addEventListener('change', () => {
            if (nameDebounceP2) { clearTimeout(nameDebounceP2); nameDebounceP2 = null; }
            ObsScore.setManualName('p2', p2NameInput.value);
        });
    }
    if (namesAutoBtn) {
        namesAutoBtn.addEventListener('click', () => ObsScore.resetManualNames());
    }

    panel.querySelectorAll('.q-ft-btn[data-ft]').forEach(btn => {
        btn.addEventListener('click', () => {
            const val = btn.dataset.ft;
            ObsScore.setManualFt(val === 'auto' ? null : parseInt(val, 10));
        });
    });
    if (ftCustomInput) {
        ftCustomInput.addEventListener('change', () => ObsScore.setManualFt(ftCustomInput.value === '' ? null : ftCustomInput.value));
    }

    if (kingIncBtn) kingIncBtn.addEventListener('click', () => ObsScore.adjustStreak(1));
    if (kingResetBtn) kingResetBtn.addEventListener('click', () => ObsScore.resetStreak());

    document.getElementById('cerbObsP1Dec')?.addEventListener('click', () => ObsScore.adjustOffset('p1', -1));
    document.getElementById('cerbObsP1Inc')?.addEventListener('click', () => ObsScore.adjustOffset('p1', 1));
    document.getElementById('cerbObsP2Dec')?.addEventListener('click', () => ObsScore.adjustOffset('p2', -1));
    document.getElementById('cerbObsP2Inc')?.addEventListener('click', () => ObsScore.adjustOffset('p2', 1));
    obsP1Input?.addEventListener('change', () => ObsScore.setOffsets(obsP1Input.value, obsP2Input.value));
    obsP2Input?.addEventListener('change', () => ObsScore.setOffsets(obsP1Input.value, obsP2Input.value));
    document.getElementById('cerbObsSwapBtn')?.addEventListener('click', () => ObsScore.swapOffsets());
    document.getElementById('cerbObsResetBtn')?.addEventListener('click', () => ObsScore.resetOffsets());
    obsResumeBtn?.addEventListener('click', () => ObsScore.resumeLastScore());

    if (obsUrlInput) {
        obsUrlInput.addEventListener('click', () => { if (obsUrlInput.value) obsUrlInput.select(); });
    }
    if (obsCopyBtn) {
        obsCopyBtn.addEventListener('click', () => {
            const url = getObsOverlay()?.getUrl() || '';
            if (!url) return;
            try {
                if (navigator.clipboard?.writeText) navigator.clipboard.writeText(url);
                else { obsUrlInput?.select(); document.execCommand('copy'); }
            } catch (_) {}
            const prev = t('queue.obsCopyUrl');
            obsCopyBtn.textContent = t('queue.obsCopied');
            setTimeout(() => { obsCopyBtn.textContent = prev; }, 1400);
        });
    }
    if (obsPreviewBtn) {
        obsPreviewBtn.addEventListener('click', () => {
            const url = getObsOverlay()?.getUrl() || '';
            if (!url) return;
            const previewUrl = `${url}?preview=1`;
            try {
                const { shell } = require('electron');
                if (shell && typeof shell.openExternal === 'function') {
                    shell.openExternal(previewUrl);
                    return;
                }
            } catch (_) {}
            window.open(previewUrl, '_blank');
        });
    }
    let obsLabelDebounce = null;
    if (obsLabelInput) {
        obsLabelInput.addEventListener('input', () => {
            if (obsLabelDebounce) clearTimeout(obsLabelDebounce);
            obsLabelDebounce = setTimeout(() => {
                ConfigManager.updateSetting('liveQueue.obsOverlayCustomLabel', obsLabelInput.value.trim());
            }, 250);
        });
        obsLabelInput.addEventListener('change', () => {
            if (obsLabelDebounce) { clearTimeout(obsLabelDebounce); obsLabelDebounce = null; }
            ConfigManager.updateSetting('liveQueue.obsOverlayCustomLabel', obsLabelInput.value.trim());
        });
    }
    if (obsLabelClearBtn) {
        obsLabelClearBtn.addEventListener('click', () => {
            if (obsLabelInput) obsLabelInput.value = '';
            ConfigManager.updateSetting('liveQueue.obsOverlayCustomLabel', '');
        });
    }

    window._cerbObsUnsub = ObsScore.subscribe(renderObsState);
    const needsScore = ConfigManager.getSetting('liveQueue.streamScoreEnabled') === true ||
        ConfigManager.getSetting('liveQueue.winnerStaysEnabled') === true ||
        ConfigManager.getSetting('liveQueue.exportQueueTxt') === true ||
        ConfigManager.getSetting('liveQueue.obsOverlayEnabled') === true;
    if (needsScore && !ObsScore.isRunning()) ObsScore.start();
    const ov = getObsOverlay();
    if (ov && !ov.isRunning()) {
        ov.start();
        setTimeout(() => renderObsState(ObsScore.getState()), 200);
    }
    renderObsState(ObsScore.getState());
    renderQueueList();
}

function renderQueueList() {
    const { CerberusData, PLAYER_TAG_DEFS } = require('./state.js');
    const { ConfigManager } = require('./config.js');
    if (ConfigManager.getSetting('liveQueue.enabled') !== true) return;
    const listEl = document.getElementById('cerbQueueList'); const countEl = document.getElementById('cerbQueueCount');
    if (!listEl || !countEl) return;
    listEl.innerHTML = ''; const limit = ConfigManager.getSetting('liveQueue.limit') || 20; countEl.innerText = `(${CerberusData.liveQueue.length}/${limit})`;
    if (CerberusData.liveQueue.length === 0) { listEl.innerHTML = `<div class="q-empty">${t('queue.empty')}</div>`; return; }

    const winnerStays = ConfigManager.getSetting('liveQueue.winnerStaysEnabled') === true;
    const st = winnerStays ? require('./stream_score.js').getState() : null;
    const activeNames = new Set([
        st && st.p1Name ? st.p1Name.trim().toLowerCase() : '',
        st && st.p2Name ? st.p2Name.trim().toLowerCase() : '',
        st && st.rawP1Name ? st.rawP1Name.trim().toLowerCase() : '',
        st && st.rawP2Name ? st.rawP2Name.trim().toLowerCase() : ''
    ].filter(n => n && n !== 'p1' && n !== 'p2'));

    CerberusData.liveQueue.forEach((player, index) => {
        const nameL = (player.name || '').trim().toLowerCase();
        const isPlayingNow = winnerStays && !player.played && Boolean(nameL) && activeNames.has(nameL);
        const item = document.createElement('div'); item.className = 'q-item';
        if (player.played) item.classList.add('played');
        else if (isPlayingNow) item.classList.add('playing');
        const nameSpan = document.createElement('span'); nameSpan.className = 'q-name'; if (player.played) nameSpan.classList.add('played');
        nameSpan.innerText = `${index + 1}. ${player.name}`;
        if (isPlayingNow) {
            const badge = document.createElement('span');
            badge.className = 'q-playing-tag';
            badge.innerHTML = `<span class="q-playing-dot" aria-hidden="true"></span>${escapeHtml(t('queue.playingBadge'))}`;
            nameSpan.appendChild(badge);
        }
        const controls = document.createElement('div'); controls.className = 'q-controls';
        const markBtn = document.createElement('button'); markBtn.title = t('queue.mark'); markBtn.innerHTML = '✓'; markBtn.addEventListener('click', () => CerberusData.togglePlayedQueue(index));
        const upBtn = document.createElement('button'); upBtn.title = t('queue.up'); upBtn.innerHTML = '▲'; upBtn.addEventListener('click', () => CerberusData.moveQueue(index, -1));
        const downBtn = document.createElement('button'); downBtn.title = t('queue.down'); downBtn.innerHTML = '▼'; downBtn.addEventListener('click', () => CerberusData.moveQueue(index, 1));
        const rmBtn = document.createElement('button'); rmBtn.className = 'danger'; rmBtn.title = t('queue.remove'); rmBtn.innerHTML = '✕'; rmBtn.addEventListener('click', () => CerberusData.removeQueue(index));
        controls.appendChild(markBtn); controls.appendChild(upBtn); controls.appendChild(downBtn); controls.appendChild(rmBtn); item.appendChild(nameSpan); item.appendChild(controls); listEl.appendChild(item);
    });
}

function createSimulatorPanel() {
    const { simulateSet, getRecommendation, getRankAverageElo, getRankFromElo } = require('./elo.js');
    const { ConfigManager } = require('./config.js');
    const simDefaultFt = parseInt(ConfigManager?.getSetting?.('rankings.defaultFt'), 10) || 5;

    if (document.getElementById('cerberusSimulatorWindow')) return;

    const panel = document.createElement('div');
    panel.id = 'cerberusSimulatorWindow';
    panel.style.display = 'none';

    panel.innerHTML = `
        <div class="sim-header" id="cerberusSimulatorHeader">
            <span class="sim-title">${t('elo.simTitle')}</span>
            <button type="button" class="sim-close" id="cerbSimulatorCloseBtn">×</button>
        </div>
        <div class="sim-body">
            <div class="sim-controls-grid">
                <div class="sim-player-box">
                    <div class="sim-box-title">${t('elo.simPlayer1')}</div>
                    <div class="sim-input-row">
                        <select id="cerbSimRank1" class="sim-select">
                            <option value="S">Rank S (~2050)</option>
                            <option value="A">Rank A (~1660)</option>
                            <option value="B">Rank B (~1450)</option>
                            <option value="C" selected>Rank C (~1150)</option>
                            <option value="D">Rank D (~850)</option>
                            <option value="E">Rank E (~550)</option>
                        </select>
                        <input type="number" id="cerbSimElo1" class="sim-input" placeholder="Elo" value="1150" min="100" max="3000" />
                    </div>
                    <button type="button" id="cerbSimUseMyEloBtn" class="sim-btn-secondary">${t('elo.simUseMyElo')}</button>
                    <div class="sim-elo-source" id="cerbSimSource1" role="status">${t('elo.simExample')}</div>
                </div>

                <div class="sim-vs-box">
                    <div class="sim-vs-badge">VS</div>
                    <div class="sim-ft-select-wrap">
                        <label>${t('elo.simFtLabel')}</label>
                        <select id="cerbSimFtSelect" class="sim-select-compact">
                            <option value="2" ${simDefaultFt === 2 ? 'selected' : ''}>FT2</option>
                            <option value="3" ${simDefaultFt === 3 ? 'selected' : ''}>FT3</option>
                            <option value="5" ${simDefaultFt === 5 ? 'selected' : ''}>FT5</option>
                            <option value="10" ${simDefaultFt === 10 ? 'selected' : ''}>FT10</option>
                            <option value="20" ${simDefaultFt === 20 ? 'selected' : ''}>FT20</option>
                        </select>
                    </div>
                </div>

                <div class="sim-player-box">
                    <div class="sim-box-title">${t('elo.simPlayer2')}</div>
                    <div class="sim-input-row">
                        <select id="cerbSimRank2" class="sim-select">
                            <option value="S">Rank S (~2050)</option>
                            <option value="A">Rank A (~1660)</option>
                            <option value="B" selected>Rank B (~1450)</option>
                            <option value="C">Rank C (~1150)</option>
                            <option value="D">Rank D (~850)</option>
                            <option value="E">Rank E (~550)</option>
                        </select>
                        <input type="number" id="cerbSimElo2" class="sim-input" placeholder="Elo" value="1450" min="100" max="3000" />
                    </div>
                    <div class="sim-elo-source" id="cerbSimSource2" role="status">${t('elo.simExample')}</div>
                </div>
            </div>

            <div class="sim-summary-card balanced" id="cerbSimSummaryCard"></div>
            <p class="sim-note">${t('elo.simNote')}</p>

            <div class="sim-table-wrap">
                <table class="sim-table" id="cerbSimTable">
                    <thead>
                        <tr>
                            <th>${t('elo.simColScore')}</th>
                            <th>${t('elo.simColDelta')}</th>
                            <th>${t('elo.simColFinalElo')}</th>
                            <th>${t('elo.simColImpact')}</th>
                        </tr>
                    </thead>
                    <tbody id="cerbSimTableBody"></tbody>
                </table>
            </div>
        </div>
    `;

    const targetParent = document.getElementById('app') || document.body;
    targetParent.appendChild(panel);
    makeDraggable(panel, 'cerberusSimulatorHeader');

    document.getElementById('cerbSimulatorCloseBtn').addEventListener('click', () => {
        panel.style.display = 'none';
    });

    const rankSelect1 = document.getElementById('cerbSimRank1');
    const eloInput1 = document.getElementById('cerbSimElo1');
    const rankSelect2 = document.getElementById('cerbSimRank2');
    const eloInput2 = document.getElementById('cerbSimElo2');
    const ftSelect = document.getElementById('cerbSimFtSelect');
    const useMyEloBtn = document.getElementById('cerbSimUseMyEloBtn');
    const source1 = document.getElementById('cerbSimSource1');
    const source2 = document.getElementById('cerbSimSource2');

    rankSelect1.addEventListener('change', () => {
        eloInput1.value = getRankAverageElo(rankSelect1.value);
        source1.textContent = t('elo.simRankEstimate');
        recalc();
    });
    eloInput1.addEventListener('input', () => {
        source1.textContent = t('elo.simManual');
        const val = parseInt(eloInput1.value, 10);
        if (!isNaN(val)) {
            rankSelect1.value = getRankFromElo(val);
            recalc();
        }
    });

    rankSelect2.addEventListener('change', () => {
        eloInput2.value = getRankAverageElo(rankSelect2.value);
        source2.textContent = t('elo.simRankEstimate');
        recalc();
    });
    eloInput2.addEventListener('input', () => {
        source2.textContent = t('elo.simManual');
        const val = parseInt(eloInput2.value, 10);
        if (!isNaN(val)) {
            rankSelect2.value = getRankFromElo(val);
            recalc();
        }
    });

    ftSelect.addEventListener('change', () => recalc());

    useMyEloBtn.addEventListener('click', () => {
        const { getLocalUserInfo, getRankFromElo } = require('./elo.js');
        const { getActiveGameId } = require('./utils.js');
        const { RankCache } = require('./api.js');
        const activeGameId = getActiveGameId();
        const myInfo = getLocalUserInfo(window.CerberusFCADE, activeGameId, RankCache);
        if (myInfo && myInfo.source !== 'unavailable') {
            eloInput1.value = myInfo.elo;
            rankSelect1.value = getRankFromElo(myInfo.elo);
            source1.textContent = t(`elo.${myInfo.source}`, { elo: myInfo.elo, min: myInfo.minElo, max: myInfo.maxElo });
            recalc();
        } else {
            source1.textContent = t('elo.myEloMissing');
        }
    });

    function recalc() {
        const myElo = parseInt(eloInput1.value, 10) || 1150;
        const oppElo = parseInt(eloInput2.value, 10) || 1450;
        const ft = parseInt(ftSelect.value, 10) || 5;

        const rec = getRecommendation(myElo, oppElo, ft);
        const scenarios = simulateSet(myElo, oppElo, ft);
        const summaryCard = document.getElementById('cerbSimSummaryCard');
        const tbody = document.getElementById('cerbSimTableBody');

        if (summaryCard) {
            summaryCard.className = `sim-summary-card ${rec.type}`;
            let mainMsg = rec.text;
            if (rec.diffText) mainMsg = `<strong>${t('elo.formatEstimate', { ft })} · ${rec.diffText}</strong><br>${rec.text}`;
            summaryCard.innerHTML = mainMsg;
        }

        if (tbody) {
            tbody.innerHTML = '';
            scenarios.forEach(sc => {
                const tr = document.createElement('tr');
                const delta = sc.netDelta;
                let outcomeClass = 'sim-row neutral';

                if (delta > 0) {
                    if (delta >= 20) outcomeClass = 'sim-row gain-4';
                    else if (delta >= 12) outcomeClass = 'sim-row gain-3';
                    else if (delta >= 6) outcomeClass = 'sim-row gain-2';
                    else outcomeClass = 'sim-row gain-1';
                } else if (delta < 0) {
                    if (delta <= -20) outcomeClass = 'sim-row loss-4';
                    else if (delta <= -12) outcomeClass = 'sim-row loss-3';
                    else if (delta <= -6) outcomeClass = 'sim-row loss-2';
                    else outcomeClass = 'sim-row loss-1';
                }

                tr.className = outcomeClass;

                let impactLabel = '';
                if (sc.isWin) {
                    if (sc.oppWins === 0) impactLabel = t('elo.simWinClean');
                    else if (sc.oppWins <= Math.floor(ft / 2)) impactLabel = t('elo.simWinDecisive');
                    else impactLabel = t('elo.simWinSimple');
                } else {
                    if (delta > 0) impactLabel = t('elo.simLossProfit');
                    else if (sc.myWins === ft - 1) impactLabel = t('elo.simLossTight');
                    else if (sc.myWins === 0) impactLabel = t('elo.simLossSweep');
                    else impactLabel = t('elo.simLossHeavy');
                }

                const scoreDisplay = sc.score.replace('-', 'x');
                const deltaSign = delta > 0 ? `+${delta}` : `${delta}`;
                const finalElo = myElo + delta;

                tr.innerHTML = `
                    <td><strong>${scoreDisplay}</strong></td>
                    <td><strong>${deltaSign}</strong></td>
                    <td>${finalElo}</td>
                    <td>${impactLabel}</td>
                `;
                tbody.appendChild(tr);
            });
        }
    }

    recalc();
}

function hideProfilePopups(exceptId = null) {
    if (typeof document === 'undefined') return;
    if (exceptId !== 'cerbSelfProfileMenu') {
        if (window.CerberusState) clearTimeout(window.CerberusState.selfProfileHideTimeout);
        const profileMenu = document.getElementById('cerbSelfProfileMenu');
        if (profileMenu) {
            profileMenu.classList.remove('visible');
            profileMenu.style.display = 'none';
        }
    }
    if (exceptId !== 'cerbPlayerProfileCard') {
        if (window.CerberusState) clearTimeout(window.CerberusState.playerProfileHideTimeout);
        const playerCard = document.getElementById('cerbPlayerProfileCard');
        if (playerCard) {
            playerCard.classList.remove('visible');
            playerCard.style.display = 'none';
        }
    }
}

function createChatTriggerElement(userKey) {
    const el = document.createElement('span');
    const { getLocalUsername, t } = require('./utils.js');
    const locNick = (getLocalUsername(window.CerberusFCADE) || '').toLowerCase();
    const isSelf = Boolean(locNick && userKey.toLowerCase() === locNick);
    el.className = 'cerb-chat-trigger' + (isSelf ? ' cerb-self-profile-trigger' : '');
    el.title = isSelf ? (t ? (t('profile.title') || 'Meu Perfil & Estatísticas') : 'Meu Perfil & Estatísticas') : (t ? (t('profile.playerTitle', { name: userKey }) || `Perfil de ${userKey}`) : `Perfil de ${userKey}`);
    el.addEventListener('click', (e) => {
        e.stopPropagation();
        if (isSelf) {
            openSelfProfileMenu(userKey, el);
        } else {
            openPlayerProfileCard(userKey, el, 'chat');
        }
    });
    return el;
}

if (typeof document !== 'undefined') {
    document.addEventListener('click', (e) => {
        const target = e.target;
        const isNotifMask = Boolean(target && target.closest && target.closest('.notificationsMask'));
        const profileMenu = document.getElementById('cerbSelfProfileMenu');
        if (profileMenu && (profileMenu.classList.contains('visible') || profileMenu.style.display !== 'none')) {
            if (isNotifMask || (!profileMenu.contains(target) && !target.closest?.('.cerb-self-profile-trigger, .cerb-chat-trigger'))) {
                hideProfilePopups('cerbPlayerProfileCard');
            }
        }
        const playerCard = document.getElementById('cerbPlayerProfileCard');
        if (playerCard && (playerCard.classList.contains('visible') || playerCard.style.display !== 'none')) {
            if (isNotifMask || (!playerCard.contains(target) && !target.closest?.('.cerb-flag-trigger, .cerb-chat-trigger'))) {
                hideProfilePopups('cerbSelfProfileMenu');
            }
        }
    }, true);
}

function applyReputationStyleChat(author, msg, userKey, hideNegative) {
    const { CerberusData, PLAYER_TAG_DEFS } = require('./state.js');
    if (!userKey || isSystemUser(userKey)) {
        if (msg && msg.dataset.cerbRepState) {
            delete msg.dataset.cerbRepState;
            if (author) { author.style.color = ''; author.style.fontWeight = ''; author.style.textShadow = ''; author.style.textDecoration = ''; }
            if (msg) { msg.style.backgroundColor = ''; msg.style.borderLeft = ''; msg.style.boxShadow = ''; msg.style.paddingLeft = ''; msg.style.opacity = ''; }
        }
        return;
    }

    const isPos = CerberusData.isPositive(userKey);
    const isNeg = CerberusData.isNegative(userKey);
    const repState = isPos ? 'pos' : (isNeg ? 'neg' : 'neutral');
    if (msg && msg.dataset.cerbRepState === repState) return;

    if (author) { author.style.color = ''; author.style.fontWeight = ''; author.style.textShadow = ''; author.style.textDecoration = ''; }
    if (msg) { msg.style.backgroundColor = ''; msg.style.borderLeft = ''; msg.style.boxShadow = ''; msg.style.paddingLeft = ''; msg.style.opacity = ''; msg.dataset.cerbRepState = repState; }

    if (isPos) {
        if (author) { author.style.color = '#4ade80'; author.style.fontWeight = '600'; author.style.textShadow = 'none'; }
        if (msg) { msg.style.backgroundColor = 'rgba(74, 222, 128, 0.08)'; msg.style.boxShadow = 'inset 3px 0 0 #4ade80'; }
    }
    else if (isNeg) {
        if (author) { author.style.color = '#94a3b8'; author.style.textDecoration = 'line-through'; }
        if (msg) msg.style.opacity = '0.4';
    }
}

function applyReputationStyleList(playerName, userItem, userKey) {
    const { CerberusData, PLAYER_TAG_DEFS } = require('./state.js');
    if (!userKey || isSystemUser(userKey)) {
        if (userItem && userItem.dataset.cerbRepState) {
            delete userItem.dataset.cerbRepState;
            if (playerName) { playerName.style.color = ''; playerName.style.fontWeight = ''; playerName.style.textDecoration = ''; playerName.style.textShadow = ''; }
            if (userItem) { userItem.style.opacity = ''; userItem.style.backgroundColor = ''; userItem.style.borderLeft = ''; userItem.style.boxShadow = ''; }
        }
        return;
    }

    const isPos = CerberusData.isPositive(userKey);
    const isNeg = CerberusData.isNegative(userKey);
    const repState = isPos ? 'pos' : (isNeg ? 'neg' : 'neutral');
    if (userItem && userItem.dataset.cerbRepState === repState) return;

    if (playerName) { playerName.style.color = ''; playerName.style.fontWeight = ''; playerName.style.textDecoration = ''; playerName.style.textShadow = ''; }
    if (userItem) { userItem.style.opacity = ''; userItem.style.backgroundColor = ''; userItem.style.borderLeft = ''; userItem.style.boxShadow = ''; userItem.dataset.cerbRepState = repState; }

    if (isPos) {
        if (playerName) { playerName.style.color = '#4ade80'; playerName.style.fontWeight = '600'; playerName.style.textShadow = 'none'; }
        if (userItem) { userItem.style.backgroundColor = 'rgba(74, 222, 128, 0.08)'; userItem.style.boxShadow = 'inset 3px 0 0 #4ade80'; }
    } else if (isNeg) {
        if (playerName) { playerName.style.color = '#94a3b8'; playerName.style.textDecoration = 'line-through'; }
        if (userItem) userItem.style.opacity = '0.4';
    }
}

function applyReputationStyleMatch(playerName, userKey) {
    const { CerberusData, PLAYER_TAG_DEFS } = require('./state.js');
    const playerInfo = playerName ? playerName.closest('.playerInfo') : null;

    if (!userKey || isSystemUser(userKey)) {
        if (playerName && playerName.dataset.cerbRepState) {
            delete playerName.dataset.cerbRepState;
            if (playerName) { playerName.style.color = ''; playerName.style.fontWeight = ''; playerName.style.textShadow = ''; playerName.style.textDecoration = ''; }
            if (playerInfo) playerInfo.style.opacity = '';
        }
        return;
    }

    const isPos = CerberusData.isPositive(userKey);
    const isNeg = CerberusData.isNegative(userKey);
    const repState = isPos ? 'pos' : (isNeg ? 'neg' : 'neutral');
    if (playerName && playerName.dataset.cerbRepState === repState) return;

    if (playerName) { playerName.style.color = ''; playerName.style.fontWeight = ''; playerName.style.textShadow = ''; playerName.style.textDecoration = ''; playerName.dataset.cerbRepState = repState; }
    if (playerInfo) playerInfo.style.opacity = '';

    if (isPos) {
        if (playerName) { playerName.style.color = '#4ade80'; playerName.style.fontWeight = '600'; playerName.style.textShadow = 'none'; }
    } else if (isNeg) {
        if (playerName) { playerName.style.color = '#94a3b8'; playerName.style.textDecoration = 'line-through'; }
        if (playerInfo) playerInfo.style.opacity = '0.4';
    }
}

function applyDevBadge(element, username) {
    if (!element || !username) return;
    if (username.toLowerCase() === 'cerberus') {
        element.classList.add('dev');
        element.dataset.cerbDevAdded = "true";
    } else if (element.dataset.cerbDevAdded === "true") {
        element.classList.remove('dev');
        element.removeAttribute('data-cerb-dev-added');
    }
}

let _uiDeps = null;
function _getUiDeps() {
    if (_uiDeps) return _uiDeps;
    return (_uiDeps = {
        CerberusData: require('./state.js').CerberusData,
        ConfigManager: require('./config.js').ConfigManager,
        isSystemUser: require('./utils.js').isSystemUser
    });
}

function getOrCreateSelfProfileMenu() {
    let menu = document.getElementById('cerbSelfProfileMenu');
    if (!menu) {
        menu = document.createElement('div');
        menu.id = 'cerbSelfProfileMenu';
        menu.className = 'cerb-profile-card';
        menu.style.display = 'none';
        const targetParent = document.getElementById('app') || document.body;
        targetParent.appendChild(menu);

        menu.addEventListener('mouseenter', () => {
            clearTimeout(window.CerberusState.selfProfileHideTimeout);
        });
        menu.addEventListener('mouseleave', () => {
            window.CerberusState.selfProfileHideTimeout = setTimeout(() => {
                const activeEl = document.activeElement;
                if (activeEl && menu.contains(activeEl)) return;
                try {
                    if (require('./api.js').RankCache?.isSyncing) return;
                } catch (_) { }
                menu.classList.remove('visible');
                menu.style.display = 'none';
            }, 350);
        });
    }
    return menu;
}

function positionSelfProfileMenu(menu, anchorEl) {
    if (!menu || !anchorEl) return;
    try {
        let rect = anchorEl.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) {
            const parent = anchorEl.closest('.userItem, .playerInfo') || anchorEl.parentElement;
            if (parent) rect = parent.getBoundingClientRect();
        }
        if (rect.width === 0 && rect.height === 0 && rect.top === 0 && rect.left === 0) return;

        // Force layout computation with visibility:hidden to get exact rendered height
        menu.style.visibility = 'hidden';
        menu.style.display = 'flex';

        const measuredWidth = menu.offsetWidth || Math.ceil(menu.getBoundingClientRect().width);
        const menuWidth = Math.max(measuredWidth || 0, 280);

        const measuredHeight = menu.offsetHeight || Math.ceil(menu.getBoundingClientRect().height);
        const menuHeight = Math.max(measuredHeight || 0, 200);

        let leftPos = rect.left;
        if (leftPos + menuWidth > window.innerWidth - 12) leftPos = window.innerWidth - menuWidth - 12;
        if (leftPos < 12) leftPos = 12;

        // Try placing above anchor first (essential when nickname is at or near the bottom of the list)
        let topPos = rect.top - menuHeight - 8;

        // If it overflows top of screen, place below anchor
        if (topPos < 12) {
            topPos = rect.bottom + 8;
        }

        // If it overflows bottom of screen, clamp strictly inside viewport
        if (topPos + menuHeight > window.innerHeight - 12) {
            topPos = Math.max(12, window.innerHeight - menuHeight - 12);
        }

        // Final guard against negative top
        if (topPos < 12) {
            topPos = 12;
        }

        menu.style.left = Math.round(leftPos) + 'px';
        menu.style.top = Math.round(topPos) + 'px';
        menu.style.visibility = 'visible';
    } catch (e) { }
}


function getOrCreatePlayerProfileCard() {
    let card = document.getElementById('cerbPlayerProfileCard');
    if (!card) {
        card = document.createElement('div');
        card.id = 'cerbPlayerProfileCard';
        card.className = 'cerb-profile-card';
        card.style.display = 'none';
        const targetParent = document.getElementById('app') || document.body;
        targetParent.appendChild(card);

        card.addEventListener('mouseenter', () => {
            clearTimeout(window.CerberusState.playerProfileHideTimeout);
        });
        card.addEventListener('mouseleave', () => {
            window.CerberusState.playerProfileHideTimeout = setTimeout(() => {
                const activeEl = document.activeElement;
                if (activeEl && card.contains(activeEl)) return;
                card.classList.remove('visible');
                card.style.display = 'none';
            }, 400);
        });
    }
    return card;
}

function positionPlayerProfileCard(card, anchorEl, type) {
    if (!card || !anchorEl) return;
    try {
        let rect = anchorEl.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) {
            const parent = anchorEl.closest('.userItem, .playerInfo, .messageWrapper') || anchorEl.parentElement;
            if (parent) rect = parent.getBoundingClientRect();
        }
        if (rect.width === 0 && rect.height === 0 && rect.top === 0 && rect.left === 0) return;

        card.style.visibility = 'hidden';
        card.style.display = 'flex';

        const measuredWidth = card.offsetWidth || Math.ceil(card.getBoundingClientRect().width);
        const cardWidth = Math.max(measuredWidth || 0, 320);

        const measuredHeight = card.offsetHeight || Math.ceil(card.getBoundingClientRect().height);
        const cardHeight = Math.max(measuredHeight || 0, 260);

        let leftPos = rect.left;
        if (type === 'sidebar' || type === 'list' || rect.left > window.innerWidth * 0.55) {
            leftPos = rect.left - cardWidth - 10;
        } else {
            leftPos = rect.right + 10;
        }

        if (leftPos + cardWidth > window.innerWidth - 12) leftPos = window.innerWidth - cardWidth - 12;
        if (leftPos < 12) leftPos = 12;

        let topPos = rect.top + (rect.height / 2) - (cardHeight / 2);

        if (topPos + cardHeight > window.innerHeight - 12) {
            topPos = Math.max(12, window.innerHeight - cardHeight - 12);
        }
        if (topPos < 12) {
            topPos = 12;
        }

        card.style.left = Math.round(leftPos) + 'px';
        card.style.top = Math.round(topPos) + 'px';
        card.style.visibility = 'visible';
    } catch (e) { }
}

function getNetIconSvg(netType) {
    if (netType === 'wifi') {
        return `<svg class="cerb-net-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.55a11 11 0 0 1 14.08 0"></path><path d="M1.42 9a16 16 0 0 1 21.16 0"></path><path d="M8.53 16.11a6 6 0 0 1 6.95 0"></path><line x1="12" y1="20" x2="12.01" y2="20"></line></svg>`;
    }
    if (netType === 'vpn') {
        return `<svg class="cerb-net-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>`;
    }
    return `<svg class="cerb-net-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 2h6v3H9z"></path><rect x="5" y="5" width="14" height="11" rx="2"></rect><path d="M9 9h6"></path><path d="M12 16v6"></path></svg>`;
}

function openPlayerProfileCard(userKey, anchorEl, type) {
    if (!userKey) return;
    const { getActiveGameId, getActiveChannelWrapper, getLocalUsername, t, normalizeUsername } = require('./utils.js');
    const { RankCache, fetchPlayerH2H, fetchUserProfile, getCachedUserCreatedMs, getCachedH2H, getInFlightH2H, getInFlightUserProfile, isRateLimited } = require('./api.js');
    const { CerberusData, PLAYER_TAG_DEFS } = require('./state.js');
    const { getPlayerEloInfo, parseRankLetter } = require('./elo.js');
    const { ConfigManager } = require('./config.js');

    const card = getOrCreatePlayerProfileCard();
    if (!card) return;
    hideProfilePopups('cerbPlayerProfileCard');

    const normUser = normalizeUsername(userKey);
    const renderSeq = (card._cerbRenderSeq = (card._cerbRenderSeq || 0) + 1);
    card.dataset.currentUser = normUser;

    const fcade = window.CerberusFCADE;
    const usersMap = fcade?.globalUsers;
    let resolvedUser = usersMap?.[normUser.toLowerCase()] || usersMap?.[userKey] || usersMap?.[normUser] || null;
    if (!resolvedUser && usersMap && typeof usersMap === 'object') {
        const lowerTarget = normUser.toLowerCase();
        for (const k in usersMap) {
            if (k.toLowerCase() === lowerTarget) {
                resolvedUser = usersMap[k];
                break;
            }
        }
    }
    const userObj = resolvedUser || { id: normUser, name: normUser };

    let localNick = getLocalUsername(fcade) || '';
    if (!localNick) {
        localNick = fcade?.global?.localUser?.name ||
            fcade?._data?.global?.localUser?.name ||
            fcade?.$data?.global?.localUser?.name ||
            fcade?.localUser?.name ||
            fcade?.user?.name || '';
    }
    if (!localNick && typeof document !== 'undefined') {
        const pLink = document.querySelector('.channelInfo a[href*="/id/"]');
        if (pLink) {
            const m = (pLink.href || pLink.getAttribute('href') || '').match(/\/id\/([^?#]+)/);
            if (m && m[1]) localNick = decodeURIComponent(m[1]).replace(/\/+$/, '').trim();
        }
    }
    const cw = getActiveChannelWrapper();
    const activeGameId = getActiveGameId(fcade, cw);

    const avatarUrl = userObj.gravatar
        ? `https://www.gravatar.com/avatar/${encodeURIComponent(userObj.gravatar)}?s=96&d=retro&r=g`
        : `https://www.gravatar.com/avatar/${encodeURIComponent(normUser)}?s=96&d=retro&f=y`;

    let countryCode = '';
    let countryName = '';

    if (typeof userObj?.country === 'string') {
        countryCode = userObj.country;
    } else if (userObj?.country && typeof userObj.country === 'object') {
        countryCode = userObj.country.iso_code || userObj.country.code || userObj.country.id || '';
        countryName = userObj.country.full_name || userObj.country.name || '';
    }

    if (!countryCode && anchorEl) {
        const parentItem = anchorEl.closest ? anchorEl.closest('.userItem, .playerInfo, .messageWrapper') : null;
        if (parentItem) {
            const flagImg = parentItem.querySelector('.flagWrapper img, img[src*="flags/"]');
            if (flagImg) {
                const m = (flagImg.src || flagImg.getAttribute('src') || '').match(/flags\/([a-zA-Z0-9_-]+)\.png/);
                if (m && m[1]) countryCode = m[1];
                if (!countryName && flagImg.title) countryName = flagImg.title;
            }
        }
    }

    countryCode = String(countryCode || '').toLowerCase().trim();
    const safeCountryCode = /^[a-z0-9_-]+$/.test(countryCode) ? countryCode : '';
    if (!countryName && safeCountryCode) countryName = safeCountryCode.toUpperCase();
    const flagHtml = safeCountryCode ? `<img src="static/flags/${safeCountryCode}.png" class="cerb-card-flag" alt="${escapeHtml(safeCountryCode)}" onerror="this.style.display='none'">` : '';

    const activeChanId = fcade?.activeChannelId;
    const isPlaying = Boolean(userObj.playing && userObj.playing.quarkId);
    const isAwayInChan = Boolean(Array.isArray(userObj?.channelsAway) && activeChanId && userObj.channelsAway.includes(activeChanId));
    const isAway = Boolean(userObj.away) || (!isPlaying && isAwayInChan);
    const canChallenge = Boolean(resolvedUser && Array.isArray(userObj.channelsAway) && !userObj.isLocal && !isAway && !isPlaying);
    let statusClass = 'online';
    let statusText = t('profile.statusOnline') || 'Online / Disponível';
    let oppName = '';

    if (isPlaying) {
        statusClass = 'playing';
        const rawOpp = userObj.playing.opponent;
        oppName = typeof rawOpp === 'object' ? (rawOpp?.name || rawOpp?.id || '') : String(rawOpp || '');
        statusText = oppName ? (t('profile.statusPlayingVs', { opponent: oppName }) || `Jogando vs ${oppName}`) : (t('profile.statusPlaying') || 'Em Partida');
    } else if (isAway) {
        statusClass = 'away';
        statusText = t('profile.statusAway') || 'Ausente';
    }

    const LETTER_TO_RANK_NUM = { E: 1, D: 2, C: 3, B: 4, A: 5, S: 6 };
    let rankLetter = null;
    let rankSrc = '';
    if (activeGameId && userObj.channelRank && typeof userObj.channelRank === 'object' && activeGameId in userObj.channelRank) {
        const rawRank = userObj.channelRank[activeGameId];
        rankLetter = parseRankLetter(rawRank);
        if (typeof rawRank === 'number' && !isNaN(rawRank) && rawRank >= 0 && rawRank <= 6) {
            rankSrc = `static/ranks/rank${rawRank}.png`;
        }
    }
    if ((!rankLetter || !rankSrc) && anchorEl) {
        const parentItem = anchorEl.closest ? anchorEl.closest('.userItem, .playerInfo, .messageWrapper, .challengeContent') : null;
        const rImg = parentItem ? parentItem.querySelector('.rankWrapper img, img.rank, .rank img, img[src*="static/ranks/"]') : null;
        if (rImg) {
            const srcAttr = rImg.getAttribute('src') || rImg.src || '';
            if (!rankSrc && srcAttr) rankSrc = srcAttr;
            if (!rankLetter && srcAttr) rankLetter = parseRankLetter(srcAttr);
        }
    }
    if ((!rankLetter || !rankSrc) && cw) {
        const userItems = cw.querySelectorAll('.userItem');
        for (const uItem of userItems) {
            const pName = uItem.querySelector('.playerName')?.textContent?.trim();
            if (pName && pName.toLowerCase() === normUser.toLowerCase()) {
                const rImg = uItem.querySelector('.rankWrapper img, img.rank, .rank img, img[src*="static/ranks/"]');
                if (rImg) {
                    const srcAttr = rImg.getAttribute('src') || rImg.src || '';
                    if (!rankSrc && srcAttr) rankSrc = srcAttr;
                    if (!rankLetter && srcAttr) rankLetter = parseRankLetter(srcAttr);
                }
                break;
            }
        }
    }
    if (!rankLetter && activeGameId && RankCache?.getPlayerRankLetter) {
        rankLetter = RankCache.getPlayerRankLetter(activeGameId, normUser);
    }
    if (!rankSrc && rankLetter && LETTER_TO_RANK_NUM[rankLetter]) {
        rankSrc = `static/ranks/rank${LETTER_TO_RANK_NUM[rankLetter]}.png`;
    }
    const eloInfo = (rankLetter && activeGameId) ? getPlayerEloInfo(normUser, rankLetter, activeGameId, RankCache) : null;
    const eloDisplay = eloInfo?.elo ? `${eloInfo.elo} Elo${eloInfo.source === 'estimated' || eloInfo.source === 'partial' ? ' ~' : ''}` : '';
    const timePlayedSec = (activeGameId && RankCache?.getPlayerTimePlayed) ? RankCache.getPlayerTimePlayed(activeGameId, normUser) : null;
    let expBadgeHtml = '';
    if (typeof timePlayedSec === 'number') {
        const hours = timePlayedSec / 3600;
        if (hours < 50) {
            const hLabel = hours < 1 ? '<1' : String(Math.round(hours));
            const label = t('profile.expNovice') || 'Novato';
            const tip = t('profile.expNoviceTip', { hours: hLabel }) || `Menos de 50h jogadas (~${hLabel}h)`;
            expBadgeHtml = `<span class="cerb-exp-badge novice" title="${escapeHtml(tip)}">${escapeHtml(label)}</span>`;
        } else if (hours < 300) {
            const hLabel = String(Math.round(hours));
            const label = t('profile.expCasual') || 'Casual';
            const tip = t('profile.expCasualTip', { hours: hLabel }) || `De 50h a 300h jogadas (~${hLabel}h)`;
            expBadgeHtml = `<span class="cerb-exp-badge casual" title="${escapeHtml(tip)}">${escapeHtml(label)}</span>`;
        } else {
            const label = t('profile.expVeteran') || 'Veterano';
            const tip = t('profile.expVeteranTip') || 'Mais de 300h jogadas neste jogo';
            expBadgeHtml = `<span class="cerb-exp-badge veteran" title="${escapeHtml(tip)}">${escapeHtml(label)}</span>`;
        }
    }
    const statSubHtml = (eloDisplay && expBadgeHtml)
        ? `${escapeHtml(eloDisplay)} <span style="color:#64748b;">·</span> ${expBadgeHtml}`
        : (eloDisplay ? escapeHtml(eloDisplay) : (expBadgeHtml || '-'));
    const roomPos = (activeGameId && RankCache?.getRank) ? RankCache.getRank(activeGameId, normUser) : null;
    const posDisplay = roomPos ? getRankBadgeText(roomPos) : '-';
    const cardRankImgHtml = rankSrc
        ? `<img src="${escapeHtml(rankSrc)}" class="cerb-card-rank-native" alt="${escapeHtml(rankLetter || 'Unranked')}" title="${rankLetter ? `Rank ${escapeHtml(rankLetter)}` : 'Unranked'}" onerror="this.style.display='none'">`
        : '';

    const pingVal = typeof userObj.ping === 'number' ? userObj.ping : null;

    // Resolve Ping and Connection Type
    let pingTitle = '';
    let pingSrc = '';

    if (anchorEl) {
        const parentItem = anchorEl.closest ? anchorEl.closest('.userItem, .playerInfo, .messageWrapper, .challengeContent') : null;
        if (parentItem) {
            const pImg = parentItem.querySelector('.pingWrapper img, img.ping, .ping img');
            if (pImg) {
                pingTitle = pImg.title || pImg.getAttribute('title') || parentItem.querySelector('.pingWrapper')?.title || '';
                pingSrc = (pImg.src || pImg.getAttribute('src') || '').toLowerCase();
            }
        }
    }

    if (!pingTitle && cw) {
        const userItems = cw.querySelectorAll('.userItem');
        for (const uItem of userItems) {
            const pName = uItem.querySelector('.playerName')?.textContent?.trim();
            if (pName && pName.toLowerCase() === normUser.toLowerCase()) {
                const pImg = uItem.querySelector('.pingWrapper img, img.ping, .ping img');
                if (pImg) {
                    pingTitle = pImg.title || pImg.getAttribute('title') || uItem.querySelector('.pingWrapper')?.title || '';
                    pingSrc = (pImg.src || pImg.getAttribute('src') || '').toLowerCase();
                    break;
                }
            }
        }
    }

    if (!pingTitle && cw?._cerbActiveUsersMap) {
        const uFound = cw._cerbActiveUsersMap.get(normUser) || cw._cerbActiveUsersMap.get(normUser.toLowerCase());
        if (uFound) {
            pingTitle = uFound.pingTitle || '';
            pingSrc = (uFound.pingSrc || '').toLowerCase();
        }
    }
    if (!pingTitle && fcade?.global?.getPingTitle && resolvedUser) {
        try { pingTitle = fcade.global.getPingTitle(resolvedUser) || ''; } catch (_) { }
    }
    if (!pingSrc && fcade?.global?.getPingSrc && resolvedUser) {
        try { pingSrc = (fcade.global.getPingSrc(resolvedUser) || '').toLowerCase(); } catch (_) { }
    }

    const { extractPingRange } = require('./utils.js');
    const pingRange = extractPingRange(pingTitle);
    const minPingVal = pingRange
        ? pingRange.min
        : (pingVal !== null && pingVal > 0 ? Math.round(0.75 * pingVal) : pingVal);

    const netType = resolvePingNetType({ pingSrc, pingTitle, userObj });

    const netLabel = (typeof t === 'function' ? t(`settings.connectionTypes.${netType}`) : null) || (netType === 'cable' ? 'Cable' : (netType === 'wifi' ? 'Wi-Fi' : 'VPN'));
    const pingDisplay = pingRange
        ? pingRange.text
        : (pingVal !== null && pingVal > 0 ? `${minPingVal}~${pingVal}ms` : (minPingVal !== null ? `${minPingVal}ms` : '—'));

    const isPos = CerberusData.isPositive(normUser);
    const isNeg = CerberusData.isNegative(normUser);
    const userNote = CerberusData.getUserNote(normUser);
    const hasGuardTag = typeof CerberusData.getUserTags === 'function' && CerberusData.getUserTags(normUser).includes('guard');
    const hasRaTag = typeof CerberusData.getUserTags === 'function' && CerberusData.getUserTags(normUser).includes('runahead');

    const pingColor = minPingVal !== null ? getPingVisualInfo(minPingVal, netType) : '#94a3b8';
    const safeNormUser = escapeHtml(normUser);
    const safeCountryName = escapeHtml(countryName || '—');

    card.innerHTML = `
        <div class="cerb-card-header">
            <div class="cerb-card-ava-wrap${hasGuardTag ? ' cerb-guard-avatar' : ''}">
                <img src="${avatarUrl}" class="cerb-card-ava" alt="${safeNormUser}" onerror="this.src='https://www.gravatar.com/avatar/?d=retro&f=y'">
                <span class="cerb-card-status-dot ${statusClass}"></span>
            </div>
            <div class="cerb-card-title-col">
                <div class="cerb-card-name-row">
                    <span class="cerb-card-name" title="${safeNormUser}">${safeNormUser}</span>
                    ${flagHtml}
                </div>
                <div class="cerb-card-meta-row">
                    <span class="cerb-card-status-badge ${statusClass}">${escapeHtml(statusText)}</span>
                    <span>·</span>
                    <span class="cerb-card-country-name">${safeCountryName}</span>
                </div>
                <div class="cerb-card-created-row" id="cerbCardCreatedDate" style="display:none;"></div>
            </div>
            <button type="button" class="cerb-card-close" id="cerbBtnCloseCard" title="${escapeHtml(t('ui.close') || 'Close')}">
                <svg class="cerb-close-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
        </div>

        <div class="cerb-card-stats-grid">
            <div class="cerb-card-stat-box">
                <div class="cerb-card-stat-label">${t('profile.rankAndPos') || 'Rank, Elo & Posição'}</div>
                <div class="cerb-card-stat-val">
                    ${cardRankImgHtml || '<span>Unranked</span>'}
                    <span style="color:#64748b;margin:0 4px;">·</span>
                    <span class="cerb-card-pos">${escapeHtml(posDisplay)}</span>
                </div>
                <div class="cerb-card-stat-sub">${statSubHtml}</div>
            </div>
            <div class="cerb-card-stat-box">
                <div class="cerb-card-stat-label">${t('profile.pingAndNet') || 'Ping & Conexão'}</div>
                <div class="cerb-card-stat-val">
                    <span class="cerb-ping-indicator" style="color: ${pingColor};" title="${escapeHtml(`${netLabel} (${pingDisplay})`)}">
                        ${getNetIconSvg(netType)}
                        <span>${escapeHtml(pingDisplay)}</span>
                    </span>
                </div>
                <div class="cerb-card-stat-sub cerb-card-net-label">${escapeHtml(netLabel)}</div>
            </div>
        </div>

                <div class="cerb-card-h2h-sec" id="cerbCardH2hSec">
            <div class="cerb-card-h2h-header">
                <span class="cerb-card-h2h-title">${t('profile.h2hTitle') || 'Retrospecto Direto'}</span>
                <div style="display:flex;align-items:center;">
                    <span id="cerbRivalryPill" class="cerb-rivalry-tag new" style="display:none;">...</span>
                    <button type="button" class="cerb-h2h-refresh-btn" id="cerbBtnRefreshH2h" title="${escapeHtml(t('profile.refreshH2h') || 'Atualizar histórico')}" style="display:none;">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg>
                    </button>
                </div>
            </div>
            <div id="cerbH2hContent"></div>
        </div>

<div class="cerb-card-actions">
            <button type="button" class="cerb-card-btn primary" id="cerbBtnChallenge" ${canChallenge ? '' : 'disabled'} title="${escapeHtml(canChallenge ? (t('profile.challenge') || 'Desafiar') : (t('profile.challengeUnavailable') || 'Jogador indisponível para desafio'))}">
                <svg class="cerb-btn-icon" viewBox="0 0 40 40" fill="currentColor"><path d="M36.3 16.9c-.6-.6-1.2-.9-2-1 1.3-1.5 1.3-3.7-.2-5.2l-.1-.1c-.7-.7-1.6-1-2.6-1.1.3-1.3 0-2.7-1-3.7-.9-.9-2-1.2-3.2-1.1v-.4c0-1-.4-2-1.1-2.7-1.5-1.5-3.9-1.5-5.4 0l-3.1 3.1c-.9-.2-1.9-.2-3 0-1.7.5-3.6 1.6-5.2 3.1-3.1 3.1-5 8.2-.8 13.1l-7.2 7.2L13 39.7l7.2-7.2c1 .7 2.2.9 3.4.7 3.2-.6 6.2-4.1 7.4-6.6.7-.2 1.3-.5 1.9-1l3.3-3.3c.7-.7 1.1-1.7 1.1-2.7s-.3-2-1-2.7zm-3.5-4.8c.7.7.7 1.8 0 2.5L27.4 20c-.7.7-1.8.7-2.5 0h-.2c-.7-.7-.7-1.8 0-2.5l5.4-5.4c.7-.8 1.9-.8 2.7 0zm-3.7-4.8c.7.7.7 1.9 0 2.6l-3.1 3c-.2-.7-.5-1.4-1.1-2l-1-1 2.6-2.6c.7-.8 1.9-.8 2.6 0zM22.3 3c.7-.7 1.9-.7 2.6 0 .3.3.5.8.5 1.3s-.2 1-.5 1.3l-2.6 2.6L20 6c-.1-.1-.2-.2-.4-.3L22.3 3zm1.1 28.3c-.9.2-1.7-.1-2.4-.8l-.7-.7-7.1 7.1-8.8-8.8 7.1-7.1-.7-.7c-4-4-2.6-8.3.1-11 1.3-1.3 2.8-2.2 4.3-2.5 1-.2 2.4-.3 3.4.7l3.5 3.5 1.4 1.4c.7.7.7 1.3.6 1.8-.2.7-.7 1.2-1.4 1.4-.6.2-1.2 0-1.8-.6L18 12.1l-.8-.8-1.4 1.4.8.8c2.4 2.4 4.4 4.6 5.2 6.4.6 1.4.6 2.8-1.3 4.7l1.4 1.4c1.3-1.3 2-2.6 2.2-3.9.6.4 1.3.6 2 .6h.4c-.1 1.1.2 2.2 1.1 3.1.4.4.9.7 1.4.9-1.3 1.8-3.5 4.2-5.6 4.6zm11.5-10.4l-3.3 3.3c-.7.7-1.9.7-2.6 0-.7-.7-.7-1.9 0-2.6l3.3-3.3c.4-.4.8-.5 1.3-.5s.9.2 1.3.5c.3.3.5.8.5 1.3s-.2 1-.5 1.3z"/></svg>
            </button>
            ${isPlaying ? `
            <button type="button" class="cerb-card-btn spectate" id="cerbBtnSpectate" title="${escapeHtml(t('profile.spectate') || 'Assistir Partida')}">
                <svg class="cerb-btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
            </button>` : ''}
            <button type="button" class="cerb-card-btn pos ${isPos ? 'active' : ''}" id="cerbBtnRepPos" title="${escapeHtml(isPos ? (t('rep.unfavorite') || 'Remover Favorito') : (t('rep.like') || 'Favoritar'))}">
                <svg class="cerb-btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"></path></svg>
            </button>
            <button type="button" class="cerb-card-btn neg ${isNeg ? 'active' : ''}" id="cerbBtnRepNeg" title="${escapeHtml(isNeg ? (t('rep.unnegative') || 'Remover Negativo') : (t('rep.dislike') || 'Negativar'))}">
                <svg class="cerb-btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3zm7-13h3a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-3"></path></svg>
            </button>
            <button type="button" class="cerb-card-btn clear" id="cerbBtnRepClear" title="${escapeHtml(t('rep.clear') || 'Limpar Reputação')}" style="${(isPos || isNeg) ? '' : 'display:none;'}">
                <svg class="cerb-btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"></path><path d="M3 3v5h5"></path></svg>
            </button>
            ${ConfigManager.getSetting('liveQueue.enabled') === true ? `
            <button type="button" class="cerb-card-btn queue" id="cerbBtnAddQueue" title="${escapeHtml(t('profile.addQueue') || 'Fila')}">
                <svg class="cerb-btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line><line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line></svg>
            </button>` : ''}
        </div>

        <div class="cerb-card-note-sec">
            <div class="cerb-card-note-header">
                <span class="cerb-card-note-title">${t('profile.tagsTitle') || 'Marcações do Jogador'}</span>
            </div>
            <div class="cerb-card-tags-grid" id="cerbPlayerTagsGrid">
                ${(PLAYER_TAG_DEFS || []).map(tag => {
        const active = CerberusData.getUserTags(normUser).includes(tag.id);
        const label = (typeof t === 'function' ? t(`profile.tags.${tag.id}`) : null) || tag.id;
        return `<button type="button" class="cerb-tag-chip ${tag.tone}${active ? ' active' : ''}" data-tag-id="${escapeHtml(tag.id)}">${escapeHtml(label)}</button>`;
    }).join('')}
            </div>
        </div>

        <div class="cerb-card-note-sec">
            <div class="cerb-card-note-header">
                <span class="cerb-card-note-title">${t('profile.ftFilterTitle') || 'FT Aceito'}</span>
                <span class="cerb-card-ft-summary${(CerberusData.getUserFtFilter?.(normUser) || []).length > 0 ? ' active' : ''}" id="cerbPlayerFtSummary">${escapeHtml(
        (() => {
            const list = typeof CerberusData.getUserFtFilter === 'function' ? CerberusData.getUserFtFilter(normUser) : [];
            if (list.length === 0) return t('profile.ftFilterDefault') || 'Padrão';
            return list.map(id => (id === 'casual' ? (t('profile.ftFilterCasual') || 'Casual') : `FT${id}`)).join(', ');
        })()
    )}</span>
                <button type="button" class="cerb-card-ft-clear" id="cerbPlayerFtClear" style="${(CerberusData.getUserFtFilter?.(normUser) || []).length > 0 ? '' : 'display:none;'}">${escapeHtml(t('profile.ftFilterClear') || 'Limpar')}</button>
            </div>
            <div class="cerb-card-tags-grid" id="cerbPlayerFtGrid">
                ${(require('./state.js').PLAYER_FT_OPTIONS || ['2', '3', '5', '10', '20', 'casual']).map(ftId => {
        const active = (CerberusData.getUserFtFilter?.(normUser) || []).includes(ftId);
        const label = ftId === 'casual' ? (t('profile.ftFilterCasual') || 'Casual') : `FT${ftId}`;
        return `<button type="button" class="cerb-tag-chip info${active ? ' active' : ''}" data-ft-id="${escapeHtml(ftId)}">${escapeHtml(label)}</button>`;
    }).join('')}
            </div>
        </div>
    `;

    if (hasGuardTag || hasRaTag) {
        syncGuardAvatarIndicator(card.querySelector('.cerb-card-ava-wrap'), hasGuardTag, hasRaTag);
    }

    card.querySelector('#cerbBtnCloseCard')?.addEventListener('click', (e) => {
        e.stopPropagation();
        card.classList.remove('visible');
        card.style.display = 'none';
    });

    if (isPlaying) {
        card.querySelector('#cerbBtnSpectate')?.addEventListener('click', (e) => {
            e.stopPropagation();
            if (userObj.playing?.quarkId) {
                const chan = fcade?.channels?.find(c => c.id === fcade.activeChannelId);
                const emulator = chan?.emulator || 'fbneo';
                const uri = `fcade://stream/${emulator}/${userObj.playing.gameId}/${userObj.playing.quarkId}.2,${userObj.playing.port}`;
                window.location.assign(uri);
            }
        });
    }

    card.querySelector('#cerbBtnChallenge')?.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!canChallenge) return;
        const activeChanIdNow = fcade?.activeChannelId;
        const comp = activeChanIdNow && fcade?.getChannelComponentById ? fcade.getChannelComponentById(activeChanIdNow) : null;
        if (comp && typeof comp.challengeUser === 'function') {
            comp.challengeUser(userObj);
            const b = card.querySelector('#cerbBtnChallenge');
            if (b) {
                b.setAttribute('title', t('profile.challengeSent') || 'Desafio enviado!');
                setTimeout(() => {
                    if (card._cerbRenderSeq !== renderSeq) return;
                    card.classList.remove('visible');
                    card.style.display = 'none';
                }, 500);
            }
        }
    });

    const btnPos = card.querySelector('#cerbBtnRepPos');
    const btnNeg = card.querySelector('#cerbBtnRepNeg');
    const btnClear = card.querySelector('#cerbBtnRepClear');

    const refreshRepButtons = () => {
        const p = CerberusData.isPositive(normUser);
        const n = CerberusData.isNegative(normUser);
        if (btnPos) {
            btnPos.className = `cerb-card-btn pos ${p ? 'active' : ''}`;
            btnPos.setAttribute('title', p ? (t('rep.unfavorite') || 'Remover Favorito') : (t('rep.like') || 'Favoritar'));
        }
        if (btnNeg) {
            btnNeg.className = `cerb-card-btn neg ${n ? 'active' : ''}`;
            btnNeg.setAttribute('title', n ? (t('rep.unnegative') || 'Remover Negativo') : (t('rep.dislike') || 'Negativar'));
        }
        if (btnClear) {
            btnClear.style.display = (p || n) ? '' : 'none';
        }
        const { reprocessUserMessages } = require('./chat.js');
        const hideNeg = ConfigManager.getSetting('chatUserInfo.hideNegativeMessages') === true;
        reprocessUserMessages(normUser, hideNeg);
    };

    btnPos?.addEventListener('click', (e) => {
        e.stopPropagation();
        if (CerberusData.isPositive(normUser)) CerberusData.clearReputation(normUser);
        else CerberusData.markPositive(normUser);
        refreshRepButtons();
    });

    btnNeg?.addEventListener('click', (e) => {
        e.stopPropagation();
        if (CerberusData.isNegative(normUser)) CerberusData.clearReputation(normUser);
        else CerberusData.markNegative(normUser);
        refreshRepButtons();
    });

    btnClear?.addEventListener('click', (e) => {
        e.stopPropagation();
        CerberusData.clearReputation(normUser);
        refreshRepButtons();
    });

    card.querySelector('#cerbBtnAddQueue')?.addEventListener('click', (e) => {
        e.stopPropagation();
        const success = CerberusData.addQueue(normUser);
        const btn = card.querySelector('#cerbBtnAddQueue');
        if (btn) {
            btn.setAttribute('title', success ? (t('profile.addedToQueue') || 'Adicionado à fila!') : (t('profile.alreadyInQueue') || 'Já está na fila'));
            btn.classList.add('active');
            setTimeout(() => {
                if (btn) {
                    btn.classList.remove('active');
                    btn.setAttribute('title', t('profile.addQueue') || 'Fila');
                }
            }, 1500);
        }
    });

    card.querySelectorAll('#cerbPlayerTagsGrid .cerb-tag-chip').forEach(chip => {
        chip.addEventListener('click', (e) => {
            e.stopPropagation();
            const tagId = chip.dataset.tagId;
            if (!tagId) return;
            const updated = CerberusData.toggleUserTag(normUser, tagId);
            chip.classList.toggle('active', updated.includes(tagId));
            syncGuardAvatarIndicator(card.querySelector('.cerb-card-ava-wrap'), updated.includes('guard'), updated.includes('runahead'));
            const { reprocessUserMessages } = require('./chat.js');
            const hideNeg = ConfigManager.getSetting('chatUserInfo.hideNegativeMessages') === true;
            reprocessUserMessages(normUser, hideNeg);
        });
    });

    const syncPlayerFtUI = (ftList) => {
        const summaryEl = card.querySelector('#cerbPlayerFtSummary');
        const clearBtn = card.querySelector('#cerbPlayerFtClear');
        const activeSet = new Set(ftList || []);
        card.querySelectorAll('#cerbPlayerFtGrid .cerb-tag-chip').forEach(c => {
            c.classList.toggle('active', activeSet.has(c.dataset.ftId));
        });
        if (summaryEl) {
            const hasCustom = activeSet.size > 0;
            summaryEl.classList.toggle('active', hasCustom);
            summaryEl.textContent = hasCustom
                ? ftList.map(id => (id === 'casual' ? (t('profile.ftFilterCasual') || 'Casual') : `FT${id}`)).join(', ')
                : (t('profile.ftFilterDefault') || 'Padrão');
        }
        if (clearBtn) {
            clearBtn.style.display = activeSet.size > 0 ? '' : 'none';
        }
    };

    card.querySelectorAll('#cerbPlayerFtGrid .cerb-tag-chip').forEach(chip => {
        chip.addEventListener('click', (e) => {
            e.stopPropagation();
            const ftId = chip.dataset.ftId;
            if (!ftId || typeof CerberusData.toggleUserFtOption !== 'function') return;
            const updated = CerberusData.toggleUserFtOption(normUser, ftId);
            syncPlayerFtUI(updated);
        });
    });

    card.querySelector('#cerbPlayerFtClear')?.addEventListener('click', (e) => {
        e.stopPropagation();
        if (typeof CerberusData.clearUserFtFilter !== 'function') return;
        syncPlayerFtUI(CerberusData.clearUserFtFilter(normUser));
    });

    card.classList.add('visible');
    positionPlayerProfileCard(card, anchorEl, type);

    const formatCreatedText = (ms) => {
        if (!ms || typeof ms !== 'number' || isNaN(ms)) return '';
        const d = new Date(ms);
        if (isNaN(d.getTime())) return '';
        const { getResolvedLanguage } = require('./utils.js');
        const lang = getResolvedLanguage();
        const localeMap = { pt: 'pt-BR', es: 'es-ES', en: 'en-US' };
        const dateStr = d.toLocaleDateString(localeMap[lang] || 'pt-BR', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric'
        });
        return (typeof t === 'function' ? t('profile.accountCreated', { date: dateStr }) : null) || `Conta criada em ${dateStr}`;
    };

    const applyCreatedDate = (ms) => {
        const text = formatCreatedText(ms);
        const createdEl = card.querySelector('#cerbCardCreatedDate');
        if (createdEl && text) {
            createdEl.textContent = text;
            createdEl.style.display = 'flex';
            if (card.classList.contains('visible')) positionPlayerProfileCard(card, anchorEl, type);
        }
    };

    const attachCreatedPromise = (promise) => {
        const createdEl = card.querySelector('#cerbCardCreatedDate');
        if (!createdEl) return;
        createdEl.innerHTML = `<button type="button" class="cerb-created-check-btn" disabled><span class="cerb-spinner-mini" style="width:10px;height:10px;border-width:1.5px;"></span><span>${escapeHtml(t('profile.checkingAccountDate') || 'Verificando...')}</span></button>`;
        createdEl.style.display = 'flex';

        promise.then(res => {
            if (card._cerbRenderSeq !== renderSeq || !card.classList.contains('visible') || card.dataset.currentUser !== normUser) return;
            if (res?.createdMs) {
                applyCreatedDate(res.createdMs);
                return;
            }
            const errLabel = res?.error === 'rate_limited'
                ? (t('profile.rateLimitedTitle') || 'Temporariamente indisponível')
                : (t('profile.accountDateUnavailable') || 'Data indisponível (tentar)');
            renderCreatedButton(errLabel, true);
        }).catch(() => {
            if (card._cerbRenderSeq !== renderSeq || !card.classList.contains('visible') || card.dataset.currentUser !== normUser) return;
            renderCreatedButton(t('profile.accountDateUnavailable') || 'Data indisponível (tentar)', true);
        });
    };

    const renderCreatedButton = (customLabel = null, isError = false) => {
        const createdEl = card.querySelector('#cerbCardCreatedDate');
        if (!createdEl) return;
        const label = customLabel || (t('profile.checkAccountDate') || 'Ver criação da conta');
        const calSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>';
        createdEl.innerHTML = `<button type="button" class="cerb-created-check-btn${isError ? ' error' : ''}" id="cerbBtnCheckCreated" title="${escapeHtml(label)}">${calSvg}<span>${escapeHtml(label)}</span></button>`;
        createdEl.style.display = 'flex';
        createdEl.querySelector('#cerbBtnCheckCreated')?.addEventListener('click', (e) => {
            e.stopPropagation();
            if (typeof isRateLimited === 'function' && isRateLimited()) {
                renderCreatedButton(t('profile.rateLimitedTitle') || 'Temporariamente indisponível', true);
                return;
            }
            if (typeof fetchUserProfile === 'function') {
                attachCreatedPromise(fetchUserProfile(normUser));
            }
        });
    };

    const cachedCreatedMs = typeof getCachedUserCreatedMs === 'function' ? getCachedUserCreatedMs(normUser) : null;
    const inFlightProfile = (!cachedCreatedMs && typeof getInFlightUserProfile === 'function')
        ? getInFlightUserProfile(normUser)
        : null;

    if (cachedCreatedMs) {
        applyCreatedDate(cachedCreatedMs);
    } else if (inFlightProfile) {
        attachCreatedPromise(inFlightProfile);
    } else {
        renderCreatedButton();
    }

    const pill = card.querySelector('#cerbRivalryPill');
    const refreshBtn = card.querySelector('#cerbBtnRefreshH2h');
    const content = card.querySelector('#cerbH2hContent');
    const RIVALRY_LOCALE_MAP = {
        victim: 'profile.rivalryVictim',
        nemesis: 'profile.rivalryNemesis',
        rival: 'profile.rivalryRival',
        favorable: 'profile.rivalryAhead',
        unfavorable: 'profile.rivalryBehind',
        new: 'profile.rivalryNew'
    };

    const renderH2HResult = (h2hData) => {
        if (!content) return;
        const { h2h, quits, rivalry } = h2hData;
        if (pill) {
            const rTag = rivalry?.tag || 'new';
            const rKey = RIVALRY_LOCALE_MAP[rTag] || 'profile.rivalryNew';
            pill.textContent = (typeof t === 'function' ? t(rKey) : null) || rivalry?.label || '—';
            pill.className = `cerb-rivalry-tag ${rTag}`;
            pill.style.display = 'inline-flex';
        }
        if (refreshBtn) refreshBtn.style.display = 'inline-flex';

        const totalH2h = (h2h?.w || 0) + (h2h?.l || 0);
        const winPct = totalH2h > 0 ? Math.round((h2h.w / totalH2h) * 100) : 50;
        const pct = (h2h?.sets > 0) ? Math.round((h2h.w / h2h.sets) * 100) : 0;
        const wPad = String(h2h?.w || 0).padStart(2, '0');
        const lPad = String(h2h?.l || 0).padStart(2, '0');
        const rawYou = typeof t === 'function' ? t('profile.h2hYou') : null;
        const youLabel = (rawYou && rawYou !== 'profile.h2hYou') ? rawYou : 'Você';
        const safeYouLabel = escapeHtml(youLabel);
        const safeOppName = safeNormUser;
        const quitsCount = quits?.behind || 0;
        const rankedCount = quits?.ranked || 0;
        let quitsHtml = '';

        if (quitsCount > 6) {
            const rageChip = card.querySelector('#cerbPlayerTagsGrid .cerb-tag-chip[data-tag-id="ragequit"]');
            if (rageChip && typeof CerberusData.getUserTags === 'function' && CerberusData.getUserTags(normUser).includes('ragequit')) {
                rageChip.classList.add('active');
            }
            const pullerText = (typeof t === 'function' && t('profile.quitPuller', { count: quitsCount })) || `Puxador de Fio (${quitsCount} abandonos perdendo)`;
            const pullerTooltip = (typeof t === 'function' && t('profile.quitPullerTooltip')) || 'Ragequitter frequente: mais de 6 sets ranqueados abandonados em desvantagem';
            quitsHtml = `
                <div class="cerb-quit-badge puller" title="${escapeHtml(pullerTooltip)}">
                    <svg class="cerb-quit-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m19 5 3-3"/><path d="m2 22 3-3"/><path d="M6.3 20.3a2.4 2.4 0 0 0 3.4 0L12 18l-6-6-2.3 2.3a2.4 2.4 0 0 0 0 3.4Z"/><path d="M7.5 13.5 10 11"/><path d="M10.5 16.5 13 14"/><path d="m12 6 6 6 2.3-2.3a2.4 2.4 0 0 0 0-3.4l-2.6-2.6a2.4 2.4 0 0 0-3.4 0Z"/></svg>
                    <span>${escapeHtml(pullerText)}</span>
                </div>
            `;
        } else if (quitsCount >= 4) {
            const warnText = (typeof t === 'function' && t('profile.quitWarning', { count: quitsCount })) || `${quitsCount} abandonos perdendo (Atenção)`;
            const warnTooltip = (typeof t === 'function' && t('profile.quitWarningTooltip')) || 'Sets ranqueados abandonados em desvantagem no placar';
            quitsHtml = `
                <div class="cerb-quit-badge warning" title="${escapeHtml(warnTooltip)}">
                    <svg class="cerb-quit-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m19 5 3-3"/><path d="m2 22 3-3"/><path d="M6.3 20.3a2.4 2.4 0 0 0 3.4 0L12 18l-6-6-2.3 2.3a2.4 2.4 0 0 0 0 3.4Z"/><path d="M7.5 13.5 10 11"/><path d="M10.5 16.5 13 14"/><path d="m12 6 6 6 2.3-2.3a2.4 2.4 0 0 0 0-3.4l-2.6-2.6a2.4 2.4 0 0 0-3.4 0Z"/></svg>
                    <span>${escapeHtml(warnText)}</span>
                </div>
            `;
        } else if (rankedCount >= 1) {
            const cleanText = quitsCount > 0
                ? ((typeof t === 'function' && t('profile.quitCleanTolerated', { count: quitsCount })) || `Conexão Confiável (${quitsCount} quedas toleradas)`)
                : ((typeof t === 'function' && t('profile.quitClean')) || 'Conexão Confiável (0 abandonos)');
            const cleanTooltip = quitsCount > 0
                ? ((typeof t === 'function' && t('profile.quitCleanDescTolerated')) || 'Dentro da margem de instabilidade do servidor (1 a 3 quedas em desvantagem)')
                : ((typeof t === 'function' && t('profile.quitCleanDesc')) || 'Concluiu todos os sets ranqueados registrados sem desistências');
            quitsHtml = `
                <div class="cerb-quit-badge clean" title="${escapeHtml(cleanTooltip)}">
                    <svg class="cerb-quit-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>
                    <span>${escapeHtml(cleanText)}</span>
                </div>
            `;
        }

        const rawNoMatches = typeof t === 'function' ? t('profile.noMatches') : null;
        const noMatchesText = (rawNoMatches && rawNoMatches !== 'profile.noMatches') ? rawNoMatches : 'Sem confrontos';
        const hasRounds = typeof h2h?.gamesW === 'number' && typeof h2h?.gamesL === 'number';
        const roundsTooltip = escapeHtml(totalH2h > 0 && hasRounds
            ? `${youLabel} ${wPad} vs ${lPad} ${normUser} (${h2h.gamesW}–${h2h.gamesL} pts)`
            : `${youLabel} ${wPad} vs ${lPad} ${normUser}`);

        content.innerHTML = `
            <div class="cerb-h2h-score-row" title="${roundsTooltip}">
                <span class="cerb-h2h-score-val"><span class="cerb-h2h-player me">${safeYouLabel}</span><span class="cerb-h2h-num">${wPad}</span><span class="cerb-h2h-vs">vs</span><span class="cerb-h2h-num">${lPad}</span><span class="cerb-h2h-player opp" title="${safeOppName}">${safeOppName}</span></span>
                ${totalH2h > 0 ? `<span class="cerb-h2h-pct">${pct}%</span>` : `<span class="cerb-h2h-detail">${escapeHtml(noMatchesText)}</span>`}
            </div>
            ${totalH2h > 0 ? `<div class="cerb-win-bar" title="${roundsTooltip}"><div class="cerb-win-bar-fill" style="width: ${winPct}%"></div></div>` : ''}
            ${quitsHtml}
        `;
        if (card.classList.contains('visible')) positionPlayerProfileCard(card, anchorEl, type);
    };

    const renderRateLimited = () => {
        if (!content) return;
        if (pill) pill.style.display = 'none';
        if (refreshBtn) refreshBtn.style.display = 'none';
        content.innerHTML = `
            <div class="cerb-h2h-blocked-box">
                <div class="cerb-h2h-blocked-title">
                    <svg class="cerb-alert-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
                    <span>${t('profile.rateLimitedTitle') || 'Temporariamente indisponível'}</span>
                </div>
                <div class="cerb-h2h-blocked-desc">${t('profile.rateLimitedDesc') || 'Limite de consultas atingido. Aguarde alguns minutos.'}</div>
                <button type="button" class="cerb-h2h-retry-btn" id="cerbBtnRetryH2h">${t('profile.retry') || 'Tentar novamente'}</button>
            </div>
        `;
        content.querySelector('#cerbBtnRetryH2h')?.addEventListener('click', (e) => {
            e.stopPropagation();
            doFetchH2H(true);
        });
        if (card.classList.contains('visible')) positionPlayerProfileCard(card, anchorEl, type);
    };

    const renderError = (errType) => {
        if (!content) return;
        if (pill) pill.style.display = 'none';
        if (refreshBtn) refreshBtn.style.display = 'none';
        const isTimeout = errType === 'timeout';
        const titleColor = isTimeout ? '#fbbf24' : '#f87171';
        const titleText = isTimeout
            ? (t('profile.h2hTimeoutTitle') || 'Consulta demorou muito')
            : (t('profile.h2hError') || 'Histórico indisponível');
        const descHtml = isTimeout
            ? `<div class="cerb-h2h-blocked-desc">${t('profile.h2hTimeoutDesc') || 'O Fightcade / Cloudflare atrasou a resposta. Tente novamente em alguns segundos.'}</div>`
            : '';

        content.innerHTML = `
            <div class="cerb-h2h-blocked-box">
                <div class="cerb-h2h-blocked-title" style="color: ${titleColor};">
                    <svg class="cerb-alert-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>
                    <span>${escapeHtml(titleText)}</span>
                </div>
                ${descHtml}
                <button type="button" class="cerb-h2h-retry-btn" id="cerbBtnRetryH2h">${t('profile.retry') || 'Tentar novamente'}</button>
            </div>
        `;
        content.querySelector('#cerbBtnRetryH2h')?.addEventListener('click', (e) => {
            e.stopPropagation();
            doFetchH2H(true);
        });
        if (card.classList.contains('visible')) positionPlayerProfileCard(card, anchorEl, type);
    };

    const renderLoading = () => {
        if (content) {
            content.innerHTML = `
                <div class="cerb-h2h-loading">
                    <span class="cerb-spinner-mini"></span>
                    <span>${t('profile.h2hLoading') || 'Consultando histórico...'}</span>
                </div>
            `;
        }
        if (pill) pill.style.display = 'none';
        if (refreshBtn) refreshBtn.style.display = 'none';
    };

    const renderConsultButton = () => {
        if (!content) return;
        if (pill) pill.style.display = 'none';
        if (refreshBtn) refreshBtn.style.display = 'none';
        content.innerHTML = `
            <div class="cerb-h2h-idle">
                <button type="button" class="cerb-h2h-action-btn" id="cerbBtnFetchH2h">
                    <svg class="cerb-h2h-search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
                    <span>${t('profile.consultH2h') || 'Consultar Histórico'}</span>
                </button>
            </div>
        `;
        content.querySelector('#cerbBtnFetchH2h')?.addEventListener('click', (e) => {
            e.stopPropagation();
            doFetchH2H(false);
        });
        if (card.classList.contains('visible')) positionPlayerProfileCard(card, anchorEl, type);
    };

    const attachToH2HPromise = (promise) => {
        renderLoading();
        promise.then(h2hData => {
            if (card._cerbRenderSeq !== renderSeq || !card.classList.contains('visible') || card.dataset.currentUser !== normUser) return;
            if (h2hData?.createdMs) applyCreatedDate(h2hData.createdMs);

            if (h2hData?.error === 'rate_limited') {
                renderRateLimited();
                return;
            }
            if (!h2hData || !h2hData.success) {
                renderError(h2hData?.error);
                return;
            }
            renderH2HResult(h2hData);
        }).catch(() => {
            if (card._cerbRenderSeq !== renderSeq || !card.classList.contains('visible') || card.dataset.currentUser !== normUser) return;
            renderError('network_error');
        });
    };

    const doFetchH2H = (force = false) => {
        if (typeof isRateLimited === 'function' && isRateLimited()) {
            renderRateLimited();
            return;
        }
        attachToH2HPromise(fetchPlayerH2H(normUser, localNick, force));
    };

    refreshBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        doFetchH2H(true);
    });

    const cachedH2h = typeof getCachedH2H === 'function' ? getCachedH2H(normUser, localNick) : null;
    const inFlightPromise = (!cachedH2h && typeof getInFlightH2H === 'function')
        ? getInFlightH2H(normUser, localNick)
        : null;

    if (cachedH2h) {
        if (cachedH2h.createdMs) applyCreatedDate(cachedH2h.createdMs);
        renderH2HResult(cachedH2h);
    } else if (inFlightPromise) {
        attachToH2HPromise(inFlightPromise);
    } else {
        renderConsultButton();
    }
}

function openSelfProfileMenu(userKey, anchorEl) {
    const { getActiveGameId, getActiveChannelWrapper, t } = require('./utils.js');
    const { RankCache } = require('./api.js');
    const { CerberusData, PLAYER_TAG_DEFS } = require('./state.js');
    const { getLocalUserInfo, getNextRankRequirement } = require('./elo.js');

    const menu = getOrCreateSelfProfileMenu();
    if (!menu) return;
    hideProfilePopups('cerbSelfProfileMenu');
    clearTimeout(window.CerberusState.selfProfileHideTimeout);

    const cw = getActiveChannelWrapper();
    const activeGameId = getActiveGameId(window.CerberusFCADE, cw);
    const localInfo = getLocalUserInfo(window.CerberusFCADE, activeGameId, RankCache);

    const rankLetter = localInfo?.rankLetter || '-';
    const eloText = localInfo?.elo ? `${localInfo.elo} Elo` : (localInfo?.isUnranked ? 'Unranked' : '~1150 Elo');
    const currentPos = (activeGameId && RankCache?.getRank) ? RankCache.getRank(activeGameId, userKey) : null;
    const delta = CerberusData.getUserPositionDelta(activeGameId, userKey);
    const posHistory = CerberusData.getUserPositionHistory(activeGameId, userKey);
    const nextReq = getNextRankRequirement ? getNextRankRequirement(rankLetter, localInfo?.elo, activeGameId, RankCache) : null;

    let nextRankText = '';
    if (nextReq) {
        if (nextReq.isMaxRank) nextRankText = t('profile.maxRank');
        else if (nextReq.isSynced) nextRankText = t('profile.nextTarget', { pts: nextReq.ptsNeeded, nextRank: nextReq.nextRank });
    }

    let historyHtml = '';
    if (posHistory && posHistory.length > 1) {
        const trail = (posHistory.length > 5 ? '... ➔ ' : '') + posHistory.slice(-5).map(h => '#' + h.pos).join(' ➔ ');
        historyHtml = `<div class="cerb-profile-history"><span>${t('profile.historyTitle')}:</span> <strong>${trail}</strong></div>`;
    }

    const posStr = currentPos ? (t('profile.position', { pos: currentPos }) + (delta?.text ? ` <span class="cerb-pos-delta cerb-pos-${delta.status}">${delta.text}</span>` : '')) : t('profile.unrankedPos');

    menu.innerHTML = `
        <div class="cerb-profile-header">
            <span class="cerb-profile-name">${escapeHtml(userKey)}</span>
            <span class="cerb-profile-tag">${t('profile.you')}</span>
        </div>
        <div class="cerb-profile-info-row"><strong>${t('profile.rankAndElo', { rank: rankLetter, elo: eloText })}</strong></div>
        <div class="cerb-profile-info-row">${posStr}</div>
        ${nextRankText ? `<div class="cerb-profile-info-row" style="color: #64b5f6;">${nextRankText}</div>` : ''}
        ${historyHtml}
        <div class="cerb-profile-actions">
            <button type="button" class="cerb-profile-btn" id="cerbBtnSyncUser">${t('profile.syncBtn')}</button>
        </div>
    `;

    // Hook buttons
    const syncBtn = menu.querySelector('#cerbBtnSyncUser');
    if (syncBtn) {
        syncBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            if (RankCache.isSyncing) return;
            syncBtn.disabled = true;
            syncBtn.textContent = t('profile.syncing');
            const res = await RankCache.syncUserRanking(activeGameId, userKey);
            if (res.success) {
                const deltaSuffix = (typeof res.delta === 'number' && res.delta !== 0)
                    ? ` (${res.delta > 0 ? `▲ +${res.delta}` : `▼ ${res.delta}`})`
                    : '';
                syncBtn.textContent = t('profile.syncSuccess', { pos: res.position }) + deltaSuffix;
                setTimeout(() => {
                    if (menu.classList.contains('visible')) {
                        openSelfProfileMenu(userKey, anchorEl);
                    }
                }, 1200);
            } else if (res.reason === 'not_found_in_top_999') {
                syncBtn.textContent = t('profile.syncNotFound');
                setTimeout(() => { syncBtn.disabled = false; syncBtn.textContent = t('profile.syncBtn'); }, 3000);
            } else {
                syncBtn.textContent = t('profile.syncError');
                setTimeout(() => { syncBtn.disabled = false; syncBtn.textContent = t('profile.syncBtn'); }, 3000);
            }
        });
    }

    menu.classList.add('visible');
    positionSelfProfileMenu(menu, anchorEl);
}

function addReputationControlsToElement(hoverContainer, type) {
    if (!hoverContainer) return;
    const activeUserKey = hoverContainer.dataset.currentUser;
    const triggerBtn = hoverContainer.querySelector('.cerb-flag-trigger');

    if (!activeUserKey || _getUiDeps().isSystemUser(activeUserKey)) {
        if (triggerBtn) triggerBtn.remove();
        delete hoverContainer.dataset.cerbTriggerUser;
        return;
    }

    if (triggerBtn && hoverContainer.dataset.cerbTriggerUser === activeUserKey) return;
    hoverContainer.dataset.cerbTriggerUser = activeUserKey;

    const { getLocalUsername, t } = require('./utils.js');
    const localUserNick = (getLocalUsername(window.CerberusFCADE) || '').toLowerCase();
    const isSelf = Boolean(localUserNick && activeUserKey.toLowerCase() === localUserNick);
    const selfTitle = t ? (t('profile.title') || 'Meu Perfil & Estatísticas') : 'Meu Perfil & Estatísticas';
    const playerTitle = t ? (t('profile.playerTitle', { name: activeUserKey }) || `Perfil de ${activeUserKey}`) : `Perfil de ${activeUserKey}`;

    if (type === 'sidebar' || type === 'list') {
        const flagEl = hoverContainer.querySelector('.flagWrapper');
        if (flagEl) {
            const countryTitle = flagEl.title || flagEl.querySelector('img')?.title || (window.CerberusFCADE?.globalUsers?.[activeUserKey]?.country?.name) || '';
            const targetTitle = isSelf ? selfTitle : (countryTitle || playerTitle);
            if (triggerBtn) {
                triggerBtn.classList.toggle('cerb-self-profile-trigger', isSelf);
                if (triggerBtn.title !== targetTitle) triggerBtn.title = targetTitle;
            } else {
                const btn = document.createElement('span');
                btn.className = 'cerb-flag-trigger' + (isSelf ? ' cerb-self-profile-trigger' : '');
                btn.title = targetTitle;
                btn.addEventListener('mouseenter', () => {
                    const currentKey = hoverContainer.dataset.currentUser;
                    if (!currentKey) return;
                    const locNick = (getLocalUsername(window.CerberusFCADE) || '').toLowerCase();
                    if (locNick && currentKey.toLowerCase() === locNick) return;
                    const curFlagEl = hoverContainer.querySelector('.flagWrapper');
                    const cTitle = curFlagEl?.title || curFlagEl?.querySelector('img')?.title || (window.CerberusFCADE?.globalUsers?.[currentKey]?.country?.name) || '';
                    if (cTitle && btn.title !== cTitle) btn.title = cTitle;
                });
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const currentKey = hoverContainer.dataset.currentUser;
                    if (currentKey && !_getUiDeps().isSystemUser(currentKey)) {
                        const locNick = (getLocalUsername(window.CerberusFCADE) || '').toLowerCase();
                        const curFlagEl = hoverContainer.querySelector('.flagWrapper');
                        if (locNick && currentKey.toLowerCase() === locNick) {
                            openSelfProfileMenu(currentKey, curFlagEl || btn);
                        } else {
                            openPlayerProfileCard(currentKey, curFlagEl || btn, type);
                        }
                    }
                });
                hoverContainer.appendChild(btn);
            }
        }
    } else if (type === 'match') {
        const targetTitle = isSelf ? selfTitle : playerTitle;
        if (triggerBtn) {
            triggerBtn.classList.toggle('cerb-self-profile-trigger', isSelf);
            if (triggerBtn.title !== targetTitle) triggerBtn.title = targetTitle;
        } else {
            const rankEl = hoverContainer.querySelector('.rank, img.rank, .playerRank, .rankImg, img[src*="rank"], .cerb-rank-badge, .cerberus-injected-rank') || hoverContainer.querySelector('.playerName');
            if (rankEl) {
                const btn = document.createElement('span');
                btn.className = 'cerb-flag-trigger' + (isSelf ? ' cerb-self-profile-trigger' : '');
                btn.title = targetTitle;
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const currentKey = hoverContainer.dataset.currentUser;
                    if (currentKey && !_getUiDeps().isSystemUser(currentKey)) {
                        const locNick = (getLocalUsername(window.CerberusFCADE) || '').toLowerCase();
                        if (locNick && currentKey.toLowerCase() === locNick) {
                            openSelfProfileMenu(currentKey, btn);
                        } else {
                            openPlayerProfileCard(currentKey, btn, type);
                        }
                    }
                });
                hoverContainer.appendChild(btn);
            }
        }
    }
}

function unlockColorThemes() {
    const { CerberusData, PLAYER_TAG_DEFS } = require('./state.js');
    const themeSelect = document.querySelector('.frontendOptions select.selectValue[disabled]'); const themeTitle = document.querySelector('.frontendOptions .option .title[disabled]'); const patronExclusive = document.querySelector('.frontendOptions .patronExclusive');
    if (themeSelect) {
        themeSelect.removeAttribute('disabled'); themeSelect.style.opacity = '1'; themeSelect.style.cursor = 'pointer';
        if (!themeSelect.classList.contains('cerberus-unlocked')) { themeSelect.addEventListener('change', (e) => CerberusData.setTheme(e.target.value)); themeSelect.classList.add('cerberus-unlocked'); }
    }
    if (themeTitle) { themeTitle.removeAttribute('disabled'); themeTitle.style.opacity = '1'; }
    if (patronExclusive) patronExclusive.style.display = 'none';
}

function applyTheme(themeName) {
    const themeSelect = document.querySelector('.frontendOptions select.selectValue');
    if (themeSelect && themeName && themeName !== 'default') {
        const option = Array.from(themeSelect.options).find(opt => opt.value === themeName);
        if (option && themeSelect.value !== themeName) { themeSelect.value = themeName; themeSelect.dispatchEvent(new Event('change', { bubbles: true })); }
    }
}

function formatSyncRemaining(remainingMs) {
    const totalSec = Math.max(1, Math.ceil(remainingMs / 1000));
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    if (mins > 0) return secs > 0 ? `${mins} min ${secs}s` : `${mins} min`;
    return `${secs}s`;
}

function setSyncBtnState(btn, isLocked, remainingMs = 0) {
    if (!btn) return;
    btn.style.opacity = isLocked ? '0.3' : '1';
    btn.style.cursor = isLocked ? 'not-allowed' : 'pointer';
    if (isLocked) {
        btn.title = remainingMs > 0
            ? t('sync.waitRemaining', { time: formatSyncRemaining(remainingMs) })
            : t('sync.wait30');
    } else {
        btn.title = t('sync.rankingsBtn');
    }
}

function injectHeaderButtons(FCADE) {
    const { getActiveChannelWrapper, getActiveGameId } = require('./utils.js');
    const { RankCache } = require('./api.js');
    const { ConfigManager } = require('./config.js');

    const cw = getActiveChannelWrapper(); const headerTitle = cw ? cw.querySelector('.usersOnlineTitle') : null;
    if (!headerTitle) return;
    headerTitle.style.display = 'flex'; headerTitle.style.alignItems = 'center';

    if (!headerTitle.querySelector('.cerb-settings-btn')) {
        const btn = document.createElement('span'); btn.className = 'cerb-settings-btn'; btn.title = t('btnTitle');
        btn.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:block;"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';
        Object.assign(btn.style, { cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '22px', height: '22px', marginLeft: 'auto', marginRight: '8px', opacity: '0.8', transition: 'opacity 0.2s' });
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            dismissSettingsOnboardingHint();
            const panel = document.getElementById('cerberusPanel');
            if (panel) {
                panel.style.display = panel.style.display === 'none' ? 'flex' : 'none';
                if (panel.style.display === 'flex') clampFloatingWindow(panel, { centerIfUnpositioned: true });
            }
        });
        headerTitle.appendChild(btn);
    }

    const rankingsEnabled = ConfigManager.getSetting('rankings.masterEnabled') !== false;
    const showRankBtn = rankingsEnabled && ConfigManager.getSetting('chatUserInfo.showNumericRanks') === true;
    const existingSyncBtn = headerTitle.querySelector('.cerb-sync-btn');
    const gameId = getActiveGameId(FCADE);
    const remainingMs = 1800000 - (Date.now() - (RankCache.data[gameId]?.lastUpdate || 0));
    const isLocked = remainingMs > 0;

    if (showRankBtn) {
        if (!existingSyncBtn) {
            const syncBtn = document.createElement('button'); syncBtn.className = 'cerb-sync-btn';
            syncBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg>';
            Object.assign(syncBtn.style, { cursor: 'pointer', background: 'transparent', border: 'none', borderRadius: '50%', width: '28px', height: '28px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', outline: 'none', padding: '0', marginRight: '5px', transition: 'background 0.2s' });
            setSyncBtnState(syncBtn, isLocked, remainingMs);
            syncBtn.addEventListener('mouseenter', () => {
                if (RankCache.isSyncing) return;
                const cId = getActiveGameId(FCADE);
                const rem = cId ? (1800000 - (Date.now() - (RankCache.data[cId]?.lastUpdate || 0))) : 0;
                setSyncBtnState(syncBtn, rem > 0, rem);
            });
            syncBtn.addEventListener('click', (e) => { e.stopPropagation(); if (RankCache.isSyncing) RankCache.cancelSync(); else { const cId = getActiveGameId(FCADE); if (cId) RankCache.syncRankings(cId); } });
            headerTitle.insertBefore(syncBtn, headerTitle.querySelector('.cerb-settings-btn'));
        } else if (!RankCache.isSyncing) {
            // [CERBERUS] Multi-Room Fix: Always refresh lock state (different rooms have different games)
            setSyncBtnState(existingSyncBtn, isLocked, remainingMs);
        }
    } else if (existingSyncBtn) existingSyncBtn.remove();

    syncSettingsOnboardingHint();
}

function injectSidebarSearch() {
    const { getActiveChannelWrapper } = require('./utils.js');
    const { updateFilterShield, updateSidebarScope, hookUsersListVm, flushAllUsersListRebuilds } = require('./chat.js');
    const { ConfigManager } = require('./config.js');

    const cw = getActiveChannelWrapper(); const headerTitle = cw ? cw.querySelector('.usersOnlineTitle') : null;
    if (!headerTitle) return;
    if (cw) hookUsersListVm(cw.querySelector('.usersListToolbar') || cw.querySelector('.usersListWrapper'));
    const sidebarParent = headerTitle.parentNode;
    if (!sidebarParent.querySelector('.cerb-player-search-container')) {
        const container = document.createElement('div'); container.className = 'cerb-player-search-container';
        Object.assign(container.style, { padding: '6px 12px', background: 'rgba(0,0,0,0.15)', borderBottom: '1px solid rgba(255,255,255,0.05)', flexShrink: '0', width: '100%', boxSizing: 'border-box', display: 'flex', alignItems: 'center', position: 'relative' });
        const input = document.createElement('input'); input.type = 'text'; input.className = 'cerb-player-search-input'; input.placeholder = t('sidebar.search');
        Object.assign(input.style, { width: '100%', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '4px', color: '#fff', padding: '5px 24px 5px 8px', fontSize: '12px', outline: 'none', boxSizing: 'border-box', transition: 'border-color 0.2s' });

        const clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.className = 'cerb-player-search-clear';
        clearBtn.innerHTML = '×';
        clearBtn.title = t('sidebar.clearSearch') || 'Clear search';
        Object.assign(clearBtn.style, { position: 'absolute', right: '18px', background: 'none', border: 'none', color: '#94a3b8', fontSize: '16px', lineHeight: '1', cursor: 'pointer', padding: '0', display: 'none', alignItems: 'center', justifyContent: 'center', width: '16px', height: '16px', outline: 'none' });

        const triggerClear = () => {
            input.value = '';
            clearBtn.style.display = 'none';
            window.CerberusState.sidebarSearchTerm = '';
            window.CerberusState.sidebarFreezeUntil = 0;
            if (typeof flushAllUsersListRebuilds === 'function') flushAllUsersListRebuilds();
            updateFilterShield();
            if (window.CerberusFCADE && ConfigManager.getRuntimeConfig()) {
                const cwl = getActiveChannelWrapper();
                if (cwl) updateSidebarScope(cwl.querySelector('.usersListWrapper'), window.CerberusFCADE, ConfigManager.getRuntimeConfig());
            }
        };

        clearBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            triggerClear();
            input.focus();
        });

        input.addEventListener('focus', () => {
            window.CerberusState.sidebarSearchFocused = true;
            input.style.borderColor = 'var(--mainColor-light, #667eea)';
        });
        input.addEventListener('blur', () => {
            window.CerberusState.sidebarSearchFocused = false;
            input.style.borderColor = 'rgba(255,255,255,0.1)';
            if (!window.CerberusState.sidebarSearchTerm) {
                if (typeof flushAllUsersListRebuilds === 'function') flushAllUsersListRebuilds();
            }
        });
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && input.value) {
                triggerClear();
                input.blur();
            }
        });
        let searchDebounce;
        input.addEventListener('input', (e) => {
            const val = e.target.value.toLowerCase().trim();
            clearBtn.style.display = val ? 'flex' : 'none';
            if (!val) {
                clearTimeout(searchDebounce);
                triggerClear();
                return;
            }
            window.CerberusState.sidebarFreezeUntil = Date.now() + 1500;
            clearTimeout(searchDebounce);
            searchDebounce = setTimeout(() => {
                window.CerberusState.sidebarSearchTerm = val;
                window.CerberusState.sidebarFreezeUntil = Date.now() + 1200;
                updateFilterShield();
                if (window.CerberusFCADE && ConfigManager.getRuntimeConfig()) {
                    const cwl = getActiveChannelWrapper();
                    if (cwl) updateSidebarScope(cwl.querySelector('.usersListWrapper'), window.CerberusFCADE, ConfigManager.getRuntimeConfig());
                }
            }, 250);
        });
        container.appendChild(input);
        container.appendChild(clearBtn);
        headerTitle.parentNode.insertBefore(container, headerTitle.nextSibling);
    }
}

function syncMuteFab(btn) {
    const { ConfigManager } = require('./config.js');
    const checkbox = document.getElementById('chatMuted');
    const isMuted = checkbox ? checkbox.checked : (ConfigManager.getSetting('chatUserInfo.chatMuted') === true);
    const targetMuted = isMuted ? 'true' : 'false';
    const targetText = isMuted ? t('motd.resumeChat') : t('motd.muteChat');
    if (btn.dataset.muted !== targetMuted) btn.dataset.muted = targetMuted;
    if (btn.innerText !== targetText) btn.innerText = targetText;
}

function syncQueueFab(btn) {
    if (!btn) return;
    const isLive = window.CerberusState && window.CerberusState.liveMasterOn;
    const targetLive = isLive ? 'true' : 'false';
    const targetText = isLive ? t('queue.fabLiveOn') : t('queue.fabLiveOff');
    if (btn.dataset.live !== targetLive) btn.dataset.live = targetLive;
    if (btn.innerText !== targetText) btn.innerText = targetText;
}

function getOrCreateFabsContainer(chatWrapper) {
    let container = chatWrapper.querySelector('.cerb-fabs-container');
    if (!container) {
        container = document.createElement('div');
        container.className = 'cerb-fabs-container';
        chatWrapper.appendChild(container);
    }
    return container;
}

function injectMuteChatFab(chatWrapper) {
    const { ConfigManager } = require('./config.js');
    const fabsContainer = getOrCreateFabsContainer(chatWrapper);
    let muteBtn = fabsContainer.querySelector('.cerb-mute-chat-fab');
    const checkbox = document.getElementById('chatMuted');

    const shouldBeMuted = ConfigManager.getSetting('chatUserInfo.chatMuted') === true;
    if (checkbox && checkbox.checked !== shouldBeMuted) {
        checkbox.click();
    }

    if (checkbox && !checkbox._cerbChangeAttached) {
        checkbox._cerbChangeAttached = true;
        checkbox.addEventListener('change', () => {
            ConfigManager.updateSetting('chatUserInfo.chatMuted', checkbox.checked);
            document.querySelectorAll('.cerb-mute-chat-fab').forEach(syncMuteFab);
        });
    }

    if (!muteBtn) {
        muteBtn = document.createElement('button');
        muteBtn.className = 'cerb-mute-chat-fab cerb-fab-btn';
        syncMuteFab(muteBtn);
        muteBtn.addEventListener('click', () => {
            const cb = document.getElementById('chatMuted');
            if (cb) {
                cb.click();
                ConfigManager.updateSetting('chatUserInfo.chatMuted', cb.checked);
            }
            document.querySelectorAll('.cerb-mute-chat-fab').forEach(syncMuteFab);
        });
        fabsContainer.appendChild(muteBtn);
    } else {
        syncMuteFab(muteBtn);
    }
}

function injectUIEnhancements() {
    bindNativeNotificationsUI();
    const { getActiveChannelWrapper, executeChatCommand, isNewerVersion } = require('./utils.js');
    const { ConfigManager } = require('./config.js');
    const { CerberusData, PLAYER_TAG_DEFS } = require('./state.js');
    const { CURRENT_VERSION } = require('./constants.js');

    const cw = getActiveChannelWrapper(); const chatWrapper = cw ? cw.querySelector('.chatWrapper') : null;
    if (!chatWrapper) return;

    const fabsContainer = getOrCreateFabsContainer(chatWrapper);

    let clearBtn = fabsContainer.querySelector('.cerb-clear-chat-fab');
    if (!clearBtn) {
        clearBtn = document.createElement('button');
        clearBtn.className = 'cerb-clear-chat-fab cerb-fab-btn';
        clearBtn.innerHTML = t('motd.clearChat');
        clearBtn.addEventListener('click', () => executeChatCommand('/clear'));
        fabsContainer.appendChild(clearBtn);
    }

    injectMuteChatFab(chatWrapper);

    const qEnabled = ConfigManager.getSetting('liveQueue.enabled') === true;
    let queueBtn = fabsContainer.querySelector('.cerb-queue-fab');
    const existingWindow = document.getElementById('cerberusQueueWindow');
    if (qEnabled) {
        if (!queueBtn) {
            queueBtn = document.createElement('button');
            queueBtn.className = 'cerb-queue-fab cerb-fab-btn';
            syncQueueFab(queueBtn);
            queueBtn.addEventListener('click', () => {
                const panel = document.getElementById('cerberusQueueWindow');
                if (panel) {
                    panel.style.display = panel.style.display === 'none' ? 'flex' : 'none';
                    if (panel.style.display === 'flex') { renderQueueList(); clampFloatingWindow(panel); }
                }
            });
            fabsContainer.appendChild(queueBtn);
        } else {
            syncQueueFab(queueBtn);
        }
        createQueuePanel();
    } else {
        if (queueBtn) queueBtn.remove();
        if (existingWindow) existingWindow.remove();
    }

    const simEnabled = ConfigManager.getSetting('rankings.enableSimulator') === true;
    let simBtn = fabsContainer.querySelector('.cerb-sim-fab');
    if (simEnabled) {
        if (!simBtn) {
            simBtn = document.createElement('button');
            simBtn.className = 'cerb-sim-fab cerb-fab-btn';
            simBtn.innerHTML = t('elo.simFab') || 'Simulador FT';
            simBtn.addEventListener('click', () => {
                const panel = document.getElementById('cerberusSimulatorWindow');
                if (panel) {
                    panel.style.display = panel.style.display === 'none' ? 'flex' : 'none';
                    if (panel.style.display === 'flex') clampFloatingWindow(panel, { centerIfUnpositioned: true });
                }
            });
            fabsContainer.appendChild(simBtn);
        }
        createSimulatorPanel();
    } else {
        if (simBtn) simBtn.remove();
        const existingSimWindow = document.getElementById('cerberusSimulatorWindow');
        if (existingSimWindow) existingSimWindow.style.display = 'none';
    }

    updateMotdNotices(chatWrapper);
}

function injectUpdateBanners(targetChatWrapper) {
    const { CerberusData } = require('./state.js');
    const { isNewerVersion, getResolvedLanguage } = require('./utils.js');

    const latestVer = CerberusData.latestVersion;
    const isActive = Boolean(
        latestVer &&
        isNewerVersion(latestVer, CURRENT_VERSION) &&
        CerberusData.dismissedUpdateVersion !== latestVer
    );

    const chatWrappers = targetChatWrapper
        ? [targetChatWrapper]
        : Array.from(document.querySelectorAll('.chatWrapper'));

    if (!isActive) {
        if (!targetChatWrapper) {
            document.querySelectorAll('.cerb-update-banner').forEach(el => el.remove());
        }
        chatWrappers.forEach(cw => {
            if (!cw) return;
            cw.classList.remove('cerb-has-update-banner');
            const existing = cw.querySelector('.cerb-update-banner');
            if (existing) existing.remove();
        });
        return;
    }

    const currentLang = getResolvedLanguage();
    const dlUrl = isSafeHttpsUrl(CerberusData.downloadUrl) ? CerberusData.downloadUrl.trim() : 'https://cerberus-br.github.io/FightcadePlus';
    const safeVer = escapeHtml(latestVer);
    const safeDlUrl = escapeHtml(dlUrl);
    const safeHomeUrl = escapeHtml('https://cerberus-br.github.io/FightcadePlus');
    const dismissLabel = escapeHtml(t('motd.dismissUpdate'));

    chatWrappers.forEach(cw => {
        if (!cw) return;
        cw.classList.add('cerb-has-update-banner');
        let banner = cw.querySelector('.cerb-update-banner');
        if (banner && banner.dataset.version === latestVer && banner.dataset.lang === currentLang) return;

        if (!banner) {
            banner = document.createElement('div');
            banner.className = 'cerb-update-banner';
            cw.insertBefore(banner, cw.firstChild);
        }
        banner.dataset.version = latestVer;
        banner.dataset.lang = currentLang;
        banner.innerHTML = `
            <div class="cerb-update-info">
                <span>\u2B06\uFE0F <b>${escapeHtml(t('motd.updateAvail'))} v${safeVer}</b></span>
                <a class="cerb-update-link download" href="${safeDlUrl}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('motd.download'))}</a>
                <a class="cerb-update-link details" href="${safeHomeUrl}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('motd.moreDetails'))}</a>
            </div>
            <button type="button" class="cerb-update-close" title="${dismissLabel}" aria-label="${dismissLabel}">\u2715</button>
        `;
        const closeBtn = banner.querySelector('.cerb-update-close');
        if (closeBtn) {
            closeBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                CerberusData.dismissUpdateVersion(latestVer);
                injectUpdateBanners();
            });
        }
    });
}

function updateMotdNotices(chatWrapper, activeGameId) {
    if (!chatWrapper) return;
    injectUpdateBanners(chatWrapper);

    const motdWrapper = chatWrapper.querySelector('.messageWrapper.motd');
    if (!motdWrapper) return;

    const { CerberusData, PLAYER_TAG_DEFS } = require('./state.js');
    const { resolveNoticeLocale, getActiveGameId } = require('./utils.js');
    const { ConfigManager } = require('./config.js');

    const blocksContainer = motdWrapper.querySelector('.blocksContainer') || motdWrapper;

    // Remote Notices from version.json
    blocksContainer.querySelectorAll('.cerb-motd-remote-notice').forEach(el => el.remove());

    if (Array.isArray(CerberusData.remoteNotices) && CerberusData.remoteNotices.length > 0) {
        const { getResolvedLanguage } = require('./utils.js');
        const currentLang = getResolvedLanguage();
        const gameId = activeGameId || (typeof getActiveGameId === 'function' ? getActiveGameId() : null);

        CerberusData.remoteNotices.forEach(notice => {
            if (!notice) return;
            if (notice.gameId && notice.gameId !== 'all' && notice.gameId !== gameId) return;

            const resolved = resolveNoticeLocale(notice, currentLang);
            if (!resolved || !resolved.text) return;

            const noticeEl = document.createElement('div');
            noticeEl.className = `cerb-motd-remote-notice ${resolved.style || 'info'}`;
            if (resolved.id) noticeEl.dataset.cerbNoticeId = resolved.id;

            const textSpan = document.createElement('span');
            textSpan.textContent = resolved.text;
            noticeEl.appendChild(textSpan);

            if (resolved.link && isSafeHttpsUrl(resolved.link)) {
                const linkEl = document.createElement('a');
                linkEl.href = resolved.link.trim();
                linkEl.target = '_blank';
                linkEl.rel = 'noopener noreferrer';
                linkEl.textContent = resolved.linkLabel || (currentLang === 'pt' ? 'Mais detalhes' : (currentLang === 'es' ? 'Más detalles' : 'More details'));
                noticeEl.appendChild(linkEl);
            }

            blocksContainer.appendChild(noticeEl);
        });
    }
}

// [CERBERUS] Multi-Room Fix: Immediate UI refresh on channel tab switch
function onChannelSwitch(FCADE) {
    const { ConfigManager } = require('./config.js');
    const { attachMultiObservers, fullChatScanScoped, updateSidebarScope, updateFilterShield } = require('./chat.js');

    // Hide any open profile popup or help tooltip from the previous channel
    hideProfilePopups();
    hideHelpPopover();

    // Reset sidebar search to avoid cross-room filter leaking
    window.CerberusState.sidebarSearchTerm = '';
    window.CerberusState.sidebarSearchFocused = false;
    window.CerberusState.sidebarFreezeUntil = 0;
    document.querySelectorAll('.cerb-player-search-input').forEach(inp => { inp.value = ''; });
    document.querySelectorAll('.cerb-player-search-clear').forEach(btn => { btn.style.display = 'none'; });
    const { flushAllUsersListRebuilds } = require('./chat.js');
    if (typeof flushAllUsersListRebuilds === 'function') flushAllUsersListRebuilds();

    // Refresh header buttons (sync state recalculated for new game)
    injectHeaderButtons(FCADE);
    injectSidebarSearch();
    injectUIEnhancements();
    updateFilterShield();

    // Run a full scan on the newly visible room
    const runtimeConfig = ConfigManager.getRuntimeConfig();
    if (runtimeConfig) {
        attachMultiObservers(FCADE, runtimeConfig);
        const { getActiveChannelWrapper } = require('./utils.js');
        const cw = getActiveChannelWrapper();
        if (cw) {
            fullChatScanScoped(cw, FCADE, runtimeConfig);
            const sidebar = cw.querySelector('.usersListWrapper');
            if (sidebar) updateSidebarScope(sidebar, FCADE, runtimeConfig);
        }
    }
}

module.exports = {
    injectStyles, createControlPanel, createQueuePanel, renderQueueList, createSimulatorPanel,
    applyReputationStyleChat, applyReputationStyleList, applyReputationStyleMatch,
    addReputationControlsToElement, unlockColorThemes, applyTheme, formatSyncRemaining, setSyncBtnState,
    injectHeaderButtons, injectSidebarSearch, injectUIEnhancements, injectUpdateBanners, updateMotdNotices, onChannelSwitch, createFlagElement,
    createPingElement, createRankElement, createPingTextElement, updatePingTextElement, getPingVisualInfo, resolvePingNetType, createStatusElement, createRankBadge, createPositionDeltaElement, createTagDotElement, updateTagDotElement, syncGuardAvatarIndicator,
    getRankBadgeIcon, getRankBadgeText,
    applyDevBadge, createChatTriggerElement, openSelfProfileMenu, openPlayerProfileCard,
    showAutoRejectToast, showFavoritePlayerToast, showSyncToast,
    recordNativeNotification, syncNativeNotificationsSection, bindNativeNotificationsUI
};
