// cerberus/fbneo_skin.js
// Gerencia os modelos visuais do OSD do FBNeo (ranks, backgrounds e fontes)

const fs = require('fs');
const path = require('path');

const dataUrlCache = new Map();

function resolveAssetsBase() {
    const bundled = path.join(__dirname, 'fbneo_ui');
    if (fs.existsSync(bundled)) {
        return {
            ranks: path.join(bundled, 'ranks'),
            backgrounds: path.join(bundled, 'backgrounds'),
            fonts: path.join(bundled, 'fonts')
        };
    }
    const repoGuard = path.resolve(__dirname, '..', '..', 'fbneo_guard');
    return {
        ranks: path.join(repoGuard, 'ui_ranks'),
        backgrounds: path.join(repoGuard, 'ui_backgrounds'),
        fonts: path.join(repoGuard, 'ui_fonts')
    };
}

function resolveFbneoUiDir() {
    // 1. Layout instalado: <Fightcade>\fc2-electron\resources\app\inject\plugins\cerberus -> <Fightcade>\emulator\fbneo\ui
    const installed = path.resolve(__dirname, '..', '..', '..', '..', '..', '..', 'emulator', 'fbneo', 'ui');
    if (fs.existsSync(path.dirname(installed))) return installed;

    // 2. Layout de desenvolvimento no repositório: <repo>\plugins\cerberus -> <repo>\emulator\fbneo\ui
    const repoDev = path.resolve(__dirname, '..', '..', 'emulator', 'fbneo', 'ui');
    return repoDev;
}

function formatModelLabel(id) {
    if (!id) return '';
    if (id.toLowerCase() === 'original') return 'Original';
    if (id.includes(' ')) return id;
    return id
        .split(/[-_]+/)
        .filter(Boolean)
        .map(w => (w.toLowerCase() === 'rgb' ? 'RGB' : w.charAt(0).toUpperCase() + w.slice(1)))
        .join(' ');
}

function listSubdirs(dirPath) {
    if (!fs.existsSync(dirPath)) return [];
    let entries = [];
    try {
        entries = fs.readdirSync(dirPath, { withFileTypes: true });
    } catch (e) {
        return [];
    }
    return entries
        .filter(d => d.isDirectory())
        .map(d => d.name)
        .sort((a, b) => {
            if (a === 'original') return -1;
            if (b === 'original') return 1;
            return a.localeCompare(b);
        });
}

function fileToDataUrl(filePath) {
    if (!filePath) return '';
    if (dataUrlCache.has(filePath)) return dataUrlCache.get(filePath);
    try {
        if (!fs.existsSync(filePath)) return '';
        const buf = fs.readFileSync(filePath);
        const url = 'data:image/png;base64,' + buf.toString('base64');
        dataUrlCache.set(filePath, url);
        return url;
    } catch (e) {
        return '';
    }
}

function listAvailableModels() {
    const base = resolveAssetsBase();

    const ranks = listSubdirs(base.ranks).map(id => {
        const dir = path.join(base.ranks, id);
        const icons = [];
        for (let i = 0; i <= 6; i++) {
            const p = path.join(dir, `rank${i}.png`);
            if (fs.existsSync(p)) icons.push(p);
        }
        return { id, label: formatModelLabel(id), dir, icons };
    });

    const backgrounds = listSubdirs(base.backgrounds).map(id => {
        const dir = path.join(base.backgrounds, id);
        return {
            id,
            label: formatModelLabel(id),
            dir,
            backgroundPath: path.join(dir, 'background.png'),
            spectatorsPath: path.join(dir, 'spectators.png')
        };
    });

    const fonts = listSubdirs(base.fonts).map(id => {
        const dir = path.join(base.fonts, id);
        const previewPath = path.join(dir, 'preview.png');
        return {
            id,
            label: formatModelLabel(id),
            dir,
            previewPath: fs.existsSync(previewPath) ? previewPath : ''
        };
    });

    return { ranks, backgrounds, fonts };
}

function applyFbneoSkin(selection) {
    const sel = selection || {};
    const uiDir = resolveFbneoUiDir();
    if (!fs.existsSync(uiDir)) {
        return { ok: false, reason: 'dir_not_found', uiDir };
    }

    const base = resolveAssetsBase();
    let copiedCount = 0;

    try {
        // 1. Ranks (rank0.png .. rank6.png)
        if (sel.rank) {
            const rankDir = path.join(base.ranks, sel.rank);
            if (fs.existsSync(rankDir)) {
                for (let i = 0; i <= 6; i++) {
                    const src = path.join(rankDir, `rank${i}.png`);
                    if (fs.existsSync(src)) {
                        fs.copyFileSync(src, path.join(uiDir, `rank${i}.png`));
                        copiedCount++;
                    }
                }
            }
        }

        // 2. Background + Spectators
        if (sel.background) {
            const bgDir = path.join(base.backgrounds, sel.background);
            if (fs.existsSync(bgDir)) {
                for (const fname of ['background.png', 'spectators.png']) {
                    const src = path.join(bgDir, fname);
                    if (fs.existsSync(src)) {
                        fs.copyFileSync(src, path.join(uiDir, fname));
                        copiedCount++;
                    }
                }
            }
        }

        // 3. Font (font.fnt + font_0.png)
        if (sel.font) {
            const fontDir = path.join(base.fonts, sel.font);
            if (fs.existsSync(fontDir)) {
                for (const fname of ['font.fnt', 'font_0.png']) {
                    const src = path.join(fontDir, fname);
                    if (fs.existsSync(src)) {
                        fs.copyFileSync(src, path.join(uiDir, fname));
                        copiedCount++;
                    }
                }
            }
        }

        return { ok: true, copiedCount, uiDir };
    } catch (err) {
        const isLocked = err && (err.code === 'EBUSY' || err.code === 'EPERM' || err.code === 'EACCES');
        return {
            ok: false,
            reason: isLocked ? 'locked' : 'error',
            error: err ? err.message : String(err),
            uiDir
        };
    }
}

module.exports = {
    resolveAssetsBase,
    resolveFbneoUiDir,
    formatModelLabel,
    fileToDataUrl,
    listAvailableModels,
    applyFbneoSkin
};
