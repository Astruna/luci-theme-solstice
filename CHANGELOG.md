# Changelog

All notable changes to `luci-theme-solstice` are documented in this file.
GitHub Releases and the in-page updater (`latest.json`) automatically sync release notes from the matching version section below.

## [Unreleased]

### Fixes / 修复
- **Ardia / Chromium Zero-Copy Right-Pane Flash Elimination / 消除 Ardia 等零拷贝 GPU 浏览器多次切页右侧瞬闪**: Introduced a two-stage GPU pre-paint reveal (`data-sol-boot="1"` → `"paint"` → commit) so `#solstice-host` and slotted `#maincontent` finish painting & GPU tile upload behind `::view-transition-old(root)` / `#sol-wait` before lifting the curtain, settled duplicate titles & custom selects pre-reveal, and called `pagereveal`'s `viewTransition.skipTransition()` immediately on commit (cutting the +200ms dangling ViewTransition tail down to 0ms).

### Polish / 优化
- **Non-View-Transition Boot Continuity / 非 View Transitions 浏览器切页骨架像素对齐**: Aligned `#sol-wait` left gutter (`calc(side-w + gutter)`), Day/Night sidebar glass/shadow/ambient radial glow, folded icon rail, cached real sidebar SVG icons (validated path-only), and sidebar scroll position so browsers without Cross-Document View Transitions (e.g. Ardia / CEF / Firefox) transition with minimal visual shift.

## v1.0 (2026-12-24)

### Highlights / 核心特性
- **Zero-Flicker Multi-Page Navigation / 全站切页零闪屏**: Pre-paint appearance & rail restoration (`appearance.js`), Cross-Document View Transitions, progressive fallback for Firefox / CEF / Radian Alloy, and `sessionStorage` wave continuity.
- **Standalone Air V Architecture / 零 Bootstrap 独立运行时**: Completely independent CSS, ucode templates (`header.ut` / `footer.ut` / `sysauth.ut`), sidebar menu runtime, and mobile-adapted standalone login screen.
- **Modern Observatory Dashboard / 现代系统总览**: Real-time WAN waveform, thermal & health meters, dual-LED RJ45 faceplate, tri-band Wi-Fi tiles, WireGuard tunnel cards, multi-upstream pairing, 45+ core services (including ACME / DDNS / SQM via UCI), and full-width IPv4/IPv6 device inventory with 16 hardware icons & one-click static DHCP binding.
- **Non-Invasive Plugin Adaptation / 无侵入第三方适配**: OpenClash 4-layer cockpit (with master power toggle & version-pill modal), Dockerman, iStore, SmartDNS, and cross-OS frosted custom dropdowns.
- **Built-in Updater & One-Line Installer / 在线更新与一键安装**: Hardened GitHub Releases updater with fail-closed SHA256 verification and OpenWrt 23.05+ POSIX ERE `ucode` compatibility inside **System → Solstice Settings** (auto-detects companion `luci-app-solstice-traffic`) plus one-line `install.sh`.

## v1.0-rc2 (2026-12-24)

### Fixes / 修复
- **OpenWrt 23.05 `ucode` Regex Compatibility / 兼容 OpenWrt 23.05 `ucode` POSIX ERE 正则**: Replaced PCRE-only `(?:...)` and `[\s\x00-\x1f]` patterns in `install.sh` and `update.sh` with pure POSIX ERE regexes, and added static regression guards in `tests/updater.cjs`.

## v1.0-rc1 (2026-12-24)

### Highlights / 核心特性
- **Zero-Flicker Multi-Page Navigation / 全站切页零闪屏**: Pre-paint appearance & rail restoration (`appearance.js`), Cross-Document View Transitions, progressive fallback for Firefox / CEF / Radian Alloy, and `sessionStorage` wave continuity.
- **Standalone Air V Architecture / 零 Bootstrap 独立运行时**: Completely independent CSS, ucode templates (`header.ut` / `footer.ut` / `sysauth.ut`), sidebar menu runtime, and mobile-adapted standalone login screen.
- **Modern Observatory Dashboard / 现代系统总览**: Real-time WAN waveform, thermal & health meters, dual-LED RJ45 faceplate, tri-band Wi-Fi tiles, WireGuard tunnel cards, multi-upstream pairing, 45+ core services (including ACME / DDNS / SQM via UCI), and full-width IPv4/IPv6 device inventory with 16 hardware icons & one-click static DHCP binding.
- **Non-Invasive Plugin Adaptation / 无侵入第三方适配**: OpenClash 4-layer cockpit (with master power toggle & version-pill modal), Dockerman, iStore, SmartDNS, and cross-OS frosted custom dropdowns.
- **Built-in Updater & One-Line Installer / 在线更新与一键安装**: Hardened GitHub Releases updater with fail-closed SHA256 verification inside **System → Solstice Settings** (auto-detects companion `luci-app-solstice-traffic`) plus one-line `install.sh`.
