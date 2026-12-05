const fs = require('fs');
const path = require('path');

const getPluginsDisabledState = () => {
    try {
        const configPath = path.join(__dirname, 'plugins', 'config.json');
        if (fs.existsSync(configPath)) {
            const content = fs.readFileSync(configPath, 'utf8');
            try {
                const config = JSON.parse(content);
                return config.masterSwitchDisabled === true;
            } catch (e) {
                const match = content.match(/"masterSwitchDisabled"\s*:\s*(true|false)/);
                if (match) return match[1] === 'true';
            }
        }
    } catch (e) {
        console.error('[FC2 Injector] Error reading config.json:', e);
    }
    return false;
};

const setPluginsDisabledState = (disabled) => {
    try {
        const pluginsDir = path.join(__dirname, 'plugins');
        if (!fs.existsSync(pluginsDir)) {
            fs.mkdirSync(pluginsDir, { recursive: true });
        }
        
        const configPath = path.join(pluginsDir, 'config.json');
        let config = null;
        if (fs.existsSync(configPath)) {
            const content = fs.readFileSync(configPath, 'utf8');
            if (content.trim()) {
                try {
                    const parsed = JSON.parse(content);
                    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                        config = parsed;
                    }
                } catch (_) {
                    // Fall back to rewriting clean JSON below
                }
            }
        }

        const nextConfig = config ? { ...config, masterSwitchDisabled: Boolean(disabled) } : { masterSwitchDisabled: Boolean(disabled) };
        const jsonPayload = JSON.stringify(nextConfig, null, 4);
        const tmpPath = `${configPath}.tmp`;
        try {
            fs.writeFileSync(tmpPath, jsonPayload, 'utf8');
            fs.renameSync(tmpPath, configPath);
        } catch (_) {
            try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath); } catch (__) {}
            fs.writeFileSync(configPath, jsonPayload, 'utf8');
        }
    } catch (e) {
        console.error('[FC2 Injector] Error saving config.json:', e);
    }
};

const getToggleLabel = () => {
    const lang = (typeof navigator !== 'undefined' && (navigator.language || navigator.userLanguage) || 'en').toLowerCase();
    if (lang.startsWith('pt')) return 'Desativar Todos os Plugins (Requer Reiniciar)';
    if (lang.startsWith('es')) return 'Desactivar Todos los Plugins (Requiere Reiniciar)';
    return 'Disable All Plugins (Requires Restart)';
};

// Inject the Master Switch UI into native Fightcade settings
const injectMasterSwitchUI = () => {
    if (window._fc2MasterSwitchAttached) return;
    window._fc2MasterSwitchAttached = true;

    const tryInject = (muteChatOption) => {
        if (!muteChatOption || document.getElementById('fc2PluginsToggle')) return;

        const muteContainer = muteChatOption.closest('.option');
        if (muteContainer && muteContainer.parentNode) {
            const isDisabled = getPluginsDisabledState();

            const dataVAttr = Array.from(muteChatOption.attributes).find(attr => attr.name.startsWith('data-v-'))?.name || '';
            const dataV = dataVAttr ? ` ${dataVAttr}=""` : '';

            const toggleDiv = document.createElement('div');
            toggleDiv.className = 'option';
            if (dataVAttr) toggleDiv.setAttribute(dataVAttr, '');

            toggleDiv.innerHTML = `
                    <div${dataV} class="title" style="color: #ff6b6b;">${getToggleLabel()}</div>
                    <div${dataV} class="optionCheckboxWrapper">
                        <input${dataV} type="checkbox" id="fc2PluginsToggle" ${isDisabled ? 'checked' : ''}>
                        <div${dataV} class="optionCheckbox" style="border-color: #ff6b6b;"></div>
                        <label${dataV} for="fc2PluginsToggle"></label>
                    </div>
                `;

            // Inject right above "Temporarily mute chat"
            muteContainer.parentNode.insertBefore(toggleDiv, muteContainer);

            // Prevent click events from bubbling up to Fightcade's global click interceptor
            toggleDiv.addEventListener('click', (e) => {
                e.stopPropagation();
            });

            const toggleInput = toggleDiv.querySelector('#fc2PluginsToggle');
            if (toggleInput) {
                toggleInput.addEventListener('change', (e) => {
                    setPluginsDisabledState(e.target.checked);
                });
            }
        }
    };

    tryInject(document.querySelector('input#chatMuted'));

    const observer = new MutationObserver((mutations) => {
        if (document.hidden || document.getElementById('fc2PluginsToggle')) return;
        for (const mut of mutations) {
            const mutTarget = mut.target;
            if (mutTarget?.nodeType === 1 && mutTarget.closest?.('.chatContent, .usersListWrapper, .matchesList, .notificationsSection')) {
                continue;
            }
            for (const node of mut.addedNodes) {
                if (!node || node.nodeType !== 1) continue;
                const muteChatOption = (node.tagName === 'INPUT' && node.id === 'chatMuted')
                    ? node
                    : (node.querySelector ? node.querySelector('input#chatMuted') : null);
                if (muteChatOption) {
                    tryInject(muteChatOption);
                    return;
                }
            }
        }
    });

    if (document.body) {
        observer.observe(document.body, { childList: true, subtree: true });
    }
};

const loadPlugins = async (FCADE) => {
    const pluginsDir = path.join(__dirname, 'plugins');
    
    // Safeguard: do not break if the folder does not exist
    if (!fs.existsSync(pluginsDir)) return;

    try {
        // Async I/O: do not block the Main Thread; load regular .js files in deterministic order
        const entries = await fs.promises.readdir(pluginsDir, { withFileTypes: true });
        const pluginFiles = entries
            .filter(entry => entry.isFile() && entry.name.endsWith('.js'))
            .map(entry => entry.name)
            .sort((a, b) => a.localeCompare(b));

        for (const file of pluginFiles) {
            try {
                require(path.join(pluginsDir, file))(FCADE);
            } catch (error) {
                console.error(`[FC2 Injector] Error loading plugin "${file}":`, error);
            }
        }
    } catch (err) {
        console.error('[FC2 Injector] Failed to read plugins directory:', err);
    }
};

const waitForVue = (callback, attempt = 0) => {
    const appElement = document.querySelector('#app');
    if (appElement?.__vue__?._data?.global?.setTheme) {
        callback(appElement.__vue__);
    } else if (attempt < 100) {
        setTimeout(() => waitForVue(callback, attempt + 1), 300);
    } else {
        console.warn('[FC2 Injector] Timed out waiting for Fightcade Vue root.');
    }
};

const init = (fcWindow) => {
    if (!fcWindow || fcWindow._fc2InjectorInitialized) return;
    fcWindow._fc2InjectorInitialized = true;
    fcWindow.currentChannel = 0;

    const startDomUi = () => {
        // The Switch UI is always injected, regardless of whether plugins are active or not
        injectMasterSwitchUI();
    };

    if (document.body) {
        startDomUi();
    } else {
        document.addEventListener('DOMContentLoaded', startDomUi, { once: true });
    }

    // If disabled, skip loading plugins cleanly (Minimal Vanilla Overhead)
    if (getPluginsDisabledState()) {
        console.log('[FC2 Injector] All plugins are disabled by user.');
        return; 
    }

    waitForVue((FCADE) => loadPlugins(FCADE));
};

init(window);
