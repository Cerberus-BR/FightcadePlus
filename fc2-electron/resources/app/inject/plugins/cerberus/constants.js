// cerberus/constants.js

const AVAILABLE_COUNTRIES = {
    'BR': 'Brazil', 'AR': 'Argentina', 'BO': 'Bolivia', 'UY': 'Uruguay',
    'CL': 'Chile', 'PE': 'Peru', 'CO': 'Colombia', 'MX': 'Mexico',
    'US': 'United States', 'CA': 'Canada', 'JP': 'Japan', 'KR': 'South Korea',
    'CN': 'China', 'FR': 'France', 'DE': 'Germany', 'GB': 'United Kingdom',
    'IT': 'Italy', 'ES': 'Spain', 'PT': 'Portugal', 'RU': 'Russia',
    'AU': 'Australia', 'NZ': 'New Zealand', 'IN': 'India', 'TH': 'Thailand',
    'PH': 'Philippines', 'ID': 'Indonesia', 'MY': 'Malaysia', 'SG': 'Singapore',
    'VN': 'Vietnam', 'TR': 'Turkey', 'SA': 'Saudi Arabia', 'AE': 'UAE',
    'ZA': 'South Africa', 'EG': 'Egypt', 'NG': 'Nigeria', 'MA': 'Morocco',
    'DZ': 'Algeria', 'PK': 'Pakistan', 'HK': 'Hong Kong', 'XX': 'Outros / Desconhecidos'
};

const COUNTRY_NAME_TO_CODE = Object.fromEntries(
    Object.entries(AVAILABLE_COUNTRIES).map(([code, name]) => [name, code])
);

const defaultConfig = {
    language: 'auto',
    autoJoin: { enabled: true, channelId: '' },
    countryFilter: { enabled: false, autoReject: false, autoRejectNotify: true, autoRejectToast: true },
    ftFilter: {
        enabled: false,
        autoReject: true,
        allowFt2: true,
        allowFt3: true,
        allowFt5: true,
        allowFt10: true,
        allowFt20: true,
        allowCasual: true
    },
    pingFilter: { enabled: false, maxPingMs: 150, autoReject: true, hideHighPing: false },
    rankings: { masterEnabled: true, autoSync: true, limit: 900, minRankToAccept: 0, autoRejectBelowMin: false, enableElo: false, enableSimulator: false, defaultFt: 5 },
    chatUserInfo: {
        masterEnabled: true, enableStatus: true, enableFlag: true, enableRank: true,
        showNumericRanks: true, enablePingText: true, enablePingBars: true,
        replacePingBarWithText: true, enableReputation: true, hideNegativeMessages: false,
        autoRejectNegative: true, unlockColorThemes: true, blurMode: 'none', challengeSound: 'native',
        notifyFavoriteJoin: true, favoriteJoinSound: 'pop',
        chatMuted: false
    },
    liveQueue: {
        enabled: false, keyword: '!join', limit: 10, streamerNick: '',
        autoReply: false, promoEnabled: false,
        promoMessage: '`[AO VIVO]` *Venham jogar e participar da live!*\nDigite: `!join` no chat para entrar na fila.\nAssista em: `https://www.youtube.com/channel/UCHLOCrvPfeS8J4T8k5qpYwQ`',
        streamScoreEnabled: false,
        autoResetOffsetOnNewMatch: false,
        winnerStaysEnabled: false,
        exportQueueTxt: false,
        obsOverlayEnabled: false,
        obsOverlayTheme: 'arcade_cyber',
        obsOverlayPort: 47391,
        obsOverlayShowSubbar: false,
        obsOverlayAutoHide: false,
        obsOverlayCustomLabel: '',
        obsFrameCamRatio: '16:9',
        obsFrameMiddleMode: 'queue',
        obsFrameCustomSubMode: 'text',
        obsFrameCustomHeader: 'AVISOS DA LIVE',
        obsFrameCustomPill: 'INFO',
        obsFrameCustomText: '',
        obsFrameCamName: '',
        obsFrameBrandTitle: 'FIGHTCADEPLUS',
        obsFrameBrandSub: 'STREAM EDITION',
        obsFrameSocial1: '',
        obsFrameSocial2: '',
        obsFrameSocial3: '',
        obsFrameFooterText: '',
        obsFrameHideLogo: false
    },
    performance: {
        lowPowerOnBlur: true
    },
    fbneoUi: {
        rank: 'original',
        background: 'original',
        font: 'original'
    },
    onboarding: {
        settingsHintDismissed: false
    }
};

module.exports = {
    CURRENT_VERSION: "3.1.2",
    AVAILABLE_COUNTRIES,
    COUNTRY_NAME_TO_CODE,
    defaultConfig
};