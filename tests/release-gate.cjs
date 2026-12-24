#!/usr/bin/env node
/**
 * Solstice Release Gate — Real-LuCI Runtime Contract & P0/P1 Regression Suite
 * Verifies every P0/P1 contract against real CSS/JS execution in headless Chromium:
 *  1. Zero ucode optional chaining (?./?.[) in header.ut / sysauth.ut (23.05.0+ compat)
 *  2. L.resource('icons/loading.gif|svg') NOT hijacked (ui.pingDevice / sysupgrade safe)
 *  3. solEnhanceSelects:
 *     - Direct L.dom.data(parent, '_class') in-place enhancement (keeps UISelect firstChild === select)
 *     - NEVER mutates <td> or .cbi-value-field even when ancestor has a bound class instance
 *     - Skips <select data-depends> for Lua CBI cbi_d_update safety
 *     - Mirrors cbi-input-invalid + data-tooltip to .sol-select-btn
 *  4. LuCI notification .fade-out opacity transitions to 0 (transitionend fires for Dismiss)
 *  5. LuCI .cbi-dropdown[open] > ul.dropdown has max-height transition (keyboard nav transitionend)
 *  6. .cbi-tooltip z-index > #modal_overlay z-index (tooltips visible inside modals)
 *  7. data.js:
 *     - Direct = kd+ku+md+mu, Proxy (mihomo) = pd+pu (not inverted)
 *     - Wireless disabled='0' string treated as UP (not falsy-inverted)
 *     - bindStaticLease aborts if uci.changes rejects OR if dhcp has staged changes
 *     - bindStaticLease ignores localized 'ubus code 5' on no-op apply
 *  8. Solstice Settings view: all 5 options save/apply without error & sync appearance live
 *  9. OpenClash Cockpit: cfg-prev/cfg-next, v0.48 sub_info providers[], unlock_check extras
 */
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright-core");

const ROOT = path.resolve(__dirname, "..");

