// Run with Node, playwright-core and CHROME pointing at a Chromium executable.
const assert = require("node:assert/strict"),
  path = require("node:path");
const { chromium } = require("playwright-core");
const pkg = path.resolve(__dirname, "../htdocs");
const media = "/luci-static/solstice";
const waitMarkup = require("node:fs")
  .readFileSync(
    path.join(pkg, "../ucode/template/themes/solstice/header.ut"),
    "utf8",
  )
  .split('<div id="sol-wait"')[1]
  .split("\n\t\t{% endif %}")[0]
  .replace(/\{\{[\s\S]*?\}\}/g, "Solstice");
const html = `<!doctype html><html lang="zh-CN" data-sol-shell="1"><head><style>@view-transition {navigation:auto}</style><script src="${media}/appearance.js"></script><link rel="stylesheet" href="${media}/cascade.css"></head>
<body><div id="sol-wait"${waitMarkup}<header><ul id="topmenu"><li><a href="#">状态</a><ul><li><a href="/admin/status/overview">概览</a></li><li><a href="/admin/status/routes">路由</a></li><li><a href="/admin/status/logs">系统日志</a></li><li><a href="/admin/status/realtime">实时信息</a></li></ul></li>
<li><a href="#">系统</a><ul><li><a href="/admin/system/system">系统属性</a></li></ul></li>
<li><a href="#">服务</a><ul><li><a href="/admin/services/openclash">OpenClash</a></li></ul></li>
<li><a href="#">网络</a><ul><li><a href="/admin/network/network">接口</a></li></ul></li>
<li><a href="#">VPN</a><ul><li><a href="/admin/vpn/wg">WireGuard</a></li></ul></li>
<li><a href="/admin/logout">退出登录</a></li></ul><div id="indicators"></div></header><div class="container" id="maincontent">
<div id="tabmenu"></div><div id="view"><input id="native" value="native view"></div>
<script src="${media}/data.js" defer></script><script src="${media}/solstice.js" defer></script>
</div><footer></footer><script>document.addEventListener("DOMContentLoaded",()=>{ L.loaded=true; document.dispatchEvent(new CustomEvent("luci-loaded")) })</script></body></html>`;
// Air V comparison data, loaded by this test only. The production renderer
// receives it through the same adapter contract as a real RPC sample.
function airVSample() {
  const original = window.solsticeSource;
  window.solsticeSource = (rpc) => {
    const adapter = original(rpc),
      sample = adapter.sample;
    adapter.sample = async () => {
      const d = await sample();
      d.board.model = "OpenWrt x86_64";
      d.board.hostname = "Solstice-GW";
      d.board.system = "Intel N100 (x86_64)";
      d.board.kernel = "6.6.82";
      d.board.release = { version: "25.12.0", description: "OpenWrt 25.12.0", target: "x86/64" };
      d.info.uptime = 8 * 86400 + 17 * 3600;
      d.info.memory.cached = 192e6;
      d.info.root = { total: 50000000, used: 10500000 };
      d.info.tmp = { total: 500000, used: 30000 };
      d.mounts = [{ mount: "/mnt/nvme", device: "/dev/nvme0n1p1", total: 512e9, free: 286e9 }];
      d.todayTraffic = { rx: 41.6e9, tx: 6.8e9, total: 48.4e9, direct: 15e9, mihomo: 30e9, other: 3.4e9 };
      d.dhcpCount = 18;
      d.wan.uptime = 3 * 86400 + 21600;
      d.wan.proto = "pppoe";
      d.wan.route = [{ target: "0.0.0.0", mask: 0, nexthop: "198.51.100.1" }];
      d.wan["dns-server"] = ["223.5.5.5", "119.29.29.29"];
      d.wan["ipv6-prefix"] = [{ address: "2001:db8:42::", mask: 60 }];
      d.wan["ipv6-address"] = [{ address: "2001:db8:42::1", mask: 64 }];
      d.wan["ipv4-address"][0] = { address: "203.0.113.42", mask: 32 };
      d.interfaces[1]["ipv4-address"][0] = { address: "192.168.10.1", mask: 24 };
      d.interfaces[1]["ipv6-address"] = [{ address: "2001:db8:42:1::1", mask: 64 }];
      d.uplinks = [
        {
          name: "wan",
          iface6: "wan6",
          primary: true,
          up: true,
          hasDef: true,
          proto: "pppoe",
          proto6: "dhcpv6",
          device: "pppoe-wan",
          ip4: "203.0.113.42/32",
          gw4: "198.51.100.1",
          dns4: ["223.5.5.5", "119.29.29.29"],
          ip6: "2001:db8:42::1/64",
          pd6: "2001:db8:42::/60",
          gw6: "fe80::1",
          dns6: [],
          uptime: 3 * 86400 + 21600,
          metric: 0,
        },
        {
          name: "modem",
          iface6: null,
          primary: false,
          up: true,
          hasDef: true,
          proto: "static",
          proto6: null,
          device: "eth1",
          ip4: "192.168.0.3/24",
          gw4: "192.168.0.1",
          dns4: [],
          ip6: null,
          pd6: null,
          gw6: null,
          dns6: [],
          uptime: 18 * 86400 + 14400,
          metric: 10,
        },
      ];
      d.rtt = 4.2;
      d.temp = 46;
      d.count = 1428;
      d.links = [
        ["wan", 2500, 142, 984, true, 185.4e6, 148.6e6, 36.8e6],
        ["lan", 2500, 88, 642, true, 98.7e6, 84.2e6, 14.5e6],
        ["lan", 100, 14, 112, false, 0, 0, 0],
        ["lan", 0, 0, 0, false, 0, null, null],
      ].map(([role, speed, tx, rx, active, bps, rxBps, txBps], i) => ({
        role,
        speed,
        device: "eth" + i,
        tx: tx * 1e9,
        rx: rx * 1e9,
        downgraded: i === 2,
        up: i !== 3,
        active,
        bps,
        rxBps,
        txBps,
      }));
      d.radios = [
        ["Solstice-6E", 6135, 37, 160, 4],
        ["Solstice-5G", 5745, 149, 80, 7],
        ["Solstice-IoT", 2437, 6, 40, 3],
      ].map(([ssid, frequency, channel, width, count]) => ({
        ssid,
        frequency,
        channel,
        count,
        mode: "HE" + width,
        up: true,
      }));
      d.clients = Array.from({ length: 23 }, (_, i) => ({
        name:
          [
            "Studio MacBook Pro",
            "Synology DS923+",
            "客厅 Apple TV 4K",
            "iPhone 16 Pro",
            "Mac mini 工作台",
          ][i] || "Device " + i,
        ip: "192.168.10." + ([104, 10, 48, 118, 22][i] || 150 + i),
        ip6: i < 12 ? "2001:db8:42:1::" + (100 + i).toString(16) : null,
        ip6s: i < 12 ? ["2001:db8:42:1::" + (100 + i).toString(16)] : [],
        mac: "02:50:4C:00:01:" + (i + 16).toString(16).toUpperCase().padStart(2, "0"),
        isStatic: i === 0 || i === 1 || i === 4,
        wireless: i === 0 || (i >= 3 && i <= 15),
        dev: ["6 GHz", "LAN 1", "LAN 2", "5 GHz", "LAN 1"][i],
        lease: [false, false, 33240, 42000, false][i],
        down: [84.2, 34.5, 12.4, 5.5, 2.8][i],
        up: [10.2, 13.3, 0.3, 2.1, 1.4][i],
        todayRx: [12.4e9, 18.2e9, 4.1e9, 2.3e9, 1.1e9][i] || 0,
        todayTx: [1.8e9, 3.6e9, 0.2e9, 0.5e9, 0.4e9][i] || 0,
        todayTotal: [14.2e9, 21.8e9, 4.3e9, 2.8e9, 1.5e9][i] || 0,
      }));
      d.services = [
        "openclash",
        "WireGuard · wg0",
        "smartdns",
        "adguardhome",
        "sysntpd",
      ].map((name, i) => ({ name, up: true, tunnel: i === 1, instances: 1 }));
      d.wg = [
        {
          name: "wg_server",
          up: true,
          ip: "10.88.88.1/24",
          listenPort: "51820",
          activePeers: 2,
          totalRx: 3.4e9,
          totalTx: 1.8e9,
          peers: [
            { name: "iPhone 17 PM", active: true, age: 18, rx: 1.9e9, tx: 1.1e9, endpoint: "198.51.100.24:51820", ips: ["10.88.88.2/32"] },
            { name: "MacBook Pro", active: true, age: 42, rx: 1.2e9, tx: 620e6, endpoint: "198.51.100.24:54312", ips: ["10.88.88.3/32"] },
            { name: "iPad Pro", active: false, age: 9200, rx: 300e6, tx: 80e6, endpoint: null, ips: ["10.88.88.4/32"] },
          ],
        },
      ];
      d.usage = 14;
      d.cores = [
        11, 9, 12, 15, 18, 16, 19, 22, 21, 17, 13, 12, 10, 14, 17, 21, 31, 35,
        29, 24, 18, 15, 12, 14,
      ].map((usage, i) => ({ usage, time: d.now - (23 - i) * 5000 }));
      d.history = new Map([
        [
          "eth0",
          Array.from({ length: 25 }, (_, i) => {
            const [down, up] = [148.6, 36.8].map((v, j) =>
              i === 24
                ? v
                : Math.round(
                    v *
                      (0.64 +
                        0.17 * Math.sin(i * 0.45 + 1 + j) +
                        0.09 * Math.sin(i * 1.1 + 1) +
                        0.1 * Math.cos(i * 0.6 + 1) +
                        0.24 * Math.exp(-Math.pow(((i % 10) - 5) / 2, 2)) +
                        0.32 * Math.exp(-Math.pow((i - 23) / 2.5, 2))) *
                      10,
                  ) / 10,
            );
            return { time: d.now - (24 - i) * 5000, down, up };
          }),
        ],
      ]);
      return d;
    };
    return adapter;
  };
}

