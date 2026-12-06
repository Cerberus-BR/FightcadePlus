<p align="center">
  <img src="/fc2-electron/resources/app/inject/plugins/cerberus/logo.png" alt="Fightcade Plus Logo" width="120" height="120" style="object-fit: contain;" />
</p>

<h1 align="center">FightcadePlus (Plugin)</h1>

<p align="center">
  <img src="https://img.shields.io/badge/Version-3.0.1-blue?style=for-the-badge" alt="Plugin Version" />
  <img src="https://img.shields.io/badge/Plugin-Fightcade_Plus-red?style=for-the-badge" alt="Fightcade Inject" />
  <img src="https://img.shields.io/badge/Languages-EN%20%7C%20PT%20%7C%20ES-green?style=for-the-badge" alt="Languages" />
</p>

A powerful, high-performance plugin injected directly into your Fightcade client. Designed to elevate your gaming, streaming, and community interaction with real-time tools, Elo radar, FT match simulator, customizable filter shields, automated lobbies, 20 custom challenge audio lines, and Obsidian Glass visual tweaks.

🌐 **Project Website**: [https://cerberus-br.github.io/FightcadePlus](https://cerberus-br.github.io/FightcadePlus)

---

## 🗺️ Navigation / Navegação / Navegación

- 🇺🇸 **[English Documentation](#-english)**
  - [FBNeo Guard (v3.0.0)](#-fbneo-guard-v300--anti-cheat--fair-play)
  - [Features](#-features)
  - [Custom Challenge Audios](#-custom-challenger-audio-20-tracks)
  - [Installation](#-download--installation)
  - [Advanced Configuration](#-advanced-configuration-reference)
  - [Support](#-support)
- 🇧🇷 **[Documentação em Português](#-português)**
  - [FBNeo Guard (v3.0.0)](#-fbneo-guard-v300--anti-cheat-e-fair-play)
  - [Funcionalidades](#-funcionalidades)
  - [Sons de Desafio Customizados](#-sons-de-desafio-customizados-20-faixas)
  - [Instalação](#-download-e-instalação)
  - [Configurações Avançadas](#-referência-de-configuração-avançada)
  - [Apoie o Projeto](#-apoio)
- 🇪🇸 **[Documentación en Español](#-español)**
  - [FBNeo Guard (v3.0.0)](#-fbneo-guard-v300--anti-cheat-y-fair-play)
  - [Características](#-características)
  - [Sonidos de Desafío Personalizados](#-sonidos-de-desafío-personalizados-20-pistas)
  - [Instalación](#-descarga-e-instalación)
  - [Configuración Avanzada](#-referencia-de-configuración-avanzada)
  - [Soporte](#-soporte)

---

## 🇺🇸 English

### Welcome to Fightcade Plus

**Fightcade Plus** enhances your Fightcade experience by adding quality-of-life additions, robust tools for streamers, live Elo estimations, interactive FT series simulators, multi-layered challenge filtering, 20 custom voice sound lines, and an Obsidian Glass interface.

🌐 **Project Page**: [https://cerberus-br.github.io/FightcadePlus](https://cerberus-br.github.io/FightcadePlus)

---

### 🚀 Features

#### 🛡️ FBNeo Guard (v3.0.0) — Anti-Freeze, Anti-Lag & Fair Play
- **Why it exists:** In standard Fightcade FBNeo, players can intentionally freeze the match or induce lag spikes by dragging/holding the window title bar (Windows modal loop), opening menus or right-clicking, holding `ALT`, spamming fullscreen toggles (`Alt+Enter` / double-click), or Alt+Tabbing — in addition to hidden Runahead or external memory tools. **FBNeo Guard** (`emulator/fbneo/d3d9.dll`) is a lightweight, open-source proxy DLL for `fcadefbneo.exe` that blocks these freeze/lag exploits while keeping matches running smoothly at 60 FPS, without interfering with offline play or spectators.
- **Key Features:**
  - **Anti-Freeze Window Dragging (60 FPS):** Blocks Windows' native modal move/resize freeze loop (`WM_ENTERSIZEMOVE`, `SC_MOVE`/`SC_SIZE`) and replaces it with a non-blocking top drag bar during ranked matches so moving the window never stalls the match.
  - **Menu & Right-Click Freeze Block:** Disables native menu bar, right-click context menus, loose `ALT` menu triggers, and menu shortcuts during ranked play so players cannot pause or stutter the emulator.
  - **Anti-Lag Fullscreen Cooldown & Focus Alerts:** Enforces a 5-second cooldown on fullscreen/windowed toggling (blocking `Alt+Enter`/double-click lag spam) and notifies the opponent via OSD/chat on display-mode changes, focus loss (`Alt+Tab`), Print Screen, or emulator close (plus double-`ESC` exit confirmation).
  - **P2P Guard Handshake & Lobby Badges:** Verifies if both players have Guard active (`Match Protected • Anti-Cheat Active`), warns when an opponent plays without Guard, and syncs via `guard_events.jsonl` to show the cyan **Guard** ring + shield or amber **Runahead** (`»`) badge on avatars.
  - **Runahead Rejection & Anti-Cheat (Code 104):** Optional **Reject Runahead** in FBNeo's menu closes matches against `ra1`/`ra2` in 10s (hold **SHIFT** to cancel), monitors against unauthorized memory tools (such as Cheat Engine), and supports optional protection in unranked matches (**Enable guard in unranked matches**).
- **How to Use:**
  1. **Install:** Included and checked by default in `Setup-FightcadePlus-3.0.1.exe` (**Install/update FBNeo Guard Anti-Cheat**) and pre-bundled in the portable `.zip` at `emulator/fbneo/d3d9.dll`.
  2. **Play:** Launch ranked matches normally — Guard activates automatically in EN, PT, or ES (does not interfere with offline play or spectators).
  3. **Configure in FBNeo:** Optionally enable **Reject Runahead** or **Enable guard in unranked matches** in the emulator menu. If Windows SmartScreen blocks `emulator/fbneo/d3d9.dll`, right-click it > **Properties** > check **Unblock** (or allow in Windows Security).

#### 👤 Personal Profile Card & Ranking Deltas
- **Dedicated Hover Profile Card (👤)**: Hovering over your own username in the sidebar opens an exclusive golden profile card displaying your current Rank, estimated Elo, rank-up threshold goals, and recent leaderboard position history.
- **Targeted Sync (Top 999)**: The "🔄 Sync My Ranking" option performs a focused page-by-page scan halting immediately upon finding your nick, preserving the active player cache.
- **Leaderboard Position Delta (▲ / ▼ / =)**: Real-time visual tracking of position changes with a compact 10-entry trail on hover.
- **Favorite Player Join Alert**: Socket detection (`onUserJoin`) triggers a themed gold toast and customizable alert chime (Soft Pop, MSN Alert, Mario Coin, or Mute) with a 2-minute cooldown.
- **Anti-Spam Auto-Reject Toast**: Screen toasts for rejected challenges with zero network overhead, accompanied by a 30s global cooldown, 5-minute per-opponent lock, and 3-message cyclic chat rotation.

#### 🏆 Elo Radar & Pre-Match Goals
- **Hybrid Elo Engine (Exact vs Estimated)**:
  - 👑 **Patreon Subscribers ("Ranked Warrior" tier or higher)**: Fightcade officially provides raw numeric ratings in the backend API and post-match chat results. The plugin detects these payloads and reports the **100% exact real Elo** (`source: 'reported'`).
  - 🎮 **Free Users (Non-subscribers)**: Because Fightcade hides numeric Elo for free accounts (displaying only letter ranks E through S and leaderboard position), Cerberus calculates a **continuous high-precision estimate** using a competitive quadratic pyramid curve (`p = 2.0`) over rank boundaries (E: 400–699, D: 700–999, C: 1000–1299, B: 1300–1599, A: 1600–1899, S: 1900–2400).
  - ⚖️ **Historical Boundary Interpolation**: Leverages confirmed tier thresholds (`historicalLastPosition`) from earlier full syncs, ensuring continuous pyramidal accuracy even during partial updates.
- **Dynamic Hover Metas**: Hovering over players in the sidebar or challenge cards reveals target point gains and contextual goals based on the selected FT format.
- **FGC Contextual Insight**: Identifies high-value close matches where even a tight loss awards positive net Elo ("heroic loss").

#### ⚔️ Interactive FT Match Simulator
- **Dedicated Floating Tool (`⚔️`)**: Accessible via the action button or settings panel to simulate any score combination between you and any opponent.
- **Format Support**: Simulates FT2, FT3, FT5, FT10, and FT20 with symmetric Elo delta calculations and a one-click profile auto-fill button.

#### 🛡️ Granular FT Challenge Filter & Auto-Reject
- **Selective Match Modalities**: Filter challenges specifically by match type (FT2, FT3, FT5, FT10, FT20, or Casual/Training).
- **Dual-Layer Interception**: Intercepts challenges at the network socket layer (preventing native audio) and through a DOM mutation observer for visual suppression.
- **Strict Reject Priority**: Negative Reputation > Blocked Country > Minimum Rank > Maximum Ping > FT Format.
- **Fail-Safe Open Guard**: If all format boxes are unchecked or settings corrupt, the filter opens safely to avoid blocking gameplay.
- **Small-Caps Chat Notice**: Sends an anti-spam protected (`🛡️ [ᴀᴜᴛᴏ ʀᴇᴊᴇᴄᴛ]`) notice with a 5-second cooldown.

#### 📶 Connection & Network Intelligence
- **Connection Type Badges**: Real-time identification displaying dedicated icons and colors for **Cable (Ethernet)**, **Wi-Fi** (amber highlight), and **VPN / Relay** (red shield).
- **Ping Displays**: Switch between exact numerical ping in milliseconds or visual latency bars.

#### 🏁 Endgame Summary & Rage Quit Detection
- **Vertical Match Card**: Displays clean point balances won or lost per player upon match conclusion, along with motivational messages.
- **Rage Quit Warning**: Detects forced game disconnections (pulled cables / closed emulators) and triggers an immediate chat alert.

#### 🤖 Streamer Toolkit (Live Queue, Dynamic Score & King of the Hill)
- **Live Queue System:** Let viewers join your challenge queue directly from the Fightcade chat using a customizable command (default: `!join`), with automated welcome messages, a 10-minute promo bot, and streamer self-join protection.
- **Dynamic Stream Score & Offset:** Automatically sums FBNeo's live match score with a configurable manual offset so interrupted or crashed sets can resume cleanly (for example, continuing a `6 × 4` FT10), complete with side swap, a quick **Continue X×Y** button, and optional auto-reset when opponents change.
- **FT Target & Match Point:** Auto-detects the set format from FBNeo's `vs.txt` or lets you override it manually (`FT3`, `FT5`, `FT10`, `FT20`, `FT30`, or any custom value for unranked sets), displaying **Match Point** and set winners in real time.
- **King of the Hill (Winner Stays):** Automatically highlights who is currently playing in the queue, marks losing challengers as played when a set ends or a new opponent enters, tracks the champion's consecutive win streak, and includes dedicated settings toggles to enable or disable each module.

##### 📄 Dynamic `.txt` Files for OBS Studio / Streaming Software
Cerberus generates live `.txt` files inside `<Fightcade>\emulator\fbneo\fightcade\` (created automatically once a match has been opened at least once):

| File | Output / Format | Overlay Use |
| :--- | :--- | :--- |
| `cerberus_p1score.txt` | `0`, `1`, `6`... | Player 1 total score (`FBNeo + Offset`). Mirrors the normal score when Offset is `0`. |
| `cerberus_p2score.txt` | `0`, `1`, `4`... | Player 2 total score (`FBNeo + Offset`). Mirrors the normal score when Offset is `0`. |
| `cerberus_p1name.txt` | `KyoBR` | Player 1 display name (`Auto` from `p1name.txt` or manual override; resets to `Auto` on new match). |
| `cerberus_p2name.txt` | `IoriJP` | Player 2 display name (`Auto` from `p2name.txt` or manual override; resets to `Auto` on new match). |
| `cerberus_vs.txt` | `FT10`, `FT30`, `VS` | Active format label (auto-detected from `vs.txt` or manual FT override). |
| `cerberus_queue.txt` | `1. NickA`<br>`2. NickB` | Waiting challengers list (excludes players currently in the match and already-played entries). |
| `cerberus_next.txt` | `NickA` (or empty) | Next challenger up in the queue. |
| `cerberus_king.txt` | `WinnerNick` (or empty) | Current King of the Hill (Winner Stays) champion. |
| `cerberus_streak.txt` | `0`, `1`, `5`... | Current King's consecutive win streak count. |

**How to use in OBS Studio (or Streamlabs, vMix, etc.):**
1. Add a **Text (GDI+)** source (or **Text (FreeType 2)**) to your scene.
2. Check **Read from file** and select the desired `.txt` file from `<Fightcade>\emulator\fbneo\fightcade\`.
3. Pair `cerberus_p1score.txt` / `cerberus_p2score.txt` with `cerberus_p1name.txt` / `cerberus_p2name.txt` (or native `p1name.txt` / `p2name.txt`) — with Offset at `0` and names in `Auto`, they mirror the live match, and you can override alt-account nicks on the fly until the next set.

#### 💬 Interface & Chat Upgrades
- **Visual Decorations**: Country flags, rank letters (S, A, B, C, D, E), numeric position badges, and connection type indicators.
- **Sidebar Search Bar**: Debounced real-time search box at the top of the user list.
- **Collapsible MOTD / Bulletins**: Server notice banner with support for remote updates and a collapse toggle.
- **Chat Macros**: Instant buttons to Clear, Pause, or Resume chat rendering.

#### 🛡️ Reputation Shield & Privacy
- **Reputation System (👍/👎)**: Upvote friendly rivals (Favorite) or downvote toxic players.
- **Filter Override**: Favorited players bypass all country, ping, and rank block lists.
- **Clean Chat**: Auto-hide chat messages from downvoted players.
- **Blur Mode**: Blur chat histories on screen to protect user privacy during live broadcasts.

#### ⚡ Performance & Eco Mode
- **Low Power on Blur**: Electron throttling reduces CPU and GPU usage automatically whenever Fightcade loses window focus.
- **Obsidian Glass UI**: Modern dark theme with glassmorphism and responsive controls.

---

#### 🔊 Custom Challenger Audio (20 Tracks)

Replace the default Fightcade challenge bell with one of **20 custom high-quality voice/sound lines**:

| ID | Sound Line | Description / Origin |
| :---: | :--- | :--- |
| `01` | **Go, new challenger!** | Energetic arcade announcer call |
| `02` | **A challenger awaits** | Classic fighting game challenge notice |
| `03` | **Step up!** | Competitive hype voice line |
| `04` | **Challenged!** | Direct and punchy voice |
| `05` | **CHAAAALLENGED!** | High-energy hyped shout |
| `06` | **Fight awaits!** | Dramatic match preparation voice |
| `07` | **You have been challenged** | Clear formal announcement |
| `08` | **Challenged** | Neutral tactical voice line |
| `09` | **Whistle** | Sharp sports whistle cue |
| `10` | **CS - Radio OK Lets Go** | Counter-Strike iconic radio cue |
| `11` | **MK - Raiden 1** | Mortal Kombat Raiden battle cry |
| `12` | **MK - Raiden 2** | Mortal Kombat Raiden alternate yell |
| `13` | **RRR - Let the carnage begin!** | Rock n' Roll Racing legendary announcer |
| `14` | **RRR - Bad To The Bone** | Rock n' Roll Racing classic riff cue |
| `15` | **James Brown - Wow** | Iconic funk shout cue |
| `16` | **Chinese Gong** | Deep martial arts gong strike |
| `17` | **Man Screaming Aaaah** | Expressive comedic yell |
| `18` | **Super Mario 64 - let's a go!** | Mario classic game start line |
| `19` | **Mario Coin** | Classic crisp 8-bit coin chime |
| `20` | **MSN Alert** | Nostalgic retro messenger notification |

- **Audio Preview Button (▶️)**: Audition every sound instantly directly in the settings panel before selecting.
- **Silent (Mute)**: Completely disables audio cues for incoming challenges.

---

### 📥 Download & Installation

The recommended method is downloading the pre-configured **Fightcade Plus** installer, featuring **automatic ROM installation** when entering game channels!

- 📥 **[Download Installer (Setup-FightcadePlus-3.0.1.exe)](https://github.com/Cerberus-BR/FightcadePlus/releases/latest)**
- 📦 **[Download Portable (.zip)](https://github.com/Cerberus-BR/FightcadePlus/releases/download/3.0.1/FightcadePlus-3.0.1.zip)**
- 📦 **[Download Portable Lite (.zip)](https://github.com/Cerberus-BR/FightcadePlus/releases/download/3.0.1/FightcadePlus-3.0.1-Lite.zip)**

#### Setup Steps:
1. Download and run `Setup-FightcadePlus-3.0.1.exe` with Fightcade closed (or extract `FightcadePlus-3.0.1.zip` / `FightcadePlus-3.0.1-Lite.zip` to any folder).
2. Launch Fightcade.
3. Click the gear icon (**⚙️**) in the user list header to open Cerberus Settings.

> [!TIP]
> **Portable Version & ROMs**: The compressed `.zip` package does not include game ROMs to keep the download size compact. If you already have game channels open upon logging in, simply **leave the channel and rejoin it** to download the ROMs automatically!

> [!NOTE]
> **Manual Installation**: If updating an existing standalone installation, extract the release archive and overwrite `inject.js` and the `/plugins/` folder inside `fc2-electron/resources/app/inject/`.

#### 🛡️ Windows SmartScreen Notice ("Windows protected your PC")

If Windows Defender SmartScreen shows a blue warning window, this is normal for open-source community installers without costly commercial certificates:

- **Quick Run (10 seconds - Recommended):** Click **"More info"** on the blue SmartScreen prompt, then click **"Run anyway"**.
- **Unblock via File Properties:** Right-click `Setup-FightcadePlus-3.0.1.exe` > **Properties** > check **"Unblock"** at the bottom > click **Apply** > **OK**.
- **FBNeo Guard DLL (`emulator/fbneo/d3d9.dll`):** SmartScreen or Windows Defender may also warn or block the Guard DLL. Right-click `emulator/fbneo/d3d9.dll` > **Properties** > check **"Unblock"** > **Apply** > **OK** (or allow it in Windows Security).
- **Disable SmartScreen in Windows Settings (Optional):** Start Menu > search **Windows Security** > **App & browser control** > **Reputation-based protection settings** > toggle off **"Check apps and files"**.

---

### ⚙️ Advanced Configuration Reference

Settings are stored in `cerberus_config.json` inside the parent plugins directory:

```json
{
  "language": "en", // Interface language ("en" | "pt" | "es")
  "autoJoin": {
    "enabled": true, // Auto-enter favorite room on startup
    "channelId": "sfiii3an" // Target channel ID to auto-join
  },
  "countryFilter": {
    "enabled": false, // Toggle country filter shield
    "autoReject": false, // Auto-decline challenges from blocked countries
    "autoRejectNotify": true // Send chat notification on auto-reject
  },
  "ftFilter": {
    "enabled": false, // Enable granular FT challenge filter
    "autoReject": true, // Auto-decline filtered FT formats
    "allowFt2": true, // Allow First-to-2 matches
    "allowFt3": true, // Allow First-to-3 matches
    "allowFt5": true, // Allow First-to-5 matches
    "allowFt10": true, // Allow First-to-10 matches
    "allowFt20": true, // Allow First-to-20 matches
    "allowCasual": true // Allow Casual / Training matches
  },
  "pingFilter": {
    "enabled": false, // Filter players exceeding latency limit
    "maxPingMs": 150, // Maximum allowed latency threshold
    "autoReject": true, // Auto-reject challenges exceeding maxPingMs
    "hideHighPing": false // Visually conceal high-ping challenge cards
  },
  "rankings": {
    "masterEnabled": true, // Enable rankings module
    "autoSync": true, // Periodic daily background ranking sync
    "limit": 900, // Maximum players to fetch (max 900 recommended)
    "minRankToAccept": 0, // Filter challenges below: 0=All, 1=E, 2=D, 3=C, 4=B, 5=A, 6=S
    "autoRejectBelowMin": false, // Auto-reject filtered rank challenges
    "enableElo": true, // Display estimated Elo points and radar
    "enableSimulator": true, // Enable floating FT match simulator tool
    "defaultFt": 5 // Default FT format for pre-match radar goals
  },
  "chatUserInfo": {
    "masterEnabled": true, // Enable chat visual enhancements
    "enableStatus": true, // Show Online/Away status indicators
    "enableFlag": true, // Show country flags in chat
    "enableRank": true, // Show ranking letters
    "showNumericRanks": true, // Show ranking position badges
    "enablePingText": true, // Show numerical ping values in chat
    "enablePingBars": true, // Show visual latency bars
    "replacePingBarWithText": true, // Replace sidebar bars with ping text
    "enableReputation": true, // Enable reputation system (Favorite/Downvote)
    "hideNegativeMessages": false, // Hide chat messages from downvoted users
    "autoRejectNegative": true, // Auto-reject challenges from downvoted users
    "unlockColorThemes": true, // Unlock premium color UI themes
    "blurMode": "none", // Chat privacy blur ("none" | "all")
    "challengeSound": "custom1", // Sound: "native", "custom1" to "custom20", or "silent"
    "chatMuted": false // Pause incoming chat scrolling
  },
  "liveQueue": {
    "enabled": false, // Enable streamer live queue
    "keyword": "!join", // Command viewers type to enter
    "limit": 10, // Maximum queue capacity
    "streamerNick": "", // Streamer nick (prevents self-joins)
    "autoReply": false, // Chat announcement for new entries
    "promoEnabled": false, // Send promotional messages
    "promoMessage": "[LIVE] Enter queue by typing !join!", // Custom promo text
    "streamScoreEnabled": true, // Generate dynamic stream score .txt files
    "autoResetOffsetOnNewMatch": true, // Reset score offset when opponents change
    "winnerStaysEnabled": true, // King of the Hill (Winner Stays) tracking
    "exportQueueTxt": true // Export cerberus_queue.txt and cerberus_next.txt
  },
  "performance": {
    "lowPowerOnBlur": true // Throttles Electron CPU/GPU when window loses focus
  }
}
```

---

### ☕ Support

- **PayPal (International)**: [Donate via PayPal](https://www.paypal.com/donate/?hosted_button_id=BEPD37AB7XYL4)
- **Ko-Fi / About Tab**: Check the **About** tab inside the Cerberus Settings panel for live support links.

---

## 🇧🇷 Português

### Bem-vindo ao Fightcade Plus

O **Fightcade Plus** eleva sua experiência no Fightcade adicionando melhorias de qualidade de vida, utilitários completos para streamers, Radar de Elo com metas dinâmicas, simulador interativo de FTs, filtros avançados de desafio, 20 opções de áudios customizados e interface moderna em estilo Obsidian Glass.

🌐 **Página do Projeto**: [https://cerberus-br.github.io/FightcadePlus](https://cerberus-br.github.io/FightcadePlus)

---

### 🚀 Funcionalidades

#### 🛡️ FBNeo Guard (v3.0.0) — Anti-Freeze, Anti-Lag e Fair Play
- **Por que existe:** No FBNeo padrão do Fightcade, jogadores mal-intencionados conseguem travar a partida ou gerar lags intencionais segurando/arrastando a barra da janela (loop modal do Windows), abrindo menus ou botão direito, pressionando `ALT`, dando spam de tela cheia (`Alt+Enter` / duplo clique) ou saindo com `Alt+Tab` — além de usar Runahead oculto ou ferramentas externas. O **FBNeo Guard** (`emulator/fbneo/d3d9.dll`) é uma DLL proxy leve e de código aberto para o `fcadefbneo.exe` que bloqueia esses abusos de travamento e lag mantendo o jogo em 60 FPS, sem afetar o modo offline nem espectadores.
- **Funcionalidades:**
  - **Anti-Freeze ao Arrastar Janela (60 FPS):** Bloqueia o loop modal nativo do Windows (`WM_ENTERSIZEMOVE`, `SC_MOVE`/`SC_SIZE`) e o substitui por uma barra superior não-bloqueante nas ranqueadas, garantindo que mover a janela nunca trave a partida.
  - **Bloqueio de Menus e Botão Direito (Anti-Travamento):** Desativa barra de menus nativa, menu de contexto do botão direito, tecla `ALT` solta e atalhos de menu durante partidas ranqueadas para impedir pausas ou engasgos no emulador.
  - **Anti-Lag na Troca de Tela & Alertas de Foco:** Impõe cooldown de 5 segundos na alternância tela cheia/janela (impedindo spam de `Alt+Enter`/duplo clique) e avisa o oponente na tela e no chat ao trocar o modo de tela, perder foco (`Alt+Tab`), tirar Print Screen ou fechar o emulador (com confirmação em duplo `ESC`).
  - **Handshake P2P & Selos no Lobby:** Verifica automaticamente se ambos usam o Guard (`Partida Protegida • Anti-Cheat Ativo`), avisa quando o oponente está sem Guard e sincroniza via `guard_events.jsonl` para exibir o anel ciano + escudo do **Guard** ou o selo âmbar **Runahead** (`»`) nos avatares.
  - **Rejeição de Runahead & Anti-Cheat (Código 104):** A opção **Rejeitar Runahead** no menu do FBNeo fecha partidas contra `ra1`/`ra2` em 10s (segure **SHIFT** para cancelar), monitora ferramentas de memória não autorizadas (como Cheat Engine) e oferece proteção opcional em casuais (**Ativar Guard em partidas unranked**).
- **Como Usar:**
  1. **Instalar:** Já vem incluído e marcado por padrão no `Setup-FightcadePlus-3.0.1.exe` (**Instalar/atualizar FBNeo Guard Anti-Cheat**) e pronto nos pacotes portáteis `.zip` em `emulator/fbneo/d3d9.dll`.
  2. **Jogar:** Entre em partidas ranqueadas normalmente — o Guard ativa sozinho em PT, EN ou ES (não interfere em jogo offline nem no modo espectador).
  3. **Configurar no FBNeo:** Opcionalmente ative **Rejeitar Runahead** ou **Ativar Guard em partidas unranked** no menu do emulador. Se o Windows SmartScreen bloquear `emulator/fbneo/d3d9.dll`, clique com o botão direito > **Propriedades** > marque **Desbloquear** (ou permita na Segurança do Windows).

#### 👤 Perfil Próprio & Indicadores de Variação de Ranking
- **Card de Perfil Contextual (👤)**: Ao passar o mouse sobre seu próprio nick na barra lateral, abre um card exclusivo com seu Rank, Elo estimado, meta de pontuação para a próxima patente e histórico recente.
- **Sincronização Direcionada (Top 999)**: A opção "🔄 Sincronizar Meu Ranking" faz uma busca individual página a página até encontrar o seu usuário, parando imediatamente e preservando o cache da sala.
- **Indicador de Delta de Ranking (▲ / ▼ / =)**: Marcação visual em tempo real de posições ganhas ou perdidas com trilha compacta no hover.
- **Alerta de Entrada de Favoritos**: Detecção via socket (`onUserJoin`) que dispara toast temático dourado e som personalizável (Pop Suave, MSN Alert, Moeda Mario ou Mudo) com cooldown de 2 minutos.
- **Proteção Anti-Spam de Auto-Reject**: Notificações visuais locais na tela (toast) sem tráfego de rede, com cooldown global de 30s, trava de 5 minutos por adversário e rotação de 3 mensagens anti-spam no chat público.

#### 🏆 Radar de Elo e Recomendações Pré-Jogo
- **Motor Híbrido de Elo (Exato vs Estimado)**:
  - 👑 **Assinantes Patreon ("Ranked Warrior" ou superior)**: O Fightcade envia a pontuação numérica oficial diretamente na API e no chat pós-partida. O plugin detecta esses dados e exibe o **Elo real 100% exato** (`source: 'reported'`).
  - 🎮 **Usuários Gratuitos (Não-assinantes)**: Como o Fightcade oculta o número bruto para contas free (exibindo apenas a letra do rank e a posição no ranking), o Cerberus calcula uma **estimativa contínua de alta precisão** aplicando uma curva piramidal quadrática competitiva (`p = 2.0`) sobre os limites da patente (E: 400–699, D: 700–999, C: 1000–1299, B: 1300–1599, A: 1600–1899, S: 1900–2400).
  - ⚖️ **Interpolação com Fronteiras Históricas**: Preserva os limites confirmados de patente (`historicalLastPosition`) de varreduras completas anteriores, garantindo estimativas piramidais contínuas precisas mesmo em sincronizações parciais.
- **Metas Dinâmicas no Hover**: Ao passar o mouse sobre jogadores na lista lateral ou nos desafios recebidos/enviados, exibe as metas de pontuação baseadas no formato FT escolhido.
- **Análise Contextual FGC**: Identifica confrontos acirrados em que até uma derrota apertada concede ganho de Elo ("vitória heroica").

#### ⚔️ Simulador Interativo de Séries FT
- **Janela Flutuante Dedicada (`⚔️`)**: Acessível pelo botão de ação superior ou no painel para simular qualquer combinação de placar entre você e qualquer oponente.
- **Suporte Completo a Formatos**: Simula FT2, FT3, FT5, FT10 e FT20 com cálculo simétrico de delta de Elo e botão de preenchimento automático do seu perfil.

#### 🛡️ Filtro Granular por Formato FT e Auto-Reject
- **Filtro Específico por Modalidade**: Escolha exatamente quais formatos aceitar (FT2, FT3, FT5, FT10, FT20 ou Casuais/Treino).
- **Dupla Camada de Interceptação**: Recusa no socket de rede (sem tocar som nativo) e captura no DOM para ocultação visual instantânea.
- **Hierarquia Estrita de Recusa**: Reputação Negativa > País Bloqueado > Rank Mínimo > Ping Máximo > Formato FT.
- **Postura Fail-Safe Open**: Se todas as opções de FT forem desmarcadas ou houver corrupção de config, o sistema aceita todas as partidas para nunca bloquear a jogabilidade.
- **Aviso no Chat**: Notificação com Small Caps e emoji de proteção (`🛡️ [ᴀᴜᴛᴏ ʀᴇᴊᴇᴄᴛ]`) protegida por cooldown de 5 segundos contra spam.

#### 📶 Identificação de Tipo de Conexão
- **Badges de Conexão em Tempo Real**: Ícones e cores dedicadas para **Cabo (Ethernet)**, **Wi-Fi** (destaque amarelo) e **VPN / Relay** (escudo vermelho).
- **Exibição de Ping**: Alterne entre o ping numérico exato em milissegundos e barras gráficas de latência.

#### 🏁 Quadro de Fim de Partida e Detecção de Rage Quit
- **Card de Fim de Jogo**: Saldo vertical de pontos ganhos ou perdidos por jogador ao término da disputa, acompanhado de mensagens motivacionais.
- **Alerta de Rage Quit**: Detecta encerramento forçado do jogo (cabo puxado / emulador fechado) e notifica imediatamente no chat da sala.

#### 🤖 Ferramentas para Streamers (Live Queue, Placar Dinâmico & Rei da Mesa)
- **Fila de Jogadores (Live Queue):** Permite que espectadores entrem na fila pelo chat usando um comando configurável (padrão: `!join`), com boas-vindas automáticas, bot promocional a cada 10 minutos e proteção contra auto-entrada do streamer.
- **Placar Dinâmico da Live & Offset:** Soma automaticamente o placar ao vivo do FBNeo com um offset manual para retomar séries interrompidas ou que fecharam no meio (ex.: continuar uma FT10 em `6 × 4`), com inversão de lados, botão rápido **Continuar X×Y** e reset automático opcional ao trocar de oponente.
- **Meta de FT & Match Point:** Detecta o formato automaticamente pelo `vs.txt` do FBNeo ou permite edição manual (`FT3`, `FT5`, `FT10`, `FT20`, `FT30` ou valor livre em partidas unranked), exibindo **Match Point** e vencedor do set.
- **Modo Rei da Mesa (Winner Stays):** Destaca automaticamente quem está jogando na fila, marca o perdedor como jogado ao fim do set ou entrada de novo desafiante, contabiliza a streak de vitórias do Rei e traz interruptores dedicados nas configurações para ativar ou desativar cada recurso.

##### 📄 Arquivos `.txt` Dinâmicos para OBS Studio e Programas de Stream
O Cerberus gera arquivos `.txt` em tempo real dentro de `<Fightcade>\emulator\fbneo\fightcade\` (pasta criada automaticamente após abrir uma partida ao menos uma vez):

| Arquivo | Conteúdo / Formato | Uso no Overlay |
| :--- | :--- | :--- |
| `cerberus_p1score.txt` | `0`, `1`, `6`... | Placar total do Player 1 (`FBNeo + Offset`). Com Offset `0`, exibe o placar normal. |
| `cerberus_p2score.txt` | `0`, `1`, `4`... | Placar total do Player 2 (`FBNeo + Offset`). Com Offset `0`, exibe o placar normal. |
| `cerberus_p1name.txt` | `KyoBR` | Nick do Player 1 (`Auto` do `p1name.txt` ou editado manualmente; volta ao `Auto` ao trocar de luta). |
| `cerberus_p2name.txt` | `IoriJP` | Nick do Player 2 (`Auto` do `p2name.txt` ou editado manualmente; volta ao `Auto` ao trocar de luta). |
| `cerberus_vs.txt` | `FT10`, `FT30`, `VS` | Rótulo da série ativa (detectado do `vs.txt` ou meta manual de FT). |
| `cerberus_queue.txt` | `1. NickA`<br>`2. NickB` | Lista de espera da fila (omite quem está jogando no momento e quem já jogou). |
| `cerberus_next.txt` | `NickA` (ou vazio) | Próximo desafiante da fila. |
| `cerberus_king.txt` | `NickVencedor` (ou vazio) | Rei da Mesa atual (modo Winner Stays). |
| `cerberus_streak.txt` | `0`, `1`, `5`... | Quantidade de vitórias seguidas (streak) do Rei atual. |

**Como configurar no OBS Studio (ou Streamlabs, vMix, etc.):**
1. Adicione uma fonte **Texto (GDI+)** (ou **Texto (FreeType 2)**) na sua cena.
2. Marque a opção **Ler do arquivo** e aponte para o `.txt` desejado em `<Fightcade>\emulator\fbneo\fightcade\`.
3. Combine `cerberus_p1score.txt` e `cerberus_p2score.txt` com `cerberus_p1name.txt` e `cerberus_p2name.txt` (ou os nativos `p1name.txt` / `p2name.txt`) — em `Auto` e Offset `0`, espelham a luta ao vivo, permitindo renomear contas alternativas durante o set sem mexer no OBS.

#### 💬 Melhorias no Chat e Lista Lateral
- **Detalhamento Visual**: Bandeiras de países, letras de patentes (S, A, B, C, D, E), medalhas numéricas de ranking e tipo de conexão.
- **Barra de Busca Instantânea**: Campo de busca integrado no topo da lista de usuários para localizar oponentes em tempo real.
- **Quadro de Avisos (MOTD) Retrátil**: Banner com suporte a notícias remotas e botão para recolher.
- **Macros de Chat**: Atalhos para Limpar, Pausar ou Retomar a rolagem do chat.

#### 🛡️ Filtro de Reputação e Privacidade
- **Sistema de Reputação (👍/👎)**: Destaque bons jogadores (Favorito) ou negative usuários indesejados.
- **Ignorar Filtros**: Jogadores marcados como Favorito ignoram qualquer regra de bloqueio de país, rank ou ping.
- **Chat Limpo**: Oculta automaticamente mensagens enviadas por usuários negativados.
- **Modo Blur (Privacidade)**: Borra o histórico do chat na tela para proteger a privacidade durante lives.

#### ⚡ Desempenho e Modo Eco
- **Modo Eco (Low Power on Blur)**: Reduz o consumo de CPU e GPU do Electron automaticamente quando o Fightcade perde o foco.
- **Painel Obsidian Glass**: Design dark moderno com visual glassmorphism e controles responsivos.

---

#### 🔊 Sons de Desafio Customizados (20 Faixas)

Substitua o som de sino padrão por **20 falas e efeitos sonoros exclusivos de alta qualidade**:

| ID | Faixa Sonora | Descrição / Origem |
| :---: | :--- | :--- |
| `01` | **Go, new challenger!** | Locução clássica de arcade empolgante |
| `02` | **A challenger awaits** | Chamada imersiva de novo desafiante |
| `03` | **Step up!** | Frase enérgica de desafio competitivo |
| `04` | **Challenged!** | Voz direta e marcante |
| `05` | **CHAAAALLENGED!** | Grito vibrante de confronto |
| `06` | **Fight awaits!** | Tom dramático de preparação para luta |
| `07` | **You have been challenged** | Locução formal clara |
| `08` | **Challenged** | Efeito de voz tático e neutro |
| `09` | **Assobio** | Apito esportivo nítido |
| `10` | **CS - Radio OK Lets Go** | Comando de rádio clássico do Counter-Strike |
| `11` | **MK - Raiden 1** | Grito de batalha característico do Raiden |
| `12` | **MK - Raiden 2** | Grito alternativo do Raiden (Mortal Kombat) |
| `13` | **RRR - Let the carnage begin!** | Narrador lendário de Rock n' Roll Racing |
| `14` | **RRR - Bad To The Bone** | Riff clássico de guitarra de Rock n' Roll Racing |
| `15` | **James Brown - Wow** | Grito clássico e expressivo de funk |
| `16` | **Chinese Gong** | Batida profunda e tradicional de gongo marcial |
| `17` | **Man Screaming Aaaah** | Grito cômico expressivo |
| `18` | **Super Mario 64 - let's a go!** | Início clássico de partida do Mario 64 |
| `19` | **Mario Coin** | Efeito retrô nítido da moeda de 8 bits |
| `20` | **MSN Alert** | Som nostálgico de notificação do MSN Messenger |

- **Botão de Teste / Prévia (▶️)**: Escute qualquer áudio instantaneamente direto no painel de configurações antes de escolher.
- **Silencioso (Mute)**: Desativa por completo o alerta auditivo de novos desafios.

---

### 📥 Download e Instalação

A maneira recomendada é baixando o instalador integrado do **Fightcade Plus**, que já inclui **instalador automático de ROMs** ao entrar nas salas!

- 📥 **[Baixar Instalador Oficial (Setup-FightcadePlus-3.0.1.exe)](https://github.com/Cerberus-BR/FightcadePlus/releases/latest)**
- 📦 **[Baixar Versão Portátil (.zip)](https://github.com/Cerberus-BR/FightcadePlus/releases/download/3.0.1/FightcadePlus-3.0.1.zip)**
- 📦 **[Baixar Versão Portátil Lite (.zip)](https://github.com/Cerberus-BR/FightcadePlus/releases/download/3.0.1/FightcadePlus-3.0.1-Lite.zip)**

#### Passo a Passo:
1. Baixe e execute o `Setup-FightcadePlus-3.0.1.exe` com o Fightcade fechado (ou descompacte o arquivo `FightcadePlus-3.0.1.zip` / `FightcadePlus-3.0.1-Lite.zip` em qualquer pasta).
2. Inicie o Fightcade normalmente.
3. Clique no ícone de engrenagem (**⚙️**) no topo da lista de usuários para abrir o Cerberus Settings!

> [!TIP]
> **Versão Portátil e ROMs**: O pacote compactado `.zip` não inclui as ROMs dos jogos para manter o download leve. Caso você já tenha salas de jogos abertas ao logar, basta **sair da sala e entrar novamente** para que as ROMs sejam baixadas automaticamente!

> [!NOTE]
> **Instalação Manual**: Caso prefira atualizar sua instalação avulsa do Fightcade, baixe o arquivo de release e sobrescreva o `inject.js` e a pasta `/plugins/` em `fc2-electron/resources/app/inject/`.

#### 🛡️ Aviso do Windows SmartScreen ("O Windows protegeu o seu computador")

Se o Windows Defender SmartScreen exibir um aviso azul, isso é normal para executáveis independentes de código aberto que não possuem certificados comerciais pagos:

- **Executar na Hora (10 segundos - Recomendado):** Na tela azul do SmartScreen, clique no link **"Mais informações"** e depois no botão **"Executar assim mesmo"**.
- **Desbloquear pelas Propriedades:** Clique com o botão direito no `Setup-FightcadePlus-3.0.1.exe` > **Propriedades** > marque a caixa **"Desbloquear"** no rodapé > clique em **Aplicar** > **OK**.
- **DLL do FBNeo Guard (`emulator/fbneo/d3d9.dll`):** O SmartScreen ou Windows Defender também pode exibir aviso ou bloquear a DLL do Guard. Clique com o botão direito em `emulator/fbneo/d3d9.dll` > **Propriedades** > marque **"Desbloquear"** > **Aplicar** > **OK** (ou permita na Segurança do Windows).
- **Desativar nas Configurações do Windows (Opcional):** Iniciar > busque por **Segurança do Windows** > **Controle de aplicativos e navegador** > **Configurações de proteção baseada em reputação** > desative **"Verificar aplicativos e arquivos"**.

---

### ⚙️ Referência de Configuração Avançada

Os parâmetros ficam salvos em `cerberus_config.json` no diretório de plugins:

```json
{
  "language": "pt", // Idioma da interface ("en" | "pt" | "es")
  "autoJoin": {
    "enabled": true, // Entrar automaticamente na sala favorita ao iniciar
    "channelId": "sfiii3an" // ID do canal favorito
  },
  "countryFilter": {
    "enabled": false, // Ativar filtro de países
    "autoReject": false, // Recusar desafios de países bloqueados
    "autoRejectNotify": true // Enviar aviso no chat ao auto-recusar
  },
  "ftFilter": {
    "enabled": false, // Ativar filtro granular por formato FT
    "autoReject": true, // Recusar automaticamente formatos não permitidos
    "allowFt2": true, // Permitir partidas FT2
    "allowFt3": true, // Permitir partidas FT3
    "allowFt5": true, // Permitir partidas FT5
    "allowFt10": true, // Permitir partidas FT10
    "allowFt20": true, // Permitir partidas FT20
    "allowCasual": true // Permitir partidas Casuais / Treino
  },
  "pingFilter": {
    "enabled": false, // Filtrar oponentes com latência alta
    "maxPingMs": 150, // Limite máximo de ping tolerado
    "autoReject": true, // Recusar desafios com ping acima do limite
    "hideHighPing": false // Ocultar visualmente cards com ping alto
  },
  "rankings": {
    "masterEnabled": true, // Ativar módulo de rankings
    "autoSync": true, // Sincronização periódica em background (diária)
    "limit": 900, // Quantidade de jogadores para sincronizar
    "minRankToAccept": 0, // Filtrar desafios abaixo de: 0=Todos, 1=E, 2=D, 3=C, 4=B, 5=A, 6=S
    "autoRejectBelowMin": false, // Rejeitar automaticamente desafios filtrados por rank
    "enableElo": true, // Exibir estimativa de Elo e metas no hover
    "enableSimulator": true, // Habilitar simulador interativo de FTs
    "defaultFt": 5 // Formato FT padrão para cálculo de metas
  },
  "chatUserInfo": {
    "masterEnabled": true, // Ativar decorações visuais no chat
    "enableStatus": true, // Mostrar status Online/Ausente/Offline
    "enableFlag": true, // Exibir bandeiras dos países
    "enableRank": true, // Exibir letra da patente
    "showNumericRanks": true, // Mostrar medalha de colocação no ranking
    "enablePingText": true, // Mostrar ping numérico no chat
    "enablePingBars": true, // Mostrar barras gráficas de latência
    "replacePingBarWithText": true, // Substituir barras por ping em texto na barra lateral
    "enableReputation": true, // Ativar sistema de Favorito/Negativado
    "hideNegativeMessages": false, // Ocultar mensagens de usuários negativados
    "autoRejectNegative": true, // Recusar desafios de usuários negativados
    "unlockColorThemes": true, // Desbloquear temas de cor premium
    "blurMode": "none", // Modo blur para streams ("none" | "all")
    "challengeSound": "custom1", // Som: "native", "custom1" até "custom20" ou "silent"
    "chatMuted": false // Pausar rolagem do chat
  },
  "liveQueue": {
    "enabled": false, // Ativar fila de desafios para streams
    "keyword": "!join", // Comando que os espectadores digitam
    "limit": 10, // Capacidade máxima da fila
    "streamerNick": "", // Nick do streamer para ignorar auto-entrada
    "autoReply": false, // Enviar aviso no chat sobre novas entradas
    "promoEnabled": false, // Enviar mensagens de divulgação periódicas
    "promoMessage": "[LIVE] Entre na fila digitando !join!", // Mensagem de divulgação
    "streamScoreEnabled": true, // Gerar arquivos .txt dinâmicos do placar
    "autoResetOffsetOnNewMatch": true, // Zerar offset ao trocar de oponente
    "winnerStaysEnabled": true, // Modo Rei da Mesa (Winner Stays)
    "exportQueueTxt": true // Exportar cerberus_queue.txt e cerberus_next.txt
  },
  "performance": {
    "lowPowerOnBlur": true // Reduz consumo de CPU/GPU ao desfocar a janela
  }
}
```

---

### ☕ Apoio

- **LivePix (Brasil)**: [livepix.gg/cerberusbr](https://livepix.gg/cerberusbr)
- **PayPal (Internacional)**: [Doar via PayPal](https://www.paypal.com/donate/?hosted_button_id=BEPD37AB7XYL4)

---

## 🇪🇸 Español

### Bienvenido a Fightcade Plus

**Fightcade Plus** mejora significativamente tu experiencia en Fightcade integrando herramientas de calidad de vida, panel completo para streamers, Radar de Elo con metas en tiempo real, simulador interactivo de FTs, filtros selectivos de retos, 20 sonidos de alerta personalizados y panel visual Obsidian Glass.

🌐 **Página del Proyecto**: [https://cerberus-br.github.io/FightcadePlus](https://cerberus-br.github.io/FightcadePlus)

---

### 🚀 Características

#### 🛡️ FBNeo Guard (v3.0.0) — Anti-Freeze, Anti-Lag y Fair Play
- **Por qué existe:** En el FBNeo estándar de Fightcade, jugadores malintencionados pueden congelar la partida o provocar lag intencional sosteniendo/arrastrando la ventana (bucle modal de Windows), abriendo menús o clic derecho, pulsando `ALT`, haciendo spam de pantalla completa (`Alt+Enter` / doble clic) o usando `Alt+Tab` — además de Runahead oculto o herramientas externas. **FBNeo Guard** (`emulator/fbneo/d3d9.dll`) es una DLL proxy ligera y de código abierto para `fcadefbneo.exe` que bloquea estos abusos manteniendo el juego a 60 FPS, sin interferir con el modo offline ni con espectadores.
- **Funcionalidades:**
  - **Anti-Freeze al Arrastrar Ventana (60 FPS):** Bloquea el bucle modal nativo de Windows (`WM_ENTERSIZEMOVE`, `SC_MOVE`/`SC_SIZE`) y lo reemplaza por una barra superior no bloqueante en clasificatorias para que mover la ventana nunca congele la partida.
  - **Bloqueo de Menús y Clic Derecho (Anti-Congelamiento):** Desactiva la barra de menús nativa, menús contextuales de clic derecho, la tecla `ALT` suelta y atajos de menú en clasificatorias para evitar pausas o tirones en el emulador.
  - **Anti-Lag en Pantalla Completa y Alertas de Foco:** Aplica un cooldown de 5 segundos al alternar pantalla completa/ventana (evitando spam de `Alt+Enter`/doble clic) y avisa al rival en pantalla y chat ante cambios de pantalla, pérdida de foco (`Alt+Tab`), Print Screen o cierre del emulador (con doble `ESC` de confirmación).
  - **Handshake P2P e Insignias en el Lobby:** Verifica automáticamente si ambos tienen Guard activo (`Partida Protegida • Anti-Cheat Activo`), avisa si el rival juega sin Guard y sincroniza mediante `guard_events.jsonl` el anillo cian + escudo de **Guard** o el sello ámbar **Runahead** (`»`) en los avatares.
  - **Rechazo de Runahead y Anti-Cheat (Código 104):** La opción **Rechazar Runahead** en el menú de FBNeo cierra partidas contra `ra1`/`ra2` en 10s (mantén **SHIFT** para cancelar), supervisa herramientas de memoria no autorizadas (como Cheat Engine) y ofrece protección opcional en casuales (**Activar Guard en partidas unranked**).
- **Cómo Usarlo:**
  1. **Instalar:** Incluido y marcado por defecto en `Setup-FightcadePlus-3.0.1.exe` (**Instalar/actualizar FBNeo Guard Anti-Cheat**) y preincluido en los paquetes portátiles `.zip` en `emulator/fbneo/d3d9.dll`.
  2. **Jugar:** Inicia partidas clasificatorias normalmente — Guard se activa solo en ES, PT o EN (no interfiere con juego offline ni espectadores).
  3. **Configurar en FBNeo:** Opcionalmente activa **Rechazar Runahead** o **Activar Guard en partidas unranked** en el menú del emulador. Si Windows SmartScreen bloquea `emulator/fbneo/d3d9.dll`, haz clic derecho > **Propiedades** > marca **Desbloquear** (o permítela en Seguridad de Windows).

#### 👤 Perfil Propio y Variación de Rango
- **Tarjeta de Perfil Contextual (👤)**: Al pasar el cursor sobre tu propio nick en la barra lateral, abre una tarjeta exclusiva con tu Rango, Elo estimado, metas para el próximo rango e historial reciente.
- **Sincronización Dirigida (Top 999)**: La opción "🔄 Sincronizar Mi Ranking" busca página por página hasta localizar tu nick, deteniendo la búsqueda de inmediato y preservando la caché de la sala.
- **Indicador de Variación de Rango (▲ / ▼ / =)**: Indicadores visuales en tiempo real de subidas y bajadas de posición con registro compacto en el hover.
- **Alerta de Entrada de Favoritos**: Detección por socket (`onUserJoin`) que activa un toast temático dorado y sonido configurable (Pop Suave, MSN Alert, Moneda Mario o Silencio) con cooldown de 2 minutos.
- **Protección Anti-Spam de Auto-Rechazo**: Avisos locales en pantalla (toast) sin tráfico de red, cooldown global de 30s, bloqueo de 5 minutos por rival y rotación de 3 mensajes en el chat público.

#### 🏆 Radar de Elo y Metas Pre-Partida
- **Motor Híbrido de Elo (Exacto vs Estimado)**:
  - 👑 **Suscriptores de Patreon ("Ranked Warrior" o superior)**: Fightcade proporciona la puntuación numérica oficial directamente en la API y en el chat tras la partida. El plugin detecta estos datos y muestra el **Elo real 100% exacto** (`source: 'reported'`).
  - 🎮 **Usuarios Gratuitos (No suscriptores)**: Como Fightcade oculta la puntuación exacta a cuentas gratuitas (mostrando únicamente la letra de rango y la posición en la tabla), Cerberus calcula una **estimación continua de alta precisión** aplicando una curva piramidal cuadrática competitiva (`p = 2.0`) sobre los límites del rango (E: 400–699, D: 700–999, C: 1000–1299, B: 1300–1599, A: 1600–1899, S: 1900–2400).
  - ⚖️ **Interpolación con Fronteras Históricas**: Preserva los límites confirmados de rango (`historicalLastPosition`) de barridos completos anteriores, garantizando estimaciones piramidales continuas precisas incluso en sincronizaciones parciales.
- **Metas Dinámicas al Pasar el Cursor**: Al pasar el ratón sobre jugadores o retos, visualiza las metas de puntos según el formato FT seleccionado.
- **Lectura Contextual FGC**: Reconoce partidas reñidas donde incluso una derrota ajustada otorga puntos positivos netos de Elo ("derrota heroica").

#### ⚔️ Simulador Interactivo de Series FT
- **Herramienta Flotante Dedicada (`⚔️`)**: Accesible desde la barra superior o ajustes para simular cualquier marcador entre tú y cualquier rival.
- **Formatos Compatibles**: Simula FT2, FT3, FT5, FT10 y FT20 con cálculo simétrico de delta de Elo y autocompletado de tu perfil.

#### 🛡️ Filtro Selectivo por Formato FT y Auto-Rechazo
- **Filtro Selectivo por Modalidad**: Elige exactamente qué formatos aceptar (FT2, FT3, FT5, FT10, FT20 o Casuales/Entrenamiento).
- **Doble Capa de Intercepción**: Intercepta en el socket de red (sin reproducir el timbre nativo) y en el observador del DOM para ocultación visual instantánea.
- **Jerarquía Estricta de Rechazo**: Reputación Negativa > País Bloqueado > Rango Mínimo > Ping Máximo > Formato FT.
- **Postura Fail-Safe Open**: Si se desmarcan todas las casillas o se corrompen los datos, el filtro se abre para no bloquear nunca el juego.
- **Aviso en Chat**: Notificación con Small Caps y emoji de protección (`🛡️ [ᴀᴜᴛᴏ ʀᴇᴊᴇᴄᴛ]`) protegida por cooldown de 5 segundos contra spam.

#### 📶 Identificación del Tipo de Conexión
- **Insignias de Red en Vivo**: Iconos y colores dedicados para **Cable (Ethernet)**, **Wi-Fi** (resaltado amarillo) y **VPN / Relay** (escudo rojo).
- **Visualización de Ping**: Alterna entre el ping numérico exacto en milisegundos o barras gráficas de latencia.

#### 🏁 Cuadro de Fin de Partida y Detección de Rage Quit
- **Tarjeta de Fin de Partida**: Muestra el saldo vertical de puntos ganados o perdidos por jugador al concluir la serie, con frases motivacionales.
- **Alerta de Rage Quit**: Detecta desconexiones forzadas del juego (cable desconectado / emulador cerrado) y avisa de inmediato en el chat.

#### 🤖 Herramientas para Streamers (Live Queue, Marcador Dinámico y Rey de la Mesa)
- **Fila de Jugadores en Vivo (Live Queue):** Permite que tus espectadores se unan a la cola desde el chat con un comando personalizable (por defecto: `!join`), con saludos automáticos, bot de promociones cada 10 minutos y protección contra auto-ingreso del streamer.
- **Marcador Dinámico y Offset:** Suma automáticamente el marcador en vivo de FBNeo con un offset manual para reanudar series interrumpidas o cerradas a mitad (ej.: continuar un FT10 en `6 × 4`), con botón para invertir lados, acceso rápido **Continuar X×Y** y reinicio automático opcional al cambiar de rival.
- **Meta FT y Match Point:** Detecta el formato automáticamente desde `vs.txt` de FBNeo o permite editarlo manualmente (`FT3`, `FT5`, `FT10`, `FT20`, `FT30` o valor personalizado en unranked), mostrando **Match Point** y ganador del set.
- **Modo Rey de la Mesa (Winner Stays):** Resalta automáticamente quién está jugando en la cola, marca al perdedor como jugado al finalizar el set o entrar un nuevo retador, registra la racha de victorias del Rey e incluye interruptores en ajustes para activar o desactivar cada función.

##### 📄 Archivos `.txt` Dinámicos para OBS Studio y Software de Stream
Cerberus genera archivos `.txt` en tiempo real dentro de `<Fightcade>\emulator\fbneo\fightcade\` (carpeta creada automáticamente tras abrir una partida al menos una vez):

| Archivo | Contenido / Formato | Uso en el Overlay |
| :--- | :--- | :--- |
| `cerberus_p1score.txt` | `0`, `1`, `6`... | Marcador total del Jugador 1 (`FBNeo + Offset`). Con Offset `0`, muestra el marcador normal. |
| `cerberus_p2score.txt` | `0`, `1`, `4`... | Marcador total del Jugador 2 (`FBNeo + Offset`). Con Offset `0`, muestra el marcador normal. |
| `cerberus_p1name.txt` | `KyoBR` | Nick del Jugador 1 (`Auto` desde `p1name.txt` o editado manualmente; vuelve a `Auto` al cambiar de lucha). |
| `cerberus_p2name.txt` | `IoriJP` | Nick del Jugador 2 (`Auto` desde `p2name.txt` o editado manualmente; vuelve a `Auto` al cambiar de lucha). |
| `cerberus_vs.txt` | `FT10`, `FT30`, `VS` | Etiqueta del formato activo (detectado de `vs.txt` o meta FT manual). |
| `cerberus_queue.txt` | `1. NickA`<br>`2. NickB` | Lista de espera de la cola (excluye a quienes están jugando y los ya jugados). |
| `cerberus_next.txt` | `NickA` (o vacío) | Siguiente retador en la cola. |
| `cerberus_king.txt` | `NickGanador` (o vacío) | Rey de la Mesa actual (modo Winner Stays). |
| `cerberus_streak.txt` | `0`, `1`, `5`... | Racha de victorias consecutivas del Rey actual. |

**Cómo usarlo en OBS Studio (o Streamlabs, vMix, etc.):**
1. Añade una fuente **Texto (GDI+)** (o **Texto (FreeType 2)**) en tu escena.
2. Marca **Leer desde archivo** y selecciona el `.txt` deseado en `<Fightcade>\emulator\fbneo\fightcade\`.
3. Combina `cerberus_p1score.txt` y `cerberus_p2score.txt` con `cerberus_p1name.txt` y `cerberus_p2name.txt` (o los nativos `p1name.txt` / `p2name.txt`): en `Auto` y Offset `0` reflejan la lucha en vivo, permitiéndote renombrar cuentas secundarias sin tocar OBS.

#### 💬 Mejoras de Chat y Lista Lateral
- **Información Visual Ampliada**: Banderas, rangos de letras (S, A, B, C, D, E), medallas numéricas de clasificación e insignias de conexión.
- **Buscador en la Barra Lateral**: Filtro de búsqueda en tiempo real con debounce en la cabecera de la lista de usuarios.
- **Tablón de Anuncios (MOTD) Plegable**: Mensaje superior con soporte a notas remotas y botón de plegado.
- **Macros de Chat**: Botones para Limpiar, Pausar o Reanudar el flujo de mensajes.

#### 🛡️ Escudo de Reputación y Privacidad
- **Reputación Dinámica (👍/👎)**: Califica positivamente (Favorito) o reporta (Downvote) a usuarios tóxicos.
- **Bypass de Filtros**: Los jugadores marcados como Favorito ignoran las restricciones de rango, ping o país.
- **Chat Limpio**: Oculta automáticamente mensajes de usuarios reportados con reputación negativa.
- **Modo Blur (Privacidad)**: Desenfoca los chats en pantalla para proteger la privacidad durante emisiones en directo.

#### ⚡ Rendimiento y Modo Eco
- **Modo Eco (Low Power on Blur)**: Reduce el consumo de CPU y GPU de Electron cuando la ventana de Fightcade pierde el foco.
- **Panel Obsidian Glass**: Interfaz moderna de vidrio oscuro con controles responsivos.

---

#### 🔊 Sonidos de Desafío Personalizados (20 Pistas)

Remplaza el timbre predeterminado por **20 voces y efectos exclusivos de alta calidad**:

| ID | Pista Sonora | Descripción / Origen |
| :---: | :--- | :--- |
| `01` | **Go, new challenger!** | Locución arcade llena de energía |
| `02` | **A challenger awaits** | Llamada clásica de nuevo retador |
| `03` | **Step up!** | Frase desafiante y competitiva |
| `04` | **Challenged!** | Voz directa y contundente |
| `05` | **CHAAAALLENGED!** | Grito vibrante de combate |
| `06` | **Fight awaits!** | Tono dramático de combate |
| `07` | **You have been challenged** | Anuncio formal y claro |
| `08` | **Challenged** | Tono táctico y neutro |
| `09` | **Whistle** | Silbato deportivo nítido |
| `10` | **CS - Radio OK Lets Go** | Clásico aviso de radio de Counter-Strike |
| `11` | **MK - Raiden 1** | Grito característico de Raiden |
| `12` | **MK - Raiden 2** | Grito alternativo de Raiden (Mortal Kombat) |
| `13` | **RRR - Let the carnage begin!** | Locutor legendario de Rock n' Roll Racing |
| `14` | **RRR - Bad To The Bone** | Riff de guitarra clásico de Rock n' Roll Racing |
| `15` | **James Brown - Wow** | Grito icónico de funk |
| `16` | **Chinese Gong** | Golpe tradicional y profundo de gong marcial |
| `17` | **Man Screaming Aaaah** | Grito cómico expresivo |
| `18` | **Super Mario 64 - let's a go!** | Frase clásica de inicio de Mario 64 |
| `19` | **Mario Coin** | Efecto retro nítido de moneda de 8 bits |
| `20` | **MSN Alert** | Alerta nostálgica de MSN Messenger |

- **Botón de Prueba / Reproducción (▶️)**: Escucha cada sonido al instante desde el propio panel antes de elegirlo.
- **Silencioso (Mute)**: Desactiva por completo el aviso sonoro al recibir retos.

---

### 📥 Descarga e Instalación

El método recomendado es descargar el instalador integrado de **Fightcade Plus**, ¡el cual incluye **instalación automática de ROMs** al unirte a cualquier sala de juego!

- 📥 **[Descargar Instalador Oficial (Setup-FightcadePlus-3.0.1.exe)](https://github.com/Cerberus-BR/FightcadePlus/releases/latest)**
- 📦 **[Descargar Versión Portátil (.zip)](https://github.com/Cerberus-BR/FightcadePlus/releases/download/3.0.1/FightcadePlus-3.0.1.zip)**
- 📦 **[Descargar Versión Portátil Lite (.zip)](https://github.com/Cerberus-BR/FightcadePlus/releases/download/3.0.1/FightcadePlus-3.0.1-Lite.zip)**

#### Pasos para la Configuración:
1. Descarga y ejecuta `Setup-FightcadePlus-3.0.1.exe` con Fightcade cerrado (o descomprime el archivo `FightcadePlus-3.0.1.zip` / `FightcadePlus-3.0.1-Lite.zip` en cualquier carpeta).
2. Abre Fightcade con normalidad.
3. Pulsa el icono de engranaje (**⚙️**) en la cabecera de la lista para configurar tus preferencias en Cerberus Settings.

> [!TIP]
> **Versión Portátil y ROMs**: El paquete comprimido `.zip` no incluye las ROMs para mantener la descarga ligera. Si ya tienes salas de juegos abiertas al iniciar sesión, ¡solo debes **salir de la sala y volver a entrar** para que las ROMs se descarguen automáticamente!

> [!NOTE]
> **Instalación Manual**: Si prefieres actualizar manualmente tu versión existente, descarga el paquete de la release y sobrescribe el archivo `inject.js` y la carpeta `/plugins/` en `fc2-electron/resources/app/inject/`.

#### 🛡️ Aviso de Windows SmartScreen ("Windows protegió su PC")

Si Windows Defender SmartScreen muestra un aviso azul, esto es habitual en instaladores independientes de código abierto sin certificados comerciales de pago:

- **Ejecución Rápida (10 segundos - Recomendado):** En la pantalla azul de SmartScreen, haz clic en **"Más información"** y luego en el botón **"Ejecutar de todas formas"**.
- **Desbloquear en Propiedades:** Clic derecho sobre `Setup-FightcadePlus-3.0.1.exe` > **Propiedades** > marca la casilla **"Desbloquear"** en la parte inferior > pulsa **Aplicar** > **Aceptar**.
- **DLL de FBNeo Guard (`emulator/fbneo/d3d9.dll`):** SmartScreen o Windows Defender también puede mostrar un aviso o bloquear la DLL de Guard. Haz clic derecho en `emulator/fbneo/d3d9.dll` > **Propiedades** > marca **"Desbloquear"** > **Aplicar** > **Aceptar** (o permítela en Seguridad de Windows).
- **Desactivar en Ajustes de Windows (Opcional):** Menú Inicio > busca **Seguridad de Windows** > **Control de aplicaciones y navegador** > **Configuración de protección basada en reputación** > desactiva **"Comprobar aplicaciones y archivos"**.

---

### ⚙️ Referencia de Configuración Avanzada

Los ajustes se guardan en `cerberus_config.json` en el directorio de plugins:

```json
{
  "language": "es", // Idioma de la interfaz ("en" | "pt" | "es")
  "autoJoin": {
    "enabled": true, // Autounirse a la sala favorita al iniciar
    "channelId": "sfiii3an" // ID del canal preferido
  },
  "countryFilter": {
    "enabled": false, // Activar filtro de países
    "autoReject": false, // Auto-rechazar retos de países bloqueados
    "autoRejectNotify": true // Enviar aviso en el chat al auto-rechazar
  },
  "ftFilter": {
    "enabled": false, // Activar filtro selectivo por formato FT
    "autoReject": true, // Rechazar automáticamente formatos no permitidos
    "allowFt2": true, // Permitir partidas FT2
    "allowFt3": true, // Permitir partidas FT3
    "allowFt5": true, // Permitir partidas FT5
    "allowFt10": true, // Permitir partidas FT10
    "allowFt20": true, // Permitir partidas FT20
    "allowCasual": true // Permitir partidas Casuales / Práctica
  },
  "pingFilter": {
    "enabled": false, // Filtrar oponentes con latencia alta
    "maxPingMs": 150, // Límite máximo de ping permitido
    "autoReject": true, // Auto-rechazar retos con ping superior al límite
    "hideHighPing": false // Ocultar visualmente retos con ping alto
  },
  "rankings": {
    "masterEnabled": true, // Activar clasificaciones en vivo
    "autoSync": true, // Sincronización periódica automática (diaria)
    "limit": 900, // Límite de jugadores para sincronizar
    "minRankToAccept": 0, // Filtrar desafíos si es menor a: 0=Todos, 1=E, 2=D, 3=C, 4=B, 5=A, 6=S
    "autoRejectBelowMin": false, // Rechazar automáticamente desafíos filtrados por rango
    "enableElo": true, // Mostrar puntos Elo estimados y radar de metas
    "enableSimulator": true, // Habilitar simulador interactivo de FTs
    "defaultFt": 5 // Formato FT predeterminado para metas
  },
  "chatUserInfo": {
    "masterEnabled": true, // Decoraciones visuales en el chat
    "enableStatus": true, // Mostrar estado Online/Ausente/Offline
    "enableFlag": true, // Mostrar banderas de países
    "enableRank": true, // Mostrar letra de rango
    "showNumericRanks": true, // Mostrar medallas numéricas de posición
    "enablePingText": true, // Mostrar ping numérico en chat
    "enablePingBars": true, // Mostrar barras gráficas de latencia
    "replacePingBarWithText": true, // Reemplazar barras por texto en la barra lateral
    "enableReputation": true, // Habilitar reputación (Favorito/Downvote)
    "hideNegativeMessages": false, // Ocultar mensajes de usuarios reportados
    "autoRejectNegative": true, // Auto-rechazar retos de usuarios reportados
    "unlockColorThemes": true, // Desbloquear temas de color premium
    "blurMode": "none", // Modo desenfoque ("none" | "all")
    "challengeSound": "custom1", // Sonido: "native", "custom1" a "custom20" o "silent"
    "chatMuted": false // Pausar desplazamiento del chat
  },
  "liveQueue": {
    "enabled": false, // Activar cola de retos en vivo
    "keyword": "!join", // Comando que los espectadores escriben
    "limit": 10, // Capacidad máxima de la cola
    "streamerNick": "", // Nickname del streamer para evitar auto-ingreso
    "autoReply": false, // Anunciar nuevos integrantes en el chat
    "promoEnabled": false, // Activar bot promocional
    "promoMessage": "[LIVE] ¡Entra a la cola escribiendo !join!", // Mensaje promocional
    "streamScoreEnabled": true, // Generar archivos .txt dinámicos del marcador
    "autoResetOffsetOnNewMatch": true, // Reiniciar offset al cambiar de rival
    "winnerStaysEnabled": true, // Modo Rey de la Mesa (Winner Stays)
    "exportQueueTxt": true // Exportar cerberus_queue.txt y cerberus_next.txt
  },
  "performance": {
    "lowPowerOnBlur": true // Reduce consumo de CPU/GPU al desenfocar la ventana
  }
}
```

---

### ☕ Soporte

- **PayPal (Internacional)**: [Donar vía PayPal](https://www.paypal.com/donate/?hosted_button_id=BEPD37AB7XYL4)
- **Ko-Fi / Pestaña Acerca de**: Consulta la pestaña **Acerca de** (About) en el panel de control para ver las opciones de contribución activas.