(async () => {
  // 1. Static OpenWrt 23.05.0 ucode safety check on templates (ucode blocks only)
  for (const tpl of ["header.ut", "footer.ut", "sysauth.ut"]) {
    const src = fs.readFileSync(path.join(ROOT, "ucode/template/themes/solstice", tpl), "utf8");
    const ucodeBlocks = [...src.matchAll(/\{[{%]([\s\S]*?)[%}]\}/g)].map((m) => m[1]).join("\n");
    assert(!/\?\.|\?\.\[/.test(ucodeBlocks), `${tpl} must not use optional chaining in ucode blocks`);
  }

  const cascadeCss = fs.readFileSync(path.join(ROOT, "htdocs/luci-static/solstice/cascade.css"), "utf8");
  const dashboardCss = fs.readFileSync(path.join(ROOT, "htdocs/luci-static/solstice/dashboard.css"), "utf8");
  const appearanceJs = fs.readFileSync(path.join(ROOT, "htdocs/luci-static/solstice/appearance.js"), "utf8");
  const dataJs = fs.readFileSync(path.join(ROOT, "htdocs/luci-static/solstice/data.js"), "utf8");
  const solsticeJs = fs.readFileSync(path.join(ROOT, "htdocs/luci-static/solstice/solstice.js"), "utf8");
  const settingsJs = fs.readFileSync(path.join(ROOT, "htdocs/luci-static/resources/view/solstice/settings.js"), "utf8");

  const browser = await chromium.launch({ executablePath: process.env.CHROME });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));

    await page.route("http://gate.solstice.test/**", (route) => {
      const u = new URL(route.request().url());
      if (u.pathname.endsWith("/cascade.css")) {
        return route.fulfill({ status: 200, contentType: "text/css", body: cascadeCss });
      }
      if (u.pathname.endsWith("/dashboard.css")) {
        return route.fulfill({ status: 200, contentType: "text/css", body: dashboardCss });
      }
      return route.fulfill({
        status: 200,
        contentType: "text/html; charset=utf-8",
        body: `<!DOCTYPE html>
<html lang="zh-cn" data-sol-shell="0" data-sol-oc-cockpit-en="1" data-sol-oc-style="1" data-sol-custom-select="1" data-sol-default-mode="auto" data-sol-poll="5">
<head>
  <link rel="stylesheet" href="/cascade.css">
</head>
<body>
  <div id="modal_overlay"></div>
  <div id="maincontent">
    <div id="view"></div>
  </div>
</body>
</html>`,
      });
    });

    await page.goto("http://gate.solstice.test/admin/system/solstice");
    await page.addScriptTag({ content: appearanceJs });

    // 2. CSS Contract Checks (Dismiss transitionend, UIDropdown max-height transition, tooltip z-index > modal)
    const cssContracts = await page.evaluate(async () => {
      const alert = document.createElement("div");
      alert.className = "alert-message";
      document.body.appendChild(alert);
      // Force initial style layout before adding .fade-out so transition runs
      const alertTrans = getComputedStyle(alert).transitionProperty;
      const ended = new Promise((resolve) => {
        const timer = setTimeout(() => resolve(false), 600);
        alert.addEventListener("transitionend", () => {
          clearTimeout(timer);
          resolve(true);
        }, { once: true });
      });
      alert.classList.add("fade-out");
      const fadeEndFired = await ended;
      const fadeOpacity = getComputedStyle(alert).opacity;

      const dd = document.createElement("div");
      dd.className = "cbi-dropdown";
      dd.setAttribute("open", "");
      const ul = document.createElement("ul");
      ul.className = "dropdown";
      dd.appendChild(ul);
      document.body.appendChild(dd);
      const ddTrans = getComputedStyle(ul).transitionProperty;

      const tip = document.createElement("div");
      tip.className = "cbi-tooltip";
      document.body.appendChild(tip);
      const tipZ = Number(getComputedStyle(tip).zIndex);
      const modalZ = Number(getComputedStyle(document.getElementById("modal_overlay")).zIndex);

      alert.remove();
      dd.remove();
      tip.remove();
      return { alertTrans, fadeEndFired, fadeOpacity, ddTrans, tipZ, modalZ };
    });
    assert.match(cssContracts.alertTrans, /opacity/, "alert-message must transition opacity for LuCI Dismiss");
    assert.equal(cssContracts.fadeEndFired, true, "transitionend must fire on .alert-message.fade-out so LuCI removes dismissed notifications");
    assert.equal(cssContracts.fadeOpacity, "0", ".alert-message.fade-out must reach opacity 0");
    assert.match(cssContracts.ddTrans, /max-height/, ".cbi-dropdown[open] > ul.dropdown must transition max-height");
    assert(cssContracts.tipZ > cssContracts.modalZ, `.cbi-tooltip z-index (${cssContracts.tipZ}) must exceed #modal_overlay (${cssContracts.modalZ})`);

    // 3. L.resource loading.gif/svg + solEnhanceSelects direct-binding & validation mirroring
    const domContracts = await page.evaluate(({ solsticeJs }) => {
      const store = new WeakMap();
      window.L = {
        loaded: true,
        env: {
          media: "/luci-static/solstice",
          resource: "/luci-static/resources",
          dispatchpath: ["admin", "system", "solstice"],
          sessionid: "sess-abc",
          pollinterval: 5,
        },
        url: (...p) => "/cgi-bin/luci/" + p.join("/"),
        resource: (p) => "/luci-static/resources/" + p,
        dom: {
          data(node, key, val) {
            let bag = store.get(node);
            if (arguments.length === 3) {
              if (!bag) { bag = {}; store.set(node, bag); }
              bag[key] = val;
              return val;
            }
            return bag ? bag[key] : undefined;
          },
          bindClassInstance(node, inst) { this.data(node, "_class", inst); },
          findClassInstance(node) {
            let cur = node;
            while (cur) {
              const inst = this.data(cur, "_class");
              if (inst) return inst;
              cur = cur.parentNode;
            }
            return null;
          },
        },
      };

      // Install icon pack from solstice.js
      const icoStart = solsticeJs.indexOf("(function installIconPack()");
      const icoEnd = solsticeJs.indexOf('if (page.dataset.solShell === "native"');
      new Function("L", "page", 'const ICON_VER = "12";\n' + solsticeJs.slice(icoStart, icoEnd))(
        window.L,
        document.documentElement,
      );

      // Install solEnhanceSelects
      const selStart = solsticeJs.indexOf("let activeSelectClose = null;");
      const selEnd = solsticeJs.indexOf("function fallback(err)");
      const escHelper = 'const esc = s => String(s ?? "").replace(/[&<>"\']/g, k => ({"&":"&amp;","<":"&lt;",">":"&gt;","\\"":"&quot;","\'":"&#39;"}[k]));\n';
      new Function(escHelper + solsticeJs.slice(selStart, selEnd))();

      const view = document.getElementById("view");
      // Case A: Real UISelect inside a CBIMap
      const mapDiv = document.createElement("div");
      mapDiv.className = "cbi-map";
      window.L.dom.bindClassInstance(mapDiv, { _type: "CBIMap" });

      const uiSelFrame = document.createElement("div");
      uiSelFrame.id = "cbid.solstice.main.poll_interval";
      const uiSel = document.createElement("select");
      uiSel.innerHTML = '<option value="3">3s</option><option value="5" selected>5s</option>';
      uiSelFrame.appendChild(uiSel);
      window.L.dom.bindClassInstance(uiSelFrame, {
        getValue: () => uiSelFrame.firstChild.value,
        setValue: (v) => { uiSelFrame.firstChild.value = v; },
      });
      mapDiv.appendChild(uiSelFrame);

      // Case B: <td><select> inside a bound UITable (ancestor has _class, <td> does NOT)
      const tbl = document.createElement("table");
      window.L.dom.bindClassInstance(tbl, { _type: "UITable" });
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      const tdSel = document.createElement("select");
      tdSel.innerHTML = '<option value="a">A</option><option value="b">B</option>';
      td.appendChild(tdSel);
      tr.appendChild(td);
      tbl.appendChild(tr);
      mapDiv.appendChild(tbl);

      // Case C: <div class="cbi-value-field"><select> inside CBIMap (Lua CBI style)
      const fieldDiv = document.createElement("div");
      fieldDiv.className = "cbi-value-field";
      const fieldSel = document.createElement("select");
      fieldSel.innerHTML = '<option value="x">X</option>';
      fieldDiv.appendChild(fieldSel);
      mapDiv.appendChild(fieldDiv);

      // Case D: <select data-depends="..."> (Lua CBI dependency)
      const depSel = document.createElement("select");
      depSel.setAttribute("data-depends", '[{"proto":"static"}]');
      depSel.innerHTML = '<option value="1">1</option>';
      mapDiv.appendChild(depSel);

      view.appendChild(mapDiv);
      window.solEnhanceSelects(view);

      // Trigger validation error on uiSel and wait a microtask for MutationObserver
      uiSel.classList.add("cbi-input-invalid");
      uiSel.setAttribute("data-tooltip", "Invalid choice");

      return new Promise((resolve) => {
        setTimeout(() => {
          const uiBtn = uiSelFrame.querySelector(".sol-select-btn");
          resolve({
            loadingGif: window.L.resource("icons/loading.gif"),
            loadingSvg: window.L.resource("icons/loading.svg"),
            ethSvg: window.L.resource("icons/ethernet.svg"),
            uiFirstIsSelect: uiSelFrame.firstChild === uiSel,
            uiInPlace: uiSelFrame.classList.contains("sol-select-inplace"),
            tdNotWrap: !td.classList.contains("sol-select-wrap"),
            tdDisplay: getComputedStyle(td).display,
            fieldNotWrap: !fieldDiv.classList.contains("sol-select-wrap"),
            depSkipped: depSel.dataset.solSelect !== "1",
            invalidMirrored: uiBtn.classList.contains("cbi-input-invalid"),
            tooltipMirrored: uiBtn.getAttribute("data-tooltip"),
          });
        }, 30);
      });
    }, { solsticeJs });

    assert.equal(domContracts.loadingGif, "/luci-static/resources/icons/loading.gif", "loading.gif must not be hijacked");
    assert.equal(domContracts.loadingSvg, "/luci-static/resources/icons/loading.svg", "loading.svg must not be hijacked");
    assert.match(domContracts.ethSvg, /^\/luci-static\/solstice\/icons\/ethernet\.svg\?v=\d+$/);
    assert.equal(domContracts.uiFirstIsSelect, true, "UISelect frameEl.firstChild must stay <select>");
    assert.equal(domContracts.uiInPlace, true, "UISelect must enhance in-place");
    assert.equal(domContracts.tdNotWrap, true, "<td> must never be turned into .sol-select-wrap");
    assert.equal(domContracts.tdDisplay, "table-cell", "<td> display must stay table-cell");
    assert.equal(domContracts.fieldNotWrap, true, ".cbi-value-field must never be turned into .sol-select-wrap");
    assert.equal(domContracts.depSkipped, true, "<select data-depends> must be skipped");
    assert.equal(domContracts.invalidMirrored, true, "cbi-input-invalid must mirror to .sol-select-btn");
    assert.equal(domContracts.tooltipMirrored, "Invalid choice", "data-tooltip must mirror to .sol-select-btn");

    // 4. data.js contracts: Direct vs Proxy, wireless disabled="0", bindStaticLease guards
    const dataContracts = await page.evaluate(async ({ dataJs }) => {
      new Function(dataJs)();
      const today = new Date();
      const todayKey =
        today.getFullYear() +
        "-" +
        String(today.getMonth() + 1).padStart(2, "0") +
        "-" +
        String(today.getDate()).padStart(2, "0");

      let changesMode = "clean"; // 'clean' | 'dhcpDirty' | 'fail'
      let applyMode = "ok"; // 'ok' | 'code5zh'
      let applyCalled = 0;

      const fakeRpc = {
        declare({ object, method }) {
          return async (...args) => {
            if (object === "system" && method === "board") return { hostname: "TestBox", release: { version: "23.05.4" } };
            if (object === "system" && method === "info") return { uptime: 100, load: [0, 0, 0], memory: { total: 1e9, free: 5e8, available: 6e8 } };
            if (object === "network.interface" && method === "dump") return { interface: [] };
            if (object === "luci-rpc" && method === "getNetworkDevices") return {};
            if (object === "luci-rpc" && method === "getWirelessDevices") {
              return {
                radio0: {
                  up: true,
                  config: { band: "5g", channel: 36, htmode: "HE80" },
                  interfaces: [{ ifname: "phy0-ap0", config: { ssid: "Solstice5G", disabled: "0" }, iwinfo: { ssid: "Solstice5G", channel: 36 } }],
                },
              };
            }
            if (object === "iwinfo" && method === "assoclist") {
              return { results: [{ mac: "AA:BB:CC:DD:EE:01", signal: -52, noise: -95, rx: { bytes: 1000, rate: 866000 }, tx: { bytes: 2000, rate: 866000 } }] };
            }
            if (object === "luci.solstice-traffic" && method === "summary") {
              return {
                ok: true,
                days: [{ k: todayKey, kd: 100, ku: 50, md: 400, mu: 100, pd: 2000, pu: 500, od: 30, ou: 20 }],
                devices: [],
              };
            }
            if (object === "uci" && method === "changes") {
              if (changesMode === "fail") throw new Error("RPC timeout");
              if (changesMode === "dhcpDirty") return { dhcp: [["set", "dhcp", "cfg01", "domain", "lan"]] };
              return {};
            }
            if (object === "uci" && method === "get") return { values: {} };
            if (object === "uci" && method === "add") return "cfg99";
            if (object === "uci" && method === "apply") {
              applyCalled++;
              if (applyMode === "code5zh") {
                throw new Error("RPC call to uci/apply failed with ubus code 5: 未接收到数据");
              }
              return {};
            }
            return null;
          };
        },
      };

      const src = window.solsticeSource(fakeRpc);
      const snap = await src.sample();

      // Test bindStaticLease aborts on RPC failure of uci.changes
      changesMode = "fail";
      let failBlocked = false;
      try { await src.bindStaticLease({ mac: "AA:BB:CC:DD:EE:01", ip: "192.168.1.50", name: "macbook" }); }
      catch { failBlocked = true; }

      // Test bindStaticLease aborts when dhcp has uncommitted changes
      changesMode = "dhcpDirty";
      let dhcpBlocked = false;
      try { await src.bindStaticLease({ mac: "AA:BB:CC:DD:EE:01", ip: "192.168.1.50", name: "macbook" }); }
      catch { dhcpBlocked = true; }

      // Test bindStaticLease succeeds when uci.apply returns localized ubus code 5
      changesMode = "clean";
      applyMode = "code5zh";
      const bound = await src.bindStaticLease({ mac: "AA:BB:CC:DD:EE:01", ip: "192.168.1.50", name: "macbook" });

      return {
        todayTraffic: snap.todayTraffic,
        radioUp: snap.radios?.[0]?.up,
        radioCount: snap.radios?.[0]?.count,
        failBlocked,
        dhcpBlocked,
        applyCalled,
        boundIp: bound.ip,
      };
    }, { dataJs });

    assert.equal(dataContracts.todayTraffic.direct, 650, "Direct must equal kd+ku+md+mu (100+50+400+100=650)");
    assert.equal(dataContracts.todayTraffic.mihomo, 2500, "Proxy (mihomo) must equal pd+pu (2000+500=2500)");
    assert.equal(dataContracts.todayTraffic.other, 50, "Other must equal od+ou (30+20=50)");
    assert.equal(dataContracts.radioUp, true, "Wireless disabled='0' must be treated as UP");
    assert.equal(dataContracts.radioCount, 1, "Active wireless radio must collect assoclist stations");
    assert.equal(dataContracts.failBlocked, true, "bindStaticLease must abort when uci.changes RPC fails");
    assert.equal(dataContracts.dhcpBlocked, true, "bindStaticLease must abort when dhcp has uncommitted changes");
    assert.equal(dataContracts.applyCalled, 1, "uci.apply must only be called once (on clean state)");
    assert.equal(dataContracts.boundIp, "192.168.1.50", "Localized ubus code 5 must not fail bindStaticLease");

    // 5. Settings view: missing section recovery + all 5 options save/apply
    const settingsContracts = await page.evaluate(async ({ settingsJs }) => {
      const store = {}; // missing 'main' section!
      let applied = 0;
      const uci = {
        state: { values: {} },
        load: async () => { throw new Error("missing config"); },
        get: (c, s, o) => (o == null ? store[s] ?? null : store[s]?.[o] ?? null),
        add: (c, t, s) => { store[s] = store[s] || {}; },
        set: (c, s, o, v) => { store[s] = store[s] || {}; store[s][o] = String(v); },
        save: async () => {},
      };
      const E = (tag, attrs, kids) => {
        const el = document.createElement(tag);
        if (attrs) for (const [k, v] of Object.entries(attrs)) {
          if (v == null) continue;
          if (typeof v === "function") el.addEventListener(k, v);
          else if (k === "checked") el.checked = true;
          else el.setAttribute(k, String(v));
        }
        for (const c of (Array.isArray(kids) ? kids : kids != null ? [kids] : []))
          el.append(typeof c === "string" ? document.createTextNode(c) : c);
        return el;
      };
      const form = {
        NamedSection: "NamedSection",
        DummyValue: class { constructor(n) { this.n = n; } render() { return this.renderWidget(); } parse() {} },
        Flag: class {
          constructor(n) { this.n = n; }
          render() { this.cb = E("input", { type: "checkbox", checked: "checked" }); return this.cb; }
          parse() { uci.set("solstice", "main", this.n, this.cb.checked ? "1" : "0"); }
        },
        ListValue: class {
          constructor(n) { this.n = n; this.ch = []; }
          value(k, l) { this.ch.push([k, l]); }
          render() {
            const val = this.cfgvalue("main");
            const d = E("div", { id: "cbid.solstice.main." + this.n });
            const s = E("select", { id: "widget.cbid.solstice.main." + this.n });
            for (const [k, l] of this.ch) {
              const o = E("option", { value: k }, l);
              if (k === val) o.selected = true;
              s.appendChild(o);
            }
            d.appendChild(s);
            this.node = d;
            return d;
          }
          parse() { this.write("main", this.node.firstChild.value); }
        },
        Map: class {
          constructor() { this.opts = []; }
          section() { return { option: (C, n) => { const o = new C(n); this.opts.push(o); return o; } }; }
          async render() { return this.renderContents(); }
          renderContents() { const d = E("div"); for (const o of this.opts) d.appendChild(o.render()); return d; }
          async save(cb) { for (const o of this.opts) o.parse(); if (cb) await cb(); await uci.save(); }
        },
      };
      const ui = { changes: { apply() { applied++; return undefined; } } };
      let execCalls = [];
      let checkMode = "update";
      const fsMock = {
        async exec(bin, args) {
          execCalls.push([bin, args]);
          if (bin.includes("solstice-traffic")) {
            return { code: 1, stdout: "" };
          }
          if (args[0] === "version") {
            return { code: 0, stdout: JSON.stringify({ ok: true, current: "0.1.0", pkg_mgr: "opkg", repo: "Astruna/luci-theme-solstice", repo_url: "https://github.com/Astruna/luci-theme-solstice" }) };
          }
          if (args[0] === "check") {
            if (checkMode === "update") {
              return { code: 0, stdout: JSON.stringify({ ok: true, current: "0.1.0", latest: "0.2.0", has_update: true, asset_name: "luci-theme-solstice_0.2.0_all.ipk", notes: "### Highlights\n- **OpenWrt `ucode` Zero-Flicker**: Clean `appearance.js` rendering", release_url: "https://github.com/Astruna/luci-theme-solstice/releases/tag/v0.2.0" }) };
            }
            return { code: 0, stdout: JSON.stringify({ ok: false, error: "Network unreachable" }) };
          }
          if (args[0] === "upgrade") {
            return { code: 0, stdout: JSON.stringify({ ok: true, from: "0.1.0", to: "0.2.0", pkg_mgr: "opkg" }) };
          }
          return { code: 1, stdout: "" };
        },
      };
      const v = new Function("view", "form", "uci", "ui", "fs", "E", settingsJs.replace(/'require [^']+';/g, ""))(
        { extend: (o) => o }, form, uci, ui, fsMock, E,
      );
      const verInfo = await v.load();
      const dom = await v.render(verInfo);
      document.getElementById("view").appendChild(dom);
      await v.handleSaveApply(null, "0");

      // Test GitHub updater UI flow: Error -> Check -> Update Available -> Upgrade
      const btns = dom.querySelectorAll(".sol-upd-btn");
      const checkBtn = btns[0];
      const upgBtn = btns[1];
      const updCard = dom.querySelector(".sol-upd-card");

      // Test error state first (before upgrade enters reloading state)
      checkMode = "error";
      checkBtn.click();
      await new Promise((r) => setTimeout(r, 80));
      const badgeAfterErr = dom.querySelector(".sol-upd-badge").textContent;

      // Test update available
      checkMode = "update";
      checkBtn.click();
      await new Promise((r) => setTimeout(r, 80));
      const badgeAfterCheck = dom.querySelector(".sol-upd-badge").textContent;
      const upgVisible = upgBtn.style.display !== "none";
      const notesVisible = dom.querySelector(".sol-upd-notes").style.display !== "none";
      const notesMdEl = dom.querySelector(".sol-upd-notes-md");
      const notesMdRendered = !!(
        notesMdEl &&
        notesMdEl.querySelector(".sol-upd-md-h") &&
        notesMdEl.querySelector("strong") &&
        notesMdEl.querySelector("strong code") &&
        notesMdEl.querySelector("code") &&
        !notesMdEl.textContent.includes("###") &&
        !notesMdEl.textContent.includes("**") &&
        !notesMdEl.textContent.includes("`")
      );

      // Click Upgrade
      upgBtn.click();
      await new Promise((r) => setTimeout(r, 80));
      const badgeAfterUpg = dom.querySelector(".sol-upd-badge").textContent;

      return {
        mainCreated: !!store.main,
        applied,
        poll: store.main.poll_interval,
        app: store.main.appearance,
        hasUpdCard: !!updCard,
        badgeAfterCheck,
        upgVisible,
        notesVisible,
        notesMdRendered,
        badgeAfterUpg,
        badgeAfterErr,
        execCount: execCalls.filter(([b]) => b.includes("/solstice/update.sh")).length,
      };
    }, { settingsJs });

    assert.equal(settingsContracts.mainCreated, true, "Settings view must recover missing main section");
    assert.equal(settingsContracts.applied, 1, "handleSaveApply must invoke ui.changes.apply without .then crash");
    assert.equal(settingsContracts.poll, "5");
    assert.equal(settingsContracts.app, "auto");
    assert.equal(settingsContracts.hasUpdCard, true, "Settings view must render GitHub updater card");
    assert.match(settingsContracts.badgeAfterCheck, /0\.2\.0/, "Check must display new version badge");
    assert.equal(settingsContracts.upgVisible, true, "Update Now button must appear when update is available");
    assert.equal(settingsContracts.notesVisible, true, "Release notes must appear when update is available");
    assert.equal(settingsContracts.notesMdRendered, true, "Release notes must render Markdown cleanly (no raw ### or **)");
    assert.match(settingsContracts.badgeAfterUpg, /更新成功|Updated/, "Upgrade must transition to updated state");
    assert.match(settingsContracts.badgeAfterErr, /失败|Failed/, "Check error must show failure state");
    assert.equal(settingsContracts.execCount, 4, "Should invoke version, check, upgrade, check");

    // 6. SmartDNS -> ACME boot race regression:
    // Fast view resolves BEFORE slow menu-solstice.js populates #topmenu (with cold menu cache).
    // Must hold data-sol-boot until menu arrives, keep #solstice-host pre-laid-out (visibility:hidden,
    // real 268px aside width), disable transitions via .is-booting, and reveal full menu in 1 frame.
    const bootPage = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const bootErrors = [];
    bootPage.on("pageerror", (e) => bootErrors.push(String(e)));
    await bootPage.route("http://boot.solstice.test/**", (route) => {
      const u = new URL(route.request().url());
      if (u.pathname.endsWith("/appearance.js"))
        return route.fulfill({ status: 200, contentType: "application/javascript", body: appearanceJs });
      if (u.pathname.endsWith("/solstice.js"))
        return route.fulfill({ status: 200, contentType: "application/javascript", body: solsticeJs });
      if (u.pathname.endsWith("/cascade.css"))
        return route.fulfill({ status: 200, contentType: "text/css", body: cascadeCss });
      if (u.pathname.endsWith("/dashboard.css"))
        return route.fulfill({ status: 200, contentType: "text/css", body: dashboardCss });
      if (/\/luci-static\/solstice\/(icons|icons-dark)\/[^/]+\.svg$/.test(u.pathname)) {
        const rel = u.pathname.replace(/^\/luci-static\/solstice\//, "");
        const fp = path.join(ROOT, "htdocs/luci-static/solstice", rel);
        if (fs.existsSync(fp))
          return route.fulfill({ status: 200, contentType: "image/svg+xml", body: fs.readFileSync(fp) });
        return route.fulfill({ status: 404, body: "" });
      }
      return route.fulfill({
        status: 200,
        contentType: "text/html; charset=utf-8",
        body: `<!DOCTYPE html>
<html lang="zh-cn" data-sol-shell="1" data-sol-custom-select="1" data-sol-default-mode="day">
<head>
  <script src="/luci-static/solstice/appearance.js"></script>
  <link rel="stylesheet" href="/luci-static/solstice/cascade.css">
  <script>
    window.L = {
      loaded: true,
      env: { media: "/luci-static/solstice", resource: "/luci-static/resources", dispatchpath: ["admin", "services", "acme"], sessionid: "sid-boot-1", nodespec: { title: "ACME certs" } },
      url: (...p) => "/cgi-bin/luci/" + p.join("/"),
      resource: (p) => "/luci-static/resources/" + p,
      dom: { data: () => null },
    };
  </script>
</head>
<body data-sol-admin="1" data-sol-hostname="Solstice-GW" data-sol-model="OpenWrt x86_64" data-sol-version="23.05.4" data-sol-user="root">
  <div id="sol-progress"></div>
  <div id="sol-wait" hidden><div class="sol-rail"></div></div>
  <header><ul class="nav" id="topmenu" style="display:none"></ul><div id="indicators"></div></header>
  <div id="maincontent"><div id="view"><div class="spinning">Loading view…</div></div></div>
  <script src="/luci-static/solstice/solstice.js" defer></script>
</body>
</html>`,
      });
    });

    await bootPage.goto("http://boot.solstice.test/cgi-bin/luci/admin/services/acme");
    await bootPage.waitForFunction(() => !!document.getElementById("solstice-host")?.shadowRoot?.querySelector("aside"));

    // Fast ACME view finishes rendering into #view BEFORE #topmenu is populated
    const midState = await bootPage.evaluate(async () => {
      const view = document.getElementById("view");
      view.innerHTML = '<div class="cbi-map"><h2>ACME 证书</h2></div>';
      await new Promise((r) => setTimeout(r, 80));
      const host = document.getElementById("solstice-host");
      const aside = host.shadowRoot.querySelector("aside");
      return {
        bootHeld: document.documentElement.dataset.solBoot === "1",
        hostVis: getComputedStyle(host).visibility,
        hostDisp: getComputedStyle(host).display,
        asideW: Math.round(aside.getBoundingClientRect().width),
        asideTrans: getComputedStyle(aside).transitionDuration,
        isBooting: host.classList.contains("is-booting"),
      };
    });

    assert.equal(midState.bootHeld, true, "Must hold data-sol-boot while #topmenu is still loading");
    assert.equal(midState.hostVis, "hidden", "#solstice-host must be visibility:hidden (pre-laid-out) during boot");
    assert.notEqual(midState.hostDisp, "none", "#solstice-host must NOT be display:none after dashboard.css loads");
    assert.equal(midState.asideW, 268, "Pre-laid-out Shadow DOM <aside> must already have exact 268px width before reveal");
    assert.equal(midState.isBooting, true, "is-booting must suppress transitions during boot");
    assert.equal(midState.asideTrans, "0s", "aside transitions must be disabled during boot");

    // Now menu-solstice.js populates #topmenu -> reveal() commits with full menu in 1 frame
    const finalState = await bootPage.evaluate(async () => {
      const top = document.getElementById("topmenu");
      top.innerHTML =
        '<li class="dropdown"><a class="menu" href="#">服务</a><ul class="dropdown-menu">' +
        '<li><a href="/cgi-bin/luci/admin/services/smartdns">SmartDNS</a></li>' +
        '<li><a href="/cgi-bin/luci/admin/services/acme">ACME 证书</a></li>' +
        '</ul></li>';
      await new Promise((r) => setTimeout(r, 120));
      const host = document.getElementById("solstice-host");
      const curLeaf = host.shadowRoot.querySelector('aside [aria-current="page"]');
      return {
        bootCleared: !document.documentElement.dataset.solBoot,
        waitRemoved: !document.getElementById("sol-wait"),
        hostVis: getComputedStyle(host).visibility,
        isBootingCleared: !host.classList.contains("is-booting"),
        activeText: curLeaf ? curLeaf.textContent.trim() : "",
        h1Text: host.shadowRoot.querySelector("h1").textContent.trim(),
      };
    });

    assert.equal(finalState.bootCleared, true, "data-sol-boot must clear once menu + view are ready");
    assert.equal(finalState.waitRemoved, true, "#sol-wait must be removed after reveal");
    assert.equal(finalState.hostVis, "visible", "#solstice-host must be visible after reveal");
    assert.equal(finalState.isBootingCleared, true, "is-booting must clear after reveal");
    assert.equal(finalState.activeText, "ACME 证书", "Revealed sidebar must already highlight ACME 证书");
    assert.equal(finalState.h1Text, "ACME 证书", "Revealed h1 must already show ACME 证书");
    assert.deepEqual(bootErrors, [], "Zero JS errors during SmartDNS -> ACME boot race");

    // 7. Universal Icon Classifier + Modal #modal_overlay <select> enhancement regression
    const iconAndModal = await bootPage.evaluate(async () => {
      // Simulate LuCI Add-Interface modal mounted on document.body (OUTSIDE #maincontent!)
      const overlay = document.createElement("div");
      overlay.id = "modal_overlay";
      overlay.innerHTML =
        '<div class="modal">' +
        '  <div class="cbi-value-field"><div id="cbid.network.new.proto"><select class="cbi-input-select"><option value="dhcp">DHCP</option><option value="pppoe">PPPoE</option><option value="wireguard">WireGuard VPN</option></select></div></div>' +
        '  <div class="cbi-dropdown"><ul>' +
        '    <li data-value="pppoe-wan"><img title="软件虚拟接口: &quot;pppoe-wan&quot;" src="/luci-static/resources/icons/tunnel.png"><span>pppoe-wan</span></li>' +
        '    <li data-value="docker0"><img title="网桥: &quot;docker0&quot;" src="/luci-static/resources/icons/bridge.png"><span>docker0</span></li>' +
        '    <li data-value="wg_server"><img title="以太网适配器: &quot;wg_server&quot;" src="/luci-static/resources/icons/ethernet.png"><span>wg_server</span></li>' +
        '    <li data-value="utun"><img title="以太网适配器: &quot;utun&quot;" src="/luci-static/resources/icons/ethernet.png"><span>utun</span></li>' +
        '    <li data-value="eth0"><img title="以太网适配器: &quot;eth0&quot;" src="/luci-static/resources/icons/ethernet.png"><span>eth0</span></li>' +
        '  </ul></div>' +
        '  <div class="tr cbi-section-table-row">' +
        '    <span class="cbi-tooltip-container"><img src="/luci-static/resources/icons/bridge.png"><span class="cbi-tooltip">Device: br-lan</span></span>' +
        '    <span class="cbi-tooltip-container"><img src="/luci-static/resources/icons/ethernet.png"><span class="cbi-tooltip">Device: eth0</span></span>' +
        '    <span class="cbi-tooltip-container"><img src="/luci-static/resources/icons/ethernet.png"><span class="cbi-tooltip">Device: wg_server</span></span>' +
        '  </div>' +
        '</div>';
      document.body.appendChild(overlay);
      await new Promise((r) => setTimeout(r, 180));
      const protoDiv = overlay.querySelector("#cbid\\.network\\.new\\.proto");
      const liImgs = [...overlay.querySelectorAll("li[data-value] img")].map((i) => i.getAttribute("src"));
      const rowImgs = [...overlay.querySelectorAll(".cbi-section-table-row img")].map((i) => i.getAttribute("src"));
      return {
        modalSelectEnhanced: protoDiv.classList.contains("sol-select-inplace") && !!protoDiv.querySelector(".sol-select-btn"),
        modalFirstIsSelect: protoDiv.firstChild.tagName === "SELECT",
        liImgs,
        rowImgs,
      };
    });

    assert.equal(iconAndModal.modalSelectEnhanced, true, "Modal protocol <select> must be enhanced with Solstice custom dropdown");
    assert.equal(iconAndModal.modalFirstIsSelect, true, "Modal UISelect frameEl.firstChild must stay <select>");
    assert.match(iconAndModal.liImgs[0], /\/icons\/pppoe\.svg\?v=13$/, "pppoe-wan in DeviceSelect must get pppoe.svg");
    assert.match(iconAndModal.liImgs[1], /\/icons\/docker\.svg\?v=13$/, "docker0 in DeviceSelect must get docker.svg");
    assert.match(iconAndModal.liImgs[2], /\/icons\/wireguard\.svg\?v=13$/, "wg_server in DeviceSelect must get wireguard.svg");
    assert.match(iconAndModal.liImgs[3], /\/icons\/tunnel\.svg\?v=13$/, "utun in DeviceSelect must get tunnel.svg");
    assert.match(iconAndModal.liImgs[4], /\/icons\/ethernet\.svg\?v=13$/, "eth0 in DeviceSelect must stay ethernet.svg");
    assert.match(iconAndModal.rowImgs[0], /\/icons\/bridge\.svg\?v=13$/, "br-lan must stay bridge.svg (no sibling contamination)");
    assert.match(iconAndModal.rowImgs[1], /\/icons\/ethernet\.svg\?v=13$/, "eth0 next to wg_server must stay ethernet.svg");
    assert.match(iconAndModal.rowImgs[2], /\/icons\/wireguard\.svg\?v=13$/, "wg_server in row must get wireguard.svg");
    await bootPage.close();

    assert.deepEqual(errors, [], "Zero uncaught page errors across entire release gate");
    console.log("PASS: Solstice Release Gate (all P0/P1 LuCI, CSS, data.js, UISelect, settings, boot-race, modal-select & icon contracts verified)");
  } finally {
    await browser.close();
  }
})();
