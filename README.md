<div align="center">

# luci-theme-solstice

**A modern, zero-flicker, standalone OpenWrt LuCI theme & observatory dashboard.**

English | [简体中文](README_zh.md)

[![OpenWrt](https://img.shields.io/badge/OpenWrt-23.05%2B-00B5E2?style=flat-square&logo=openwrt&logoColor=white)](https://openwrt.org/)
[![License](https://img.shields.io/badge/License-Apache--2.0-2563EB?style=flat-square)](LICENSE)
[![Bootstrap](https://img.shields.io/badge/Bootstrap-Zero%20Dependency-10B981?style=flat-square)](#)
[![Navigation](https://img.shields.io/badge/Page%20Transitions-Zero%20Flicker-38BDF8?style=flat-square)](#zero-flicker-navigation)

</div>

---

## Preview

<table>
  <tr>
    <td align="center"><b>Day Mode (Solstice Air V · Porcelain Glass)</b></td>
    <td align="center"><b>Night Mode (Solstice Air V · Deep Observatory)</b></td>
  </tr>
  <tr>
    <td><img src="design/overview-day.png" alt="Solstice Day Mode" /></td>
    <td><img src="design/overview-night.png" alt="Solstice Night Mode" /></td>
  </tr>
</table>

### Standalone Login Screen

<table>
  <tr>
    <td align="center"><b>Login · Day Mode</b></td>
    <td align="center"><b>Login · Night Mode</b></td>
  </tr>
  <tr>
    <td><img src="design/login-day.png" alt="Solstice Login Day" /></td>
    <td><img src="design/login-night.png" alt="Solstice Login Night" /></td>
  </tr>
</table>

### Dual-Theme Redrawn Icon Pack (Devices, Services, Interfaces, Ports & CBI)

<table>
  <tr>
    <td align="center"><b>Day Mode Icons (Porcelain Glass)</b></td>
    <td align="center"><b>Night Mode Icons (Deep Observatory)</b></td>
  </tr>
  <tr>
    <td><img src="design/icons-day.png" alt="Solstice Day Icons" /></td>
    <td><img src="design/icons-night.png" alt="Solstice Night Icons" /></td>
  </tr>
</table>

<details>
<summary>Non-invasive OpenClash Cockpit previews (Day & Night)</summary>
<br />
<table>
  <tr>
    <td align="center"><b>OpenClash Cockpit · Day Mode</b></td>
    <td align="center"><b>OpenClash Cockpit · Night Mode</b></td>
  </tr>
  <tr>
    <td><img src="design/openclash-day.png" alt="OpenClash Cockpit Day" /></td>
    <td><img src="design/openclash-night.png" alt="OpenClash Cockpit Night" /></td>
  </tr>
</table>
</details>

---

## Highlights

### Zero-Flicker Navigation
Most LuCI themes suffer from harsh white/black flashes on every menu switch because LuCI uses classic multi-page CGI navigation (`Cache-Control: no-cache`). **Solstice is engineered from the ground up to eliminate navigation flicker across every modern browser**:
- **Pre-paint appearance & rail restoration** (`appearance.js` runs synchronously in `<head>` before first paint — zero light-to-dark flash).
- **Cross-Document View Transitions** hold the previous page frame seamlessly on Chrome, Edge, and Safari until the destination LuCI view & Shadow DOM styles finish mounting.
- **Engine-aware progressive fallback** (`@supports selector(:active-view-transition)` + `.no-prefetch`) eliminates blank flashes on Firefox and CEF / Radian Alloy browsers where View Transitions are unavailable or skipped.
- **Instant wave continuity** via `sessionStorage` so returning to Status → Overview renders continuous throughput & CPU curves on the very first frame.

### Standalone Architecture (Zero Bootstrap)
- Completely independent stylesheets (`cascade.css`, `mobile.css`), ucode templates (`header.ut`, `footer.ut`, `sysauth.ut`), menu runtime (`menu-solstice.js`), and login view — **zero `luci-theme-bootstrap` CSS or JS loaded**.
- Full **100-SVG dual-theme icon pack** (`icons/` + `icons-dark/`, `cbi/` + `cbi-dark/`) that swaps automatically between Day and Night modes, including dedicated PPPoE, WireGuard, VLAN, Bridge, Switch, and Wi-Fi signal icons.

### Modern System Overview Dashboard
- **Hero Summary Strip**: Primary WAN status, IPv6 Prefix Delegation (`/xx PD`), multi-upstream badge, dual-stack client count, and uptime — plus a clickable **`Live · xx ms`** pause/resume capsule in the top bar.
- **Real-Time Throughput & System Health**: Live WAN waveform, color-coded thermal pill (`< 65°C` / `65–79°C` / `≥ 80°C`), RAM + cache dual-tone bar, conntrack meter, and multi-mount storage bars.
  > **Note on Traffic Statistics & Split Breakdown**: Today's cumulative device traffic (`Traffic` view) and the 3-way Direct / Proxy / Other split bar on Overview are powered by the optional companion plugin **[`luci-app-solstice-traffic`](https://github.com/Astruna/luci-app-solstice-traffic)**. When the plugin is not installed, those elements stay hidden automatically.
- **Hardware Faceplate Ports, Wi-Fi & WireGuard**: Realistic dual-LED RJ45 faceplate (solid power LED, real byte-delta blinking activity LED, live per-port rate & speed downgrade alert), harmonized tri-band Wi-Fi tiles, and native `luci.wireguard` tunnel/peer cards with anti-orphan layout.
- **Adaptive Multi-Upstream Card**: Automatically discovers all WAN/backup/modem uplinks and pairs IPv6 companions (`wan` + `wan6`); renders a clean 2-column view for single-WAN routers and stacked uplink modules for multi-WAN setups.
- **12-Col Core Services & Full-Width Devices**: Direct-jump service tiles (45+ common OpenWrt services including OpenClash, SmartDNS, AdGuard Home, ACME, DDNS, Docker, WireGuard, Tailscale, etc.) + unconstrained full-width device inventory with live search, Wired / Wi-Fi / IPv6 / Weak filters, 16 hardware-silhouette device icons (including NAS & servers), dedicated IPv6 address lines, and **one-click "Make Static" DHCP lease binding** via native UCI RPC.

### Non-Invasive Plugin Adaptation & Settings
- Built-in **System → Solstice Settings** (`/etc/config/solstice`, preserved across upgrades via `conffiles`) to toggle:
  - **OpenClash Adaptation** (Overview Cockpit / Subpage Styling — 100% non-invasive, zero edits to OpenClash files)
  - **Cross-OS Frosted Custom Dropdowns**
  - **Default Appearance** (Auto / Light / Dark) & **Overview Polling Interval**
  - **Built-in GitHub Updater** (check latest GitHub Release, inspect notes, verify SHA256, and upgrade in one click while preserving `/etc/config/solstice`)
- Harmonized styling for Dockerman, iStore, SmartDNS, Attended Sysupgrade, Package Manager, Firewall, and classic Lua CBI pages.

---

## Requirements & Compatibility

| Component | Requirement |
|---|---|
| **OpenWrt Version** | **23.05+** (Tested on OpenWrt `23.05.4` aarch64/nginx & `25.12` x86_64/uHTTPd) |
| **Dependencies** | `luci-base`, `luci-mod-status` (ucode LuCI templates; OpenWrt 22.03 and earlier Lua LuCI are **not** supported) |
| **Browsers** | Chrome / Edge 111+, Safari 16.4+, Firefox 121+, Radian / CEF |

---

## Installation

### One-Line Install from GitHub Releases (Recommended)

Run on your OpenWrt 23.05+ router via SSH (auto-detects `opkg` / `apk`, verifies SHA256, and activates Solstice):

```sh
sh -c "$(wget -qO- https://raw.githubusercontent.com/Astruna/luci-theme-solstice/master/install.sh)"
```

Optional flags: `--no-activate` (install without switching active theme), `--version v1.0` (or `v1.0-rc1`), or `--uninstall`.
After installation, future updates can be checked and installed directly inside **System → Solstice Settings → Version & Updates**.

### Build from OpenWrt SDK

Place `luci-theme-solstice` inside your OpenWrt SDK `package/` directory and compile:

```sh
make package/luci-theme-solstice/compile V=s
```

Install the generated `.ipk` (OpenWrt 23.05 / 24.10) or `.apk` (OpenWrt 25.12+) on your router, then activate the theme under **System → System → Language and Style → Design → Solstice**.

### Local Tarball Overlay (For Development / Testing)

```sh
python3 tools/package.py
# Outputs: dist/luci-theme-solstice-1.0.tar.gz
```

### Fallback / Recovery

If you ever need to switch back to Bootstrap via SSH:

```sh
uci set luci.main.mediaurlbase='/luci-static/bootstrap' && uci commit luci
rm -rf /tmp/luci-indexcache* /tmp/luci-modulecache
```

---

## Development & Automated Tests

```sh
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" node tests/dashboard.cjs
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" node tests/openclash.cjs
```

The Playwright suite verifies zero horizontal overflow across `1440 / 1366 / 1024 / 820 / 390 / 320 / 1920 / 2560px`, zero Bootstrap CSS requests, zero-flicker transition hold, dual-theme icon swapping, and one-click static lease binding.

---

## License

Licensed under the [Apache License 2.0](LICENSE).