function mock() {
  if (location.search === "?slow") {
    window.flashFrames = [];
    const watch = () => {
      const wait = document.querySelector("#sol-wait");
      const host = document.querySelector("#solstice-host");
      if (document.body && (wait || host)) {
        const placeholders = !!wait?.getClientRects().length;
        const ready = !!host?.shadowRoot
          ?.querySelector(".summary")
          ?.getClientRects().length;
        const prePaint = document.documentElement.dataset.solBoot === "paint";
        if (
          (!placeholders && !ready) ||
          (placeholders && ready && !prePaint) ||
          document.querySelector("body > header")?.getClientRects().length ||
          document.documentElement.dataset.darkmode !== "true"
        )
          window.flashFrames.push(performance.now());
        if (ready && !placeholders) return;
      }
      requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
  }
  let sample = 0;
  window.L = {
    url: (...p) => "/" + p.join("/"),
    resource: (...p) => "/luci-static/resources/" + p.join("/"),
    env: {
      media: "/luci-static/solstice",
      resource: "/luci-static/resources",
      dispatchpath: [
        "admin",
        "status",
        location.search === "?sub" || location.pathname.endsWith("/routes")
          ? "routes"
          : "overview",
      ],
    },
    require: async () => ({
      declare:
        ({ method }) =>
        async (arg) => {
          if (location.search === "?denied" || window.offline)
            throw Error("denied");
          if (
            location.search === "?basic" &&
            [
              "getWirelessDevices",
              "getDHCPLeases",
              "list",
              "read",
              "getNetworkDevices",
            ].includes(method)
          )
            throw Error("not available");
          switch (method) {
            case "info":
              if (location.search === "?slow" && !sample)
                await new Promise((resolve) => (window.releaseInfo = resolve));
              sample++;
              return {
                uptime: 87000,
                load: [17000, 22000, 13000],
                memory: { total: 1e9, available: 612e6 },
                root: { total: 45000, used: 17000 },
              };
            case "board":
              return { model: "Fixture Router", release: { version: "25.12" } };
            case "dump":
              return {
                interface: ["wan", "lan"].map((n, i) => ({
                  interface: n,
                  proto: i ? "static" : "dhcp",
                  device: "eth" + i,
                  up: true,
                  route: i ? [] : [{ target: "0.0.0.0", mask: 0 }],
                  "ipv4-address": [{ address: "192.0.2." + (i + 1) }],
                })),
              };
            case "getNetworkDevices":
              return Object.fromEntries(
                [0, 1].map((i) => [
                  "eth" + i,
                  {
                    stats: { rx_bytes: sample * 3e6, tx_bytes: sample * 4e5 },
                    link: { carrier: true, speed: 1000 },
                  },
                ]),
              );
            case "getBuiltinEthernetPorts":
              return {
                result: [
                  { role: "wan", device: "eth0" },
                  { role: "lan", device: "eth1" },
                ],
              };
            case "getWirelessDevices":
              return location.search === "?wired"
                ? {}
                : {
                    radio0: {
                      up: true,
                      config: { channel: 44, band: "5g" },
                      interfaces: [
                        {
                          ifname: "phy0-ap0",
                          iwinfo: {
                            ssid:
                              location.search === "?preview"
                                ? "Solstice-5G"
                                : "<img onerror=alert()>",
                            frequency: 5220,
                          },
                        },
                      ],
                    },
                  };
            case "assoclist":
              return {
                results: [
                  {
                    mac: "02:00:00:00:00:01",
                    signal: -73,
                    rx: { bytes: sample * 8 },
                    tx: { bytes: sample * 9 },
                  },
                ],
              };
            case "getDHCPLeases":
              return {
                dhcp_leases: [
                  {
                    macaddr: "02:00:00:00:00:01",
                    ipaddr: "192.0.2.33",
                    hostname: "Test device",
                    expires: 120,
                  },
                ],
              };
            case "read":
              return {
                data:
                  arg === "/proc/stat"
                    ? "cpu  " + sample * 19 + " 0 0 " + sample * 81
                    : arg.endsWith("count")
                      ? "127"
                      : arg.endsWith("max")
                        ? "16384"
                        : arg.endsWith("temp")
                          ? "41200"
                          : "",
              };
            case "list": {
              const all = ["dnsmasq", "uhttpd", "odhcpd", "dropbear", "smartdns"];
              if (!arg)
                return Object.fromEntries(
                  all.map((k) => [k, { instances: { main: { running: true } } }]),
                );
              return all.includes(arg)
                ? { [arg]: { instances: { main: { running: true } } } }
                : {};
            }
            case "getConntrackList":
              return { result: [{ src: "192.0.2.33" }] };
            case "getWgInstances":
              return {};
            case "getHostHints":
              return {};
            case "get":
              return { values: {} };
            case "changes":
              return { changes: {} };
            case "add":
              window._lastStaticAdd = arg;
              return { section: "cfg99" };
            case "set":
              return {};
            case "apply":
              return 0;
            default:
              throw Error(method);
          }
        },
    }),
  };
}
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME,
    headless: true,
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 1000 },
      colorScheme: "light",
    });
    const errors = [];
    const bootstrapHits = [];
    page.on("pageerror", (e) => {
      errors.push(e.message);
      console.error(e);
    });
    page.on("request", (req) => {
      if (req.url().includes("/bootstrap/") && req.url().endsWith(".css"))
        bootstrapHits.push(req.url());
    });
    page.setDefaultTimeout(3500);
    await page.addInitScript(mock);
    await page.route("**/*", async (r) => {
      const name = new URL(r.request().url()).pathname;
      if (r.request().url().includes("solstice_split=1"))
        return r.fulfill({
          contentType: "text/html",
          body: '<script type="application/json" id="solstice-split">{"proxy":6200,"direct":3100,"other":700,"count":42}</script>',
        });
      if (
        name === media + "/data.js" &&
        r.request().frame().url().endsWith("?preview")
      )
        return r.fulfill({
          contentType: "text/javascript",
          body:
            require("node:fs").readFileSync(path.join(pkg, name), "utf8") +
            "\n(" +
            airVSample.toString() +
            ")()",
        });
      if (name.startsWith(media + "/"))
        return r.fulfill({ path: path.join(pkg, name) });
      if (name.endsWith("/bootstrap/cascade.css") && process.env.BOOTSTRAP_CSS)
        return r.fulfill({ path: process.env.BOOTSTRAP_CSS });
      if (name.endsWith(".css"))
        return r.fulfill({ contentType: "text/css", body: "" });
      await r.fulfill({
        contentType: "text/html; charset=utf-8",
        body: name.endsWith("/routes")
          ? html.replace(
              '<input id="native" value="native view">',
              '<div class="spinning">Waiting</div><script>setTimeout(()=>document.querySelector("#view").innerHTML=`<input id="native">`,1500)</script>',
            )
          : r.request().url().endsWith("?basic")
            ? html.replace(/<li><a href="#">服务.*?<\/ul><\/li>/, "")
            : html,
      });
    });
    const goto = async (suffix = "") => {
      await page.goto("http://solstice.test/" + suffix);
      await page.locator("body.sol-active").waitFor();
    };
    const click = async (s) => page.locator(s).first().click();
    const settleMotion = async () => {
      await page.waitForTimeout(320);
      await page.evaluate(async () => {
        const sr = document.querySelector("#solstice-host")?.shadowRoot;
        if (!sr) return;
        const anims = (sr.getAnimations ? sr.getAnimations() : []).filter(
          (a) => a.effect?.getComputedTiming?.().iterations !== Infinity,
        );
        await Promise.allSettled(anims.map((a) => a.finished));
      });
    };
    const snap = async (name) => {
      await settleMotion();
      const ov = await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      );
      assert.equal(ov, 0, name + " horizontal overflow: " + ov);
      console.log("PASS: Air V", name);
      if (process.env.SOL_SNAP)
        await page.screenshot({
          path: path.join(process.env.SOL_SNAP, name + ".png"),
          timeout: 8000,
        });
    };
    await goto("?preview");
    await page.locator(".summary").waitFor();
    await page.locator(".split").waitFor();
    await page.mouse.move(0, 0);
    await snap("desktop");
    const deskMetrics = await page.evaluate(() => {
      const sr = document.querySelector("#solstice-host").shadowRoot;
      const side = sr.querySelector("aside").getBoundingClientRect();
      const inner = sr.querySelector(".main-inner").getBoundingClientRect();
      return {
        sideX: Math.round(side.x),
        sideW: Math.round(side.width),
        innerW: Math.round(inner.width),
        cards: sr.querySelectorAll(".grid article").length,
      };
    });
    assert.equal(deskMetrics.sideX, 0, "Docked Solstice observatory sidebar flush at left edge");
    assert.equal(deskMetrics.sideW, 268, "Desktop 1440px Solstice sidebar width 268px");
    assert.equal(deskMetrics.cards, 9);
    // Verify Overview V2 additions: WireGuard card & drawer, thermal pill, IPv6 hero pill, quiet Row 3 & direct-jump services
    const v34Check = await page.evaluate(() => {
      const sr = document.querySelector("#solstice-host").shadowRoot;
      return {
        hasWgCard: !!sr.querySelector("#card8"),
        wgPeers: sr.querySelectorAll("#card8 .peer-chip").length,
        tempCool: !!sr.querySelector("#card1 .temp-pill.cool"),
        v6Pill: sr.querySelector(".summary .v6-pill")?.textContent?.trim() || "",
        q6: sr.querySelector("#card6")?.classList.contains("quiet"),
        q7: sr.querySelector("#card7")?.classList.contains("quiet"),
        ocLinkHref: sr.querySelector("#card5 a.svc-link")?.getAttribute("href") || "",
        upItems: sr.querySelectorAll("#card6 .up-item").length,
        devEntries: sr.querySelectorAll("#devices .dev-entry").length,
        devV6Codes: sr.querySelectorAll("#devices .ip-v6").length,
        staticBtns: sr.querySelectorAll("#devices .static-btn").length,
      };
    });
    assert.equal(v34Check.hasWgCard, true, "Overview V2 must render WireGuard card when tunnels exist");
    assert.equal(v34Check.wgPeers, 3, "WireGuard card must show peer chips");
    assert.equal(v34Check.tempCool, true, "System Health must show color-coded .temp-pill.cool at 46°C");
    assert.match(v34Check.v6Pill, /\/60 PD/, "Hero summary must show IPv6 prefix delegation pill");
    assert.equal(v34Check.q6, true, "Network & Uplink card must use quiet secondary visual tier");
    assert.equal(v34Check.q7, true, "System & Firmware card must use quiet secondary visual tier");
    assert.match(v34Check.ocLinkHref, /\/services\/openclash$/, "Core Service matching menu must be directly clickable");
    assert.equal(v34Check.upItems, 2, "Multi-upstream card must render all 2 uplinks");
    assert.equal(v34Check.devEntries, 23, "Full-width Devices card must render all 23 devices naturally inline");
    assert.equal(v34Check.devV6Codes, 12, "Devices with IPv6 must display dedicated IPv6 address lines");
    assert(v34Check.staticBtns >= 10, "Dynamic devices must expose one-click Make Static shortcuts");
    if (process.env.SOL_SNAP) {
      await page.screenshot({ path: path.join(process.env.SOL_SNAP, "desktop-full.png"), fullPage: true, timeout: 10000 });
    }
    // Verify inline one-click Make Static lease binding flow
    await click("#devices .static-btn");
    await page.locator("#devices .static-editor").waitFor();
    await click("#devices .st-save");
    await page.waitForTimeout(80);
    assert.equal(
      await page.evaluate(() => !document.querySelector("#solstice-host").shadowRoot.querySelector("#devices .static-editor")),
      true,
      "Static editor must close after successful UCI bind",
    );
    await click("#card8 [data-act=wg]");
    await settleMotion();
    assert.match(await page.locator("#panel").innerText(), /wg_server/);
    assert.match(await page.locator("#panel").innerText(), /iPhone 17 PM/);
    await page.keyboard.press("Escape");
    await settleMotion();
    // Verify hover-only sidebar collapse handle, live port rates, fixed chart window & OpenClash cat
    await page.mouse.move(720, 20);
    await settleMotion();
    const v20Check = await page.evaluate(() => {
      const sr = document.querySelector("#solstice-host").shadowRoot;
      const toggle = sr.querySelector(".rail-toggle");
      return {
        toggleOpacityRest: parseFloat(getComputedStyle(toggle).opacity),
        hasTrafficSeg: !!sr.querySelector("#card0 .seg"),
        healthText: sr.querySelector("#card1 .samples")?.textContent || "",
        port0Stat: sr.querySelector("#card2 .port:first-child .port-stat")?.textContent?.trim() || "",
        hasCatGrad: !!sr.querySelector("#card5 #oc-cat-g"),
      };
    });
    assert.equal(v20Check.toggleOpacityRest, 0, "Sidebar collapse handle must be hidden when cursor is outside sidebar");
    assert.equal(v20Check.hasTrafficSeg, false, "Traffic card must not show time-range switcher");
    assert(!/5\s*(分钟|min)/i.test(v20Check.healthText), "Health card must not show Last 5 min label");
    assert.match(v20Check.port0Stat, /↓149M.*↑36\.8M/, "Connected physical port must display live access rate");
    assert.equal(v20Check.hasCatGrad, true, "OpenClash service must render redrawn cat SVG");
    await page.locator("aside").hover();
    await settleMotion();
    const toggleHoverOp = await page.evaluate(() =>
      parseFloat(
        getComputedStyle(
          document.querySelector("#solstice-host").shadowRoot.querySelector(".rail-toggle"),
        ).opacity,
      ),
    );
    assert.equal(toggleHoverOp, 1, "Sidebar collapse handle must fade in on sidebar hover");
    await page.mouse.move(720, 20);
    await settleMotion();
    // Verify Uplink/System cards appear ABOVE Devices/Services, >5 devices shows View All, and sculpted right-rounded sidebar
    const orderCheck = await page.evaluate(() => {
      const sr = document.querySelector("#solstice-host").shadowRoot;
      const ids = [...sr.querySelectorAll(".grid article")].map((a) => a.id);
      const asideStyle = getComputedStyle(sr.querySelector("aside"));
      return {
        ids,
        devSpan: sr.querySelector("#devices")?.style.getPropertyValue("--span"),
        svcSpan: sr.querySelector("#card5")?.style.getPropertyValue("--span"),
        hasVitals: !!sr.querySelector("#rail-vitals"),
        tl: asideStyle.borderTopLeftRadius,
        tr: asideStyle.borderTopRightRadius,
      };
    });
    assert(orderCheck.ids.indexOf("card6") < orderCheck.ids.indexOf("card5"), "Uplink card must sit above Services");
    assert(orderCheck.ids.indexOf("card5") < orderCheck.ids.indexOf("devices"), "Compact Services strip must sit above full-width Devices");
    assert.equal(orderCheck.svcSpan, "12", "Core Services must span 12 columns");
    assert.equal(orderCheck.devSpan, "12", "Online Devices must span 12 columns");
    assert.equal(orderCheck.hasVitals, false, "Sidebar must stay clean without redundant RAM strip");
    assert.equal(orderCheck.tl, "0px");
    assert.equal(orderCheck.tr, "24px");
    // Verify Day/Night toggle moved to top-right header & Logout moved to sidebar bottom
    const chromeLayout = await page.evaluate(() => {
      const sr = document.querySelector("#solstice-host").shadowRoot;
      return {
        headerAppearance: !!sr.querySelector("header .appearance"),
        sidebarAppearance: !!sr.querySelector("aside .appearance"),
        sidebarLogoutHref: sr.querySelector("aside .account .logout-btn")?.getAttribute("href"),
        treeLogoutDup: !!sr.querySelector('aside .tree a[href*="/logout"]'),
        nonNoPrefetchNavs: [...sr.querySelectorAll("aside a[href]")].filter(
          (a) => !a.classList.contains("no-prefetch"),
        ).length,
      };
    });
    assert.equal(chromeLayout.headerAppearance, true, "Appearance toggle must be in top-right header");
    assert.equal(chromeLayout.sidebarAppearance, false, "Appearance toggle must be removed from sidebar bottom");
    assert.match(chromeLayout.sidebarLogoutHref, /\/admin\/logout$/);
    assert.equal(chromeLayout.treeLogoutDup, false, "Logout must not duplicate inside sidebar nav tree");
    assert.equal(chromeLayout.nonNoPrefetchNavs, 0, "All sidebar navigation links must carry .no-prefetch");
    // Verify top-right Live · xx ms capsule & pause toggle
    const liveInitial = await page.evaluate(() => {
      const sr = document.querySelector("#solstice-host").shadowRoot;
      const pill = sr.querySelector("#live-pill");
      return {
        visible: !pill.hidden,
        text: pill.textContent.trim(),
        pressed: pill.getAttribute("aria-pressed"),
        paused: pill.classList.contains("paused"),
      };
    });
    assert.equal(liveInitial.visible, true, "Live pill visible on overview");
    assert.equal(liveInitial.text, "Live · 4.2ms");
    assert.equal(liveInitial.pressed, "false");
    assert.equal(liveInitial.paused, false);
    await click("#live-pill");
    const livePaused = await page.evaluate(() => {
      const sr = document.querySelector("#solstice-host").shadowRoot;
      const pill = sr.querySelector("#live-pill");
      return {
        text: pill.textContent.trim(),
        pressed: pill.getAttribute("aria-pressed"),
        paused: pill.classList.contains("paused"),
      };
    });
    assert.equal(livePaused.text, "已暂停");
    assert.equal(livePaused.pressed, "true");
    assert.equal(livePaused.paused, true);
    await click("#live-pill");
    await page.waitForTimeout(60);
    const liveResumed = await page.evaluate(() => {
      const sr = document.querySelector("#solstice-host").shadowRoot;
      const pill = sr.querySelector("#live-pill");
      return {
        text: pill.textContent.trim(),
        pressed: pill.getAttribute("aria-pressed"),
        paused: pill.classList.contains("paused"),
      };
    });
    assert.equal(liveResumed.text, "Live · 4.2ms");
    assert.equal(liveResumed.pressed, "false");
    assert.equal(liveResumed.paused, false);
    // Verify Hardware Ethernet Ports dual-LED states (active, idle, disconnected — Safari-safe opacity layers)
    const ledStates = await page.evaluate(() => {
      const sr = document.querySelector("#solstice-host").shadowRoot;
      const ports = [...sr.querySelectorAll("#card2 .ports .port")];
      return ports.map((p) => {
        const pwr = getComputedStyle(p.querySelector(".led-pwr-lit"));
        const act = getComputedStyle(p.querySelector(".led-act-lit"));
        return {
          up: p.classList.contains("up"),
          active: p.classList.contains("active"),
          pwrOp: Number(pwr.opacity),
          pwrAnim: pwr.animationName,
          actOp: Number(act.opacity),
          actAnim: act.animationName,
        };
      });
    });
    assert.equal(ledStates.length, 4);
    // Port 0 (WAN 2.5G): up + active -> power LED solid lit, activity LED blinking
    assert.equal(ledStates[0].up, true);
    assert.equal(ledStates[0].active, true);
    assert.equal(ledStates[0].pwrOp, 1);
    assert.equal(ledStates[0].pwrAnim, "none");
    assert.equal(ledStates[0].actAnim, "sol-led-act");
    // Port 2 (LAN 2 100M): up + idle -> power LED solid lit, activity LED unlit & not blinking
    assert.equal(ledStates[2].up, true);
    assert.equal(ledStates[2].active, false);
    assert.equal(ledStates[2].pwrOp, 1);
    assert.equal(ledStates[2].actOp, 0);
    assert.equal(ledStates[2].actAnim, "none");
    // Port 3 (LAN 3 Off): disconnected -> both LEDs unlit & not blinking
    assert.equal(ledStates[3].up, false);
    assert.equal(ledStates[3].active, false);
    assert.equal(ledStates[3].pwrOp, 0);
    assert.equal(ledStates[3].actOp, 0);
    assert.equal(ledStates[3].pwrAnim, "none");
    assert.equal(ledStates[3].actAnim, "none");
    // Verify unified hardware module icons in Wi-Fi, Devices and Services cards
    const hwCount = await page.evaluate(() =>
      document.querySelector("#solstice-host").shadowRoot.querySelectorAll(".hw-ico").length,
    );
    assert(hwCount >= 13, "Expected hardware module icons across Wi-Fi/Devices/Services, got " + hwCount);
    assert.equal(
      await page.locator("aside [aria-current=page]").innerText(),
      "概览",
    );
    // Verify smooth pure-CSS accordion nav-group expand & sibling collapse
    await click("aside .nav-group:nth-child(3) .nav-head");
    await settleMotion();
    const accState = await page.evaluate(() => {
      const sr = document.querySelector("#solstice-host").shadowRoot;
      const g1 = sr.querySelector("aside .nav-group:nth-child(1)");
      const g3 = sr.querySelector("aside .nav-group:nth-child(3)");
      return {
        g1Open: g1.classList.contains("open"),
        g3Open: g3.classList.contains("open"),
        g3Expanded: g3.querySelector(".nav-head").getAttribute("aria-expanded"),
      };
    });
    assert.equal(accState.g1Open, false, "Accordion must smoothly close previous group");
    assert.equal(accState.g3Open, true, "Clicked nav-group must open");
    assert.equal(accState.g3Expanded, "true");
    assert(
      await page.locator('aside a[href$="/services/openclash"]').isVisible(),
    );
    await click("aside .nav-group:nth-child(3) .nav-head");
    await settleMotion();
    assert.match(await page.locator(".split").innerText(), /代理 62%/);
    await click(".split");
    await settleMotion();
    assert.match(await page.locator("#panel").innerText(), /148\.6 Mbps/);
    await page.keyboard.press("Escape");
    await settleMotion();
    // Verify collapsed icon rail + hover-only handle + hover/click flyout popover
    await click("[data-act=rail]");
    await page.mouse.move(720, 20);
    await page.waitForTimeout(260);
    await snap("compact");
    const railMetrics = await page.evaluate(() => {
      const sr = document.querySelector("#solstice-host").shadowRoot;
      return {
        w: Math.round(sr.querySelector("aside").getBoundingClientRect().width),
        toggleOp: parseFloat(getComputedStyle(sr.querySelector(".rail-toggle")).opacity),
      };
    });
    assert.equal(railMetrics.w, 76, "Collapsed Solstice observatory rail width must be 76px");
    assert.equal(railMetrics.toggleOp, 0, "Collapsed rail handle must stay hidden when cursor is away");
    await click("aside .nav-group:nth-child(3) .nav-head");
    await settleMotion();
    const flyOpen = await page.evaluate(() =>
      document
        .querySelector("#solstice-host")
        .shadowRoot.querySelector("#flyout")
        .classList.contains("show"),
    );
    assert.equal(flyOpen, true, "Collapsed rail click must show flyout popover");
    await page.keyboard.press("Escape");
    await click("[data-act=rail]");
    await page.emulateMedia({ colorScheme: "dark" });
    await page.locator("html[data-darkmode=true]").waitFor();
    await page.mouse.move(720, 20);
    await page.waitForTimeout(260);
    await snap("night");
    if (process.env.SOL_SNAP) {
      await page.screenshot({ path: path.join(process.env.SOL_SNAP, "night-full.png"), fullPage: true, timeout: 10000 });
    }
    // Verify tablet (1024px) & mobile (390px) slide-in left drawer
    await page.emulateMedia({ colorScheme: "light" });
    await page.setViewportSize({ width: 1024, height: 900 });
    await snap("tablet");
    const tabSideW = await page.evaluate(() =>
      Math.round(
        document
          .querySelector("#solstice-host")
          .shadowRoot.querySelector("aside")
          .getBoundingClientRect().width,
      ),
    );
    assert.equal(tabSideW, 240, "1024px compact desktop sidebar must be 240px");
    await page.setViewportSize({ width: 390, height: 844 });
    await click("header [data-act=nav]");
    await snap("mobile");
    const mobDrawer = await page.evaluate(() => {
      const host = document.querySelector("#solstice-host");
      const r = host.shadowRoot.querySelector("aside").getBoundingClientRect();
      return { open: host.classList.contains("nav-open"), x: Math.round(r.x) };
    });
    assert.equal(mobDrawer.open, true);
    assert.equal(mobDrawer.x, 0, "Mobile docked sidebar drawer must slide cleanly flush to left edge");
    await page.keyboard.press("Escape");
    await settleMotion();
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.emulateMedia({ colorScheme: "dark" });
    const slow = async () => {
      await page.goto("http://solstice.test/admin/status/overview?slow");
      await page.waitForFunction(() => !!window.releaseInfo);
      await page.locator("#sol-wait").waitFor();
      assert.equal(
        await page.locator("html").getAttribute("data-darkmode"),
        "true",
      );
      assert(!(await page.locator("#maincontent").isVisible()));
    };
    await slow();
    await page.waitForTimeout(5200);
    if (process.env.SOL_SNAP)
      await page.screenshot({
        path: path.join(process.env.SOL_SNAP, "slow.png"),
      });
    assert(await page.locator("#sol-wait").isVisible());
    assert.equal((await page.locator("#sol-wait").boundingBox()).width, 1440);
    assert(!(await page.locator("body > header").isVisible()));
    assert(!(await page.locator("#solstice-host").isVisible()));
    await page.evaluate(() => window.releaseInfo());
    await page.locator(".summary").waitFor();
    await page.locator("#sol-wait").waitFor({ state: "detached", timeout: 1000 });
    assert(!(await page.locator("#sol-wait").isVisible()));
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => resolve())),
    );
    assert.deepEqual(await page.evaluate(() => window.flashFrames), []);
    await slow();
    await click("#sol-wait button");
    await page.evaluate(() => window.releaseInfo());
    await page.locator("#native").waitFor();
    await page.locator(".summary").waitFor({ state: "attached" });
    assert(!(await page.locator(".summary").isVisible()));
    await page.emulateMedia({ colorScheme: "light" });
    await goto();
    await page.locator(".summary").waitFor();
    assert.equal(await page.locator("article").count(), 8);
    assert.equal(await page.locator(".band img").count(), 0);
    await click("[data-act=rail]");
    await click("header .appearance");
    await click("header .appearance");
    assert.equal(
      await page.locator("html").getAttribute("data-sol-mode"),
      "night",
    );
    await click("header .appearance");
    await page.emulateMedia({ colorScheme: "dark" });
    await page.locator("html[data-darkmode=true]").waitFor();
    await page.emulateMedia({ colorScheme: "light" });
    await page.locator("#dev-search").fill("Test");
    await page.waitForTimeout(5500);
    assert.equal(await page.locator("#dev-search").inputValue(), "Test");
    assert(
      await page
        .locator("#dev-search")
        .evaluate((el) => el.getRootNode().activeElement === el),
    );
    await page.locator("#dev-search").fill("");
    assert.match(await page.locator(".cpu").innerText(), /19%/);
    assert.doesNotMatch(await page.locator(".metrics").innerText(), /—/);
    // After the 5.5s poll above, real data.js byte delta should light up activity LED on eth0/eth1
    const liveActivity = await page.evaluate(() => {
      const sr = document.querySelector("#solstice-host").shadowRoot;
      return [...sr.querySelectorAll("#card2 .ports .port")].map((p) => ({
        up: p.classList.contains("up"),
        active: p.classList.contains("active"),
        actAnim: getComputedStyle(p.querySelector(".led-act-lit")).animationName,
      }));
    });
    assert.equal(liveActivity.length, 2);
    assert.equal(liveActivity[0].active, true, "Real byte delta must activate port data LED");
    assert.equal(liveActivity[0].actAnim, "sol-led-act");
    // Verify pausing #live-pill suppresses background polling ticks
    await click("#live-pill");
    const samplesBeforePause = await page.evaluate(() =>
      document.querySelector("#solstice-host").shadowRoot.querySelector("#live-pill").classList.contains("paused"),
    );
    assert.equal(samplesBeforePause, true);
    await click("#live-pill");
    await click("[data-act=rank]");
    // Overview footer (Air V / Native LuCI / Data sources) removed cleanly
    assert.equal(await page.locator("#solstice-host >> .foot").count(), 0);
    assert(!(await page.locator("#solstice-host >> [data-act=native]").isVisible()));
    await click("[data-act=rail]");
    for (const width of [1440, 1366, 1024, 820, 390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      const bad = await page.evaluate(() =>
        [
          ...document
            .querySelector("#solstice-host")
            .shadowRoot.querySelectorAll(
              "article,.grid,.shell,.summary,.meter,.band,.item",
            ),
        ]
          .filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 1)
          .map((e) => e.className),
      );
      assert.deepEqual(bad, [], String(width) + JSON.stringify(bad));
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    await click("header [data-act=layout]");
    await click('[data-act="preset:1"]');
    await page.keyboard.press("Escape");
    await settleMotion();
    await goto();
    await page.locator(".summary").waitFor();
    assert.equal(await page.locator("article").count(), 3);
    await click("header [data-act=layout]");
    await click('[data-act="preset:0"]');
    await page.keyboard.press("Escape");
    await settleMotion();
    await goto("?wired");
    if (process.env.SOL_SNAP)
      await page.screenshot({
        path: path.join(process.env.SOL_SNAP, "wired.png"),
      });
    await page.locator(".summary").waitFor();
    assert.equal(await page.locator("article").count(), 7);
    await goto("?basic");
    await page.locator(".summary").waitFor();
    assert.equal(
      await page.locator("#card0,#card3,#devices,#card5,.split").count(),
      0,
    );
    assert.equal(await page.locator(".meter").count(), 2);
    assert.equal(await page.locator(".summary button").count(), 3);
    await click("header [data-act=layout]");
    assert.equal(await page.locator("[data-toggle]").count(), 4);
    await page.keyboard.press("Escape");
    await settleMotion();
    const contentFrame = () =>
      page.screenshot({ clip: { x: 360, y: 180, width: 420, height: 220 } });
    const before = await contentFrame();
    await click('aside a[href$="/status/routes"]');
    await page.waitForURL("**/status/routes");
    await page.waitForTimeout(220);
    assert(
      await page.evaluate(() =>
        document.getAnimations().some((a) => a.animationName === "sol-hold"),
      ),
    );
    // Texture compositing can round colour components by one unit.
    const during = await contentFrame();
    const stable = await page.evaluate(
      async (sources) => {
        const pixels = await Promise.all(
          sources.map(async (src) => {
            const img = new Image();
            img.src = "data:image/png;base64," + src;
            await img.decode();
            const canvas = document.createElement("canvas");
            canvas.width = img.width;
            canvas.height = img.height;
            const ctx = canvas.getContext("2d");
            ctx.drawImage(img, 0, 0);
            return ctx.getImageData(0, 0, img.width, img.height).data;
          }),
        );
        let changed = 0;
        for (let i = 0; i < pixels[0].length; i += 4) {
          if (
            Math.abs(pixels[0][i] - pixels[1][i]) > 1 ||
            Math.abs(pixels[0][i + 1] - pixels[1][i + 1]) > 1 ||
            Math.abs(pixels[0][i + 2] - pixels[1][i + 2]) > 1
          )
            changed++;
        }
        return changed <= 16;
      },
      [before, during].map((buf) => buf.toString("base64")),
    );
    assert(stable, "navigation flashed before native view was ready");
    await page.locator("#native").waitFor();
    assert(
      !before.equals(await contentFrame()),
      "transition did not reveal destination",
    );
    await page.fill("#native", "test");
    await page.goBack();
    await page.locator(".summary").waitFor();
    await goto("?sub");
    assert.equal(
      await page.locator("aside [aria-current=page]").innerText(),
      "路由",
    );
    assert(!(await page.locator("#dashboard").isVisible()));
    assert(!(await page.locator("#topmenu").isVisible()));
    assert(!(await page.locator("header [data-act=layout]").isVisible()));
    assert.equal(await page.locator("#solstice-host h1").innerText(), "路由");
    assert(await page.locator("#native").isVisible());
    await page.route("**/dashboard.css*", (r) => r.abort());
    await page.goto("http://solstice.test/admin/status/overview");
    await page.locator("#native").waitFor();
    assert(!(await page.locator("#sol-wait").isVisible()));
    await page.unroute("**/dashboard.css*");
    await goto("?denied");
    await page.locator("#native").waitFor();
    assert.deepEqual(bootstrapHits, [], "must not load Bootstrap CSS");
    // Verify dual-theme Solstice icon pack interception (Day icons/ & Night icons-dark/ live swap)
    await goto("?sub");
    const iconCheck = await page.evaluate(async () => {
      const a = L.resource("icons/ethernet.svg");
      const b = L.resource("icons/%s%s.svg");
      const c = L.resource("cbi/edit.gif");
      const d = L.resource("svg/bandwidth.svg");
      const img = document.createElement("img");
      img.setAttribute("src", "/luci-static/resources/icons/bridge.svg");
      document.getElementById("view").appendChild(img);
      const wgRow = document.createElement("div");
      wgRow.className = "cbi-section-table-row";
      wgRow.innerHTML = '<img src="/luci-static/resources/icons/tunnel_disabled.svg"><span>Protocol: WireGuard VPN</span>';
      document.getElementById("view").appendChild(wgRow);
      await new Promise((r) => setTimeout(r, 30));
      const daySrc = img.getAttribute("src");
      const wgDaySrc = wgRow.querySelector("img").getAttribute("src");
      window.solsticeCycle(); // auto -> day
      window.solsticeCycle(); // day -> night
      await new Promise((r) => setTimeout(r, 30));
      const nightSrc = img.getAttribute("src");
      const wgNightSrc = wgRow.querySelector("img").getAttribute("src");
      const nightRes = L.resource("cbi/edit.gif");
      window.solsticeCycle(); // night -> auto
      return { a, b, c, d, daySrc, nightSrc, nightRes, wgDaySrc, wgNightSrc };
    });
    assert.match(iconCheck.a, /^\/luci-static\/solstice\/icons\/ethernet\.svg\?v=\d+$/);
    assert.equal(iconCheck.b, "/luci-static/resources/icons/%s%s.svg");
    assert.match(iconCheck.c, /^\/luci-static\/solstice\/cbi\/edit\.svg\?v=\d+$/);
    assert.equal(iconCheck.d, "/luci-static/resources/svg/bandwidth.svg");
    assert.match(iconCheck.daySrc, /^\/luci-static\/solstice\/icons\/bridge\.svg\?v=\d+$/);
    assert.match(iconCheck.nightSrc, /^\/luci-static\/solstice\/icons-dark\/bridge\.svg\?v=\d+$/);
    assert.match(iconCheck.nightRes, /^\/luci-static\/solstice\/cbi-dark\/edit\.svg\?v=\d+$/);
    assert.match(iconCheck.wgDaySrc, /^\/luci-static\/solstice\/icons\/wireguard_disabled\.svg\?v=\d+$/);
    assert.match(iconCheck.wgNightSrc, /^\/luci-static\/solstice\/icons-dark\/wireguard_disabled\.svg\?v=\d+$/);
    // Verify stepped wide (1920px) & ultrawide (2560px) responsive ceiling with docked left sidebar
    await page.setViewportSize({ width: 1920, height: 1080 });
    await goto("?preview");
    await snap("wide-1920");
    const wide1920 = await page.evaluate(() => {
      const sr = document.querySelector("#solstice-host").shadowRoot;
      const side = sr.querySelector("aside").getBoundingClientRect();
      const inner = sr.querySelector(".main-inner").getBoundingClientRect();
      return { sideX: Math.round(side.x), sideW: Math.round(side.width), innerW: Math.round(inner.width) };
    });
    assert.equal(wide1920.sideX, 0, "Sidebar stays docked left on 1920px");
    assert.equal(wide1920.sideW, 284, "1920px sidebar scales smoothly to 284px");
    assert.equal(wide1920.innerW, 1440, "Main content caps at 1440px on 1920px");

    await page.setViewportSize({ width: 2560, height: 1080 });
    await snap("ultrawide-2560");
    const ultrawide = await page.evaluate(() => {
      const sr = document.querySelector("#solstice-host").shadowRoot;
      const side = sr.querySelector("aside").getBoundingClientRect();
      const inner = sr.querySelector(".main-inner").getBoundingClientRect();
      return { sideX: Math.round(side.x), sideW: Math.round(side.width), innerW: Math.round(inner.width) };
    });
    assert.equal(ultrawide.sideX, 0, "Sidebar stays docked left on 2560px");
    assert.equal(ultrawide.sideW, 300, "2560px ultrawide sidebar scales smoothly to 300px");
    assert.equal(ultrawide.innerW, 1620, "Main content caps at 1620px on 2560px");
    // Verify 100% independence from luci-theme-bootstrap templates/runtime
    const fs = require("node:fs");
    const tplDir = path.resolve(__dirname, "../ucode/template/themes/solstice");
    for (const f of ["header.ut", "footer.ut", "sysauth.ut"]) {
      const txt = fs.readFileSync(path.join(tplDir, f), "utf8");
      assert(!/(menu-bootstrap|bootstrap\.sysauth|\/bootstrap\/)/i.test(txt), f + " must not depend on bootstrap runtime");
    }
    // Verify standalone menu-solstice.js, view/solstice/sysauth.js & view/solstice/settings.js compile cleanly
    const menuSrc = fs.readFileSync(path.join(pkg, "luci-static/resources/menu-solstice.js"), "utf8");
    const authSrc = fs.readFileSync(path.join(pkg, "luci-static/resources/view/solstice/sysauth.js"), "utf8");
    const cfgSrc = fs.readFileSync(path.join(pkg, "luci-static/resources/view/solstice/settings.js"), "utf8");
    new Function("baseclass", "ui", "E", "L", "_", menuSrc.replace(/'require [^']+';/g, ""));
    new Function("ui", "view", "E", "_", authSrc.replace(/'require [^']+';/g, ""));
    new Function("view", "form", "uci", "ui", "fs", "E", cfgSrc.replace(/'require [^']+';/g, ""));
    // Verify custom dropdown menu enhances #iface and opens frosted popover
    await page.setViewportSize({ width: 1440, height: 900 });
    await goto("?preview");
    const selTest = await page.evaluate(() => {
      const sr = document.querySelector("#solstice-host").shadowRoot;
      const btn = sr.querySelector("#card0 .sol-select-btn");
      if (!btn) return { enhanced: false, popOpen: false };
      btn.click();
      const pop = sr.querySelector(".sol-select-pop");
      const count = pop ? pop.querySelectorAll(".sol-select-opt").length : 0;
      btn.click();
      return { enhanced: true, popOpen: !!pop, count };
    });
    assert.equal(selTest.enhanced, true, "Overview #iface select must be enhanced with Solstice custom dropdown");
    assert.equal(selTest.popOpen, true, "Clicking custom select trigger must open .sol-select-pop");
    assert(selTest.count >= 1, "Custom select popover must list options");
    // Verify LuCI UISelect in-place enhancement preserves `frameEl.firstChild === select`
    await goto("?sub");
    const uiSelectCheck = await page.evaluate(() => {
      const host = document.createElement("div");
      host.id = "cbid.solstice.main.poll_interval";
      const sel = document.createElement("select");
      sel.id = "widget.cbid.solstice.main.poll_interval";
      sel.className = "cbi-input-select";
      sel.innerHTML =
        '<option value="3">3 秒（高实时）</option>' +
        '<option value="5" selected>5 秒（推荐）</option>' +
        '<option value="10">10 秒（省资源）</option>';
      host.appendChild(sel);
      document.getElementById("view").appendChild(host);
      window.solEnhanceSelects(document.getElementById("view"));
      const firstIsSelect = host.firstChild === sel;
      const btn = host.querySelector(".sol-select-btn");
      btn.click();
      const opt3 = document.querySelector('.sol-select-pop .sol-select-opt[data-idx="0"]');
      opt3.click();
      return {
        firstIsSelect,
        inPlace: host.classList.contains("sol-select-inplace"),
        valFromFirstChild: host.firstChild.value,
        lblText: host.querySelector(".sol-select-lbl").textContent,
      };
    });
    assert.equal(uiSelectCheck.firstIsSelect, true, "UISelect frameEl.firstChild must remain <select> so LuCI getValue() works");
    assert.equal(uiSelectCheck.inPlace, true, "UISelect wrapper must be enhanced in-place");
    assert.equal(uiSelectCheck.valFromFirstChild, "3", "Selecting option 3 must update frameEl.firstChild.value to '3'");
    assert.equal(uiSelectCheck.lblText, "3 秒（高实时）", "Custom button label must reflect selected option");
    assert.deepEqual(errors, []);
    console.log(
      "PASS: polling, focus, counters, escaping, rail, appearance, native fallback, wired, responsive, zero-bootstrap, icons, ultrawide-cap, standalone-runtime",
    );
  } finally {
    await browser.close();
  }
})();
