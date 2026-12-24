// Standalone verification for Solstice OpenClash 4-Layer Cockpit (Day, Night, Mobile 390px).
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright-core");

const themeRoot = path.resolve(__dirname, "../htdocs");
const distDir = path.resolve(__dirname, "../dist");

function buildPageHtml(dispatchPath, bodyInner, extraScripts = "") {
  return `<!doctype html><html lang="zh-CN" data-sol-shell="1"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<script src="/luci-static/solstice/appearance.js?v=9"></script>
<link rel="stylesheet" href="/luci-static/solstice/cascade.css?v=9">
</head>
<body data-page="${dispatchPath.join("-")}" data-sol-model="OpenWrt 25.12 · x86_64" data-sol-user="root">
<header><ul id="topmenu">
  <li><a href="#">状态</a><ul>
    <li><a href="/admin/status/overview">概览</a></li>
  </ul></li>
  <li><a href="#">服务</a><ul>
    <li><a href="/admin/services/openclash/client">OpenClash</a></li>
  </ul></li>
</ul><div id="indicators"></div></header>
<div class="container" id="maincontent">${bodyInner}</div>
<script src="/luci-static/solstice/data.js?v=9" defer></script>
<script src="/luci-static/solstice/solstice.js?v=9" defer></script>
${extraScripts}
<script>document.addEventListener("DOMContentLoaded",()=>{ window.L.loaded=true; document.dispatchEvent(new CustomEvent("luci-loaded")); });</script>
</body></html>`;
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1120 }, colorScheme: "light" });
    const errors = [];
    page.on("pageerror", (e) => { errors.push(e.message); console.error(e); });

    let toolbarCalls = 0;
    await page.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      const p = url.pathname;
      if (p.startsWith("/luci-static/solstice/")) {
        return route.fulfill({ path: path.join(themeRoot, p) });
      }
      if (p.includes("/admin/services/openclash/status")) {
        return route.fulfill({
          contentType: "application/json",
          body: JSON.stringify({
            running: true, clash: 1, core_type: "Smart", run_mode: "fake-ip-tun", rule_mode: "rule",
            meta_sniffer: "1", respect_rules: "0", oversea: "1", stream_unlock: "1",
            daip: "192.168.10.1", cn_port: "9090", mixed_port: "7893", dase: "secret",
            yacd: true, metacubexd: true, zashboard: true, dashboard: true,
          }),
        });
      }
      if (p.includes("/admin/services/openclash/last_version")) {
        return route.fulfill({ contentType: "application/json", body: JSON.stringify({ oplv: "v0.48.024", corelv: "alpha-smart" }) });
      }
      if (p.includes("/admin/services/openclash/announcement")) {
        return route.fulfill({ contentType: "application/json", body: JSON.stringify({ announcement: "OpenClash v0.48.024 · 当前运行 Mihomo Smart 内核（自定义覆写已生效）" }) });
      }
      if (p.includes("/admin/services/openclash/config_file_list")) {
        return route.fulfill({
          contentType: "application/json",
          body: JSON.stringify({
            current_config: "/etc/openclash/config/SmartAll.yaml",
            config_files: [
              { name: "SmartAll.yaml", path: "/etc/openclash/config/SmartAll.yaml", mtime: Math.floor(Date.now() / 1000) - 7200 },
              { name: "Backup-Home.yaml", path: "/etc/openclash/config/Backup-Home.yaml", mtime: Math.floor(Date.now() / 1000) - 86400 },
            ],
          }),
        });
      }
      if (p.includes("/admin/services/openclash/sub_info_get")) {
        return route.fulfill({
          contentType: "application/json",
          body: JSON.stringify({ status: "success", total_num: 500, percent: 68, used: "340 GB", total: "500 GB", expire: "2027-01-12" }),
        });
      }
      if (p.includes("/admin/services/openclash/toolbar_show")) {
        toolbarCalls += 1;
        return route.fulfill({
          contentType: "application/json",
          body: JSON.stringify({
            sample_valid: true, connections: 38,
            down_total: 2673600000 + toolbarCalls * 14500000,
            up_total: 48960000 + toolbarCalls * 1120000,
            mem: 148897792, cpu_ticks: String(toolbarCalls * 22), cpu_count: "4", load_avg: "18.0",
          }),
        });
      }
      if (p.includes("/admin/services/openclash/clients_ac")) {
        return route.fulfill({
          contentType: "application/json",
          body: JSON.stringify({
            ok: true, default_dir: "proxy", need_fix: false,
            devices: [
              { mac: "02:00:5E:00:01:01", ip: "192.168.10.104", name: "MacBook Pro", online: true, dir: "proxy", listed: false },
              { mac: "02:00:5E:00:01:02", ip: "192.168.10.10", name: "Home NAS", online: true, dir: "direct", listed: true },
              { mac: "02:00:5E:00:01:03", ip: "192.168.10.48", name: "Apple TV 4K", online: true, dir: "proxy", listed: false },
            ],
          }),
        });
      }
      if (p.includes("/admin/services/openclash/myip_check")) {
        return route.fulfill({
          contentType: "text/plain",
          body: [
            JSON.stringify({ name: "pcol", ip: "203.0.113.42", geo: "Example ISP (Direct)" }),
            JSON.stringify({ name: "ipip", ip: "203.0.113.42", geo: "Example ISP (Direct)" }),
            JSON.stringify({ name: "ipsb", ip: "198.51.100.19", geo: "Example Edge (Proxy)" }),
            JSON.stringify({ name: "ipify", ip: "198.51.100.19", geo: "Example Edge (Proxy)" }),
          ].join("\n"),
        });
      }
      if (p.includes("/admin/services/openclash/website_check")) {
        return route.fulfill({
          contentType: "text/plain",
          body: [
            JSON.stringify({ domain: "baidu.com", success: true, response_time: 18 }),
            JSON.stringify({ domain: "music.163.com", success: true, response_time: 24 }),
            JSON.stringify({ domain: "github.com", success: true, response_time: 58 }),
            JSON.stringify({ domain: "youtube.com", success: true, response_time: 52 }),
          ].join("\n"),
        });
      }
      if (p === "/admin/services/openclash/client") {
        return route.fulfill({
          contentType: "text/html; charset=utf-8",
          body: buildPageHtml(
            ["admin", "services", "openclash", "client"],
            '<div id="tabmenu"><ul class="tabs"><li class="active"><a href="#">运行状态</a></li><li><a href="#">覆写设置</a></li><li><a href="#">规则设置</a></li><li><a href="#">插件设置</a></li><li><a href="#">配置文件管理</a></li><li><a href="#">运行日志</a></li></ul></div><div id="view"><form name="cbi"><div class="cbi-map"><h2>OpenClash</h2><fieldset class="cbi-section"><div class="oc"><div class="main-cards-container">LEGACY</div></div></fieldset></div></form></div>',
            '<script src="/luci-static/solstice/openclash.js?v=10" defer></script>',
          ),
        });
      }
      return route.fulfill({ status: 200, contentType: "text/plain", body: "" });
    });

    await page.addInitScript(() => {
      window.L = {
        url: (...p) => "/" + p.join("/"),
        resource: (...p) => "/luci-static/resources/" + p.join("/"),
        env: {
          media: "/luci-static/solstice",
          resource: "/luci-static/resources",
          dispatchpath: location.pathname.replace(/^\/+/, "").split("/"),
        },
        require: async () => ({ declare: () => async () => ({}) }),
      };
    });

    await page.goto("http://solstice.test/admin/services/openclash/client");
    await page.locator("#sol-oc-host").waitFor();
    await page.waitForTimeout(1400);
    const check = await page.evaluate(() => {
      const h2 = document.querySelector("#maincontent .cbi-map > h2");
      const cards = document.querySelector(".oc .main-cards-container");
      const form = document.querySelector('#maincontent form[name="cbi"]');
      const tab = document.querySelector("#tabmenu");
      const hostEl = document.querySelector("#sol-oc-host");
      const tabRect = tab ? tab.getBoundingClientRect() : null;
      const hostRect = hostEl ? hostEl.getBoundingClientRect() : null;
      const shadowText = hostEl?.shadowRoot?.textContent || "";
      const sr = hostEl?.shadowRoot;
      // Inject realistic wrapped legacy _webz button and verify clicking Zashboard invokes inner <input>
      const wrap = document.createElement("button");
      wrap.id = "_webz";
      wrap.innerHTML = '<input type="button" value="Zashboard">';
      let zashClicked = false;
      wrap.querySelector("input").addEventListener("click", () => { zashClicked = true; });
      document.body.appendChild(wrap);
      sr?.querySelector('[data-panel="_webz"]')?.click();
      wrap.remove();
      return {
        h2Hidden: !h2 || getComputedStyle(h2).display === "none" || h2.offsetHeight === 0,
        cardsHidden: !cards || getComputedStyle(cards).display === "none",
        formHeight: form ? form.offsetHeight : 0,
        tabAboveHost: !!(tabRect && hostRect && tabRect.bottom <= hostRect.top + 1),
        hasRemovedBadge: shadowText.includes("Solstice 驾驶舱"),
        hasHeroCat: !!sr?.querySelector(".orb .oc-cat-svg"),
        devCount: sr?.querySelectorAll(".dev-strip .dev-av")?.length || 0,
        zashClicked,
      };
    });
    assert.equal(check.h2Hidden, true, "Legacy OpenClash h2 must be hidden");
    assert.equal(check.cardsHidden, true, "Legacy OpenClash main cards must be hidden");
    assert.equal(check.formHeight, 0, "Legacy OpenClash form should occupy 0px height");
    assert.equal(check.tabAboveHost, true, "#tabmenu must remain at top above OpenClash cockpit");
    assert.equal(check.hasRemovedBadge, false, "Solstice cockpit badge text must be removed");
    assert.equal(check.hasHeroCat, true, "OpenClash hero must display the OpenClash cat icon");
    assert.equal(check.devCount, 13, "Footer must preserve all 13 original OpenClash contributor avatars");
    assert.equal(check.zashClicked, true, "Clicking Zashboard launcher must invoke the real inner legacy button");

    await page.screenshot({ path: path.join(distDir, "prod-openclash-day.png"), fullPage: true });
    await page.emulateMedia({ colorScheme: "dark" });
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(distDir, "prod-openclash-night.png"), fullPage: true });
    await page.emulateMedia({ colorScheme: "light" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(200);
    const ocOv = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    await page.screenshot({ path: path.join(distDir, "prod-openclash-mobile.png"), fullPage: true });
    assert.equal(ocOv, 0, "OpenClash mobile overflow: " + ocOv);
    assert.deepEqual(errors, [], "Zero JS errors expected");
    console.log("PASS: OpenClash 4-Layer Cockpit (Day/Night/Mobile 0px overflow, top tabmenu)");
  } finally {
    await browser.close();
  }
})();
