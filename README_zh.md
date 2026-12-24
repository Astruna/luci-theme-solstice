<div align="center">

# luci-theme-solstice

**面向 OpenWrt 23.05+ 的现代零闪屏独立 LuCI 主题与系统总览仪表盘**

[English](README.md) | 简体中文

[![OpenWrt](https://img.shields.io/badge/OpenWrt-23.05%2B-00B5E2?style=flat-square&logo=openwrt&logoColor=white)](https://openwrt.org/)
[![License](https://img.shields.io/badge/License-Apache--2.0-2563EB?style=flat-square)](LICENSE)
[![Bootstrap](https://img.shields.io/badge/Bootstrap-零依赖独立构建-10B981?style=flat-square)](#)
[![Navigation](https://img.shields.io/badge/全站切页-零闪屏过渡-38BDF8?style=flat-square)](#全站切页零闪屏)

</div>

---

## 效果预览

<table>
  <tr>
    <td align="center"><b>日间模式（Solstice Air V · 晨曦瓷白玻璃）</b></td>
    <td align="center"><b>夜间模式（Solstice Air V · 深海观象台）</b></td>
  </tr>
  <tr>
    <td><img src="design/overview-day.png" alt="Solstice 日间模式" /></td>
    <td><img src="design/overview-night.png" alt="Solstice 夜间模式" /></td>
  </tr>
</table>

### 独立登录页

<table>
  <tr>
    <td align="center"><b>登录页 · 日间模式</b></td>
    <td align="center"><b>登录页 · 夜间模式</b></td>
  </tr>
  <tr>
    <td><img src="design/login-day.png" alt="Solstice 登录页日间" /></td>
    <td><img src="design/login-night.png" alt="Solstice 登录页夜间" /></td>
  </tr>
</table>

### 重绘日/夜双套矢量图标库（终端设备、核心服务、网络接口、物理端口与 CBI）

<table>
  <tr>
    <td align="center"><b>日间图标库（晨曦瓷白玻璃）</b></td>
    <td align="center"><b>夜间图标库（深海观象台）</b></td>
  </tr>
  <tr>
    <td><img src="design/icons-day.png" alt="Solstice 日间图标库" /></td>
    <td><img src="design/icons-night.png" alt="Solstice 夜间图标库" /></td>
  </tr>
</table>

<details>
<summary>OpenClash 无侵入驾驶舱截图（日间 / 夜间）</summary>
<br />
<table>
  <tr>
    <td align="center"><b>OpenClash 首页无侵入驾驶舱 · 日间</b></td>
    <td align="center"><b>OpenClash 首页无侵入驾驶舱 · 夜间</b></td>
  </tr>
  <tr>
    <td><img src="design/openclash-day.png" alt="OpenClash 驾驶舱日间" /></td>
    <td><img src="design/openclash-night.png" alt="OpenClash 驾驶舱夜间" /></td>
  </tr>
</table>
</details>

---

## 核心亮点

### 全站切页零闪屏
传统 LuCI 主题由于采用多页 CGI 整页跳转（`Cache-Control: no-cache`），切页时经常出现刺眼的白屏/黑屏闪烁。**Solstice 从底层彻底根治了全站切页闪屏问题**：
- **首绘前同步恢复外观与侧栏状态**：`appearance.js` 在 `<head>` 同步执行，夜间模式下零白底闪现。
- **跨文档视图过渡（View Transitions）**：Chrome / Edge / Safari 切页时无感冻结旧帧，待目标页面与 Shadow DOM 样式完全就绪后平滑切换。
- **全引擎渐进降级防闪屏**：通过 `@supports selector(:active-view-transition)` 与 `.no-prefetch` 适配 Firefox 及 Radian / CEF 等未启用视图过渡的引擎，首帧直出同色侧栏骨架，消除空白闪烁。
- **波形曲线无缝续接**：`sessionStorage` 缓存最近 2 分钟吞吐与 CPU 采样，切去其他页面再返回总览时曲线直接续画，零空窗等待。

### 彻底脱离 Bootstrap（100% 独立运行时）
- 样式表（`cascade.css` / `mobile.css`）、ucode 模板（`header.ut` / `footer.ut` / `sysauth.ut`）、导航菜单（`menu-solstice.js`）与登录页全部独立编写，**零 Bootstrap CSS / JS 请求**。
- 自绘 **100 枚日/夜双套精密硬件矢量图标**（`icons/` + `icons-dark/`、`cbi/` + `cbi-dark/`），含专属 PPPoE、WireGuard、VLAN、网桥、交换机与 Wi-Fi 信号图标，切换日夜模式实时换色。

### 现代系统总览仪表盘
- **顶部状态摘要条**：公网 WAN、IPv6 前缀委派（`/xx PD`）、多路上游数量、双栈终端数与运行时间；右上角 `Live · xx ms` 胶囊点击可随时暂停/恢复采样。
- **实时吞吐与系统健康**：实时吞吐波形、三色分级温度胶囊（`<65°C` / `65–79°C` / `≥80°C`）、内存/缓存双色条、连接数与多挂载点存储条。
  > **说明（流量统计与分流信息）**：总览页中的今日累计流量、分流构成条（直连 / 代理 / 其他）及终端流量统计数据均由配套插件 **[`luci-app-solstice-traffic`](https://github.com/Astruna/luci-app-solstice-traffic)** 提供。未安装该插件时，相关模块会自动隐藏，不影响主题独立使用。
- **物理网口、无线与 WireGuard**：仿真 RJ45 横排面板（电源常亮 + 真实字节增量数据灯闪烁 + 实时速率与降速提醒）、同高对齐的三频 Wi-Fi 硬件模块、原生 `luci.wireguard` 隧道与活跃 Peer 卡片（自动防孤岛布局）。
- **多上游自适应卡片**：自动发现所有 WAN / 备用线路 / 光猫管理口并归并 IPv6 伴生口（如 `wan` + `wan6`），单上游走双栏，多上游自动堆叠展示。
- **12 列核心服务 + 通栏自然高度设备表**：覆盖 45+ 项常见 OpenWrt 服务（含 OpenClash、SmartDNS、AdGuard Home、ACME 证书、DDNS、Docker、WireGuard、Tailscale 等）并支持一键直达；在线设备不限高度自然延展，内置实时搜索与有线/无线/IPv6/弱信号筛选、16 类精密硬件轮廓图标（含 NAS / 服务器等）、独立 IPv6 地址行以及**行内一键「设为静态」DHCP 绑定**（原生 UCI RPC）。

### 无侵入第三方插件适配与设置中心
- 内置 **系统 → Solstice 设置**（保存于 `/etc/config/solstice`，`conffiles` 保障升级不覆盖）：
  - **OpenClash 适配**（首页驾驶舱 / 子页面样式美化，严格零入侵，不改动插件任何文件）
  - **跨平台毛玻璃自定义下拉菜单**
  - **默认外观模式**（自动 / 日间 / 夜间）与 **总览采样间隔**
  - **内置 GitHub 在线更新**（检查 GitHub Releases 最新版本、预览更新日志、SHA256 校验后一键升级并保留当前配置）
- 同时无侵入美化 Dockerman、iStore、SmartDNS、在线升级、软件包管理、防火墙及旧版 Lua 表单页面。

---

## 系统要求与兼容性

| 项目 | 要求 |
|---|---|
| **OpenWrt 版本** | **23.05+**（已在 OpenWrt `23.05.4` aarch64/nginx 与 `25.12` x86_64/uHTTPd 双实机验证） |
| **系统依赖** | `luci-base`、`luci-mod-status`（依赖 ucode LuCI 模板，**不支持** OpenWrt 22.03 及更早的 Lua LuCI） |
| **浏览器** | Chrome / Edge 111+、Safari 16.4+、Firefox 121+、Radian / CEF |

---

## 构建与安装

### 一键安装脚本（推荐，从 GitHub Releases 自动安装）

在 OpenWrt 23.05+ 路由器 SSH 中执行（自动识别 `opkg` / `apk`、校验 SHA256 并启用 Solstice）：

```sh
sh -c "$(wget -qO- https://raw.githubusercontent.com/Astruna/luci-theme-solstice/master/install.sh)"
```

可选参数：`--no-activate`（仅安装不切换当前主题）、`--version v1.0`（或 `v1.0-rc1`）或 `--uninstall`（卸载并回退至 Bootstrap）。
安装完成后，后续可在 **系统 → Solstice 设置 → 版本与更新** 中直接检查并一键更新。

### 通过 OpenWrt SDK 编译

将 `luci-theme-solstice` 放入匹配版本的 OpenWrt SDK `package/` 目录并编译：

```sh
make package/luci-theme-solstice/compile V=s
```

在路由器安装生成的 `.ipk`（23.05 / 24.10）或 `.apk`（25.12+）后，前往 **系统 → 系统 → 语言和界面 → 主题** 选择 `Solstice` 即可。

### 本地打包（开发测试用）

```sh
python3 tools/package.py
# 生成 dist/luci-theme-solstice-1.0.tar.gz
```

### 命令行回退

```sh
uci set luci.main.mediaurlbase='/luci-static/bootstrap' && uci commit luci
rm -rf /tmp/luci-indexcache* /tmp/luci-modulecache
```

---

## 本地自动化回归测试

```sh
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" node tests/dashboard.cjs
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" node tests/openclash.cjs
```

覆盖 `1440 / 1366 / 1024 / 820 / 390 / 320 / 1920 / 2560px` 全视口零横向溢出、零 Bootstrap 请求、防闪屏过渡保持、日夜双套图标热切换与一键静态租约绑定验证。

---

## 开源协议

基于 [Apache License 2.0](LICENSE) 开源。
