/* Solstice Air V · OpenClash 4-Layer Cockpit (Direct Lua API + Native Modal Bridges) */
(() => {
  "use strict";
  const L = window.L;
  if (!L || !L.env?.dispatchpath) return;
  const dp = L.env.dispatchpath.join("/");
  if (dp !== "admin/services/openclash/client" && dp !== "admin/services/openclash")
    return;
  if (document.documentElement.dataset.solOcCockpitEn === "0") return;
  if (document.documentElement.dataset.solShell === "native") return;
  if (document.getElementById("sol-oc-host")) return;

  const main = document.getElementById("maincontent");
  if (!main) return;
  const media = (L.env.media || "/luci-static/solstice").replace(/\/+$/, "");
  const zh = /^zh/i.test(document.documentElement.lang || navigator.language);
  const t = (cn, en) => (zh ? cn : en);
  const esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (k) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[k],
    );
  const ocUrl = (ep, params) => {
    const u = new URL(L.url("admin", "services", "openclash", ep), location.origin);
    if (params)
      for (const [k, v] of Object.entries(params))
        if (v != null) u.searchParams.set(k, String(v));
    return u.toString();
  };
  const fmtRate = (bps) => {
    if (!Number.isFinite(bps) || bps < 0) return ["0", "KB/s"];
    if (bps >= 1048576) return [(bps / 1048576).toFixed(2), "MB/s"];
    if (bps >= 1024) return [(bps / 1024).toFixed(0), "KB/s"];
    return [Math.round(bps).toString(), "B/s"];
  };
  const fmtBytes = (b) => {
    if (!Number.isFinite(b) || b < 0) return ["0", "B"];
    if (b >= 1073741824) return [(b / 1073741824).toFixed(2), "GB"];
    if (b >= 1048576) return [(b / 1048576).toFixed(1), "MB"];
    if (b >= 1024) return [(b / 1024).toFixed(1), "KB"];
    return [Math.round(b).toString(), "B"];
  };
  const fmtAge = (ts) => {
    if (!ts) return "—";
    const diff = Math.max(0, Math.floor(Date.now() / 1000) - Number(ts));
    if (diff < 60) return t("刚刚", "Just now");
    if (diff < 3600) return Math.floor(diff / 60) + t(" 分钟前", "m ago");
    if (diff < 86400) return Math.floor(diff / 3600) + t(" 小时前", "h ago");
    return Math.floor(diff / 86400) + t(" 天前", "d ago");
  };

  let nativeMode = false;
  try {
    nativeMode = sessionStorage.getItem("solstice:oc_native") === "1";
  } catch {}

  const state = {
    status: null,
    versions: null,
    announcement: "",
    noticeClosed: false,
    configs: [],
    currentConfig: "",
    viewConfig: "",
    subInfo: null,
    unlocks: [],
    startlog: "",
    busy: false,
    statsView: "chart",
    chartMetric: "traffic",
    prevSample: null,
    live: {
      downBps: 0,
      upBps: 0,
      downTotal: 0,
      upTotal: 0,
      connections: 0,
      mem: 0,
      cpuPct: 0,
      loadPct: 0,
    },
    history: {
      down: Array(20).fill(0),
      up: Array(20).fill(0),
      connections: Array(20).fill(0),
      mem: Array(20).fill(0),
      cpu: Array(20).fill(0),
      load: Array(20).fill(0),
    },
    ac: { ok: false, devices: [], default_dir: "proxy", need_fix: false, query: "", stats: new Map() },
    ipMasked: false,
    routerMode: true,
    unlockOn: false,
    ips: {
      pcol: { label: "PConline", cls: "cn", ip: "—", geo: t("探测中…", "Probing…") },
      ipip: { label: "IPIP.NET", cls: "cn", ip: "—", geo: t("探测中…", "Probing…") },
      ipsb: { label: "IP.SB", cls: "intl", ip: "—", geo: t("探测中…", "Probing…") },
      ipify: { label: "IPIFY", cls: "intl", ip: "—", geo: t("探测中…", "Probing…") },
    },
    sites: [
      { key: "baidu", domain: "baidu.com", name: t("百度搜索", "Baidu"), ms: null, ok: null, region: "", spark: [] },
      { key: "163", domain: "music.163.com", name: t("网易云音乐", "NetEase"), ms: null, ok: null, region: "", spark: [] },
      { key: "github", domain: "github.com", name: "GitHub", ms: null, ok: null, region: "", spark: [] },
      { key: "youtube", domain: "youtube.com", name: "YouTube", ms: null, ok: null, region: "", spark: [] },
    ],
    probing: false,
  };

  // Mount Shadow DOM Cockpit cleanly before OpenClash's legacy markup
  const host = document.createElement("div");
  host.id = "sol-oc-host";
  const root = host.attachShadow({ mode: "open" });
  const $ = (s) => root.querySelector(s);

  const syncDark = () =>
    host.classList.toggle("dark", document.documentElement.dataset.darkmode === "true");
  syncDark();
  document.addEventListener("solstice-appearance", syncDark);

  function mountAfterTabmenu(el) {
    const tabmenu = main.querySelector("#tabmenu");
    if (tabmenu && tabmenu.parentNode === main) {
      tabmenu.insertAdjacentElement("afterend", el);
    } else {
      main.prepend(el);
    }
  }

  function setMode(native) {
    const wasNative = nativeMode;
    nativeMode = native;
    try {
      sessionStorage.setItem("solstice:oc_native", native ? "1" : "0");
    } catch {}
    document.body.classList.toggle("sol-oc-cockpit", !native);
    if (native) delete document.documentElement.dataset.solOcCockpit;
    else document.documentElement.dataset.solOcCockpit = "1";
    host.hidden = native;
    let bar = document.getElementById("sol-oc-restore-bar");
    if (native) {
      if (!bar) {
        bar = document.createElement("div");
        bar.id = "sol-oc-restore-bar";
        bar.innerHTML =
          '<button type="button" class="cbi-button cbi-button-apply">' +
          t("返回 Solstice 驾驶舱", "Return to Solstice Cockpit") +
          "</button>";
        bar.querySelector("button").onclick = () => setMode(false);
        mountAfterTabmenu(bar);
      }
      bar.hidden = false;
    } else {
      if (bar) bar.hidden = true;
      if (wasNative) {
        fetchStatus();
        fetchVersionsAndNotice();
        fetchConfigs();
        fetchToolbar();
        probeNetwork();
      }
    }
  }

  let toastTimer = null;
  function toast(msg) {
    const el = $("#toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2200);
  }

  function copyText(text, label) {
    if (!text) return toast(t("暂无可复制内容", "Nothing to copy"));
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(
        () => toast(t("已复制 ", "Copied ") + label),
        () => fallbackCopy(text, label),
      );
    } else fallbackCopy(text, label);
  }
  function fallbackCopy(text, label) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;opacity:0";
    document.body.appendChild(ta);
    ta.select();
    try {
      const ok = document.execCommand("copy");
      toast(ok ? t("已复制 ", "Copied ") + label : t("复制失败", "Copy failed"));
    } catch {
      toast(t("复制失败", "Copy failed"));
    }
    ta.remove();
  }

  async function apiJson(ep, params) {
    const res = await fetch(ocUrl(ep, params), { cache: "no-store", credentials: "same-origin" });
    if (!res.ok) throw new Error(ep + " " + res.status);
    return res.json();
  }

  async function apiAction(ep, params) {
    const res = await fetch(ocUrl(ep, params), { cache: "no-store", credentials: "same-origin" });
    if (!res.ok) throw new Error(ep + " " + res.status);
    const txt = await res.text();
    if (!txt.trim()) return {};
    try {
      const parsed = JSON.parse(txt);
      if (parsed && (parsed.ok === false || parsed.status === "error")) {
        throw new Error(parsed.error || parsed.message || ep + " failed");
      }
      return parsed;
    } catch (err) {
      if (err instanceof SyntaxError) return { raw: txt };
      throw err;
    }
  }

  async function apiText(ep, params) {
    const res = await fetch(ocUrl(ep, params), { cache: "no-store", credentials: "same-origin" });
    if (!res.ok) throw new Error(ep + " " + res.status);
    return res.text();
  }

  // Bridge to OpenClash's native heavy modals (CM6 editor, upload/backup, update center, overwrite module)
  function bridgeNative(fnName, fallbackClickId, fallbackMsg) {
    const sel = $("#cfgSelect");
    const nativeSel = document.getElementById("config_file_select");
    if (sel && nativeSel && sel.value) {
      const base = sel.value.split("/").pop();
      const match = Array.from(nativeSel.options).find(
        (o) => o.value === sel.value || o.value.split("/").pop() === base,
      );
      if (match) {
        nativeSel.value = match.value;
        nativeSel.dispatchEvent(new Event("change", { bubbles: true }));
      }
    }
    if (fnName && typeof window[fnName] === "function") {
      try {
        window[fnName]();
        return true;
      } catch (e) {
        console.warn("Solstice OC bridge fallback:", fnName, e);
      }
    }
    if (fallbackClickId) {
      const el = document.getElementById(fallbackClickId);
      if (el) {
        const inner = el.querySelector?.("input[type=button], input[type=submit], button, a");
        if (inner && !inner.disabled) {
          inner.click();
          return true;
        }
        el.click();
        return true;
      }
    }
    toast(fallbackMsg || t("可在「系统 → Solstice 设置」切换原生 OpenClash 视图", "Switch to native OpenClash view in System → Solstice Settings"));
    return false;
  }

  // Stream startlog briefly after actions via non-overlapping chained timeouts
  let logTimer = null;
  let logGen = 0;
  function stopStartlog() {
    logGen++;
    clearTimeout(logTimer);
    logTimer = null;
    state.busy = false;
    state.startlog = "";
    renderHero();
  }
  function followStartlog(initialMsg, opts = {}) {
    const gen = ++logGen;
    clearTimeout(logTimer);
    state.busy = true;
    state.startlog = initialMsg || t("正在执行操作…", "Applying…");
    renderHero();
    let ticks = 0;
    const prevLog = opts.prevLog || "";
    const step = async () => {
      if (gen !== logGen) return;
      ticks++;
      let done = false;
      try {
        const text = await apiText("startlog");
        if (gen !== logGen) return;
        const changed = !prevLog || text !== prevLog;
        const lines = text
          .split("\n")
          .map((l) => l.trim())
          .filter((l) => l && !l.startsWith("##"));
        if (lines.length && (changed || ticks >= 2)) {
          state.startlog = lines[lines.length - 1].slice(0, 72);
        }
        const finished =
          (ticks >= 2 && changed && /##FINISHED##/i.test(text)) ||
          (ticks >= 4 && /##FINISHED##/i.test(text)) ||
          (ticks >= 2 && changed && !opts.stopping && /OpenClash Start Successful|Successfully/i.test(text)) ||
          (ticks >= 2 && changed && opts.stopping && /OpenClash Already Stop/i.test(text));
        if (finished || ticks >= 20) done = true;
      } catch {
        if (ticks >= 10) done = true;
      }
      if (gen !== logGen) return;
      if (done) {
        state.busy = false;
        state.startlog = "";
        await fetchStatus();
        if (opts.refreshConfigs) await fetchConfigs();
        renderHero();
        return;
      }
      renderHero();
      logTimer = setTimeout(step, 900);
    };
    logTimer = setTimeout(step, 900);
  }

  // Data Fetchers
  let statusInFlight = false;
  async function fetchStatus() {
    if (statusInFlight) return;
    statusInFlight = true;
    try {
      state.status = await apiJson("status");
      renderHero();
      renderPolicies();
      renderEndpoints();
    } catch {}
    finally {
      statusInFlight = false;
    }
  }

  async function fetchVersionsAndNotice() {
    try {
      const [ver, ann] = await Promise.all([
        apiJson("last_version").catch(() => null),
        apiJson("announcement").catch(() => null),
      ]);
      state.versions = ver;
      const txt =
        (typeof ann?.announcement === "string" && ann.announcement) ||
        (typeof ann?.info === "string" && ann.info) ||
        "";
      state.announcement = txt.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      renderNotice();
      renderHero();
    } catch {}
  }

  async function fetchConfigs() {
    try {
      const data = await apiJson("config_file_list");
      state.configs = Array.isArray(data?.config_files) ? data.config_files : [];
      state.currentConfig = data?.current_config || "";
      if (
        !state.viewConfig ||
        !state.configs.some((c) => c.path === state.viewConfig || c.name === state.viewConfig)
      ) {
        state.viewConfig = state.currentConfig;
      }
      const base = (state.viewConfig || state.currentConfig).split("/").pop();
      if (!base) state.subInfo = null;
      renderConfigCard();
      if (base) fetchSubInfo(base);
    } catch {}
  }

  let subInfoGen = 0;
  async function fetchSubInfo(filename) {
    const gen = ++subInfoGen;
    try {
      const info = await apiJson("sub_info_get", { filename });
      if (gen !== subInfoGen) return;
      state.subInfo = info;
    } catch {
      if (gen !== subInfoGen) return;
      state.subInfo = null;
    }
    renderConfigCard();
  }

  let toolbarInFlight = false;
  async function fetchToolbar() {
    if (nativeMode || document.hidden || toolbarInFlight) return;
    toolbarInFlight = true;
    try {
      const d = await apiJson("toolbar_show");
      const now = Date.now();
      const upT = Number(d.up_total) || 0;
      const downT = Number(d.down_total) || 0;
      const ticks = Number(d.cpu_ticks) || 0;
      const cpus = Math.max(1, Number(d.cpu_count) || 1);
      if (!d.sample_valid) {
        state.live.downBps = 0;
        state.live.upBps = 0;
        state.live.cpuPct = 0;
        state.prevSample = null;
      } else if (state.prevSample) {
        const dt = (now - state.prevSample.now) / 1000;
        if (dt > 0.3 && dt < 30) {
          state.live.downBps = downT >= state.prevSample.downT ? (downT - state.prevSample.downT) / dt : 0;
          state.live.upBps = upT >= state.prevSample.upT ? (upT - state.prevSample.upT) / dt : 0;
          const dTicks = Math.max(0, ticks - state.prevSample.ticks);
          state.live.cpuPct = Math.min(100, (dTicks / (dt * 100 * cpus)) * 100);
        } else {
          state.live.downBps = 0;
          state.live.upBps = 0;
          state.live.cpuPct = 0;
        }
        state.prevSample = { now, upT, downT, ticks };
      } else {
        state.prevSample = { now, upT, downT, ticks };
      }
      state.live.downTotal = downT;
      state.live.upTotal = upT;
      state.live.connections = Number(d.connections) || 0;
      state.live.mem = Number(d.mem) || 0;
      state.live.loadPct = Number(d.load_avg) || 0;

      const push = (arr, v) => {
        arr.push(v);
        if (arr.length > 24) arr.shift();
      };
      push(state.history.down, state.live.downBps / 1048576);
      push(state.history.up, state.live.upBps / 1048576);
      push(state.history.connections, state.live.connections);
      push(state.history.mem, state.live.mem / 1048576);
      push(state.history.cpu, state.live.cpuPct);
      push(state.history.load, state.live.loadPct);
      if (state.statsView !== "ac") renderStats();
    } catch {}
    finally {
      toolbarInFlight = false;
    }
  }

  async function fetchAccessControl() {
    try {
      const d = await apiJson("clients_ac");
      if (d?.ok) {
        state.ac.ok = true;
        state.ac.devices = Array.isArray(d.devices) ? d.devices : [];
        state.ac.default_dir = d.default_dir || "proxy";
        state.ac.need_fix = !!d.need_fix;
      }
      renderStats();
    } catch {}
  }

  let unlockGen = 0;
  let probeGen = 0;

  async function probeUnlock() {
    if (!state.unlockOn) return;
    const gen = ++unlockGen;
    state.sites.forEach((s) => { s.region = ""; });
    const extras = [];
    try {
      const uText = await apiText("unlock_check");
      if (gen !== unlockGen || !state.unlockOn) return;
      for (const line of uText.split("\n")) {
        const s = line.trim();
        if (!s || !s.startsWith("{")) continue;
        try {
          const j = JSON.parse(s);
          const rawSvc = String(j.service || "").trim();
          const svc = rawSvc.toLowerCase();
          if (!svc) continue;
          const badge = [j.region, j.status].filter(Boolean).join(" ").slice(0, 16);
          if (!badge) continue;
          const site = state.sites.find(
            (x) => x.key === svc || x.name.toLowerCase().includes(svc),
          );
          if (site) {
            site.region = badge;
          } else {
            extras.push({ name: rawSvc.slice(0, 18), badge });
          }
        } catch {}
      }
    } catch {}
    if (gen !== unlockGen || !state.unlockOn) return;
    state.unlocks = extras;
    renderMyIP();
  }

  // Run IP check, website latency check, and optional unlock check concurrently
  async function probeNetwork(force = false) {
    if (state.probing && !force) return;
    const gen = ++probeGen;
    state.probing = true;
    renderMyIP();
    const tasks = [];

    if (state.routerMode) {
      tasks.push(
        apiText("myip_check")
          .then((ipText) => {
            if (gen !== probeGen) return;
            for (const line of ipText.split("\n")) {
              const s = line.trim();
              if (!s || !s.startsWith("{")) continue;
              try {
                const j = JSON.parse(s);
                const key = j.name || j.service;
                if (key && state.ips[key]) {
                  state.ips[key].ip = j.ip || "—";
                  state.ips[key].geo = j.geo || j.location || j.country || "—";
                }
              } catch {}
            }
          })
          .catch(() => {
            if (gen !== probeGen) return;
            Object.values(state.ips).forEach((x) => {
              if (x.ip === "—") x.geo = t("探测失败", "Failed");
            });
          })
          .finally(() => { if (gen === probeGen) renderMyIP(); }),
      );
      const domains = state.sites.map((s) => s.domain).join(",");
      tasks.push(
        apiText("website_check", { domains })
          .then((wText) => {
            if (gen !== probeGen) return;
            for (const line of wText.split("\n")) {
              const s = line.trim();
              if (!s || !s.startsWith("{")) continue;
              try {
                const j = JSON.parse(s);
                const site = state.sites.find((x) => x.domain === j.domain);
                if (site) {
                  site.ok = !!j.success;
                  site.ms = Number.isFinite(Number(j.response_time)) ? Math.round(Number(j.response_time)) : null;
                  if (site.ms != null) {
                    site.spark.push(site.ms);
                    if (site.spark.length > 8) site.spark.shift();
                  }
                }
              } catch {}
            }
          })
          .catch(() => {})
          .finally(() => { if (gen === probeGen) renderMyIP(); }),
      );
    } else {
      // Browser-mode direct client probes (no router proxy overhead)
      const fetchWithTimeout = async (url, ms = 5000) => {
        const ac = new AbortController();
        const tm = setTimeout(() => ac.abort(), ms);
        try {
          return await fetch(url, { cache: "no-store", signal: ac.signal });
        } finally {
          clearTimeout(tm);
        }
      };
      tasks.push(
        Promise.allSettled([
          fetchWithTimeout("https://api.ipify.org?format=json").then((r) => r.json()).then((j) => {
            if (gen !== probeGen) return;
            state.ips.ipify.ip = j.ip || "—";
            state.ips.ipify.geo = t("浏览器出口", "Browser egress");
          }),
          fetchWithTimeout("https://api.ip.sb/geoip").then((r) => r.json()).then((j) => {
            if (gen !== probeGen) return;
            state.ips.ipsb.ip = j.ip || "—";
            state.ips.ipsb.geo = [j.country, j.city].filter(Boolean).join(" ") || "—";
          }),
        ]).finally(() => {
          if (gen !== probeGen) return;
          ["pcol", "ipip"].forEach((k) => {
            if (state.ips[k].ip === "—") state.ips[k].geo = t("仅路由器模式可用", "Router mode only");
          });
          renderMyIP();
        }),
      );
      tasks.push(
        Promise.allSettled(
          state.sites.map(async (site) => {
            const t0 = performance.now();
            const ac = new AbortController();
            const tm = setTimeout(() => ac.abort(), 5000);
            try {
              await fetch("https://" + site.domain + "/favicon.ico?_=" + Date.now(), {
                mode: "no-cors",
                cache: "no-store",
                signal: ac.signal,
              });
              if (gen !== probeGen) return;
              site.ok = true;
              site.ms = Math.max(1, Math.round(performance.now() - t0));
              site.spark.push(site.ms);
              if (site.spark.length > 8) site.spark.shift();
            } catch {
              if (gen !== probeGen) return;
              site.ok = false;
              site.ms = null;
            } finally {
              clearTimeout(tm);
            }
          }),
        ).finally(() => { if (gen === probeGen) renderMyIP(); }),
      );
    }

    if (state.unlockOn) tasks.push(probeUnlock());
    await Promise.allSettled(tasks);
    state.probing = false;
    renderMyIP();
  }

  // Helpers for rendering
  function smoothPath(pts, w, h, max) {
    if (!pts.length) return { line: "", area: "" };
    const coords = pts.map((v, i) => [
      (w * i) / Math.max(1, pts.length - 1),
      h - 6 - ((h - 14) * Math.max(0, v)) / Math.max(0.01, max),
    ]);
    let d = `M${coords[0][0].toFixed(1)},${coords[0][1].toFixed(1)}`;
    for (let i = 1; i < coords.length; i++) {
      const [x0, y0] = coords[i - 1], [x1, y1] = coords[i];
      const cx = ((x0 + x1) / 2).toFixed(1);
      d += ` C${cx},${y0.toFixed(1)} ${cx},${y1.toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`;
    }
    return { line: d, area: `${d} L${w},${h} L0,${h} Z` };
  }

  function renderNotice() {
    const el = $("#noticeStrip");
    if (!el) return;
    if (!state.announcement || state.noticeClosed) {
      el.hidden = true;
      return;
    }
    el.hidden = false;
    $("#noticeTxt").textContent = state.announcement;
  }

  let lastDockKey = "";
  function renderHero() {
    const s = state.status || {};
    const known = state.status != null;
    const running = known ? Boolean(s.running ?? s.clash) : false;
    const deck = $("#heroDeck");
    if (!deck) return;
    deck.classList.toggle("stopped", known && !running);
    deck.classList.toggle("busy", state.busy || !known);
    $("#coreState").textContent = !known ? t("检测中…", "Loading…") : running ? t("运行中", "Running") : t("已停止", "Stopped");
    const pw = $("#powerSwitch");
    if (pw) {
      pw.classList.toggle("off", !running);
      pw.setAttribute("aria-pressed", String(running));
      const pwLbl = $("#powerLbl");
      if (pwLbl) {
        pwLbl.textContent = !known
          ? t("检测中", "Loading")
          : running
            ? t("已开启", "Enabled")
            : t("已关闭", "Stopped");
      }
    }

    const opVer = state.versions?.oplv || document.getElementById("plugin-version-text")?.textContent?.trim() || "OpenClash";
    const coreVer = s.core_type ? "Mihomo " + s.core_type : "Mihomo";
    $("#pluginVerBtn").textContent = opVer;
    $("#coreVerBtn").textContent = coreVer;

    const pill = $("#startlogPill");
    if (state.busy && state.startlog) {
      pill.classList.add("live");
      pill.textContent = "● " + state.startlog;
    } else if (!known) {
      pill.classList.remove("live");
      pill.textContent = t("正在读取状态…", "Reading status…");
    } else {
      pill.classList.remove("live");
      const modeLabel = (s.run_mode || "fake-ip-tun").toUpperCase();
      const ruleLabel = { rule: t("规则模式", "Rule"), global: t("全局模式", "Global"), direct: t("直连模式", "Direct") }[s.rule_mode] || s.rule_mode || "";
      pill.textContent = running ? [modeLabel, ruleLabel].filter(Boolean).join(" · ") : t("内核已暂停", "Core stopped");
    }

    // Dashboard launchers visibility based on installed UIs (only rebuild DOM when availability changes)
    const extUrl =
      (typeof window.ocGetCustomDashboardURL === "function" && window.ocGetCustomDashboardURL(s)) ||
      s.custom_dashboard_url ||
      "";
    const hasStatus = Boolean(state.status);
    const panels = [
      { id: "_webm", ok: hasStatus ? Boolean(s.metacubexd) : true, name: "MetaCubeXD", sub: t("节点测速 · 规则面板", "Recommended UI"), color: "var(--blue)", bg: "linear-gradient(135deg,#3b82f6,#2563eb)", svg: '<path d="M12 3 4 7.5v9L12 21l8-4.5v-9L12 3Z"/>' },
      { id: "_webz", ok: hasStatus ? Boolean(s.zashboard) : true, name: "Zashboard", sub: t("轻盈现代面板", "Modern UI"), color: "var(--purple)", bg: "linear-gradient(135deg,#8b5cf6,#6366f1)", svg: '<path d="M4 5h16L6 19h14"/>' },
      { id: "_web", ok: hasStatus ? Boolean(s.yacd) : true, name: "Yacd", sub: t("经典轻量面板", "Classic UI"), color: "var(--teal)", bg: "linear-gradient(135deg,#10b981,#0d9488)", svg: '<path d="M4 12h4l3-7 4 14 3-7h2"/>' },
      { id: "_webo", ok: hasStatus ? Boolean(s.dashboard) : true, name: "OpenClash UI", sub: t("内置直连面板", "Built-in UI"), color: "var(--amber)", bg: "linear-gradient(135deg,#f59e0b,#ea580c)", svg: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>' },
      ...(extUrl
        ? [{ id: "_web_external", ok: true, name: t("外部面板", "External UI"), sub: t("自定义外部面板", "Custom dashboard"), color: "var(--cyan)", bg: "linear-gradient(135deg,#0891b2,#0284c7)", svg: '<path d="M14 4h6v6M10 14 20 4M20 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h5"/>' }]
        : []),
    ];
    const shown = panels.filter((p) => p.ok);
    const list = shown.length ? shown : panels;
    const dockKey =
      list.map((p) => p.id + ":" + (p.ok && running ? "1" : "0")).join("|") +
      "|r:" +
      (running ? "1" : "0");
    if (dockKey !== lastDockKey) {
      lastDockKey = dockKey;
      $("#heroDock").innerHTML = list
        .map((p) => {
          const disabled = !p.ok || (hasStatus && !running && p.id !== "_web_external");
          return `
      <button type="button" class="launcher ${disabled ? "disabled" : ""}" ${disabled ? "disabled" : ""} data-panel="${p.id}">
        <span class="launcher-ico" style="background:${p.bg}"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1">${p.svg}</svg></span>
        <span class="launcher-meta"><b>${p.name}</b><small>${p.sub}</small></span>
        <small style="color:${p.color}">›</small>
      </button>`;
        })
        .join("");
    }
  }

  function renderPolicies() {
    const s = state.status || {};
    const rm = String(s.run_mode || "fake-ip-tun");
    const isRedir = rm.startsWith("redir-host");
    const runSuffix = rm.endsWith("-mix") ? "-mix" : rm.endsWith("-tun") ? "-tun" : "";
    const rule = s.rule_mode || "rule";
    const oversea = String(s.oversea ?? "1");
    const sniffer = String(s.meta_sniffer ?? "1");
    const respect = String(s.respect_rules ?? "0");
    const unlock = String(s.stream_unlock ?? "0");

    const mark = (sel, val) => {
      root.querySelectorAll(sel + " button").forEach((b) => b.classList.toggle("active", b.dataset.val === val));
    };
    mark("#dnsModePill", isRedir ? "redir-host" : "fake-ip");
    mark("#runModeSeg", runSuffix);
    mark("#proxyModeSeg", rule);
    mark("#overseaSeg", oversea);
    mark("#snifferSeg", sniffer);
    mark("#respectSeg", respect);
    mark("#streamSeg", unlock);
  }

  function renderStats() {
    const stage = $("#statsStage");
    if (!stage) return;
    const [dNum, dUnit] = fmtRate(state.live.downBps);
    const [uNum, uUnit] = fmtRate(state.live.upBps);
    const [dtNum, dtUnit] = fmtBytes(state.live.downTotal);
    const [utNum, utUnit] = fmtBytes(state.live.upTotal);
    const [mNum, mUnit] = fmtBytes(state.live.mem);
    $("#liveBadge").textContent = state.status?.running ? `↓ ${dNum} ${dUnit}` : t("已停止", "Stopped");

    if (state.statsView === "chart") {
      const W = 560, H = 124;
      let curves = "";
      if (state.chartMetric === "traffic") {
        const max = Math.max(0.5, ...state.history.down, ...state.history.up) * 1.15;
        const dc = smoothPath(state.history.down, W, H, max);
        const uc = smoothPath(state.history.up, W, H, max);
        curves = `<path d="${dc.area}" fill="url(#gDown)"/><path d="${uc.area}" fill="url(#gUp)"/>
          <path d="${dc.line}" fill="none" stroke="#3b82f6" stroke-width="2.4" stroke-linecap="round"/>
          <path d="${uc.line}" fill="none" stroke="#8b5cf6" stroke-width="2" stroke-linecap="round"/>`;
      } else {
        const arr = state.history[state.chartMetric] || state.history.connections;
        const max = Math.max(1, ...arr) * 1.18;
        const c = smoothPath(arr, W, H, max);
        const col = { connections: "#0ca682", mem: "#e28612", cpu: "#089ec4", load: "#7a56e8" }[state.chartMetric] || "#3b82f6";
        curves = `<defs><linearGradient id="gSingle" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${col}" stop-opacity="0.34"/><stop offset="100%" stop-color="${col}" stop-opacity="0.01"/></linearGradient></defs>
          <path d="${c.area}" fill="url(#gSingle)"/><path d="${c.line}" fill="none" stroke="${col}" stroke-width="2.4" stroke-linecap="round"/>`;
      }
      stage.innerHTML = `
        <div class="kpi-strip">
          <div class="kpi-box"><small><i class="t-dot" style="background:var(--blue)"></i>${t("实时下载", "Download")}</small><strong>${dNum}<em>${dUnit}</em></strong></div>
          <div class="kpi-box"><small><i class="t-dot" style="background:var(--purple)"></i>${t("实时上传", "Upload")}</small><strong>${uNum}<em>${uUnit}</em></strong></div>
          <div class="kpi-box"><small><i class="t-dot" style="background:var(--teal)"></i>${t("活跃连接", "Connections")}</small><strong>${state.live.connections}<em>${t("条", "")}</em></strong></div>
          <div class="kpi-box"><small><i class="t-dot" style="background:var(--amber)"></i>${t("内核内存", "Memory")}</small><strong>${mNum}<em>${mUnit}</em></strong></div>
        </div>
        <div class="wave-stage">
          <svg class="wave-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
            <defs>
              <linearGradient id="gDown" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#3b82f6" stop-opacity="0.34"/><stop offset="100%" stop-color="#3b82f6" stop-opacity="0.01"/></linearGradient>
              <linearGradient id="gUp" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#8b5cf6" stop-opacity="0.28"/><stop offset="100%" stop-color="#8b5cf6" stop-opacity="0.01"/></linearGradient>
            </defs>
            ${curves}
          </svg>
        </div>
        <div class="metric-tabs" id="metricTabs">
          ${[
            ["traffic", t("流量", "Traffic")],
            ["connections", t("连接", "Connect")],
            ["mem", t("内存", "RAM")],
            ["cpu", "CPU"],
            ["load", t("负载", "Load")],
          ]
            .map(([k, l]) => `<button type="button" data-m="${k}" class="${state.chartMetric === k ? "active" : ""}">${l}</button>`)
            .join("")}
        </div>`;
    } else if (state.statsView === "cards") {
      stage.innerHTML = `
        <div class="kpi-strip" style="gap:10px;margin:auto 0;">
          <div class="kpi-box"><small><i class="t-dot" style="background:var(--purple)"></i>${t("实时上传", "Upload")}</small><strong>${uNum}<em>${uUnit}</em></strong></div>
          <div class="kpi-box"><small><i class="t-dot" style="background:var(--blue)"></i>${t("实时下载", "Download")}</small><strong>${dNum}<em>${dUnit}</em></strong></div>
          <div class="kpi-box"><small><i class="t-dot" style="background:var(--purple);opacity:.65"></i>${t("本次总上传", "Up Total")}</small><strong>${utNum}<em>${utUnit}</em></strong></div>
          <div class="kpi-box"><small><i class="t-dot" style="background:var(--blue);opacity:.65"></i>${t("本次总下载", "Down Total")}</small><strong>${dtNum}<em>${dtUnit}</em></strong></div>
          <div class="kpi-box"><small><i class="t-dot" style="background:var(--teal)"></i>${t("活跃连接", "Connect")}</small><strong>${state.live.connections}</strong></div>
          <div class="kpi-box"><small><i class="t-dot" style="background:var(--amber)"></i>${t("内核内存", "RAM")}</small><strong>${mNum}<em>${mUnit}</em></strong></div>
          <div class="kpi-box"><small><i class="t-dot" style="background:var(--cyan)"></i>CPU</small><strong>${state.live.cpuPct.toFixed(1)}<em>%</em></strong></div>
          <div class="kpi-box"><small><i class="t-dot" style="background:var(--muted)"></i>${t("系统负载", "Load")}</small><strong>${state.live.loadPct.toFixed(1)}<em>%</em></strong></div>
        </div>`;
    } else {
      const q = state.ac.query.trim().toLowerCase();
      const devs = state.ac.devices.filter((d) => !q || `${d.name || ""} ${d.hostname || ""} ${d.ip || ""} ${d.mac || ""}`.toLowerCase().includes(q));
      const pCnt = state.ac.devices.filter((d) => d.dir === "proxy").length;
      const dCnt = state.ac.devices.length - pCnt;
      const defProxy = state.ac.default_dir !== "direct";
      const listHtml = devs.length
        ? devs
            .map((d) => {
              const label = d.name || d.hostname || d.ip || d.mac || "Device";
              const isProxy = d.dir === "proxy";
              return `<div class="ac-row">
                <span class="ico"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M3 4h18v13H3zM7 21h10M12 17v4"/></svg></span>
                <div style="min-width:0;"><b style="display:block;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(label)}</b><small>${esc(d.ip || d.mac || "")}${d.online ? "" : " · " + t("离线", "Offline")}</small></div>
                <span class="num hide-sm">${d.online ? t("在线", "Online") : t("离线", "Off")}</span>
                <span class="num hide-sm">${esc(d.mac ? d.mac.slice(-8) : "")}</span>
                <span class="num hide-sm">${d.listed ? t("自定义", "Custom") : t("默认", "Default")}</span>
                <button type="button" class="ac-pill ${isProxy ? "" : "direct"}" data-ac-item="${esc(d.ip || "")}" data-ac-mac="${esc(d.mac || "")}" data-ac-next="${isProxy ? "direct" : "proxy"}">${isProxy ? t("走代理", "Proxy") : t("仅直连", "Direct")}</button>
              </div>`;
            })
            .join("")
        : `<div class="sub" style="padding:20px;text-align:center;">${t("暂无局域网设备数据", "No LAN devices found")}</div>`;

      // Preserve #acSearch DOM node while typing (prevents breaking CJK IME composition & caret)
      const existingList = stage.querySelector(".ac-list");
      const existingSearch = stage.querySelector("#acSearch");
      if (existingList && existingSearch) {
        const curWarn = stage.querySelector(".ac-warn");
        if (state.ac.need_fix && !curWarn) {
          stage.insertAdjacentHTML(
            "afterbegin",
            `<div class="ac-warn"><span>${t("Fake-IP 模式下使用访问控制需将 DNS 劫持设为防火墙转发", "Fake-IP access control requires Firewall Forwarding DNS hijack")}</span><button type="button" class="pill-btn" data-act="ac-fix">${t("一键切换", "Fix")}</button></div>`,
          );
        } else if (!state.ac.need_fix && curWarn) {
          curWarn.remove();
        }
        existingList.innerHTML = listHtml;
        const cntEl = stage.querySelector("#acCounts");
        if (cntEl) cntEl.innerHTML = `<b>${state.ac.devices.length}</b> ${t("台设备", "devices")} · ${t("代理", "Proxy")} <b>${pCnt}</b> · ${t("直连", "Direct")} <b>${dCnt}</b>`;
        stage.querySelectorAll("[data-ac-all]").forEach((b) => {
          b.classList.toggle("active", b.dataset.acAll === (defProxy ? "proxy" : "direct"));
        });
        return;
      }

      stage.innerHTML = `
        ${
          state.ac.need_fix
            ? `<div class="ac-warn"><span>${t("Fake-IP 模式下使用访问控制需将 DNS 劫持设为防火墙转发", "Fake-IP access control requires Firewall Forwarding DNS hijack")}</span><button type="button" class="pill-btn" data-act="ac-fix">${t("一键切换", "Fix")}</button></div>`
            : ""
        }
        <div class="ac-toolbar">
          <small id="acCounts"><b>${state.ac.devices.length}</b> ${t("台设备", "devices")} · ${t("代理", "Proxy")} <b>${pCnt}</b> · ${t("直连", "Direct")} <b>${dCnt}</b></small>
          <div class="group" style="gap:6px;flex-wrap:wrap;">
            <div class="ac-search">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.8-3.8"/></svg>
              <input id="acSearch" type="search" value="${esc(state.ac.query)}" placeholder="${t("搜索设备 / IP…", "Search device / IP…")}">
            </div>
            <div class="mini-pill">
              <button type="button" data-ac-all="proxy" class="${defProxy ? "active" : ""}">${t("全部代理", "Proxy All")}</button>
              <button type="button" data-ac-all="direct" class="${!defProxy ? "active" : ""}">${t("全部直连", "Direct All")}</button>
            </div>
            <button type="button" class="ico-btn" style="width:28px;height:28px;" data-act="ac-refresh" title="${t("刷新设备", "Refresh")}">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 11a8 8 0 1 0 2 5.3M20 4v7h-7"/></svg>
            </button>
          </div>
        </div>
        <div class="ac-list">${listHtml}</div>`;
    }
  }

  function renderConfigCard() {
    const activeTarget = state.viewConfig || state.currentConfig;
    const curBase = activeTarget.split("/").pop() || t("未选择配置", "No config");
    const curObj = state.configs.find((c) => c.path === activeTarget || c.name === curBase);
    const isRunningCfg = !state.viewConfig || state.viewConfig === state.currentConfig || curBase === state.currentConfig.split("/").pop();
    $("#cfgTitle").textContent = isRunningCfg ? curBase : curBase + t("（待切换）", " (Preview)");
    $("#cfgMtime").textContent = curObj?.mtime ? t("修改于 ", "Updated ") + fmtAge(curObj.mtime) : "—";

    const sel = $("#cfgSelect");
    if (sel) {
      sel.innerHTML = state.configs.length
        ? state.configs
            .map(
              (c) =>
                `<option value="${esc(c.path || c.name)}" ${c.path === activeTarget || c.name === curBase ? "selected" : ""}>${esc(c.name)}</option>`,
            )
            .join("")
        : `<option value="">${esc(curBase)}</option>`;
      window.solEnhanceSelects?.(root);
    }

    const sub = state.subInfo;
    const subWrap = $("#subProgressWrap");
    // OpenClash v0.48.x returns { providers: [{ provider_name, used, surplus, total, percent, expire, day_left }] }
    const provs = Array.isArray(sub?.providers) ? sub.providers.filter(Boolean) : [];
    const entry = provs.length ? provs[0] : sub;
    const cleanExp = (v) => (v && String(v).toLowerCase() !== "null" ? String(v) : "");
    if (entry && (entry.status === "success" || entry.used || entry.total || entry.surplus || Number(entry.total_num) > 0)) {
      const pct = Math.min(100, Math.max(0, Number(entry.percent) || 0));
      const exp = cleanExp(entry.expire);
      const dayLeft = cleanExp(entry.day_left);
      const usageTxt =
        entry.used && entry.total
          ? `${entry.used} / ${entry.total}`
          : entry.surplus && entry.total
            ? `${t("剩余 ", "Left ")}${entry.surplus} / ${entry.total}`
            : [entry.used, entry.total].filter(Boolean).join(" / ");
      const extraCnt = provs.length > 1 ? t(` (+${provs.length - 1} 订阅)`, ` (+${provs.length - 1})`) : "";
      subWrap.hidden = false;
      $("#subFill").style.width = pct.toFixed(1) + "%";
      $("#subText").textContent = [
        entry.provider_name ? entry.provider_name + ": " + usageTxt : usageTxt,
        exp ? t("到期 ", "Exp ") + exp + (dayLeft ? ` (${dayLeft})` : "") : "",
      ]
        .filter(Boolean)
        .join(" · ") + extraCnt;
    } else {
      subWrap.hidden = true;
    }
  }

  function renderEndpoints() {
    const s = state.status || {};
    const hostIp = s.daip || location.hostname;
    $("#apiAddr").textContent = `${hostIp}:${s.cn_port || 9090}`;
    $("#mixAddr").textContent = `${hostIp}:${s.mixed_port || 7893}`;
  }

  const SITE_LOGOS = {
    baidu: {
      cls: "logo-baidu",
      svg: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <ellipse cx="6.2" cy="10.4" rx="1.7" ry="2.4" transform="rotate(-14 6.2 10.4)" fill="currentColor"/>
        <ellipse cx="9.9" cy="6.6" rx="1.75" ry="2.55" transform="rotate(-5 9.9 6.6)" fill="currentColor"/>
        <ellipse cx="14.3" cy="6.6" rx="1.75" ry="2.55" transform="rotate(6 14.3 6.6)" fill="currentColor"/>
        <ellipse cx="17.8" cy="10.4" rx="1.7" ry="2.4" transform="rotate(15 17.8 10.4)" fill="currentColor"/>
        <path d="M12 10.6c-2.6 0-5.4 2.4-5.4 5.2 0 1.9 1.4 3.2 3.3 3.2 1 0 1.6-.4 2.1-.4s1.1.4 2.1.4c1.9 0 3.3-1.3 3.3-3.2 0-2.8-2.8-5.2-5.4-5.2Z" fill="currentColor"/>
      </svg>`,
    },
    "163": {
      cls: "logo-163",
      svg: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round">
        <path d="M14.8 4.4c-1.8-.3-3.1.8-2.7 2.8l1.3 6.5c.3 1.4-.6 2.7-2 2.9-1.4.2-2.7-.7-2.9-2.1-.2-1.4.8-2.6 2.2-2.8"/>
        <path d="M17.2 7.2a7.5 7.5 0 1 1-9.6-1.1"/>
        <path d="M15.4 10.2a4.3 4.3 0 1 1-6.2-1.1"/>
      </svg>`,
    },
    github: {
      cls: "logo-github",
      svg: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor">
        <path fill-rule="evenodd" clip-rule="evenodd" d="M12 2.4A9.6 9.6 0 0 0 8.96 21.1c.48.09.66-.21.66-.46 0-.23-.01-.99-.01-1.8-2.43.45-3.06-.6-3.25-1.14-.11-.28-.58-1.14-.99-1.37-.34-.18-.82-.63-.01-.64.76-.01 1.3.7 1.48.99.87 1.46 2.26 1.05 2.81.8.09-.63.34-1.05.62-1.29-2.16-.25-4.42-1.08-4.42-4.8 0-1.06.38-1.93 1-2.61-.1-.24-.44-1.24.09-2.58 0 0 .82-.26 2.68 1a9.2 9.2 0 0 1 4.88 0c1.86-1.26 2.68-1 2.68-1 .53 1.34.19 2.34.1 2.58.62.68 1 1.54 1 2.61 0 3.73-2.27 4.55-4.43 4.8.35.3.65.88.65 1.79 0 1.29-.01 2.33-.01 2.65 0 .25.18.56.66.46A9.6 9.6 0 0 0 12 2.4Z"/>
      </svg>`,
    },
    google: {
      cls: "logo-google",
      svg: `<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
        <path fill="#4285F4" d="M21.35 12.2c0-.72-.06-1.4-.18-2.06H12v3.9h5.24a4.48 4.48 0 0 1-1.94 2.94v2.45h3.14c1.84-1.69 2.91-4.18 2.91-7.23Z"/>
        <path fill="#34A853" d="M12 21.7c2.63 0 4.83-.87 6.44-2.36l-3.14-2.45c-.87.58-1.98.93-3.3.93-2.54 0-4.69-1.71-5.46-4.02H3.3v2.52A9.72 9.72 0 0 0 12 21.7Z"/>
        <path fill="#FBBC05" d="M6.54 13.8a5.83 5.83 0 0 1 0-3.6V7.68H3.3a9.72 9.72 0 0 0 0 8.64l3.24-2.52Z"/>
        <path fill="#EA4335" d="M12 6.18c1.43 0 2.71.49 3.72 1.46l2.79-2.79C16.82 3.27 14.62 2.3 12 2.3a9.72 9.72 0 0 0-8.7 5.38l3.24 2.52C7.31 7.89 9.46 6.18 12 6.18Z"/>
      </svg>`,
    },
    youtube: {
      cls: "logo-youtube",
      svg: `<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
        <rect x="2.2" y="5.4" width="19.6" height="13.2" rx="4.2" fill="currentColor"/>
        <polygon points="10.2,9.1 15.6,12 10.2,14.9" fill="#ffffff"/>
      </svg>`,
    },
  };

  function renderMyIP() {
    $("#reprobeIco")?.classList.toggle("spin", state.probing);
    $("#probeModeTag").textContent = state.routerMode ? t("路由器模式", "Router Mode") : t("浏览器模式", "Browser Mode");
    $("#unlockStateTag").textContent = state.unlockOn ? t("解锁检测：已开", "Unlock: On") : t("解锁检测：已关", "Unlock: Off");
    $("#eyeBtn")?.classList.toggle("active", state.ipMasked);
    $("#unlockToggleBtn")?.classList.toggle("active", state.unlockOn);

    $("#ipList").innerHTML = Object.values(state.ips)
      .map(
        (it) => `<div class="ip-item">
          <span class="ip-tag ${it.cls}">${esc(it.label)}</span>
          <span class="ip-addr ${state.ipMasked ? "masked" : ""}">${esc(it.ip)}</span>
          <span class="ip-geo">${esc(it.geo)}</span>
        </div>`,
      )
      .join("");

    $("#siteGrid").innerHTML = state.sites
      .map((s) => {
        const pts =
          s.spark.length > 1
            ? (() => {
                const maxS = Math.max(...s.spark), minS = Math.min(...s.spark);
                return s.spark
                  .map((v, i) => `${((84 * i) / (s.spark.length - 1)).toFixed(1)},${(16 - ((v - minS) / Math.max(1, maxS - minS)) * 12).toFixed(1)}`)
                  .join(" ");
              })()
            : "0,10 84,10";
        const latCls = state.probing ? "probing" : s.ok === false ? "bad" : s.ms > 180 ? "mid" : "";
        const latTxt = state.probing ? t("测试中", "Testing") : s.ok === false ? t("超时", "Timeout") : s.ms != null ? s.ms + " ms" : "—";
        const logo = SITE_LOGOS[s.key] || SITE_LOGOS.google;
        return `<div class="site-tile">
          <div class="site-top">
            <div class="site-left">
              <span class="site-logo ${logo.cls}">${logo.svg}</span>
              <span class="site-name">${esc(s.name)}</span>
            </div>
            <span class="lat-badge ${latCls}">${latTxt}</span>
          </div>
          <div class="spark-row">
            <div class="group" style="gap:5px;">
              <small>${esc(s.domain)}</small>
              ${state.unlockOn && s.region ? `<span class="unlock-pill">${esc(s.region)}</span>` : ""}
            </div>
            <svg class="spark-svg" viewBox="0 0 84 18"><polyline points="${pts}" fill="none" stroke="var(--teal)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </div>
        </div>`;
      })
      .join("") +
      (state.unlockOn && state.unlocks.length
        ? `<div class="unlock-strip">${state.unlocks
            .map((u) => `<span class="unlock-chip"><b>${esc(u.name)}</b><i>${esc(u.badge)}</i></span>`)
            .join("")}</div>`
        : "");
  }

  const OC_DEVELOPERS = [
    { name: "Dreamacro", img: "https://avatars3.githubusercontent.com/u/8615343?s=120&v=4", fn: "Dreamacro_rediret", url: "https://github.com/Dreamacro" },
    { name: "vernesong", img: "https://avatars2.githubusercontent.com/u/42875168?s=120&v=4", fn: "vernesong_rediret", url: "https://github.com/vernesong" },
    { name: "frainzy1477", img: "https://avatars2.githubusercontent.com/u/49537471?s=120&v=4", fn: "frainzy1477_rediret", url: "https://github.com/frainzy1477" },
    { name: "SukkaW", img: "https://avatars1.githubusercontent.com/u/40715044?s=120&v=4", fn: "SukkaW_rediret", url: "https://github.com/SukkaW" },
    { name: "Zephyruso", img: "https://avatars.githubusercontent.com/u/176294927?s=120&v=4", fn: "Zephyruso_rediret", url: "https://github.com/Zephyruso" },
    { name: "haishanh", img: "https://avatars1.githubusercontent.com/u/1166872?s=120&v=4", fn: "haishanh_rediret", url: "https://github.com/haishanh" },
    { name: "Alecthw", img: "https://avatars.githubusercontent.com/u/22856212?s=120&v=4", fn: "Alecthw_rediret", url: "https://github.com/alecthw" },
    { name: "Tindy X", img: "https://avatars0.githubusercontent.com/u/49061470?s=120&v=4", fn: "Tindy_X_rediret", url: "https://github.com/tindy2013" },
    { name: "immortalwrt", img: "https://avatars.githubusercontent.com/u/82308430?s=120&v=4", fn: "immortalwrt_rediret", url: "https://github.com/immortalwrt" },
    { name: "lmc999", img: "https://avatars.githubusercontent.com/u/39726914?s=120&v=4", fn: "lmc999_rediret", url: "https://github.com/lmc999" },
    { name: "MetaCubeX", img: "https://avatars.githubusercontent.com/u/84378451?s=120&v=4", fn: "MetaCubeX_rediret", url: "https://github.com/MetaCubeX" },
    { name: "oixCloud", img: "/luci-static/resources/openclash/img/oixcloud.png", fn: "oixcloud_rediret", url: "https://oixcloud.com/" },
    { name: t("更多贡献者", "More"), more: true, fn: "more_rediret", url: "https://github.com/vernesong/OpenClash/graphs/contributors" },
  ];

  const OC_CAT_SVG = `<svg class="oc-cat-svg" viewBox="0 0 64 64" width="42" height="42" aria-hidden="true">
    <defs><linearGradient id="ocHeroCat" x1="0" y1="0" x2="0.15" y2="1"><stop offset="0%" stop-color="var(--cat-top)"/><stop offset="100%" stop-color="var(--cat-bot)"/></linearGradient></defs>
    <path d="M17.2 50.2 C9.2 50.2 7.8 43.2 12.6 39.6" fill="none" stroke="url(#ocHeroCat)" stroke-width="3.2" stroke-linecap="round"/>
    <path d="M16.4 51.8 C17.6 37 19.6 22 21.8 11.4 C22.1 10 23.4 9.7 24.3 10.9 L28.6 17.3 C32.1 16.1 35.9 16.1 39.4 17.3 L43.7 10.9 C44.6 9.7 45.9 10 46.2 11.4 C48.4 22 50.4 37 51.6 51.8 C40.5 52.8 27.5 52.8 16.4 51.8 Z" fill="url(#ocHeroCat)"/>
    <circle cx="26.4" cy="27.2" r="2.35" fill="#ffffff"/>
    <circle cx="41.6" cy="27.2" r="2.35" fill="#ffffff"/>
    <path d="M31.8 31.8 Q32.9 33 34 31.5 Q35.1 33 36.2 31.8" fill="none" stroke="#ffffff" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;

  function renderShell() {
    host.style.visibility = "hidden";
    const devAvatars = OC_DEVELOPERS.map((d, idx) =>
      d.more
        ? `<button type="button" class="dev-av dev-more" data-dev="${idx}" title="${esc(d.name)}" aria-label="${esc(d.name)}"><span>···</span></button>`
        : `<button type="button" class="dev-av" data-dev="${idx}" title="${esc(d.name)}" aria-label="${esc(d.name)}"><img src="${esc(d.img)}" alt="${esc(d.name)}" loading="lazy" referrerpolicy="no-referrer"><span>${esc(d.name[0].toUpperCase())}</span></button>`,
    ).join("");
    root.innerHTML = `
      <link rel="stylesheet" href="${esc(media)}/openclash.css?v=59">
      <div class="grid">
        <div class="notice-strip" id="noticeStrip" hidden>
          <span class="chip blue" style="padding:2px 7px;font-size:11px;">${t("公告", "Notice")}</span>
          <span class="txt" id="noticeTxt"></span>
          <button type="button" class="sub" data-act="close-notice" style="padding:2px 6px;">${t("收起", "Hide")}</button>
        </div>

        <!-- LAYER 1: Hero Command Deck -->
        <section class="card hero-deck" id="heroDeck" style="--span:12">
          <div class="hero-row">
            <div class="hero-left">
              <div class="orb" title="OpenClash">
                ${OC_CAT_SVG}
                <i class="orb-led" aria-hidden="true"></i>
              </div>
              <div style="min-width:0;">
                <div class="hero-title-line">
                  <strong id="coreState">${t("检测中…", "Loading…")}</strong>
                  <button type="button" class="chip purple clickable" id="pluginVerBtn" data-act="open-update">OpenClash</button>
                  <button type="button" class="chip blue clickable" id="coreVerBtn" data-act="open-core-update">Mihomo</button>
                  <span class="startlog-pill" id="startlogPill">—</span>
                </div>
                <small style="display:block;margin-top:3px;">${t("A Mihomo(Clash) Client For OpenWrt · 点击版本胶囊可进入更新中心", "A Mihomo(Clash) Client For OpenWrt")}</small>
              </div>
            </div>
            <div class="hero-controls">
              <button type="button" class="pill-btn power-toggle" id="powerSwitch" data-act="toggle-power" aria-pressed="false" title="${t("点击开启或关闭 OpenClash", "Toggle OpenClash")}">
                <span class="pw-track" aria-hidden="true"></span>
                <span class="pw-lbl" id="powerLbl">${t("检测中", "Loading")}</span>
              </button>
              <span class="hero-sep" aria-hidden="true"></span>
              <button type="button" class="pill-btn primary" data-act="restart">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M20 11a8 8 0 1 0 2 5.3M20 4v7h-7"/></svg>
                <span>${t("重启内核", "Restart")}</span>
              </button>
              <button type="button" class="pill-btn" data-act="overwrite">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--purple)" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h10M4 17h13"/></svg>
                <span>${t("覆写模块", "Overwrite")}</span>
              </button>
            </div>
          </div>
          <div class="hero-dock" id="heroDock"></div>
        </section>

        <!-- LAYER 2 LEFT: Telemetry + Access Control -->
        <section class="card" style="--span:7">
          <div class="head">
            <div class="group" style="gap:8px;">
              <h2>${t("实时监控与访问控制", "Telemetry & Access Control")}</h2>
              <span class="chip teal" id="liveBadge">—</span>
            </div>
            <div class="view-switch" id="statsSwitch">
              <button type="button" data-sv="chart" class="active">${t("实时曲线", "Chart")}</button>
              <button type="button" data-sv="cards">${t("8 格仪表", "Cards")}</button>
              <button type="button" data-sv="ac">${t("访问控制", "Clients")}</button>
            </div>
          </div>
          <div id="statsStage" style="display:flex;flex-direction:column;gap:11px;flex:1;"></div>
        </section>

        <!-- LAYER 2 RIGHT: Policy Matrix + Quick Maintenance -->
        <section class="card" style="--span:5">
          <div class="head">
            <h2>${t("分流策略与快捷维护", "Routing & Quick Actions")}</h2>
            <small>${t("即时切换 · 自动同步状态", "Instant apply")}</small>
          </div>
          <div class="policy-grid">
            <div class="policy-tile">
              <div class="policy-head">
                <span class="policy-title"><i class="t-dot" style="background:var(--blue)"></i>${t("运行模式", "Running Mode")}</span>
                <div class="mini-pill" id="dnsModePill">
                  <button type="button" data-dns="fake-ip" data-val="fake-ip">Fake-IP</button>
                  <button type="button" data-dns="redir-host" data-val="redir-host">Redir</button>
                </div>
              </div>
              <div class="seg accent-blue" id="runModeSeg">
                <button type="button" data-run="" data-val="">${t("兼容", "Compat")}</button>
                <button type="button" data-run="-tun" data-val="-tun">TUN</button>
                <button type="button" data-run="-mix" data-val="-mix">${t("混合", "Mix")}</button>
              </div>
            </div>
            <div class="policy-tile">
              <div class="policy-head"><span class="policy-title"><i class="t-dot" style="background:var(--teal)"></i>${t("代理模式", "Proxy Mode")}</span></div>
              <div class="seg accent-teal" id="proxyModeSeg">
                <button type="button" data-rule="rule" data-val="rule">${t("规则", "Rule")}</button>
                <button type="button" data-rule="global" data-val="global">${t("全局", "Global")}</button>
                <button type="button" data-rule="direct" data-val="direct">${t("直连", "Direct")}</button>
              </div>
            </div>
            <div class="policy-tile">
              <div class="policy-head"><span class="policy-title"><i class="t-dot" style="background:var(--purple)"></i>${t("区域绕过", "Area Bypass")}</span></div>
              <div class="seg accent-purple" id="overseaSeg">
                <button type="button" data-setting="oversea" data-val="1">${t("大陆", "CN")}</button>
                <button type="button" data-setting="oversea" data-val="2">${t("海外", "Oversea")}</button>
                <button type="button" data-setting="oversea" data-val="0">${t("关闭", "Off")}</button>
              </div>
            </div>
            <div class="policy-tile">
              <div class="policy-head"><span class="policy-title"><i class="t-dot" style="background:var(--cyan)"></i>${t("域名嗅探", "Sniffer")}</span></div>
              <div class="seg accent-blue" id="snifferSeg">
                <button type="button" data-setting="meta_sniffer" data-val="1">${t("开启", "On")}</button>
                <button type="button" data-setting="meta_sniffer" data-val="0">${t("关闭", "Off")}</button>
              </div>
            </div>
            <div class="policy-tile">
              <div class="policy-head"><span class="policy-title"><i class="t-dot" style="background:var(--amber)"></i>${t("DNS 代理", "DNS Proxy")}</span></div>
              <div class="seg accent-amber" id="respectSeg">
                <button type="button" data-setting="respect_rules" data-val="1">${t("开启", "On")}</button>
                <button type="button" data-setting="respect_rules" data-val="0">${t("关闭", "Off")}</button>
              </div>
            </div>
            <div class="policy-tile">
              <div class="policy-head"><span class="policy-title"><i class="t-dot" style="background:var(--rose)"></i>${t("流媒体解锁", "Stream Unlock")}</span></div>
              <div class="seg accent-teal" id="streamSeg">
                <button type="button" data-setting="stream_unlock" data-val="1">${t("开启", "On")}</button>
                <button type="button" data-setting="stream_unlock" data-val="0">${t("关闭", "Off")}</button>
              </div>
            </div>
          </div>
          <div class="maint-dock">
            <button type="button" class="maint-btn" data-act="close-conns"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--rose)" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg><span>${t("断开连接", "Close Conns")}</span></button>
            <button type="button" class="maint-btn" data-act="reload-fw"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--amber)" stroke-width="2" stroke-linecap="round"><path d="M12 3 4 7v5c0 5 3.5 8 8 9 4.5-1 8-4 8-9V7l-8-4Z"/></svg><span>${t("重载防火墙", "Reload FW")}</span></button>
            <button type="button" class="maint-btn" data-act="flush-dns"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--teal)" stroke-width="2" stroke-linecap="round"><path d="M3 6h18M8 6V4h8v2m-9 0 1 14h8l1-14"/></svg><span>${t("清 DNS 缓存", "Flush DNS")}</span></button>
            <button type="button" class="maint-btn" data-act="one-key-update"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--blue)" stroke-width="2" stroke-linecap="round"><path d="M12 4v11m0 0-4-4m4 4 4-4M4 19h16"/></svg><span>${t("一键更新", "Update")}</span></button>
          </div>
        </section>

        <!-- LAYER 3 LEFT: Config & Subscription -->
        <section class="card" style="--span:7">
          <div class="head">
            <div class="group" style="gap:8px;">
              <h2>${t("配置文件与订阅", "Config & Subscription")}</h2>
            </div>
            <div class="icon-dock">
              <button type="button" class="ico-btn" data-act="cfg-prev" title="${t("上一个配置", "Previous")}"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m15 18-6-6 6-6"/></svg></button>
              <button type="button" class="ico-btn" data-act="cfg-next" title="${t("下一个配置", "Next")}"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m9 18 6-6-6-6"/></svg></button>
              <button type="button" class="ico-btn" data-act="sub-refresh" title="${t("刷新订阅信息", "Refresh")}"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 11a8 8 0 1 0 2 5.3M20 4v7h-7"/></svg></button>
              <button type="button" class="ico-btn" data-act="sub-url" title="${t("指定订阅链接", "Specify URL")}"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 14a4 4 0 0 0 6 0l2-2a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-2 2a4 4 0 0 0 6 6l1-1"/></svg></button>
              <button type="button" class="ico-btn" data-act="cfg-summary" title="${t("配置概览", "Summary")}"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg></button>
            </div>
          </div>
          <div class="sub-hero">
            <div style="flex:1;min-width:200px;">
              <div class="row" style="gap:8px;flex-wrap:wrap;">
                <b id="cfgTitle" style="font-size:15px;">—</b>
                <span class="chip" id="cfgMtime" style="font-size:10.5px;padding:2px 7px;">—</span>
              </div>
              <div id="subProgressWrap" hidden>
                <div class="sub-bar"><i id="subFill" style="width:0%"></i></div>
                <small id="subText"></small>
              </div>
            </div>
          </div>
          <div class="row" style="flex-wrap:wrap;gap:8px;">
            <select class="cfg-select" id="cfgSelect" aria-label="${t("选择配置文件", "Config file")}"></select>
            <div class="group" style="gap:6px;flex-wrap:wrap;">
              <button type="button" class="pill-btn" data-act="cfg-switch">${t("切换", "Switch")}</button>
              <button type="button" class="pill-btn" data-act="cfg-update">${t("更新", "Update")}</button>
              <button type="button" class="pill-btn" style="color:var(--purple);" data-act="cfg-edit">${t("编辑", "Edit")}</button>
              <button type="button" class="pill-btn" data-act="cfg-sub">${t("订阅", "Subscribe")}</button>
              <button type="button" class="pill-btn" data-act="cfg-upload">${t("添加 / 恢复", "Add / Restore")}</button>
            </div>
          </div>
        </section>

        <!-- LAYER 3 RIGHT: Endpoints -->
        <section class="card" style="--span:5">
          <div class="head">
            <h2>${t("连接端点与代理分享", "Endpoints & Sharing")}</h2>
            <small>${t("局域网接入信息", "LAN access")}</small>
          </div>
          <div class="endpoint-stack">
            <div class="ep-box">
              <div style="min-width:0;"><small>${t("外部控制 API (Controller)", "Control Panel API")}</small><b id="apiAddr">—</b></div>
              <div class="icon-dock">
                <button type="button" class="ico-btn" data-act="copy-api" title="${t("复制地址", "Copy Address")}"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button>
                <button type="button" class="ico-btn" data-act="copy-secret" title="${t("复制密钥", "Copy Secret")}"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg></button>
              </div>
            </div>
            <div class="ep-box">
              <div style="min-width:0;"><small>${t("混合代理 (HTTP / SOCKS5)", "Mix Proxy")}</small><b id="mixAddr">—</b></div>
              <div class="icon-dock">
                <button type="button" class="ico-btn" data-act="copy-mix" title="${t("复制地址", "Copy Address")}"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button>
                <button type="button" class="ico-btn" data-act="copy-pac" title="${t("获取 PAC", "Get PAC")}"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a13 13 0 0 1 0 18M12 3a13 13 0 0 0 0 18"/></svg></button>
                <button type="button" class="ico-btn" data-act="copy-auth" title="${t("复制认证信息", "Copy Auth")}"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg></button>
              </div>
            </div>
          </div>
        </section>

        <!-- LAYER 4: MyIP & Access Check -->
        <section class="card" style="--span:12">
          <div class="head">
            <div class="group" style="gap:8px;flex-wrap:wrap;">
              <h2>${t("IP 地址与访问检查", "IP Address & Access Check")}</h2>
              <span class="chip blue" id="probeModeTag"></span>
              <span class="chip purple" id="unlockStateTag"></span>
            </div>
            <div class="icon-dock">
              <button type="button" class="ico-btn" id="eyeBtn" data-act="toggle-eye" title="${t("隐藏 / 显示 IP", "Privacy Mask")}"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg></button>
              <button type="button" class="ico-btn" data-act="toggle-probe-mode" title="${t("切换路由器 / 浏览器模式", "Switch Probe Mode")}"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 13V6M17 13V6M8 16.5h4"/></svg></button>
              <button type="button" class="ico-btn" id="unlockToggleBtn" data-act="toggle-unlock" title="${t("流媒体解锁检测开关", "Unlock Check")}"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-1.9"/></svg></button>
              <button type="button" class="pill-btn" data-act="reprobe" style="padding:6px 12px;font-size:12px;">
                <svg id="reprobeIco" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M20 11a8 8 0 1 0 2 5.3M20 4v7h-7"/></svg>
                <span>${t("刷新", "Refresh")}</span>
              </button>
            </div>
          </div>
          <div class="myip-layout">
            <div class="ip-list" id="ipList"></div>
            <div>
              <div class="site-grid" id="siteGrid"></div>
              <div style="margin-top:8px;text-align:right;font-size:11.5px;color:var(--muted);">Powered by ip.skk.moe</div>
            </div>
          </div>
        </section>
      </div>

      <div class="foot-bar">
        <div class="group" style="gap:8px;flex-wrap:wrap;">
          <span>Powered by <b>Mihomo</b></span>
          <span class="sub">·</span>
          <button type="button" class="sub" data-bridge="wikipage">Wiki</button>
          <button type="button" class="sub" data-bridge="gitbookpage">${t("教程", "Docs")}</button>
          <button type="button" class="sub" data-bridge="homepage">GitHub</button>
          <button type="button" class="sub" data-bridge="telegrampage">Telegram</button>
          <button type="button" class="sub" data-bridge="sponsorpage">${t("赞赏", "Sponsor")}</button>
          <button type="button" class="sub" data-act="ai-help">${t("AI 帮助", "AI Help")}</button>
        </div>
        <div class="dev-strip" aria-label="${t("贡献者", "Contributors")}">${devAvatars}</div>
      </div>
      <div class="toast" id="toast"></div>
    `;
    root.querySelectorAll(".dev-av img").forEach((img) => {
      img.addEventListener("error", () => img.classList.add("broken"), { once: true });
    });
  }

  const PANEL_HANDLERS = {
    _webm: { fn: "meta_dashboard", slug: "metacubexd", hash: true },
    _webz: { fn: "net_zashboard", slug: "zashboard", hash: true },
    _web: { fn: "ycad_dashboard", slug: "yacd", hash: false },
    _webo: { fn: "net_dashboard", slug: "dashboard", hash: false },
    _web_external: { fn: "external_dashboard", external: true },
  };

  const LINK_FALLBACKS = {
    wikipage: "https://github.com/vernesong/OpenClash/blob/dev/.github/skills/openclash-user-guide/SKILL.md",
    gitbookpage: "https://wiki.metacubex.one",
    homepage: "https://github.com/vernesong/OpenClash",
    telegrampage: "https://t.me/openclash_group",
    sponsorpage: "https://ko-fi.com/vernesong",
  };

  // Unified Shadow Event Handler
  root.addEventListener("click", async (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;

    if (btn.dataset.dev != null) {
      const dev = OC_DEVELOPERS[Number(btn.dataset.dev)];
      if (!dev) return;
      if (dev.fn && typeof window[dev.fn] === "function") {
        try { window[dev.fn](); return; } catch {}
      }
      window.open(dev.url, "_blank", "noopener,noreferrer");
      return;
    }

    if (btn.dataset.panel) {
      if (btn.disabled || btn.classList.contains("disabled")) return;
      const pid = btn.dataset.panel;
      const meta = PANEL_HANDLERS[pid] || {};
      const nat = document.getElementById(pid);
      const inner = nat?.querySelector("input[type=button], button");
      if ((inner && inner.disabled) || nat?.disabled) {
        toast(t("内核未运行或该面板未安装", "Core stopped or panel unavailable"));
        return;
      }
      if (inner) {
        inner.click();
        return;
      }
      if (meta.fn && typeof window[meta.fn] === "function") {
        try {
          window[meta.fn]({ disabled: false, value: "" });
          return;
        } catch {}
      }
      const s = state.status || {};
      if (meta.external) {
        const ext =
          (typeof window.ocBuildExternalDashboardURL === "function" && window.ocBuildExternalDashboardURL(s)) ||
          (typeof window.ocGetCustomDashboardURL === "function" && window.ocGetCustomDashboardURL(s)) ||
          s.custom_dashboard_url;
        if (ext) window.open(ext, "_blank", "noopener,noreferrer");
        return;
      }
      if (typeof window.ocBuildDashboardURL === "function" && meta.slug) {
        const built = window.ocBuildDashboardURL(s, meta.slug, !!meta.hash);
        if (built) {
          window.open(built, "_blank", "noopener,noreferrer");
          return;
        }
      }
      const proto = s.db_forward_ssl === "1" ? "https" : "http";
      const rawHost = s.db_foward_domain || s.daip || location.hostname;
      const hostIp = rawHost.includes(":") && !rawHost.startsWith("[") ? `[${rawHost}]` : rawHost;
      const port = s.db_foward_port || s.cn_port || 9090;
      const slug = meta.slug || "metacubexd";
      window.open(`${proto}://${hostIp}:${port}/ui/${slug}/`, "_blank", "noopener,noreferrer");
      return;
    }

    if (btn.dataset.bridge) {
      if (!bridgeNative(btn.dataset.bridge) && LINK_FALLBACKS[btn.dataset.bridge]) {
        window.open(LINK_FALLBACKS[btn.dataset.bridge], "_blank", "noopener,noreferrer");
      }
      return;
    }

    if (btn.dataset.sv) {
      state.statsView = btn.dataset.sv;
      root.querySelectorAll("#statsSwitch button").forEach((b) => b.classList.toggle("active", b === btn));
      if (state.statsView === "ac") fetchAccessControl();
      renderStats();
      return;
    }

    if (btn.dataset.m) {
      state.chartMetric = btn.dataset.m;
      renderStats();
      return;
    }

    if (btn.dataset.dns) {
      const curRedir = String(state.status?.run_mode || "").startsWith("redir-host");
      if ((btn.dataset.dns === "redir-host") === curRedir || state.busy) return;
      state.busy = true;
      state.startlog = t("正在切换 DNS 运行模式…", "Switching DNS mode…");
      renderHero();
      try {
        const prevLog = await apiText("startlog").catch(() => "");
        await apiAction("switch_mode");
        followStartlog(state.startlog, { prevLog });
      } catch {
        stopStartlog();
        toast(t("切换失败", "Failed to switch"));
      }
      return;
    }

    if (btn.dataset.run != null) {
      if (btn.classList.contains("active") || state.busy) return;
      state.busy = true;
      state.startlog = t("正在切换运行模式…", "Switching run mode…");
      renderHero();
      try {
        const prevLog = await apiText("startlog").catch(() => "");
        await apiAction("switch_run_mode", { run_mode: btn.dataset.run });
        followStartlog(state.startlog, { prevLog });
      } catch {
        stopStartlog();
        toast(t("切换失败", "Failed to switch"));
      }
      return;
    }

    if (btn.dataset.rule) {
      if (btn.classList.contains("active")) return;
      try {
        await apiAction("switch_rule_mode", { rule_mode: btn.dataset.rule });
        if (state.status) state.status.rule_mode = btn.dataset.rule;
        renderPolicies();
        renderHero();
        toast(t("代理模式已切换", "Proxy mode updated"));
      } catch {
        toast(t("切换失败", "Failed to switch"));
      }
      return;
    }

    if (btn.dataset.setting) {
      if (btn.classList.contains("active")) return;
      try {
        await apiAction("switch_oc_setting", { setting: btn.dataset.setting, value: btn.dataset.val });
        if (state.status) state.status[btn.dataset.setting] = btn.dataset.val;
        renderPolicies();
        toast(t("策略已生效", "Setting applied"));
      } catch {
        toast(t("设置更新失败", "Update failed"));
      }
      return;
    }

    if (btn.dataset.acAll) {
      if (btn.classList.contains("active")) return;
      try {
        await apiAction("clients_set", { scope: "all", action: btn.dataset.acAll });
        toast(t("已更新全部设备默认策略", "Updated default policy"));
        fetchAccessControl();
      } catch {
        toast(t("策略更新失败", "Failed to update policy"));
      }
      return;
    }

    if (btn.dataset.acNext) {
      try {
        await apiAction("clients_set", {
          scope: "item",
          action: btn.dataset.acNext,
          ip: btn.dataset.acItem,
          mac: btn.dataset.acMac,
        });
        toast(t("已更新设备分流策略", "Device route updated"));
        fetchAccessControl();
      } catch {
        toast(t("策略更新失败", "Failed to update device policy"));
      }
      return;
    }

    const act = btn.dataset.act;
    if (!act) return;
    const s = state.status || {};
    const hostIp = s.daip || location.hostname;

    switch (act) {
      case "native":
        return setMode(true);
      case "close-notice":
        state.noticeClosed = true;
        return renderNotice();
      case "toggle-power": {
        if (!state.status || state.busy) return;
        const isRunning = Boolean(s.running ?? s.clash);
        const nextAct = isRunning ? "stop" : "start";
        state.busy = true;
        state.startlog = nextAct === "start" ? t("正在启动 OpenClash…", "Starting OpenClash…") : t("正在停止 OpenClash…", "Stopping OpenClash…");
        renderHero();
        try {
          const prevLog = await apiText("startlog").catch(() => "");
          await apiAction("action", { action: nextAct });
          followStartlog(state.startlog, { stopping: nextAct === "stop", prevLog });
        } catch {
          stopStartlog();
          toast(t("操作失败", "Action failed"));
        }
        return;
      }
      case "restart":
        if (state.busy) return;
        state.busy = true;
        state.startlog = t("正在重启 Mihomo 内核…", "Restarting Mihomo…");
        renderHero();
        try {
          const prevLog = await apiText("startlog").catch(() => "");
          await apiAction("action", { action: "restart" });
          followStartlog(state.startlog, { prevLog });
        } catch {
          stopStartlog();
          toast(t("重启失败", "Restart failed"));
        }
        return;
      case "overwrite":
        return bridgeNative("editOverwrite", "edit_overwrite", t("可在「系统 → Solstice 设置」关闭首页驾驶舱以使用原生覆写模块", "Disable OpenClash Cockpit in Solstice Settings to open native overwrite"));
      case "open-update":
        if (typeof window.ocShowUpdatePopup === "function") return window.ocShowUpdatePopup();
        return bridgeNative(null, "plugin-version-display", t("请点击一键更新打开更新中心", "Use Update button"));
      case "open-core-update":
        if (typeof window.ocShowUpdatePopup === "function") return window.ocShowUpdatePopup();
        return bridgeNative(null, "core-version-display", t("请点击一键更新打开更新中心", "Use Update button"));
      case "close-conns":
        try {
          await apiAction("close_all_connection");
          toast(t("已断开所有连接", "All connections closed"));
        } catch {
          toast(t("断开连接失败", "Failed to close connections"));
        }
        return;
      case "reload-fw":
        if (state.busy) return;
        state.busy = true;
        state.startlog = t("正在重载防火墙规则…", "Reloading firewall…");
        renderHero();
        try {
          const prevLog = await apiText("startlog").catch(() => "");
          await apiAction("reload_firewall");
          followStartlog(state.startlog, { prevLog });
        } catch {
          stopStartlog();
          toast(t("重载防火墙失败", "Failed to reload firewall"));
        }
        return;
      case "flush-dns":
        try {
          await apiAction("flush_dns_cache");
          toast(t("已清空 DNS 与 Fake-IP 缓存", "DNS cache flushed"));
        } catch {
          toast(t("清空缓存失败", "Failed to flush DNS cache"));
        }
        return;
      case "one-key-update":
        if (typeof window.ocShowUpdatePopup === "function") return window.ocShowUpdatePopup();
        return bridgeNative(null, "_one_key_update_btn", t("可在「系统 → Solstice 设置」关闭首页驾驶舱以执行原生更新", "Disable OpenClash Cockpit in Solstice Settings to run native update"));
      case "cfg-prev":
      case "cfg-next": {
        if (state.configs.length < 2) return;
        const cur = state.viewConfig || state.currentConfig;
        const curBase = cur.split("/").pop();
        let idx = state.configs.findIndex((c) => c.path === cur || c.name === curBase);
        if (idx < 0) idx = 0;
        const step = act === "cfg-next" ? 1 : -1;
        const next = state.configs[(idx + step + state.configs.length) % state.configs.length];
        if (!next) return;
        state.viewConfig = next.path || next.name;
        renderConfigCard();
        fetchSubInfo(next.name);
        return;
      }
      case "sub-refresh": {
        const base = (state.viewConfig || state.currentConfig).split("/").pop();
        if (base) await fetchSubInfo(base);
        return toast(t("已刷新订阅信息", "Subscription refreshed"));
      }
      case "sub-url":
        return bridgeNative("setSubscriptionUrl", "config-subscription-url");
      case "cfg-summary":
        return bridgeNative("showConfigSummary", "config_summary");
      case "cfg-switch": {
        if (state.busy) return;
        const val = $("#cfgSelect")?.value;
        if (!val) return;
        state.busy = true;
        state.startlog = t("正在切换配置文件…", "Switching config…");
        renderHero();
        try {
          const prevLog = await apiText("startlog").catch(() => "");
          await apiAction("switch_config", { config_file: val });
          state.viewConfig = val;
          followStartlog(state.startlog, { refreshConfigs: true, prevLog });
        } catch {
          stopStartlog();
          toast(t("切换配置失败", "Failed to switch config"));
        }
        return;
      }
      case "cfg-update": {
        if (state.busy) return;
        const val = ($("#cfgSelect")?.value || state.viewConfig || state.currentConfig).split("/").pop();
        if (!val) return;
        state.busy = true;
        state.startlog = t("正在更新订阅配置…", "Updating config…");
        renderHero();
        try {
          const prevLog = await apiText("startlog").catch(() => "");
          await apiAction("update_config", { filename: val });
          followStartlog(state.startlog, { refreshConfigs: true, prevLog });
        } catch {
          stopStartlog();
          toast(t("更新配置失败", "Failed to update config"));
        }
        return;
      }
      case "cfg-edit":
        return bridgeNative("editConfig", "edit_config");
      case "cfg-sub":
        return bridgeNative("editSubscribe", "edit_subscribe");
      case "cfg-upload":
        return bridgeNative("uploadConfig", "upload_config");
      case "copy-api":
        return copyText(`${hostIp}:${s.cn_port || 9090}`, "API");
      case "copy-secret":
        return copyText(s.dase || "", t("密钥", "Secret"));
      case "copy-mix":
        return copyText(`${hostIp}:${s.mixed_port || 7893}`, t("混合代理", "Mix Proxy"));
      case "copy-pac":
        return bridgeNative("generatePacConfig", "copy_pac_config");
      case "copy-auth":
        return copyText([s.auth_user, s.auth_pass].filter(Boolean).join(":"), t("认证信息", "Auth"));
      case "toggle-eye":
        state.ipMasked = !state.ipMasked;
        return renderMyIP();
      case "toggle-probe-mode":
        state.routerMode = !state.routerMode;
        renderMyIP();
        return probeNetwork(true);
      case "toggle-unlock":
        state.unlockOn = !state.unlockOn;
        unlockGen++;
        if (!state.unlockOn) {
          state.sites.forEach((s) => { s.region = ""; });
          state.unlocks = [];
        }
        renderMyIP();
        if (state.unlockOn) probeUnlock();
        return;
      case "reprobe":
        return probeNetwork(true);
      case "ac-refresh":
        return fetchAccessControl();
      case "ac-fix":
        try {
          await apiAction("clients_dns_switch");
          toast(t("已切换 DNS 劫持方式", "DNS hijack switched"));
          fetchAccessControl();
        } catch {
          toast(t("切换失败", "Failed to switch"));
        }
        return;
      case "ai-help":
        return window.UsageHelpManager?.show?.();
    }
  });

  root.addEventListener("input", (e) => {
    if (e.target.id === "acSearch") {
      state.ac.query = e.target.value;
      renderStats();
    }
  });

  root.addEventListener("change", (e) => {
    if (e.target.id === "cfgSelect") {
      state.viewConfig = e.target.value;
      renderConfigCard();
      const base = String(e.target.value || "").split("/").pop();
      if (base) fetchSubInfo(base);
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && !nativeMode) {
      fetchStatus();
      fetchToolbar();
    }
  });

  // Boot
  renderShell();
  const markCssReady = () => {
    if (host.dataset.cssReady === "1") return;
    host.dataset.cssReady = "1";
    host.style.visibility = "";
    document.dispatchEvent(new CustomEvent("solstice-shadow-ready"));
  };
  const cssLink = root.querySelector('link[rel="stylesheet"]');
  if (cssLink) {
    cssLink.addEventListener("load", markCssReady, { once: true });
    cssLink.addEventListener("error", markCssReady, { once: true });
  }
  setTimeout(markCssReady, 350);
  mountAfterTabmenu(host);
  setMode(nativeMode);
  renderHero();
  renderStats();
  renderMyIP();

  if (!nativeMode) {
    fetchStatus();
    fetchVersionsAndNotice();
    fetchConfigs();
    fetchToolbar();
    setTimeout(fetchToolbar, 1100);
    setTimeout(probeNetwork, 400);
  }

  const toolbarTimer = setInterval(fetchToolbar, 3000);
  const statusTimer = setInterval(() => {
    if (!nativeMode && !document.hidden) fetchStatus();
  }, 12000);

  document.addEventListener("solstice-native", () => {
    clearInterval(toolbarTimer);
    clearInterval(statusTimer);
    stopStartlog();
    setMode(true);
    host.remove();
  }, { once: true });
})();
