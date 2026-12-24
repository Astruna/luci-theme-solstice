(() => {
  "use strict";
  const L = window.L,
    main = document.getElementById("maincontent");
  const page = document.documentElement;
  const ICON_VER = "13";
  // Solstice dual-theme icon pack: intercepts LuCI L.resource() + DOM <img> icons
  // (icons/*.svg & cbi/*.svg|gif) and live-swaps between Day (icons/cbi) & Night (icons-dark/cbi-dark).
  (function installIconPack() {
    if (!L?.env?.media || !L?.env?.resource) return;
    const media = L.env.media.replace(/\/+$/, "");
    const resource = L.env.resource.replace(/\/+$/, "");
    const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const iconRe = new RegExp(
      "(?:^|(?:" +
        escRe(resource) +
        "|/luci-static/resources|" +
        escRe(media) +
        "))/((?:icons|cbi))(?:-dark)?/([^/?#]+)\\.(svg|png|gif)(?:\\?[^#]*)?$",
    );
    const SOL_ICONS = new Set([
      "alias", "alias_disabled", "bridge", "bridge_disabled",
      "docker", "docker_disabled",
      "ethernet", "ethernet_disabled", "loading",
      "port_down", "port_pse_down", "port_pse_up", "port_up",
      "signal-000-000", "signal-000-025", "signal-025-050",
      "signal-050-075", "signal-075-100", "signal-none",
      "switch", "switch_disabled", "tunnel", "tunnel_disabled",
      "pppoe", "pppoe_disabled",
      "vlan", "vlan_disabled", "vrf", "vrf_disabled",
      "wifi", "wifi_disabled", "wireguard", "wireguard_disabled",
    ]);
    const SOL_CBI = new Set([
      "add", "apply", "arrow", "down", "download", "edit", "fieldadd",
      "file", "find", "folder", "help", "key", "link", "reload",
      "remove", "reset", "save", "up", "user",
    ]);
    const ICON_ALIAS = {
      "signal-0": "signal-000-000",
      "signal-0-25": "signal-000-025",
      "signal-25-50": "signal-025-050",
      "signal-50-75": "signal-050-075",
      "signal-75-100": "signal-075-100",
    };
    const isDark = () => page.dataset.darkmode === "true";
    const mapIconUrl = (raw, forResourceApi) => {
      if (typeof raw !== "string") return null;
      const m = iconRe.exec(raw);
      if (!m) return null;
      const [, dir, rawName] = m;
      const name = (dir === "icons" && ICON_ALIAS[rawName]) || rawName;
      // Never rewrite icons/loading.* inside L.resource(): LuCI ui.pingDevice() / awaitReconnect()
      // appends ?Math.random() and polls it after sysupgrade/factory-reset when Solstice is absent.
      if (forResourceApi && dir === "icons" && name === "loading") return null;
      const known = dir === "icons" ? SOL_ICONS : SOL_CBI;
      if (!known.has(name)) return null;
      const folder = isDark() ? dir + "-dark" : dir;
      return media + "/" + folder + "/" + name + ".svg?v=" + ICON_VER;
    };
    if (typeof L.resource === "function" && !L.resource._solIcons) {
      const orig = L.resource.bind(L);
      const wrapped = function (...args) {
        const res = orig(...args);
        return mapIconUrl(res, true) || res;
      };
      wrapped._solIcons = true;
      L.resource = wrapped;
    }
    const semanticContextText = (img) => {
      // Priority 1: image's own title/alt + tightest single-device container so sibling icons
      // inside a bridge/zone row never cross-contaminate each other.
      const own = [img.getAttribute("title"), img.getAttribute("alt")]
        .filter(Boolean)
        .join(" ");
      const li = img.closest?.("li[data-value]");
      if (li) {
        return [own, li.getAttribute("data-value"), li.textContent]
          .filter(Boolean)
          .join(" ");
      }
      const tipWrap = img.closest?.(".cbi-tooltip-container");
      if (tipWrap) {
        return [own, tipWrap.textContent].filter(Boolean).join(" ");
      }
      const badge = img.closest?.(".ifacebadge");
      if (badge) {
        if (badge.querySelectorAll("img").length <= 1) {
          return [own, badge.textContent].filter(Boolean).join(" ");
        }
        return own;
      }
      const par = img.parentElement;
      if (par && par.querySelectorAll("img").length <= 1) {
        const localTxt = [own, par.textContent].filter(Boolean).join(" ").trim();
        if (localTxt) return localTxt;
      }
      if (own) return own;
      // Priority 2: broader row / ifacebox fallback (e.g., absent/down protocol row)
      const row =
        img.closest?.(".ifacebox") ||
        img.closest?.(".cbi-section-table-row, .tr");
      return row ? row.textContent || "" : "";
    };
    const classifyDeviceIcon = (base, ctx) => {
      if (!ctx) return null;
      // Order matters: WireGuard -> Docker/Container -> PPPoE -> Virtual Tunnel (when mislabeled as ethernet)
      if (/\bwireguard\b|(?:^|[\s"'(/.,:@])wg(?:[0-9_-][a-z0-9_-]*|\b)/i.test(ctx)) {
        return "wireguard";
      }
      if (
        /\bdocker[0-9a-z_-]*\b|\bpodman[0-9]*\b|\bcni0\b|(?:^|[\s"'(/.,:@])br-[0-9a-f]{12}\b|(?:^|[\s"'(/.,:@])veth[0-9a-f]{4,}\b/i.test(
          ctx,
        )
      ) {
        return "docker";
      }
      if (
        /\bpppoe\b|(?:^|[\s"'(/.,:@])pppoe-[a-z0-9_-]+|(?:^|[\s"'(/.,:@])ppp\d+\b/i.test(
          ctx,
        )
      ) {
        return "pppoe";
      }
      if (
        base === "ethernet" &&
        /(?:^|[\s"'(/.,:@])(?:utun\d*|tun\d+|tap\d+|tailscale\d*|zt[a-z0-9]{6,}|ovpn[a-z0-9_-]*|openvpn[a-z0-9_-]*|mihomo\d*|clash\d*|sing-box|xfrm\d+|gre\d*|sit\d+|ip6tnl\d*|6in4-[a-z0-9_-]+|464-[a-z0-9_-]+)(?:$|[\s"')/.,:])/i.test(
          ctx,
        )
      ) {
        return "tunnel";
      }
      return null;
    };
    const rewriteImg = (img) => {
      if (!(img instanceof HTMLImageElement)) return;
      const raw = img.getAttribute("src");
      if (!raw) return;
      if (img.dataset.solFallback) {
        if (raw === img.dataset.solOrigSrc) return;
        delete img.dataset.solFallback;
      }
      let mapped = mapIconUrl(raw);
      if (mapped) {
        const gm = /\/(ethernet|bridge|tunnel|alias|vlan|vrf)(_disabled)?\.svg(\?.*)?$/.exec(
          mapped,
        );
        if (gm) {
          const [, base, dis = "", qs = ""] = gm;
          const ctx = semanticContextText(img);
          const target = classifyDeviceIcon(base, ctx);
          if (target && target !== base) {
            mapped = mapped.replace(
              /\/(ethernet|bridge|tunnel|alias|vlan|vrf)(_disabled)?\.svg(\?.*)?$/,
              "/" + target + dis + ".svg" + qs,
            );
          }
        }
      }
      if (mapped && raw !== mapped) {
        if (!raw.startsWith(media + "/")) img.dataset.solOrigSrc = raw;
        img.setAttribute("src", mapped);
      }
    };
    const sweepIcons = (node) => {
      if (!node || node.nodeType !== 1) return;
      if (node.tagName === "IMG") rewriteImg(node);
      else if (node.querySelectorAll) {
        for (const img of node.querySelectorAll(
          'img[src*="/icons"],img[src*="/cbi"]',
        ))
          rewriteImg(img);
      }
    };
    document.addEventListener(
      "error",
      (ev) => {
        const img = ev.target;
        if (!(img instanceof HTMLImageElement) || img.dataset.solFallback)
          return;
        const src = img.getAttribute("src") || "";
        if (
          !src.startsWith(media + "/icons") &&
          !src.startsWith(media + "/cbi")
        )
          return;
        img.dataset.solFallback = "1";
        img.setAttribute(
          "src",
          img.dataset.solOrigSrc ||
            src
              .replace(media + "/", resource + "/")
              .replace(/\/(icons|cbi)-dark\//, "/$1/")
              .replace(/\?v=\d+$/, ""),
        );
      },
      true,
    );
    document.addEventListener("solstice-appearance", () =>
      sweepIcons(document.body || document.documentElement),
    );
    sweepIcons(document.body || document.documentElement);
    new MutationObserver((records) => {
      const boxes = new Set();
      for (const r of records) {
        if (r.type === "attributes") rewriteImg(r.target);
        else {
          for (const n of r.addedNodes) {
            sweepIcons(n);
            const box = n.parentElement?.closest?.(
              ".cbi-tooltip-container, .ifacebadge, li[data-value], .ifacebox, .cbi-section-table-row, .tr",
            );
            if (box) boxes.add(box);
          }
        }
      }
      for (const box of boxes) sweepIcons(box);
    }).observe(document.body || document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["src", "title", "alt"],
    });
  })();
  if (page.dataset.solShell === "native" || !window.solsticeCycle) return;
  if (!L || !main || L.env.dispatchpath?.[0] !== "admin") {
    delete page.dataset.solBoot;
    return;
  }
  // A native LuCI view loads independently from the menu and theme.
  // Keep the previous compositor frame until its loading node, sidebar menu, AND Shadow-DOM CSS are ready.
  let waiting, waitTimer, menuGraceTimer, menuGraceDone = false;
  function shadowHostPending() {
    const dp = (L.env.dispatchpath || []).join("/");
    if (
      (dp === "admin/services/openclash/client" ||
        dp === "admin/services/openclash") &&
      page.dataset.solOcCockpit === "1"
    ) {
      const oc = document.getElementById("sol-oc-host");
      return !oc || oc.dataset.cssReady !== "1";
    }
    if (dp === "admin/status/solstice_traffic") {
      const tr = document.getElementById("sol-traffic-host");
      return !tr || tr.dataset.cssReady !== "1";
    }
    return false;
  }
  function isBootViewReady() {
    const view = document.getElementById("view");
    const viewReady =
      !view ||
      (view.childNodes.length && !view.querySelector(":scope > .spinning"));
    if (!viewReady || shadowHostPending()) return false;
    // Wait briefly for menu-solstice.js when sessionStorage cache missed, so <aside> never
    // reveals a 1-item fallback sidebar and explodes into 7 groups 150ms later.
    if (!menuGraceDone && menuSource && !collectMenuItems().length) return false;
    return true;
  }
  function waitForView() {
    const view = document.getElementById("view");
    if (isBootViewReady()) return reveal();
    if (waiting) return;
    if (!menuGraceTimer && menuSource && !collectMenuItems().length) {
      menuGraceTimer = setTimeout(() => {
        menuGraceDone = true;
        if (isBootViewReady()) reveal();
      }, 700);
    }
    waiting = new MutationObserver(() => {
      if (isBootViewReady() || (view && !view.isConnected)) reveal();
    });
    waiting.observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-css-ready"] });
    document.addEventListener("solstice-shadow-ready", onShadowReady);
    waitTimer = setTimeout(() => reveal(true), 2400);
  }
  const onShadowReady = () => {
    if (isBootViewReady()) reveal();
  };
  function progressBar() {
    let el = document.getElementById("sol-progress");
    if (!el && document.body) {
      el = document.createElement("div");
      el.id = "sol-progress";
      el.setAttribute("aria-hidden", "true");
      document.body.prepend(el);
    }
    return el;
  }
  let pendingState = null;
  function navPill() {
    let el = document.getElementById("sol-nav-pill");
    if (!el && document.body) {
      el = document.createElement("div");
      el.id = "sol-nav-pill";
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      el.innerHTML =
        '<i class="sol-np-dot" aria-hidden="true"></i>' +
        '<span class="sol-np-txt"></span>' +
        '<small class="sol-np-sec"></small>' +
        '<button type="button" class="sol-np-cancel" hidden></button>';
      el.querySelector(".sol-np-cancel").addEventListener("click", () => {
        if (pendingState?.cancellable) {
          try {
            window.stop();
          } catch {}
        }
        finishPending(true);
      });
      document.body.append(el);
    }
    return el;
  }
  function finishPending(immediate) {
    if (pendingState) {
      clearTimeout(pendingState.pillTimer);
      clearTimeout(pendingState.warnTimer);
      clearInterval(pendingState.tickTimer);
      clearInterval(pendingState.trickleTimer);
      if (pendingState.el) {
        pendingState.el.classList.remove("is-pending", "is-warn", "sol-btn-busy");
      }
      pendingState = null;
    }
    root
      .querySelectorAll(".is-pending")
      .forEach((n) => n.classList.remove("is-pending", "is-warn"));
    const pill = document.getElementById("sol-nav-pill");
    if (pill) pill.classList.remove("show", "is-warn");
    const bar = document.getElementById("sol-progress");
    if (bar && bar.classList.contains("is-nav")) {
      bar.classList.remove("is-nav", "is-warn");
      bar.style.removeProperty("--sol-p");
      if (!immediate) {
        bar.classList.add("is-done");
        setTimeout(() => bar.classList.remove("is-done"), 420);
      }
    }
  }
  function beginPending(opts = {}) {
    const kind = opts.kind || "nav";
    const cancellable = !!opts.cancellable;
    const rawLbl = String(opts.label || "").replace(/\s+/g, " ").trim().slice(0, 26);
    const isZh = /^zh/i.test(document.documentElement.lang || navigator.language || "");
    finishPending(true);
    const bar = progressBar();
    let prog = 0.28;
    if (bar) {
      bar.classList.remove("is-done", "is-warn");
      bar.style.setProperty("--sol-p", String(prog));
      void bar.offsetWidth;
      bar.classList.add("is-nav");
    }
    if (opts.el) {
      opts.el.classList.add(kind === "form" ? "sol-btn-busy" : "is-pending");
    }
    const startAt = performance.now();
    const pillDelay = kind === "action" ? 1800 : 1200;
    const warnDelay = kind === "action" ? 10000 : 8000;
    const verb =
      kind === "form"
        ? isZh ? "正在提交" : "Submitting"
        : kind === "action"
          ? isZh ? "正在执行" : "Running"
          : isZh ? "正在加载" : "Loading";
    const st = {
      kind,
      el: opts.el || null,
      cancellable,
      trickleTimer: setInterval(() => {
        if (!bar) return;
        prog = Math.min(0.92, prog + (0.94 - prog) * 0.14);
        bar.style.setProperty("--sol-p", prog.toFixed(3));
      }, 650),
      pillTimer: setTimeout(() => {
        if (pendingState !== st) return;
        if (document.body?.classList.contains("modal-overlay-active")) return;
        const pill = navPill();
        if (!pill) return;
        const txt = pill.querySelector(".sol-np-txt");
        const sec = pill.querySelector(".sol-np-sec");
        const can = pill.querySelector(".sol-np-cancel");
        if (txt) {
          txt.textContent = rawLbl ? verb + " " + rawLbl + "…" : verb + "…";
        }
        if (can) {
          can.hidden = true;
          can.textContent = isZh ? "取消" : "Cancel";
        }
        if (sec) sec.textContent = ((performance.now() - startAt) / 1000).toFixed(1) + "s";
        pill.classList.remove("is-warn");
        pill.classList.add("show");
        st.tickTimer = setInterval(() => {
          if (pendingState !== st) return;
          if (st.el && !st.el.isConnected) {
            finishPending(false);
            return;
          }
          if (document.body?.classList.contains("modal-overlay-active")) {
            pill.classList.remove("show");
            return;
          }
          if (sec) sec.textContent = ((performance.now() - startAt) / 1000).toFixed(1) + "s";
        }, 250);
      }, pillDelay),
      warnTimer: setTimeout(() => {
        if (pendingState !== st) return;
        if (st.el && !st.el.isConnected) {
          finishPending(false);
          return;
        }
        if (document.body?.classList.contains("modal-overlay-active")) {
          if (st.kind === "action") finishPending(true);
          return;
        }
        if (bar) bar.classList.add("is-warn");
        if (st.el) st.el.classList.add("is-warn");
        const pill = navPill();
        if (!pill) return;
        const txt = pill.querySelector(".sol-np-txt");
        const can = pill.querySelector(".sol-np-cancel");
        if (txt) {
          txt.textContent = cancellable
            ? (rawLbl ? rawLbl + (isZh ? " 响应较慢" : " is taking a while") : isZh ? "页面响应较慢" : "Response is slow")
            : (rawLbl ? rawLbl + (isZh ? " 仍在后台处理…" : " still running…") : isZh ? "路由器仍在处理…" : "Still processing…");
        }
        if (can) {
          can.hidden = false;
          can.textContent = cancellable ? (isZh ? "取消" : "Cancel") : (isZh ? "收起" : "Hide");
        }
        pill.classList.add("show", "is-warn");
      }, warnDelay),
      tickTimer: 0,
    };
    pendingState = st;
  }
  function startProgress(linkEl) {
    try {
      const tree = $("aside .tree");
      if (tree) sessionStorage.setItem("solstice:nav_scroll", String(Math.round(tree.scrollTop)));
    } catch {}
    const lbl = linkEl?.querySelector?.("b, span")?.textContent || linkEl?.textContent || "";
    beginPending({ kind: "nav", label: lbl, el: linkEl || null, cancellable: true });
  }
  window.addEventListener("pageshow", () => finishPending(true));
  let revealScheduled = false;
  let revealTimer = 0;
  const reveal = (force) => {
    waiting?.disconnect();
    waiting = null;
    document.removeEventListener("solstice-shadow-ready", onShadowReady);
    clearTimeout(waitTimer);
    waitTimer = null;
    clearTimeout(menuGraceTimer);
    menuGraceTimer = null;
    if (!force && !page.dataset.solBoot && !revealScheduled) return;
    if (revealScheduled && !force) return;
    if (revealTimer) {
      clearTimeout(revealTimer);
      revealTimer = 0;
    }

    const commitReveal = () => {
      revealScheduled = false;
      if (revealTimer) {
        clearTimeout(revealTimer);
        revealTimer = 0;
      }
      if (page.dataset.solShell === "native" && !force) return;
      const wasPrePaint = page.dataset.solBoot === "paint";
      const wasBoot = !!page.dataset.solBoot;
      delete page.dataset.solBoot;
      document.getElementById("sol-wait")?.remove();
      try {
        window.__solVT?.skipTransition?.();
        window.__solVT = null;
      } catch {}
      finishPending(false);
      const bar = document.getElementById("sol-progress");
      if (bar && wasBoot && !bar.classList.contains("is-done")) {
        bar.classList.add("is-done");
        setTimeout(() => bar.classList.remove("is-done"), 420);
      }
      syncSubpageTitle();
      if (host.classList.contains("is-booting")) {
        if (wasPrePaint) {
          host.classList.remove("is-booting");
        } else {
          const clearBooting = () => host.classList.remove("is-booting");
          setTimeout(clearBooting, 50);
          requestAnimationFrame(() => requestAnimationFrame(clearBooting));
        }
      }
    };

    if (host.isConnected && !host.hidden) {
      // Settle duplicate title suppression, custom selects, and sidebar scroll BEFORE lifting curtain
      syncSubpageTitle();
      if (page.dataset.solCustomSelect !== "0") {
        try {
          window.solEnhanceSelects?.(main);
        } catch {}
      }
      void host.offsetHeight;
      const link = $('aside [aria-current="page"]');
      const tree = $("aside .tree");
      if (tree) {
        try {
          const savedScroll = Number(sessionStorage.getItem("solstice:nav_scroll") || 0);
          if (savedScroll > 0) tree.scrollTop = savedScroll;
        } catch {}
      }
      if (!home && link && tree && link.offsetTop + link.offsetHeight > tree.scrollTop + tree.clientHeight) {
        tree.scrollTop = Math.max(0, link.offsetTop - 90);
      }
    }

    // Two-stage GPU pre-paint reveal: make #solstice-host visibility:visible behind
    // ::view-transition-old(root) / #sol-wait for 1 compositor frame so Blink uploads
    // right-pane GPU tiles before the curtain lifts (eliminates 1-frame flash on Ardia/zero-copy).
    if (!force && page.dataset.solBoot === "1" && host.isConnected && !host.hidden) {
      revealScheduled = true;
      page.dataset.solBoot = "paint";
      revealTimer = setTimeout(commitReveal, 64);
      requestAnimationFrame(() => {
        if (!revealScheduled) return;
        requestAnimationFrame(() => {
          if (revealScheduled) commitReveal();
        });
      });
      return;
    }

    commitReveal();
  };
  function syncSubpageTitle() {
    if (!native) return;
    const h1 = root.querySelector("h1");
    if (!h1) return;
    const heading =
      main.querySelector(":scope > h2[name=content]") ||
      main.querySelector("#view > h2:first-of-type") ||
      main.querySelector("#view > .cbi-map > h2:first-of-type") ||
      main.querySelector("#view > div > h2:first-of-type") ||
      main.querySelector("#view > p > h2:first-of-type");
    if (!heading) return;
    const text = heading.textContent.trim();
    if (!text) return;
    const cur = h1.textContent.trim();
    const norm = (s) => s.toLowerCase().replace(/\s+/g, "");
    if (norm(text) === norm(cur)) {
      heading.classList.add("sol-dup-title");
    }
  }
  const asset = L.env.media;
  const paths = {
    sun: "M4 15h16M6 18h12M10 21h4M6 12a6 6 0 0 1 12 0ZM12 2v1M4 5l1 1M20 5l-1 1",
    home: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
    wifi: "M2 8q10-9 20 0M5 12q7-6 14 0M8 16q4-4 8 0M12 20h.1",
    net: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M3 12h18M12 3q-8 9 0 18 8-9 0-18",
    screen: "M3 4h18v13H3zM7 21h10M12 17v4",
    phone: "M6 2h12v20H6zM11 19h2",
    menu: "M3 5h18M3 12h18M3 19h18",
    power: "M12 2v9M6 5a9 9 0 1 0 12 0",
    box: "M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10",
    lock: "M4 10h16v11H4zM7 10V7a5 5 0 0 1 10 0v3M12 14v3",
    dns: "M3 4h18v6H3zM3 14h18v6H3zM7 7h1M7 17h1",
    tune: "M3 7h6m4 0h8M9 5h4v4H9zM3 17h10m4 0h4M13 15h4v4h-4z",
    clock: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 6v6l4 2",
    pulse: "M2 12h5l3-8 4 16 3-8h5",
    close: "M6 6l12 12M6 18L18 6",
    more: "M5 12h.2M12 12h.2M19 12h.2",
  };
  const duotone = new Set([
    "home",
    "net",
    "screen",
    "phone",
    "box",
    "lock",
    "dns",
    "clock",
    "rail",
    "layers",
    "docker",
    "store",
    "smarthome",
    "nas",
    "chart",
    "shield",
    "compass",
    "terminal",
    "plane",
  ]);
  const icon = (k, n = 17) =>
    '<svg aria-hidden="true" width="' +
    n +
    '" height="' +
    n +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' +
    (k === "more" ? 3 : 1.8) +
    '" stroke-linecap="round" stroke-linejoin="round">' +
    (duotone.has(k)
      ? '<path d="' + paths[k] + '" fill="currentColor" fill-opacity=".14" stroke="none"/>'
      : "") +
    '<path d="' +
    paths[k] +
    '"/></svg>';
  Object.assign(paths, {
    search: "M20 20l-5-5M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0",
    rail: "M4 4h16v16H4zM9 4v16M16 9l-3 3 3 3",
    logout: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9",
    day: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5",
    night: "M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z",
    layers: "M12 3L3 7.5 12 12l9-4.5L12 3zM3 12l9 4.5 9-4.5M3 16.5L12 21l9-4.5",
    docker: "M3 13h16.2c.9-1 1.8-1.2 2.8-.8-.3 1.4-1 2.4-2.1 2.9-.9 3-3.7 4.9-8.1 4.9-5.3 0-8.4-2.4-8.8-7zM6 9.5h3.2V13H6zM10.2 9.5h3.2V13h-3.2zM14.4 9.5h3.2V13h-3.2zM10.2 5.5h3.2v4h-3.2z",
    store: "M5 8.5h14l-1.1 10.7a2 2 0 0 1-2 1.8H8.1a2 2 0 0 1-2-1.8L5 8.5zM9 8.5V6.2a3 3 0 0 1 6 0v2.3M9.5 12.8a2.5 2.5 0 0 0 5 0",
    smarthome: "M3 10.5L12 3l9 7.5M5.5 9.5V20h13V9.5M12 20v-7.5M12 16l-3-2.2M12 14.5l3-2.2",
    nas: "M4.5 4h15a1.5 1.5 0 0 1 1.5 1.5v13a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5v-13A1.5 1.5 0 0 1 4.5 4zM12 4v16M7.5 8v5M16.5 8v5M7.5 16h.1M16.5 16h.1",
    chart: "M4.5 13h3.2v7H4.5zM10.4 7h3.2v13h-3.2zM16.3 10.5h3.2V20h-3.2z",
    shield: "M12 3l7.5 3.2v5.3c0 4.8-3.2 8.2-7.5 9.5-4.3-1.3-7.5-4.7-7.5-9.5V6.2L12 3zM9.2 12.2l2 2 3.8-4",
    modem: "M12 12v8M9 20h6M12 9a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM8.2 7.2a5.5 5.5 0 0 0 0 7.6M15.8 7.2a5.5 5.5 0 0 1 0 7.6M5.4 4.5a9.5 9.5 0 0 0 0 13M18.6 4.5a9.5 9.5 0 0 1 0 13",
    gauge: "M4.5 17a9 9 0 1 1 15 0M12 14l3.6-4.2M12 14a1.2 1.2 0 1 0 0 .1",
    compass: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.5 8.5l-2 5-5 2 2-5 5-2z",
    download: "M12 4v11M8 11l4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2",
    terminal: "M4 5h16v14H4zM8 10l3 2.5L8 15M13 15h3",
    plane: "M21 3L10 14M21 3l-6.5 18-3.5-7-7-3.5L21 3z",
  });
  const zh = /^zh/i.test(document.documentElement.lang || navigator.language);
  const t = (cn, en) => (zh ? cn : en);
  const esc = (v) =>
    String(v ?? "—").replace(
      /[&<>"']/g,
      (k) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[k],
    );
  const fmt = (x) => (Number.isFinite(x) ? x.toLocaleString() : "—");
  const pct = (n, d) =>
    n != null && d > 0
      ? Math.max(0, Math.min(100, Math.round((n / d) * 100)))
      : null;
  const bytes = (n) =>
    n == null
      ? "—"
      : n >= 2 ** 30
        ? (n / 2 ** 30).toFixed(1) + " GiB"
        : n >= 2 ** 20
          ? (n / 2 ** 20).toFixed(1) + " MiB"
          : (n / 1024).toFixed(1) + " KiB";
  const duration = (n) =>
    !Number.isFinite(n)
      ? "—"
      : Math.floor(n / 86400) +
        t(" 天 ", "d ") +
        Math.floor((n / 3600) % 24) +
        t(" 时 ", "h ") +
        Math.floor((n / 60) % 60) +
        t(" 分", "m");
  const shortTime = (n) =>
    !Number.isFinite(n)
      ? "—"
      : n >= 86400
        ? Math.floor(n / 86400) +
          t(" 天 ", "d ") +
          Math.floor((n / 3600) % 24) +
          t(" 时", "h")
        : Math.floor(n / 3600) +
          t(" 时 ", "h ") +
          Math.floor((n / 60) % 60) +
          t(" 分", "m");
  const capacity = (n) =>
    n == null
      ? "—"
      : n >= 1e9
        ? (n / 1e9).toFixed(1) + " GB"
        : Math.round(n / 1e6) + " MB";
  const compactBytes = (n) => {
    if (!Number.isFinite(n)) return "—";
    const power = Math.min(
      4,
      Math.max(0, Math.floor(Math.log10(Math.max(1, n)) / 3)),
    );
    return Math.round(n / 1000 ** power) + ["B", "K", "M", "G", "T"][power];
  };
  const read = (key, def) => {
    try {
      return JSON.parse(localStorage.getItem("solstice:" + key)) ?? def;
    } catch {
      return def;
    }
  };
  const save = (key, v) => {
    try {
      localStorage.setItem("solstice:" + key, JSON.stringify(v));
    } catch {}
  };
  const host = document.createElement("div");
  host.id = "solstice-host";
  const root = host.attachShadow({ mode: "open" });
  const $ = (s) => root.querySelector(s);
  const nativeHeader = document.querySelector("body > header");
  const indicators = document.getElementById("indicators");
  const home = L.env.dispatchpath.join("/") === "admin/status/overview";
  const titles = [
    t("实时吞吐", "Traffic"),
    t("系统健康", "Resources"),
    t("物理网口", "Ports"),
    t("无线网络", "Wi-Fi"),
    t("终端设备", "Devices"),
    t("核心服务", "Services"),
    t("网络与上游", "Upstream"),
    t("系统与固件", "System"),
    t("WireGuard 隧道", "WireGuard"),
  ];
  const actions = [
    "flow",
    "system",
    "ports",
    "wifi",
    "clients",
    "services",
    "network",
    "system",
    "wg",
  ];
  const overview = t("系统总览", "Overview");
  const linkText = t("原生 LuCI", "Native LuCI");
  const themeNames = {
    auto: t("自动", "Auto"),
    day: t("日间", "Light"),
    night: t("夜间", "Dark"),
  };
  const act = (a, label, cls = "link", aria = "") =>
    '<button type="button" class="' +
    cls +
    '" data-act="' +
    esc(a) +
    '" ' +
    (aria ? 'aria-label="' + esc(aria) + '" title="' + esc(aria) + '"' : "") +
    ">" +
    label +
    "</button>";
  const item = (name, v) =>
    '<div class="row"><small>' +
    esc(name) +
    "</small><b>" +
    esc(v) +
    "</b></div>";
  const empty = (text) =>
    '<div class="empty">' +
    esc(text || t("暂无可用数据", "Unavailable")) +
    "</div>";
  const label = (title, sub) =>
    "<span><b>" + esc(title) + "</b><small>" + esc(sub) + "</small></span>";
  const dot = (c) => '<i class="dot" style="color:' + c + '"></i>';
  const url = (...v) => esc(L.url(...v));
  const blue = "#3983ed",
    purple = "#9272df",
    teal = "#25af97",
    orange = "#eea235";
  const baseOrder = [0, 1, 2, 3, 8, 6, 7, 5, 4];
  const baseWidths = [7, 5, 6, 6, 12, 12, 6, 6, 6];
  let order = read("order", baseOrder),
    hidden = read("hidden", []),
    widths = read("widths", baseWidths),
    muted = read("muted", []);
  if (
    !Array.isArray(order) ||
    [...order].sort().join() !== [...baseOrder].sort().join() ||
    order.join() === "0,1,2,3,4,5,6,7" ||
    order.join() === "0,1,2,3,8,6,7,4,5"
  )
    order = baseOrder.slice();
  if (!Array.isArray(hidden)) hidden = [];
  if (!Array.isArray(muted)) muted = [];
  if (
    !Array.isArray(widths) ||
    widths.length < baseOrder.length ||
    widths.join() === "7,5,6,6,7,5,6,6,6"
  )
    widths = baseWidths.slice();
  let devMode = "rate",
    devFilter = "all",
    devQuery = "",
    devShowAll = false,
    drawerTab = "all",
    staticEditMac = null,
    staticBusy = false,
    staticFeedback = null;
  let native = !home || location.hash === "#native",
    data,
    adapter,
    busy = false,
    paused = false,
    readFailed = false,
    lastRtt = (() => {
      try {
        const v = Number(sessionStorage.getItem("solstice:rtt"));
        return Number.isFinite(v) && v > 0 ? v : null;
      } catch {
        return null;
      }
    })(),
    period = 120,
    selected = "",
    ranking = null,
    rankingTime = 0;
  const fmtRtt = (ms) => {
    if (!Number.isFinite(ms) || ms <= 0) return "";
    return (
      (ms < 10 && !Number.isInteger(ms)
        ? ms.toFixed(1)
        : String(Math.round(ms))) + "ms"
    );
  };
  function syncNativePollBadge() {
    const el = indicators?.querySelector?.('[data-indicator="poll-status"]');
    if (!el) return;
    const isActive = el.getAttribute("data-style") !== "inactive";
    const rtt = fmtRtt(lastRtt);
    const desired = isActive
      ? rtt
        ? "Live · " + rtt
        : "Live"
      : t("已暂停", "Paused");
    if (el.textContent !== desired) el.textContent = desired;
    const tip = isActive
      ? t("实时刷新中 · 点击暂停", "Live refresh active · Click to pause")
      : t("自动刷新已暂停 · 点击恢复", "Auto refresh paused · Click to resume");
    if (el.getAttribute("title") !== tip) el.setAttribute("title", tip);
  }
  function recordRtt(ms) {
    if (!Number.isFinite(ms) || ms <= 0) return;
    lastRtt =
      ms < 10 ? Math.max(0.1, Math.round(ms * 10) / 10) : Math.round(ms);
    try {
      sessionStorage.setItem("solstice:rtt", String(lastRtt));
    } catch {}
    syncNativePollBadge();
  }
  function updateLivePill() {
    const pill = $("#live-pill");
    if (!pill) return;
    pill.hidden = native;
    if (native) return;
    const rtt = fmtRtt(data?.rtt ?? lastRtt);
    pill.classList.toggle("paused", paused);
    pill.classList.toggle("bad", readFailed && !paused);
    pill.setAttribute("aria-pressed", String(paused));
    const text = paused
      ? t("已暂停", "Paused")
      : readFailed
        ? t("读取失败", "Offline")
        : rtt
          ? "Live · " + rtt
          : "Live";
    const span = pill.querySelector(".live-text");
    if (span && span.textContent !== text) span.textContent = text;
    const tip = paused
      ? t("自动刷新已暂停 · 点击恢复", "Live refresh paused · Click to resume")
      : readFailed
        ? t("读取失败 · 点击重试", "Read failed · Click to retry")
        : (data ? t("更新于 ", "Updated ") + time(data.now) + " · " : "") +
          t("点击暂停自动刷新", "Click to pause live refresh");
    pill.setAttribute("title", tip);
    pill.setAttribute("aria-label", tip);
  }
  function setPaused(next) {
    paused = !!next;
    try {
      if (paused && L?.Poll?.active?.()) L.Poll.stop?.();
      else if (!paused && L?.Poll && !L.Poll.active?.()) L.Poll.start?.();
    } catch {}
    if (!paused) readFailed = false;
    updateLivePill();
    if (!paused && !native) refresh();
  }
  // Bootstrap owns the permission-filtered menu and all tab levels. Mirror
  // its actual URLs so plugin entries work without a second menu registry.
  const menuSource = document.getElementById("topmenu");
  const sections = {
    status: "pulse",
    system: "tune",
    network: "net",
    services: "layers",
    vpn: "lock",
    statistics: "chart",
    bandwidth: "chart",
    nlbw: "chart",
    logout: "power",
    nas: "nas",
    storage: "nas",
    docker: "docker",
    dockerman: "docker",
    containers: "docker",
    store: "store",
    istore: "store",
    apps: "store",
    appstore: "store",
    bm_ha: "smarthome",
    homeassistant: "smarthome",
    ha: "smarthome",
    smarthome: "smarthome",
    iot: "smarthome",
    control: "shield",
    parental: "shield",
    firewall: "shield",
    modem: "modem",
    qmodem: "modem",
    cellular: "modem",
    qos: "gauge",
    sqm: "gauge",
    quickstart: "compass",
    wizard: "compass",
    download: "download",
    aria2: "download",
    terminal: "terminal",
    ttyd: "terminal",
    proxy: "plane",
    bypass: "plane",
  };
  function sectionIcon(item) {
    const sec = String(item?.section || "").toLowerCase();
    if (sections[sec]) return sections[sec];
    const hint = (
      sec +
      " " +
      String(item?.name || "") +
      " " +
      String(item?.href || "")
    ).toLowerCase();
    if (/docker|container|podman|容器/.test(hint)) return "docker";
    if (/istore|appstore|\bstore\b|应用商店|软件商店/.test(hint)) return "store";
    if (/home\s*assistant|\bbm_ha\b|\bha\b|smarthome|智能家居|\biot\b/.test(hint))
      return "smarthome";
    if (/\bvpn\b|wireguard|tailscale|zerotier|openvpn/.test(hint)) return "lock";
    if (/\bnas\b|storage|disk|samba|file|存储|共享/.test(hint)) return "nas";
    if (/stat|bandwidth|nlbw|traffic|统计|流量|带宽/.test(hint)) return "chart";
    if (/control|parental|firewall|security|管控|控制|防护|安全/.test(hint))
      return "shield";
    if (/modem|cellular|qmodem|\b5g\b|\blte\b|蜂窝|基带/.test(hint))
      return "modem";
    if (/\bqos\b|\bsqm\b|流控/.test(hint)) return "gauge";
    if (/quick|wizard|guide|向导/.test(hint)) return "compass";
    if (/download|aria2|transmission|qbittorrent|下载/.test(hint))
      return "download";
    if (/terminal|ttyd|console|终端/.test(hint)) return "terminal";
    if (/proxy|clash|passwall|bypass|代理/.test(hint)) return "plane";
    if (/service|app|plugin|服务/.test(hint)) return "layers";
    return "box";
  }
  const menuURL = (a) =>
    a &&
    a.hasAttribute("href") &&
    a.getAttribute("href") !== "#" &&
    a.origin === location.origin;
  function pathOf(a) {
    return a.pathname.replace(/\/+$/, "");
  }
  function isHere(a) {
    const path = pathOf(a);
    const current = location.pathname.replace(/\/+$/, "");
    const resolved = new URL(L.url(...L.env.dispatchpath), location.href)
      .pathname.replace(/\/+$/, "");
    return [current, resolved].some(
      (p) => p === path || p.startsWith(path + "/"),
    );
  }
  const MENU_CACHE_KEY = "solstice:menu_v1";
  let lastMenuSig = "";
  let cachedMenuItems = [];
  function readMenuCache() {
    try {
      const raw = sessionStorage.getItem(MENU_CACHE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      const curSid = L?.env?.sessionid || "";
      const curLang = page.lang || "";
      if (parsed && !Array.isArray(parsed) && Array.isArray(parsed.items)) {
        if (curSid && parsed.sid && parsed.sid !== curSid) return [];
        if (curLang && parsed.lang && parsed.lang !== curLang) return [];
        return parsed.items;
      }
      return [];
    } catch {
      return [];
    }
  }
  function collectMenuItems() {
    const items = [];
    for (const li of menuSource?.children || []) {
      const top = li.querySelector(":scope > a");
      if (!top) continue;
      const links = [...li.querySelectorAll(":scope > ul > li > a")].filter(
        menuURL,
      );
      if (!links.length && !menuURL(top)) continue;
      const name = top.textContent.trim();
      const section = pathOf(links[0] || top)
        .split("/admin/")
        .pop()
        .split("/")[0];
      const itemObj = {
        name,
        href: top.href,
        section,
        links: links.map((a) => ({
          name: a.textContent.trim(),
          href: a.href,
        })),
      };
      itemObj.iconPath = paths[sectionIcon(itemObj)] || paths.box;
      items.push(itemObj);
    }
    if (items.length) {
      cachedMenuItems = items;
      try {
        sessionStorage.setItem(
          MENU_CACHE_KEY,
          JSON.stringify({
            sid: L?.env?.sessionid || "",
            lang: page.lang || "",
            items,
          }),
        );
      } catch {}
      return items;
    }
    return cachedMenuItems.length ? cachedMenuItems : (cachedMenuItems = readMenuCache());
  }
  function isHereHref(href) {
    try {
      const path = new URL(href, location.href).pathname.replace(/\/+$/, "");
      const current = location.pathname.replace(/\/+$/, "");
      const resolved = new URL(L.url(...L.env.dispatchpath), location.href)
        .pathname.replace(/\/+$/, "");
      return [current, resolved].some(
        (p) => p === path || p.startsWith(path + "/"),
      );
    } catch {
      return false;
    }
  }
  const chevSvg =
    '<svg class="chev" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>';
  function navigation() {
    const items = collectMenuItems();
    const groups = [];
    items.forEach((item, idx) => {
      if (item.section === "logout") return;
      const symbol = '<i class="nav-med">' + icon(sectionIcon(item), 15) + "</i>";
      const label = symbol + "<span>" + esc(item.name) + "</span>";
      if (!item.links.length) {
        const here = isHereHref(item.href);
        groups.push(
          '<a class="nav no-prefetch' +
            (here ? " on" : "") +
            '" ' +
            (here ? 'aria-current="page" ' : "") +
            'title="' +
            esc(item.name) +
            '" href="' +
            esc(item.href) +
            '">' +
            label +
            "</a>",
        );
        return;
      }
      const active = item.links.some((l) => isHereHref(l.href));
      const children = item.links
        .map((l) => {
          const here = isHereHref(l.href);
          return (
            '<a class="leaf no-prefetch' +
            (here ? " on" : "") +
            '" ' +
            (here ? 'aria-current="page" ' : "") +
            'href="' +
            esc(l.href) +
            '">' +
            esc(l.name) +
            "</a>"
          );
        })
        .join("");
      groups.push(
        '<div class="nav-group' +
          (active ? " current open" : "") +
          '" data-gidx="' +
          idx +
          '"><button type="button" class="nav nav-head" aria-expanded="' +
          (active ? "true" : "false") +
          '" title="' +
          esc(item.name) +
          '">' +
          label +
          chevSvg +
          '</button><div class="nav-items"><div class="nav-sub">' +
          children +
          "</div></div></div>",
      );
    });
    return (
      '<nav class="tree" aria-label="LuCI">' +
      (groups.join("") ||
        '<a class="nav no-prefetch" href="' +
          url("admin", "status", "overview") +
          '">' +
          icon("home") +
          "<span>" +
          overview +
          "</span></a>") +
      "</nav>"
    );
  }
  function updateMenu() {
    const items = collectMenuItems();
    const sig = JSON.stringify(items);
    if (sig !== lastMenuSig || !$("aside .nav-group, aside .tree a")) {
      lastMenuSig = sig;
      const markup = navigation();
      for (const el of root.querySelectorAll(".menu-tree"))
        el.innerHTML = markup;
    }
    const link = $('aside [aria-current="page"]');
    host.classList.toggle("has-menu", items.length > 0);
    $("h1").textContent = !native
      ? overview
      : home
        ? linkText
        : link?.textContent || L.env.nodespec?.title || "LuCI";
    if (!home && link) {
      const tree = $("aside .tree");
      if (
        tree &&
        link.offsetTop + link.offsetHeight >
          tree.scrollTop + tree.clientHeight
      )
        tree.scrollTop = Math.max(0, link.offsetTop - 90);
    }
    syncSubpageTitle();
    if (waiting && isBootViewReady()) reveal();
  }
  function themeControl() {
    const m = document.documentElement.dataset.solMode || "auto";
    const glyph =
      m === "auto"
        ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18Z" fill="currentColor"/></svg>'
        : icon(m, 20);
    return act(
      "theme",
      glyph,
      "appearance",
      t("外观 · ", "Appearance · ") + themeNames[m],
    );
  }
  function appearance() {
    host.classList.toggle(
      "dark",
      document.documentElement.dataset.darkmode === "true",
    );
    root
      .querySelectorAll(".appearance")
      .forEach((b) => (b.outerHTML = themeControl()));
  }
  function logoutHref() {
    const a = menuSource?.querySelector('a[href*="/logout"]');
    return a?.href || L.url("admin", "logout");
  }
  function logoutControl() {
    const tip = t("退出登录", "Log out");
    return (
      '<a class="logout-btn no-prefetch" href="' +
      esc(logoutHref()) +
      '" title="' +
      esc(tip) +
      '" aria-label="' +
      esc(tip) +
      '">' +
      icon("logout", 17) +
      "</a>"
    );
  }
  function sidebar() {
    const fold = t("切换侧栏", "Toggle sidebar");
    const hostTitle = document.body.dataset.solHostname || "OpenWrt";
    const subMeta =
      [document.body.dataset.solModel, document.body.dataset.solVersion]
        .filter(Boolean)
        .join(" · ") || "OpenWrt";
    const handle =
      '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3.5 5.5 8 10 12.5"/></svg>';
    const brandMark =
      '<svg class="sol-brand-svg" aria-hidden="true" viewBox="0 0 64 64">' +
      '<defs>' +
      '<linearGradient id="sb_dbg" x1="8" y1="2" x2="56" y2="62" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FFFFFF"/><stop offset="55%" stop-color="#EDF3FC"/><stop offset="100%" stop-color="#DCE7F7"/></linearGradient>' +
      '<radialGradient id="sb_dgl" cx="32" cy="24" r="26" gradientUnits="userSpaceOnUse"><stop stop-color="#A8E5DC" stop-opacity=".32"/><stop offset="1" stop-color="#A8E5DC" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="sb_dsu" x1="22" y1="16" x2="42" y2="38" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#3B77E8"/><stop offset="100%" stop-color="#2460CC"/></linearGradient>' +
      '<linearGradient id="sb_nbg" x1="8" y1="2" x2="56" y2="62" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#22334D"/><stop offset="52%" stop-color="#172336"/><stop offset="100%" stop-color="#101927"/></linearGradient>' +
      '<radialGradient id="sb_ngl" cx="32" cy="24" r="26" gradientUnits="userSpaceOnUse"><stop stop-color="#3B82F6" stop-opacity=".28"/><stop offset="1" stop-color="#3B82F6" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="sb_nsu" x1="22" y1="16" x2="42" y2="38" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#EEF4FF"/><stop offset="100%" stop-color="#90BAFF"/></linearGradient>' +
      '<clipPath id="sb_w4c"><path d="M0 0 H64 V46.1 A43.8 43.8 0 0 0 0 46.1 Z"/></clipPath>' +
      '</defs>' +
      '<g class="sol-bm-day">' +
      '<rect width="64" height="64" fill="url(#sb_dbg)"/>' +
      '<rect width="64" height="64" fill="url(#sb_dgl)"/>' +
      '<circle cx="32" cy="30.5" r="12.8" fill="url(#sb_dsu)" clip-path="url(#sb_w4c)"/>' +
      '<g fill="none" stroke-linecap="round">' +
      '<path d="M13.1 42.6 A38.4 38.4 0 0 1 50.9 42.6" stroke="#2460CC" stroke-opacity=".92" stroke-width="3.2"/>' +
      '<path d="M19.4 46.4 A32.2 32.2 0 0 1 44.6 46.4" stroke="#1E7A9E" stroke-opacity=".72" stroke-width="3.0"/>' +
      '<path d="M25.1 50.9 A26.0 26.0 0 0 1 38.9 50.9" stroke="#0E9488" stroke-opacity=".55" stroke-width="2.8"/>' +
      '</g></g>' +
      '<g class="sol-bm-night">' +
      '<rect width="64" height="64" fill="url(#sb_nbg)"/>' +
      '<rect width="64" height="64" fill="url(#sb_ngl)"/>' +
      '<circle cx="32" cy="30.5" r="12.8" fill="url(#sb_nsu)" clip-path="url(#sb_w4c)"/>' +
      '<g fill="none" stroke-linecap="round">' +
      '<path d="M13.1 42.6 A38.4 38.4 0 0 1 50.9 42.6" stroke="#90BAFF" stroke-opacity=".94" stroke-width="3.2"/>' +
      '<path d="M19.4 46.4 A32.2 32.2 0 0 1 44.6 46.4" stroke="#78C9E8" stroke-opacity=".74" stroke-width="3.0"/>' +
      '<path d="M25.1 50.9 A26.0 26.0 0 0 1 38.9 50.9" stroke="#6CDBBD" stroke-opacity=".58" stroke-width="2.8"/>' +
      '</g></g></svg>';
    return (
      '<div class="aside-inner"><div class="identity"><span class="logo">' +
      brandMark +
      '</span><div class="id-meta"><b id="hostname" title="' +
      esc(hostTitle) +
      '">' +
      esc(hostTitle) +
      '</b><div class="sub" id="model" title="' +
      esc(subMeta) +
      '">' +
      esc(subMeta) +
      "</div></div>" +
      act("close-nav", icon("close", 18), "nav-close", t("关闭菜单", "Close menu")) +
      "</div>" +
      '<div class="menu-tree">' +
      navigation() +
      "</div>" +
      '<div class="spacer"></div><div class="account">' +
      '<span class="ico">' +
      esc((document.body.dataset.solUser || "L")[0].toUpperCase()) +
      "</span>" +
      '<span class="acct-name"><b>' +
      esc(document.body.dataset.solUser || "LuCI") +
      '</b><small><i class="acct-dot"></i>' +
      t("在线", "Online") +
      "</small></span>" +
      logoutControl() +
      "</div></div>" +
      act("rail", handle, "rail-toggle", fold)
    );
  }
  function shell() {
    host.classList.add("is-booting");
    root.innerHTML =
      '<link rel="stylesheet" href="' +
      esc(asset) +
      '/dashboard.css?v=62"><div class="shell"><aside>' +
      sidebar() +
      '</aside><div class="scrim" data-act="close-nav"></div><main><div class="main-inner"><header><div class="group">' +
      act("nav", icon("menu", 20), "mobile", t("菜单", "Menu")) +
      "<h1>" +
      (native ? "LuCI" : overview) +
      '</h1><span id="state" role="status"></span></div><div class="tools"><slot name="status"></slot><span id="alert"></span><button type="button" id="live-pill" class="live-pill" data-act="poll-toggle" aria-pressed="false" hidden><i class="live-dot" aria-hidden="true"></i><span class="live-text">Live</span></button>' +
      act("native", overview, "control") +
      act("layout", icon("tune") + t("布局", "Layout"), "control") +
      themeControl() +
      '</div></header><slot name="bar"></slot><slot name="native"></slot><div id="dashboard"></div></div></main></div><div class="flyout" id="flyout" aria-hidden="true"></div><dialog id="panel"></dialog>';
    host.classList.toggle("folded", !!read("folded", false));
    $(".rail-toggle").setAttribute(
      "aria-expanded",
      String(!host.classList.contains("folded")),
    );
    const panelEl = $("#panel");
    if (panelEl) {
      panelEl.addEventListener("cancel", (ev) => {
        ev.preventDefault();
        closePanel();
      });
    }
    const desktopMq = window.matchMedia?.("(min-width: 1024px)");
    const syncDesktopNav = () => {
      if (desktopMq?.matches) host.classList.remove("nav-open");
    };
    desktopMq?.addEventListener?.("change", syncDesktopNav);
    appearance();
  }
  function setNative(value) {
    if (!home && !value) {
      location.assign(L.url("admin", "status", "overview"));
      return;
    }
    native = value;
    document.body.classList.toggle("sol-overview", !native);
    $("#dashboard").hidden = native;
    $("header [data-act=layout]").hidden = native;
    const link = $('aside [aria-current="page"]');
    $("h1").textContent = !native
      ? overview
      : home
        ? linkText
        : link?.textContent || L.env.nodespec?.title || "LuCI";
    const toggle = $("[data-act=native]");
    toggle.textContent = overview;
    toggle.hidden = !home || !native;
    toggle.className = "control";
    $("#alert").hidden = native;
    if (indicators && nativeHeader) {
      indicators.slot = "status";
      host.append(indicators);
    }
    updateLivePill();
    syncNativePollBadge();
    if (!native) {
      if (!paused) refresh();
    } else {
      $("#state").textContent = "";
      if (page.dataset.solBoot) waitForView();
      else reveal();
    }
  }
  function upstream() {
    const measured = data.interfaces.filter((i) =>
      data.history.has(i.l3_device || i.device),
    );
    return (
      measured.find((i) => i.interface === selected) ||
      (measured.includes(data.wan) ? data.wan : measured[0])
    );
  }
  function summary() {
    const { info, wan, interfaces, clients, known } = data;
    const ip = (i) => i?.["ipv4-address"]?.[0]?.address;
    const lan = interfaces.find((i) => i.interface === "lan");
    const route = wan?.route?.some(
      (r) => r.target === "0.0.0.0" && +r.mask === 0,
    );
    const wan6 = interfaces.find(
      (i) =>
        i.up &&
        (i === wan ||
          i.interface === wan?.interface + "6" ||
          i.interface === wan?.interface + "_6") &&
        (i["ipv6-prefix"]?.length ||
          i["ipv6-address"]?.some((a) => !/^fe80:/i.test(a.address))),
    );
    const dual = !!wan6;
    const pdMask = wan6?.["ipv6-prefix"]?.[0]?.mask;
    const lanV6Mask = lan?.["ipv6-prefix-assignment"]?.find((a) => !/^f[cd]/i.test(a.address))?.mask;
    const protocol =
      wan?.proto === "pppoe" ? "PPPoE" : wan?.proto?.toUpperCase();
    const associated = clients.filter((c) => c.wireless).length;
    const v6Clients = clients.filter((c) => c.ip6).length;
    const load1 = info.load
      ?.slice(0, 3)
      .map((n) => (n / 65536).toFixed(2))
      .join(" · ");
    const upCount = (data.uplinks || []).filter((u) => u.up).length;
    const group = [
      [
        "net",
        route ? t("互联网", "Internet") : t("上游网络", "Upstream"),
        state(wan?.up),
        wan
          ? esc(
              [
                protocol,
                [ip(wan) && "IPv4", dual && "IPv6"].filter(Boolean).join(" / "),
              ]
                .filter(Boolean)
                .join(" · "),
            ) +
            (pdMask ? ' <em class="v6-pill">/' + esc(pdMask) + " PD</em>" : "") +
            (upCount > 1
              ? ' <em class="v6-pill">' + upCount + t(" 路上游", " uplinks") + "</em>"
              : "")
          : "—",
        "network",
      ],
      [
        "dns",
        route ? t("WAN 出口", "WAN IPv4") : t("管理地址", "LAN address"),
        ip(route ? wan : lan) || "—",
        (route ? (ip(lan) ? esc("LAN " + ip(lan)) : "") : esc(lan?.device || "")) +
          (lanV6Mask
            ? ' <em class="v6-pill">IPv6 /' + esc(lanV6Mask) + "</em>"
            : dual
              ? ' <em class="v6-pill">IPv6</em>'
              : ""),
        "network",
      ],
      [
        "screen",
        t("在线终端", "Devices"),
        known ? clients.length + t(" 台", "") : "—",
        esc(
          data.radios.some((r) => r.count != null)
            ? t("有线 ", "Wired ") +
                (clients.length - associated) +
                t(" · 无线 ", " · Wi-Fi ") +
                associated
            : v6Clients > 0
              ? t("有线 ", "Wired ") +
                clients.length +
                t(" · IPv6 双栈 ", " · IPv6 ") +
                v6Clients +
                t(" 台", "")
              : t("租约与邻居表", "Leases & neighbors"),
        ),
        "scroll-devices",
      ],
      [
        "clock",
        t("运行时间", "Uptime"),
        shortTime(info.uptime),
        esc(
          load1
            ? t("负载 ", "Load ") + load1
            : Number.isFinite(wan?.uptime)
              ? t("上游 ", "Upstream ") + shortTime(wan.uptime)
              : data.board.release?.version || "",
        ),
        "system",
      ],
    ].filter(([, , value, , key]) =>
      key === "scroll-devices"
        ? known
        : key === "network"
          ? value !== "—" && !!wan
          : true,
    );
    return (
      '<section class="summary' +
      (group.length < 4 ? " reduced" : "") +
      '">' +
      group
        .map(([ic, n, v, sHtml, k]) =>
          act(
            k,
            '<small class="sum-k">' +
              icon(ic, 15) +
              esc(n) +
              '<i class="sum-arr" aria-hidden="true">›</i></small><strong' +
              (ic === "net" && !wan?.up ? ' style="color:var(--warn)"' : "") +
              ">" +
              (ic === "net" && wan?.up ? dot(teal) : "") +
              esc(v) +
              '</strong><small class="sum-s">' +
              sHtml +
              "</small>",
            "",
          ),
        )
        .join("") +
      "</section>"
    );
  }
  const heading = (i, extra = "", title = titles[i]) =>
    '<div class="head"><h2>' +
    act(actions[i], esc(title), "jump") +
    "</h2>" +
    extra +
    "</div>";
  function points() {
    const net = upstream();
    return (data.history.get(net?.l3_device || net?.device) || []).filter(
      (p) => p.time >= data.now - period * 1000,
    );
  }
  const rate = (v) =>
    v == null ? "—" : Number(v).toFixed(v > 0 && v < 0.1 ? 2 : 1);
  const time = (n) => new Date(n).toTimeString().slice(0, 8);
  // The authenticated overview returns four aggregate counters only. This
  // independent request must never hold up the first paint or native views.
  let split,
    nextSplit = 0,
    fetchingSplit = false,
    cpuFallback;
  const splitLabels = [
    t("代理", "Proxy"),
    t("直连", "Direct"),
    t("其他", "Other"),
  ];
  const hasClash = () => {
    const svc = data?.services?.find((s) => s.name === "openclash");
    if (svc) return !!svc.up;
    return !!menuSource?.querySelector('a[href*="/services/openclash"]');
  };
  async function loadSplit() {
    const clash = hasClash() && !hidden.includes(0) && data && available(0);
    if (
      !home ||
      native ||
      paused ||
      document.hidden ||
      !data ||
      (document.body.dataset.solUser &&
        document.body.dataset.solUser !== "root") ||
      (!clash && (data.usage != null || hidden.includes(1))) ||
      fetchingSplit ||
      Date.now() < nextSplit
    )
      return;
    fetchingSplit = true;
    let statAvailable = false;
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 5000);
    try {
      const target = new URL(
        L.url("admin", "status", "overview"),
        location.origin,
      );
      target.searchParams.set("solstice_split", "1");
      if (clash) target.searchParams.set("clash", "1");
      const response = await fetch(target, {
        cache: "no-store",
        signal: abort.signal,
        mode: "same-origin",
        redirect: "error",
      });
      if (!response.ok) throw Error();
      const html = await response.text();
      const stat = html.match(
        /<meta name="solstice-cpu" content="(cpu[ 0-9]+)">/,
      );
      if (stat && data.usage == null) {
        statAvailable = true;
        const usage = adapter.cpu(stat[1]);
        if (usage != null) {
          cpuFallback = { time: Date.now(), usage };
          data.cores.push(cpuFallback);
        }
      }
      const raw = html.match(
        /<script type="application\/json" id="solstice-split">([^<]+)<\/script>/,
      );
      if (!raw || !clash) throw Error();
      const { proxy, direct, other, count } = JSON.parse(raw[1]);
      if (
        ![proxy, direct, other, count].every(
          (n) => Number.isSafeInteger(n) && n >= 0,
        )
      )
        throw Error();
      const sizes = [proxy, direct, other],
        total = proxy + direct + other;
      const ratios = sizes.map((n) => (total ? (n / total) * 100 : 0));
      const percents = ratios.map(Math.floor);
      // Allocate rounding residuals to the largest fractional parts.
      const order = [0, 1, 2].sort(
        (a, b) => ratios[b] - percents[b] - (ratios[a] - percents[a]),
      );
      if (total)
        for (
          let i = 0, left = 100 - percents.reduce((a, b) => a + b);
          i < left;
          i++
        )
          percents[order[i]]++;
      split = { sizes, ratios, percents, count, total, at: Date.now() };
    } catch {
      split = null;
    } finally {
      fetchingSplit = false;
      clearTimeout(timer);
      nextSplit = Date.now() + (split || statAvailable ? 9500 : 60000);
    }
    if (!native && !document.hidden) render();
  }
  function splitBar(net, series) {
    const tt = data.todayTraffic;
    const total = tt ? (tt.mihomo || 0) + (tt.direct || 0) + (tt.other || 0) : 0;
    if (!tt || total <= 0 || net !== data.wan) {
      const peakTxt = series.length
        ? t("本时段下载峰值 ", "Peak RX ") +
          rate(Math.max(...series.map((p) => p.down))) +
          " Mbps"
        : "";
      return tt
        ? act(
            "flow",
            (peakTxt ? peakTxt + "　·　" : "") + t("查看统计 ›", "Statistics ›"),
            "sub",
          )
        : peakTxt
          ? '<span class="sub">' + esc(peakTxt) + "</span>"
          : "";
    }
    const sizes = [tt.mihomo || 0, tt.direct || 0, tt.other || 0];
    const ratios = sizes.map((n) => (n / total) * 100);
    const percents = ratios.map(Math.floor);
    const order = [0, 1, 2].sort(
      (a, b) => ratios[b] - percents[b] - (ratios[a] - percents[a]),
    );
    for (
      let i = 0, left = 100 - percents.reduce((a, b) => a + b);
      i < left;
      i++
    )
      percents[order[i]]++;
    const colors = [blue, purple, teal];
    return act(
      "flow",
      '<span class="legend">' +
        colors
          .map(
            (color, i) =>
              "<span>" +
              dot(color) +
              splitLabels[i] +
              " " +
              (ratios.some((x) => x > 0 && x < 1)
                ? ratios[i] > 0 && ratios[i] < 0.05
                  ? "&lt;0.1"
                  : +ratios[i].toFixed(1)
                : percents[i]) +
              "%</span>",
          )
          .join("") +
        '<small class="push">' +
        t("今日流量 · 详情 ›", "Today · Details ›") +
        '</small></span><span class="track">' +
        colors
          .map(
            (color, i) =>
              '<i style="width:' +
              ratios[i] +
              "%;background:" +
              color +
              '"></i>',
          )
          .join("") +
        "</span>",
      "split",
    );
  }
  function traffic() {
    const net = upstream(),
      series = points(),
      last = series.at(-1);
    const key = net?.l3_device || net?.device;
    const rxTx = net?.interface === "lan" || net?.proto === "wireguard";
    const pick =
      '<select id="iface" aria-label="' +
      t("接口", "Interface") +
      '">' +
      data.interfaces
        .filter((i) => data.history.has(i.l3_device || i.device))
        .map(
          (i) =>
            '<option value="' +
            esc(i.interface) +
            '" ' +
            (i === net ? "selected" : "") +
            ">" +
            esc(i.interface.toUpperCase()) +
            "</option>",
        )
        .join("") +
      "</select>";
    const max =
      Math.max(0.001, ...series.flatMap((p) => [p.down, p.up])) * 1.08;
    // Keep the measured time span. Never stretch a few samples into a full hour.
    const elapsed = series.length > 1 ? last.time - series[0].time : 0;
    const age = Math.round(elapsed / 1000);
    const marks = [1, 0.75, 0.5, 0.25, 0].map((f) => {
      const seconds = Math.round(age * f);
      if (!f) return t("现在", "Now");
      if (!age) return "—";
      const [value, unit] =
        seconds >= 3600
          ? [seconds / 3600, t(" 小时", "h")]
          : seconds >= 60
            ? [seconds / 60, t(" 分", "m")]
            : [seconds, t(" 秒", "s")];
      return +value.toFixed(1) + unit + (f === 1 ? t("前", " ago") : "");
    });
    const steps = Math.min(60, series.length - 1);
    const plot = Array.from(
      { length: steps + 1 },
      (_, i) =>
        series[Math.round((i * (series.length - 1)) / Math.max(1, steps))],
    );
    const lines = ["down", "up"]
      .map((kind, i) => {
        const color = i ? purple : blue;
        const y = (j) =>
          96 - (90 * plot[Math.max(0, Math.min(steps, j))][kind]) / max;
        const x = (j) =>
          (600 * (plot[j].time - series[0].time)) / Math.max(1, elapsed);
        const clamp = (n) => Math.max(0, Math.min(96, n));
        const d = plot
          .map((point, j) => {
            if (!j) return "M0 " + y(0);
            const dx = x(j) - x(j - 1);
            return (
              "C" +
              [
                x(j) - 0.7 * dx,
                clamp(y(j - 1) + (y(j) - y(j - 2)) / 6),
                x(j) - 0.3 * dx,
                clamp(y(j) - (y(j + 1) - y(j - 1)) / 6),
                x(j),
                y(j),
              ]
                .map((n) => n.toFixed(2))
                .join(" ")
            );
          })
          .join(" ");
        return (
          '<defs><linearGradient id="grad' +
          i +
          '" x2="0" y2="1"><stop stop-color="' +
          color +
          '" stop-opacity=".21"/><stop offset="1" stop-color="' +
          color +
          '" stop-opacity="0"/></linearGradient></defs><path d="' +
          d +
          'V100H0Z" fill="url(#grad' +
          i +
          ')"/><path d="' +
          d +
          '" fill="none" vector-effect="non-scaling-stroke" stroke="' +
          color +
          '" stroke-linejoin="round" stroke-width="1.9"/>'
        );
      })
      .join("");
    const todayLink =
      data.todayTraffic?.total > 0
        ? '<a class="today-link no-prefetch" href="' +
          url("admin", "status", "solstice_traffic") +
          '"><small>' +
          t("今日累计", "Today") +
          " ›</small><b>" +
          esc(bytes(data.todayTraffic.total)) +
          "</b></a>"
        : "";
    return (
      heading(0, '<div class="tools">' + pick + "</div>") +
      '<div class="metrics">' +
      [last?.down, last?.up]
        .map(
          (v, j) =>
            "<div><small>" +
            dot(j ? purple : blue) +
            (rxTx
              ? ["RX", "TX"]
              : [t("下载", "Download"), t("上传", "Upload")])[j] +
            "</small><br><b>" +
            rate(v) +
            "</b> <small>Mbps</small></div>",
        )
        .join("") +
      todayLink +
      "</div>" +
      '<div class="plot">' +
      (plot.length > 1
        ? '<svg viewBox="0 0 600 100" preserveAspectRatio="none"><path d="M0 20H600 M0 60H600 M0 99H600" stroke="var(--line)"/>' +
          lines +
          "</svg>"
        : empty(
            data.history.has(key)
              ? t("正在采集接口计数…", "Sampling counters…")
              : t("无接口计数", "Counters unavailable"),
          )) +
      '<span class="tip" hidden></span></div><div class="axis"><span>' +
      marks.join("</span><span>") +
      "</span></div>" +
      splitBar(net, series)
    );
  }
  function health() {
    const { info, count, limit, temp, cores, mounts = [] } = data,
      usage =
        data.usage ??
        (cpuFallback && Date.now() - cpuFallback.time < 30000
          ? cpuFallback.usage
          : null),
      m = info.memory,
      swap = info.swap,
      fs = info.root,
      tmp = info.tmp;
    const available =
      m.available ?? (m.free != null ? m.free + (m.buffered || 0) : null);
    const memPct = available == null ? null : pct(m.total - available, m.total);
    const cacheBytes = (m.cached || 0) + (m.buffered || 0);
    const cachePct = m.total > 0 ? Math.min(100 - (memPct || 0), pct(cacheBytes, m.total) || 0) : 0;
    const cacheDesc =
      cacheBytes > 0
        ? t("可用 ", "Free ") +
          capacity(available).replace(/ ([MG]B)$/, "$1") +
          " · " +
          t("缓存 ", "Cache ") +
          capacity(cacheBytes).replace(/ ([MG]B)$/, "$1")
        : t("可用 ", "Free ") + capacity(available);
    const meters = [
      {
        name: t("内存", "RAM"),
        v: memPct,
        subV: cachePct,
        desc: cacheDesc,
        c: teal,
      },
      ...(swap?.total > 0
        ? [
            {
              name: "Swap",
              v: pct(swap.total - (swap.free || 0), swap.total),
              subV: 0,
              desc: t("可用 ", "Free ") + capacity(swap.free),
              c: orange,
            },
          ]
        : []),
      {
        name: t("连接", "Flows"),
        v: pct(count, limit),
        subV: 0,
        desc: fmt(count) + " / " + fmt(limit),
        c: purple,
      },
    ];
    const storageRows = [
      ...(fs?.total && fs.used != null
        ? [
            {
              label: "/",
              v: pct(fs.used, fs.total),
              desc: t("剩余 ", "Free ") + capacity((fs.total - fs.used) * 1024),
              c: blue,
            },
          ]
        : []),
      ...(tmp?.total && tmp.used != null
        ? [
            {
              label: "/tmp",
              v: pct(tmp.used, tmp.total),
              desc: t("剩余 ", "Free ") + capacity((tmp.total - tmp.used) * 1024),
              c: teal,
            },
          ]
        : []),
      ...mounts.slice(0, 2).map((mt) => ({
        label: mt.mount,
        v: pct(mt.total - mt.free, mt.total),
        desc: t("剩余 ", "Free ") + capacity(mt.free),
        c: purple,
      })),
    ];
    const bins = Array(24);
    const windowCutoff = data.now - 120000;
    const recent = cores.filter((c) => c.time >= windowCutoff);
    for (const sample of recent) {
      const i = 23 - Math.floor(Math.max(0, data.now - sample.time) / 5000);
      if (i >= 0 && i < 24) bins[i] = sample.usage;
    }
    const bars = bins
      .map(
        (v, i) =>
          '<rect x="' +
          (10 * i + 1) +
          '" y="' +
          (64 - v * 0.64) +
          '" width="7" height="' +
          v * 0.64 +
          '" rx="2" fill="' +
          (v >= 85 ? orange : blue) +
          '" opacity="' +
          (0.5 + i / 48) +
          '"><title>' +
          (23 - i) * 5 +
          t(" 秒前 · ", "s ago · ") +
          v +
          "%</title></rect>",
      )
      .join("");
    const load = info.load?.map((n) => (n / 65536).toFixed(2)).join(" · ");
    return (
      heading(
        1,
        temp == null
          ? ""
          : '<span class="temp-pill ' +
              (temp >= 80 ? "hot" : temp >= 65 ? "warm" : "cool") +
              '" title="' +
              t("设备温度", "Thermal 0") +
              '">● ' +
              Number(temp.toFixed(1)) +
              " °C</span>",
      ) +
      '<div class="cpu"><div><small>' +
      (usage == null ? t("1 分钟负载", "1m load") : t("CPU 占用", "CPU")) +
      (usage >= 85 ? '</small><strong class="high">' : "</small><strong>") +
      (usage == null ? esc(load?.split(" ")[0]) : usage + "<em>%</em>") +
      '</strong></div><div class="samples"><div class="row">' +
      (recent.length
        ? '<small class="push">' +
          t("峰值 ", "Peak ") +
          Math.max(...recent.map((p) => p.usage)) +
          "%</small>"
        : "<small>" +
          t("平均负载", "Load averages") +
          "</small><small>" +
          esc(load) +
          "</small>") +
      "</div>" +
      (bars
        ? '<svg viewBox="0 0 240 64" preserveAspectRatio="none">' +
          bars +
          "</svg>"
        : "") +
      "</div></div>" +
      '<div class="meters">' +
      meters
        .filter((x) => x.v != null)
        .map(
          (x) =>
            '<div class="meter"><span>' +
            x.name +
            '</span><div class="track"><i style="width:' +
            (x.v || 0) +
            "%;background:" +
            (x.v >= 90 ? orange : x.c) +
            '"></i>' +
            (x.subV > 0
              ? '<i class="sub-bar" style="width:' +
                x.subV +
                "%;background:" +
                x.c +
                '"></i>'
              : "") +
            "</div><b>" +
            (x.v == null ? "—" : x.v + "%") +
            "</b><small>" +
            esc(x.desc) +
            "</small></div>",
        )
        .join("") +
      storageRows
        .map(
          (s) =>
            '<div class="meter mnt-row"><span title="' +
            esc(s.label) +
            '">' +
            esc(s.label === "/" ? t("存储", "Disk") : s.label) +
            '</span><div class="track"><i style="width:' +
            (s.v || 0) +
            "%;background:" +
            (s.v >= 90 ? orange : s.c) +
            '"></i></div><b>' +
            (s.v == null ? "—" : s.v + "%") +
            "</b><small>" +
            esc(s.desc) +
            "</small></div>",
        )
        .join("") +
      "</div>"
    );
  }
  const state = (v) =>
    v == null ? "—" : v ? t("已连接", "Up") : t("未连接", "Down");
  const serviceState = (s) =>
    s.tunnel
      ? state(s.up)
      : s.kind === "cert" || s.kind === "uci"
        ? s.up
          ? t("已启用", "Enabled")
          : t("已停用", "Disabled")
        : s.up == null
          ? t("未知", "Unknown")
          : s.up
            ? t("运行中", "Running")
            : t("未运行", "Stopped");
  const speed = (p) =>
    p.speed
      ? p.speed >= 1000
        ? p.speed / 1000 + "G"
        : p.speed + "M"
      : state(p.up);
  const portName = (p) => {
    const entries = data.links;
    const role = String(p.role || "").toUpperCase();
    const peers = entries.filter((e) => e.role === p.role);
    return !role
      ? p.device
      : peers.length > 1
        ? role + " " + (peers.indexOf(p) + 1)
        : role;
  };
  function portSpeed(p) {
    if (!p.up) return "";
    if (!p.speed) return t("自动协商", "Auto");
    return p.speed >= 1000 ? p.speed / 1000 + " Gbps" : p.speed + " Mbps";
  }
  function rj45Svg(p, idx) {
    const cls = p.up
      ? p.active
        ? "jack-svg is-up is-act" + (p.downgraded ? " is-warn" : "")
        : "jack-svg is-up" + (p.downgraded ? " is-warn" : "")
      : "jack-svg is-down";
    const dur = p.bps >= 1e6 ? "0.72s" : "1.15s";
    const delay = (-(idx * 0.23)).toFixed(2) + "s";
    return (
      '<svg class="' +
      cls +
      '" style="--led-dur:' +
      dur +
      ";--led-delay:" +
      delay +
      '" viewBox="0 0 38 32" width="36" height="30" aria-hidden="true">' +
      '<rect x="1.2" y="1.2" width="35.6" height="29.6" rx="6" class="jack-shell"/>' +
      '<path class="jack-hi" d="M8.5 2.3h21"/>' +
      '<path class="jack-cavity" d="M6.5 5.2h25a1.5 1.5 0 0 1 1.5 1.5v10.8a1.5 1.5 0 0 1-1.5 1.5H27v2.4a1 1 0 0 1-1 1h-2.6v2.1a1 1 0 0 1-1 1h-6.8a1 1 0 0 1-1-1v-2.1H12a1 1 0 0 1-1-1V19H6.5A1.5 1.5 0 0 1 5 17.5V6.7a1.5 1.5 0 0 1 1.5-1.5Z"/>' +
      '<g class="jack-pins">' +
      '<rect x="7.8" y="5.6" width="1.4" height="5.2" rx=".6"/>' +
      '<rect x="10.8" y="5.6" width="1.4" height="5.2" rx=".6"/>' +
      '<rect x="13.8" y="5.6" width="1.4" height="5.2" rx=".6"/>' +
      '<rect x="16.8" y="5.6" width="1.4" height="5.2" rx=".6"/>' +
      '<rect x="19.8" y="5.6" width="1.4" height="5.2" rx=".6"/>' +
      '<rect x="22.8" y="5.6" width="1.4" height="5.2" rx=".6"/>' +
      '<rect x="25.8" y="5.6" width="1.4" height="5.2" rx=".6"/>' +
      '<rect x="28.8" y="5.6" width="1.4" height="5.2" rx=".6"/>' +
      "</g>" +
      '<rect class="led-base" x="5.2" y="23.2" width="5" height="3.2" rx="1.2"/>' +
      '<rect class="led-base" x="27.8" y="23.2" width="5" height="3.2" rx="1.2"/>' +
      '<g class="led-pwr-lit">' +
      '<rect class="led-halo led-pwr-halo" x="4.1" y="22.2" width="7.2" height="5.2" rx="2.1"/>' +
      '<rect class="led led-pwr" x="5.2" y="23.2" width="5" height="3.2" rx="1.2"/>' +
      "</g>" +
      '<g class="led-act-lit">' +
      '<rect class="led-halo led-act-halo" x="26.7" y="22.2" width="7.2" height="5.2" rx="2.1"/>' +
      '<rect class="led led-act" x="27.8" y="23.2" width="5" height="3.2" rx="1.2"/>' +
      "</g>" +
      "</svg>"
    );
  }
  // True physical-silhouette SVGs (no forced square boxes!)
  function hwWifiSvg(r) {
    const band = bandName(r);
    const c1 = !r.up
      ? "var(--sub)"
      : band.startsWith("6")
        ? "#0ea5e9"
        : band.startsWith("5")
          ? "#3b82f6"
          : "#10b981";
    const c2 = !r.up
      ? "var(--sub)"
      : band.startsWith("6")
        ? "#38bdf8"
        : band.startsWith("5")
          ? "#60a5fa"
          : "#34d399";
    return (
      '<svg class="sil-ico hw-ico' +
      (r.up ? " is-on" : " is-off") +
      '" viewBox="0 0 24 22" width="21" height="19" aria-hidden="true">' +
      '<g fill="none" stroke-width="2.1" stroke-linecap="round" opacity="' +
      (r.up ? "1" : ".45") +
      '">' +
      '<path d="M2.5 8.2a13.5 13.5 0 0 1 19 0" stroke="' +
      c1 +
      '"/>' +
      '<path d="M5.8 12a9 9 0 0 1 12.4 0" stroke="' +
      c2 +
      '"/>' +
      '<path d="M9.1 15.6a4.3 4.3 0 0 1 5.8 0" stroke="' +
      c2 +
      '"/>' +
      '</g><circle cx="12" cy="19" r="2" fill="' +
      c1 +
      '" opacity="' +
      (r.up ? "1" : ".45") +
      '"/></svg>'
    );
  }
  const NAS_OUI_RE =
    /^(?:00:11:32|90:09:D0|24:5E:BE|E8:43:B6|00:08:9B|6C:1F:F7|EC:1A:C3|00:90:A9|00:1A:62|00:14:FD|78:72:64:4)/;
  const SERVER_OUI_RE =
    /^(?:BC:24:11|00:50:56|00:0C:29|52:54:00|00:15:5D|00:16:3E)/;
  const DEV_WATCH_RE =
    /(?:^|[-_\s.])(watch|band|garmin|fitbit|amazfit|miband)\b|手表|手环/;
  const DEV_GAME_RE =
    /ps[345]|playstation|nintendo|xbox|steam-?deck|rog-?ally|legion-?go|(?:^|[-_\s.])ns[-_]|oculus|meta-?quest|vision-?pro|\bpico[34]\b|游戏机|任天堂|掌机/;
  const DEV_SWITCH_WORD_RE = /\bswitch\b/;
  const DEV_NON_GAME_SW_RE =
    /poe|core|lan|net|cisco|tp-?link|mikrotik|unifi|ubnt|h3c|ruijie|huawei|aruba|netgear|d-?link|zyxel|sg\d|crs\d|usw|sw\d|tuya|aqara|mijia|miio|esp|sonoff|zigbee|light|wall|plug|relay|交换机/;
  const DEV_NAS_RE =
    /synology|diskstation|rackstation|flashstation|xpenology|\bdsm\b|(?:^|[-_\s.])(?:ds|rs|fs|dva)\d{3,4}[a-z+]*\b|qnap|\bqts\b|quts|(?:^|[-_\s.])(?:ts|tvs|tbs)-?\d{3,4}[a-z0-9-]*\b|fnos|fnnas|feiniu|trim-?nas|ugreen|ugos|ugnas|(?:^|[-_\s.])(?:dxp|dx|dh)\d{4}[a-z+]*\b|zspace|(?:^|[-_\s.])(?:z[24]pro|z[24]s|z423|q2c|t2s)\b|terramaster|\btnas\b|(?:^|[-_\s.])f[24568]-?\d{3}\b|asustor|(?:^|[-_\s.])as\d{4}[a-z]*\b|truenas|freenas|unraid|openmediavault|\bomv\b|rockstor|xigmanas|hexos|zimaos|zimacube|zimaboard|casaos|mycloud|wdmycloud|linkstation|terastation|readynas|drobo|thecus|hikstorage|hiknas|lenovonas|shiguangwu|(?:^|[-_\s.])nas\d*(?:$|[-_\s.])|(?:home|my|mini|diy|black|wd)nas\d*\b|群晖|黑群|威联通|极空间|绿联|飞牛|铁威马|爱速特|海康存储|联想个人云|拾光坞|私有云|家庭存储|个人云/;
  const DEV_NET_SW_RE =
    /(?:^|[-_\s.])(switch|sw-?\d+|usw|crs\d+|css\d+|sg\d{3,4}|tl-sg|gs\d{3,4}|poe-?sw)[a-z0-9-]*\b|交换机/;
  const DEV_SMART_SW_EXCL_RE =
    /tuya|aqara|mijia|miio|esp|sonoff|zigbee|wall|light/;
  const DEV_ROUTER_RE =
    /openwrt|immortalwrt|istoreos|ikuai|routeros|mikrotik|unifi|ubnt|\buap\b|u6-|u7-|merlin|asuswrt|padavan|opnsense|pfsense|vyos|\bros\b|mesh|deco|orbi|velop|eero|tplink|tp-?link|ruijie|reyee|h3c|gl-?inet|router|gateway|旁路由|路由|网关|(?:^|[-_\s.])ap[-_\d]/;
  const DEV_SERVER_RE =
    /(?:^|[-_\s.])(pve|proxmox|esxi|vmware|vcenter|hyperv|server|srv|node\d*|k8s|k3s|docker|portainer|homelab|homeassistant|hass|hassio|ubuntu-?ser|ubuntu-?srv|debian|centos|rocky|alma|alpine|nixos|freebsd|armbian|raspi|raspberrypi|orangepi|nanopi)(?:$|[-_\s.\d])|服务器|宿主机|虚拟机/;
  const DEV_PRINTER_RE =
    /printer|print|epson|canon|brother|hp-?laser|laserjet|deskjet|officejet|envy-?\d|pantum|xerox|ricoh|kyocera|lexmark|打印/;
  const DEV_CAMERA_RE =
    /(?:^|[-_\s.])(cam|camera|ipc|ipcam|nvr|dvr|cctv|doorbell|ring|nest-?cam|wyze|reolink|ezviz|imou|hikvision|dahua|uniview|tapo-?c|chuangmi|mijia-?cam)\b|camera|webcam|摄像|监控|门铃/;
  const DEV_SPEAKER_RE =
    /homepod|sonos|echo|alexa|speaker|soundbar|bose|harman|marshall|jbl|xiaoai|tmall-?genie|xiaodu|音箱|音响|小爱|天猫精灵|小度/;
  const DEV_TV_RE =
    /apple-?\s*tv|(?:^|[-_\s.])tv(?:$|[-_\s.\d])|smarttv|bravia|webos|tizen|hisense|tcl|shield|chromecast|firetv|roku|zidoo|kodi|mi-?box|xiaomi-?tv|xgimi|jmgo|dangbei|projector|电视|投影|盒子|机顶盒|芝杜|极米|坚果|当贝/;
  const DEV_IOT_RE =
    /esp[0-9]|espressif|tuya|mijia|miio|aqara|yeelight|yeelink|lumi|sonoff|shelly|zigbee|matter|homekit|\bhue\b|smart|plug|bulb|lamp|(?:^|[-_\s.])light|ceiling|switch|relay|sensor|thermostat|aircon|(?:^|[-_\s.])ac-|fridge|washer|dryer|dishwasher|cooker|kettle|purifier|humidifier|(?:^|[-_\s.])fan\b|curtain|(?:^|[-_\s.])lock\b|vacuum|roborock|dreame|ecovacs|narwal|haier|midea|gree|\baux\b|panasonic|\biot\b|家电|空调|冰箱|洗衣机|烘干|电饭煲|扫地|净水|加湿|净化|窗帘|门锁|灯|插座|开关/;
  const DEV_TABLET_RE =
    /ipad|matepad|galaxy-?tab|mipad|redmipad|xiaoxin-?pad|tablet|\bpad\b|kindle|boox|remarkable|平板/;
  const DEV_LAPTOP_RE =
    /macbook|matebook|magicbook|thinkpad|ideapad|thinkbook|surface|zenbook|vivobook|probook|elitebook|latitude|inspiron|\bxps\b|gram\d*|yoga|legion|rog-?zephyrus|alienware|razer-?blade|chromebook|laptop|notebook|ultrabook|笔记本/;
  const DEV_DESKTOP_RE =
    /imac|mac-?mini|mac-?studio|mac-?pro|desktop|workstation|\bpc\b|win\d|windows|ubuntu|fedora|arch|nuc\d*|beelink|minisforum|optiplex|thinkcentre|台式|电脑|工作站|工作台/;
  const DEV_PHONE_RE =
    /iphone|android|pixel|redmi|xiaomi|(?:^|[-_\s.])mi[-_\d]|poco|huawei|honor|oppo|vivo|iqoo|realme|oneplus|galaxy|sm-[gsafmn]|nothing-?phone|xperia|meizu|nubia|moto|phone|mobile|手机/;
  function deviceKind(c) {
    const name = String(c?.name || "").toLowerCase();
    const mac = String(c?.mac || "")
      .trim()
      .toUpperCase()
      .replace(/-/g, ":");
    if (DEV_WATCH_RE.test(name)) return "watch";
    if (DEV_GAME_RE.test(name)) return "game";
    if (DEV_SWITCH_WORD_RE.test(name) && !DEV_NON_GAME_SW_RE.test(name))
      return "game";
    if (NAS_OUI_RE.test(mac) || DEV_NAS_RE.test(name)) return "nas";
    if (DEV_NET_SW_RE.test(name) && !DEV_SMART_SW_EXCL_RE.test(name))
      return "switch";
    if (DEV_ROUTER_RE.test(name)) return "router";
    if (DEV_SERVER_RE.test(name) || SERVER_OUI_RE.test(mac)) return "server";
    if (DEV_PRINTER_RE.test(name)) return "printer";
    if (DEV_CAMERA_RE.test(name)) return "camera";
    if (DEV_SPEAKER_RE.test(name)) return "speaker";
    if (DEV_TV_RE.test(name)) return "tv";
    if (DEV_IOT_RE.test(name)) return "iot";
    if (DEV_TABLET_RE.test(name)) return "tablet";
    if (DEV_LAPTOP_RE.test(name)) return "laptop";
    if (DEV_DESKTOP_RE.test(name)) return "desktop";
    if (DEV_PHONE_RE.test(name)) return "phone";
    return "generic";
  }
  function hwDeviceSvg(kind) {
    if (kind === "game") {
      return (
        '<svg class="sil-ico hw-ico" viewBox="0 0 34 26" width="30" height="23" aria-hidden="true">' +
        '<path d="M9.5 6.5h15c3.4 0 5.6 2.8 6.4 8.5.4 3.1-1.3 5.5-3.8 5.5-1.5 0-2.6-.9-3.9-2.5-.8-1-1.6-1.4-2.8-1.4h-6.8c-1.2 0-2 .4-2.8 1.4-1.3 1.6-2.4 2.5-3.9 2.5-2.5 0-4.2-2.4-3.8-5.5.8-5.7 3-8.5 6.4-8.5Z" class="m-body"/>' +
        '<rect x="7.5" y="9" width="19" height="6.2" rx="3.1" class="m-glass"/>' +
        '<path d="M11.6 10.4v3.4M9.9 12.1h3.4" stroke="#60a5fa" stroke-width="1.5" stroke-linecap="round"/>' +
        '<circle cx="22.8" cy="11.1" r="1.15" fill="#fb7185"/>' +
        '<circle cx="24.6" cy="12.9" r="1.15" fill="#34d399"/>' +
        '<circle cx="21" cy="12.9" r="1.15" fill="#fbbf24"/>' +
        '<circle cx="22.8" cy="14.4" r="1.15" fill="#38bdf8"/></svg>'
      );
    }
    if (kind === "watch") {
      return (
        '<svg class="sil-ico hw-ico" viewBox="0 0 24 32" width="22" height="29" aria-hidden="true">' +
        '<rect x="7.5" y="1.5" width="9" height="6" rx="2" class="m-body"/>' +
        '<rect x="7.5" y="24.5" width="9" height="6" rx="2" class="m-body"/>' +
        '<rect x="4" y="6.5" width="16" height="19" rx="4.6" class="m-body"/>' +
        '<rect x="6.2" y="8.8" width="11.6" height="14.4" rx="2.8" class="m-glass"/>' +
        '<rect x="20.4" y="12.2" width="1.8" height="4.4" rx=".8" fill="#e5be67"/>' +
        '<path d="M12 12.6v3.6l2.6 1.4" stroke="#34d399" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<circle cx="12" cy="16.2" r="1.1" fill="#38bdf8"/></svg>'
      );
    }
    if (kind === "phone") {
      return (
        '<svg class="sil-ico hw-ico" viewBox="0 0 22 30" width="20" height="28" aria-hidden="true">' +
        '<rect x="3" y="2" width="16" height="26" rx="4" class="m-body"/>' +
        '<rect x="5" y="4.4" width="12" height="21.2" rx="2.2" class="m-glass"/>' +
        '<rect x="8.8" y="5.8" width="4.4" height="1.3" rx=".65" fill="#64748b"/>' +
        '<path d="M7.5 12h7M7.5 15h4.5" stroke="#60a5fa" stroke-width="1.4" stroke-linecap="round" opacity=".85"/>' +
        '<rect x="8.5" y="23.4" width="5" height="1" rx=".5" fill="#94a3b8"/></svg>'
      );
    }
    if (kind === "tablet") {
      return (
        '<svg class="sil-ico hw-ico" viewBox="0 0 32 26" width="29" height="24" aria-hidden="true">' +
        '<rect x="2.5" y="3" width="27" height="20" rx="3.8" class="m-body"/>' +
        '<rect x="5" y="5.4" width="22" height="15.2" rx="2" class="m-glass"/>' +
        '<path d="M8.5 10.5h9M8.5 14h6" stroke="#38bdf8" stroke-width="1.5" stroke-linecap="round" opacity=".9"/>' +
        '<circle cx="25.2" cy="13" r="1" fill="#94a3b8"/></svg>'
      );
    }
    if (kind === "nas") {
      return (
        '<svg class="sil-ico hw-ico" viewBox="0 0 30 30" width="28" height="28" aria-hidden="true">' +
        '<rect x="5" y="26.2" width="4" height="2" rx=".8" class="m-cut"/>' +
        '<rect x="21" y="26.2" width="4" height="2" rx=".8" class="m-cut"/>' +
        '<rect x="2.5" y="2.5" width="25" height="24.2" rx="3.8" class="m-body"/>' +
        '<rect x="5.4" y="5.4" width="5.2" height="15.2" rx="1.4" class="m-glass"/>' +
        '<rect x="12.4" y="5.4" width="5.2" height="15.2" rx="1.4" class="m-glass"/>' +
        '<rect x="19.4" y="5.4" width="5.2" height="15.2" rx="1.4" class="m-glass"/>' +
        '<path d="M6.8 8.3h2.4M13.8 8.3h2.4M20.8 8.3h2.4" stroke="#e5be67" stroke-width="1.35" stroke-linecap="round"/>' +
        '<path d="M6.8 11.1h2.4M13.8 11.1h2.4M20.8 11.1h2.4" stroke="#64748b" stroke-width="1.1" stroke-linecap="round" opacity=".75"/>' +
        '<circle cx="8" cy="18.3" r="1.05" fill="#34d399"/>' +
        '<circle cx="15" cy="18.3" r="1.05" fill="#34d399"/>' +
        '<circle cx="22" cy="18.3" r="1.05" fill="#fbbf24"/>' +
        '<circle cx="23.2" cy="23.7" r="1.3" fill="#38bdf8"/>' +
        '<rect x="5.6" y="23" width="6.2" height="1.4" rx=".7" class="m-cut"/></svg>'
      );
    }
    if (kind === "server") {
      return (
        '<svg class="sil-ico hw-ico" viewBox="0 0 28 32" width="25" height="29" aria-hidden="true">' +
        '<rect x="3.5" y="2" width="21" height="28" rx="3.4" class="m-body"/>' +
        '<rect x="6" y="4.8" width="16" height="5.6" rx="1.5" class="m-glass"/>' +
        '<rect x="6" y="12.2" width="16" height="5.6" rx="1.5" class="m-glass"/>' +
        '<rect x="6" y="19.6" width="16" height="5.6" rx="1.5" class="m-glass"/>' +
        '<path d="M8.4 7.6h6.2M8.4 15h6.2M8.4 22.4h6.2" stroke="#60a5fa" stroke-width="1.4" stroke-linecap="round"/>' +
        '<circle cx="19.2" cy="7.6" r="1.2" fill="#34d399"/>' +
        '<circle cx="19.2" cy="15" r="1.2" fill="#38bdf8"/>' +
        '<circle cx="19.2" cy="22.4" r="1.2" fill="#fbbf24"/>' +
        '<path d="M9.5 27.6h9" stroke="#94a3b8" stroke-width="1.3" stroke-linecap="round" opacity=".75"/></svg>'
      );
    }
    if (kind === "router") {
      return (
        '<svg class="sil-ico hw-ico" viewBox="0 0 34 30" width="30" height="26" aria-hidden="true">' +
        '<path d="M10.2 14.2 8 4.8M23.8 14.2 26 4.8" class="m-stroke" stroke-width="2.1" stroke-linecap="round"/>' +
        '<circle cx="8" cy="4.4" r="1.35" fill="#38bdf8"/>' +
        '<circle cx="26" cy="4.4" r="1.35" fill="#38bdf8"/>' +
        '<path d="M13.6 8.2a5.2 5.2 0 0 1 6.8 0" fill="none" stroke="#60a5fa" stroke-width="1.4" stroke-linecap="round" opacity=".9"/>' +
        '<path d="M15.4 10.6a2.6 2.6 0 0 1 3.2 0" fill="none" stroke="#34d399" stroke-width="1.35" stroke-linecap="round"/>' +
        '<rect x="3" y="13.8" width="28" height="11.4" rx="3.4" class="m-body"/>' +
        '<rect x="6" y="16.8" width="22" height="5.4" rx="1.8" class="m-glass"/>' +
        '<circle cx="9.5" cy="19.5" r="1.35" fill="#34d399"/>' +
        '<circle cx="13.8" cy="19.5" r="1.35" fill="#38bdf8"/>' +
        '<circle cx="18.1" cy="19.5" r="1.35" fill="#38bdf8"/>' +
        '<circle cx="22.4" cy="19.5" r="1.35" fill="#fbbf24"/></svg>'
      );
    }
    if (kind === "switch") {
      return (
        '<svg class="sil-ico hw-ico" viewBox="0 0 34 30" width="30" height="26" aria-hidden="true">' +
        '<path d="M8 7.4h16.5m0 0-2.8-2.6m2.8 2.6-2.8 2.6" fill="none" stroke="#38bdf8" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<path d="M26 12.6H9.5m0 0 2.8-2.6m-2.8 2.6 2.8 2.6" fill="none" stroke="#60a5fa" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<rect x="2.5" y="17.4" width="29" height="9.4" rx="3" class="m-body"/>' +
        '<rect x="5.4" y="20" width="23.2" height="4.4" rx="1.4" class="m-glass"/>' +
        '<rect x="7.4" y="21.1" width="3.2" height="2.2" rx=".7" fill="#34d399"/>' +
        '<rect x="12.2" y="21.1" width="3.2" height="2.2" rx=".7" fill="#34d399"/>' +
        '<rect x="17" y="21.1" width="3.2" height="2.2" rx=".7" fill="#fbbf24"/>' +
        '<rect x="21.8" y="21.1" width="3.2" height="2.2" rx=".7" fill="#64748b"/></svg>'
      );
    }
    if (kind === "speaker") {
      return (
        '<svg class="sil-ico hw-ico" viewBox="0 0 26 30" width="24" height="28" aria-hidden="true">' +
        '<rect x="4.5" y="2.8" width="17" height="24.4" rx="6.2" class="m-body"/>' +
        '<ellipse cx="13" cy="6.4" rx="4.6" ry="1.45" fill="none" stroke="#38bdf8" stroke-width="1.35"/>' +
        '<rect x="7" y="10" width="12" height="14.4" rx="3.8" class="m-glass"/>' +
        '<circle cx="13" cy="18.6" r="3.4" fill="none" stroke="#a78bfa" stroke-width="1.45"/>' +
        '<circle cx="13" cy="18.6" r="1.2" fill="#e5be67"/>' +
        '<circle cx="13" cy="12.7" r="1.25" fill="#60a5fa"/></svg>'
      );
    }
    if (kind === "camera") {
      return (
        '<svg class="sil-ico hw-ico" viewBox="0 0 30 30" width="27" height="27" aria-hidden="true">' +
        '<path d="M12.2 19.6h5.6l1.2 4.2h-8z" class="m-body"/>' +
        '<rect x="7.5" y="23.4" width="15" height="3.2" rx="1.6" class="m-body"/>' +
        '<circle cx="15" cy="12" r="8.6" class="m-body"/>' +
        '<circle cx="15" cy="12" r="5.3" class="m-glass"/>' +
        '<circle cx="15" cy="12" r="2.2" fill="none" stroke="#38bdf8" stroke-width="1.4"/>' +
        '<circle cx="13.9" cy="10.9" r=".95" fill="#e0f2fe"/>' +
        '<circle cx="20.4" cy="7.6" r="1.25" fill="#fb7185"/></svg>'
      );
    }
    if (kind === "printer") {
      return (
        '<svg class="sil-ico hw-ico" viewBox="0 0 32 30" width="29" height="27" aria-hidden="true">' +
        '<rect x="9" y="3" width="14" height="7" rx="1.5" class="m-paper"/>' +
        '<rect x="3" y="9" width="26" height="12" rx="3.2" class="m-body"/>' +
        '<rect x="6.5" y="15.2" width="19" height="3.4" rx="1.2" class="m-glass"/>' +
        '<circle cx="24.2" cy="12.2" r="1.25" fill="#34d399"/>' +
        '<circle cx="20.6" cy="12.2" r="1.1" fill="#fbbf24"/>' +
        '<rect x="9" y="17" width="14" height="9.8" rx="1.5" class="m-paper"/>' +
        '<path d="M12 20.4h8M12 23.2h5.4" class="m-ink-line" stroke-width="1.45" stroke-linecap="round"/></svg>'
      );
    }
    if (kind === "tv") {
      return (
        '<svg class="sil-ico hw-ico" viewBox="0 0 32 30" width="28" height="26" aria-hidden="true">' +
        '<rect x="3" y="4.5" width="26" height="16.5" rx="3" class="m-body"/>' +
        '<rect x="5.5" y="7" width="21" height="11.5" rx="1.4" class="m-glass"/>' +
        '<polygon points="14,10.2 19.2,12.8 14,15.4" fill="#a78bfa"/>' +
        '<path d="M11 24.5h10M16 21v3.5" class="m-stroke" stroke-width="2" stroke-linecap="round"/></svg>'
      );
    }
    if (kind === "iot") {
      return (
        '<svg class="sil-ico hw-ico" viewBox="0 0 32 30" width="28" height="26" aria-hidden="true">' +
        '<path d="M5 13.8 16 4.5l11 9.3V24a2.5 2.5 0 0 1-2.5 2.5h-17A2.5 2.5 0 0 1 5 24V13.8Z" class="m-body"/>' +
        '<rect x="9.5" y="13.5" width="13" height="9.5" rx="2.4" class="m-glass"/>' +
        '<path d="M13.2 17.6a3.8 3.8 0 0 1 5.6 0" fill="none" stroke="#34d399" stroke-width="1.6" stroke-linecap="round"/>' +
        '<circle cx="16" cy="20.4" r="1.4" fill="#38bdf8"/></svg>'
      );
    }
    if (kind === "desktop") {
      return (
        '<svg class="sil-ico hw-ico" viewBox="0 0 34 30" width="30" height="26" aria-hidden="true">' +
        '<path d="M12.2 19.8v4.6M7.8 24.8h8.8" class="m-stroke" stroke-width="1.9" stroke-linecap="round"/>' +
        '<rect x="2" y="4.5" width="20.5" height="15.2" rx="2.6" class="m-body"/>' +
        '<rect x="4.3" y="6.8" width="15.9" height="10.6" rx="1.3" class="m-glass"/>' +
        '<path d="M7 10.6h6.8M7 13.4h4.2" stroke="#60a5fa" stroke-width="1.45" stroke-linecap="round"/>' +
        '<rect x="24.5" y="6" width="7.5" height="19" rx="2.1" class="m-body"/>' +
        '<rect x="26.4" y="8.5" width="3.7" height="9.2" rx="1" class="m-glass"/>' +
        '<path d="M27.4 11h1.7M27.4 13.4h1.7" stroke="#e5be67" stroke-width="1.15" stroke-linecap="round"/>' +
        '<circle cx="28.25" cy="21.6" r="1.25" fill="#34d399"/></svg>'
      );
    }
    if (kind === "laptop") {
      return (
        '<svg class="sil-ico hw-ico" viewBox="0 0 34 30" width="30" height="26" aria-hidden="true">' +
        '<rect x="4" y="4" width="26" height="17" rx="3" class="m-body"/>' +
        '<rect x="6.5" y="6.5" width="21" height="12" rx="1.5" class="m-glass"/>' +
        '<path d="M9.5 11.2h8.5M9.5 14.2h5.2" stroke="#38bdf8" stroke-width="1.5" stroke-linecap="round" opacity=".9"/>' +
        '<path d="M2 23.2h30a1.2 1.2 0 0 1-1.2 1.8H3.2A1.2 1.2 0 0 1 2 23.2Z" class="m-body"/>' +
        '<rect x="13.5" y="22.8" width="7" height="1.2" rx=".6" class="m-cut"/>' +
        '<circle cx="27.5" cy="19.2" r="1" fill="#34d399"/></svg>'
      );
    }
    // Generic / unrecognized network endpoint node
    return (
      '<svg class="sil-ico hw-ico" viewBox="0 0 28 28" width="26" height="26" aria-hidden="true">' +
      '<path d="M14 2.5v3M14 22.5v3M2.5 14h3M22.5 14h3" class="m-stroke" stroke-width="1.65" stroke-linecap="round"/>' +
      '<rect x="5" y="5" width="18" height="18" rx="4.8" class="m-body"/>' +
      '<rect x="8.2" y="8.2" width="11.6" height="11.6" rx="2.8" class="m-glass"/>' +
      '<circle cx="14" cy="14" r="2.7" fill="none" stroke="#60a5fa" stroke-width="1.55"/>' +
      '<circle cx="14" cy="14" r="1.15" fill="#34d399"/></svg>'
    );
  }
  function hwServiceSvg(s, suffix = "") {
    const up = !!s.up;
    const dim = "#7b8ba3";
    const led = up ? "#34d399" : "var(--led-off)";
    const nm = String(s.name || "").toLowerCase();
    // 1a. OpenClash (faithful official sitting cat silhouette + button eyes & ω mouth)
    if (nm === "openclash") {
      const gradId = suffix ? "oc-cat-g-" + suffix : "oc-cat-g";
      const bodyFill = up ? "url(#" + gradId + ")" : dim;
      const eyeFill = up ? "#ffffff" : "#e2e8f0";
      return (
        '<svg class="sil-ico hw-ico" viewBox="0 0 64 64" width="29" height="29" aria-hidden="true">' +
        '<defs><linearGradient id="' + gradId + '" x1="0" y1="0" x2=".15" y2="1">' +
        '<stop offset="0%" stop-color="var(--oc-cat-top, #1e4b84)"/>' +
        '<stop offset="100%" stop-color="var(--oc-cat-bot, #0b1f40)"/>' +
        "</linearGradient></defs>" +
        '<path d="M17.2 50.2 C9.2 50.2 7.8 43.2 12.6 39.6" fill="none" stroke="' +
        bodyFill +
        '" stroke-width="3.2" stroke-linecap="round"/>' +
        '<path d="M16.4 51.8 C17.6 37 19.6 22 21.8 11.4 C22.1 10 23.4 9.7 24.3 10.9 L28.6 17.3 C32.1 16.1 35.9 16.1 39.4 17.3 L43.7 10.9 C44.6 9.7 45.9 10 46.2 11.4 C48.4 22 50.4 37 51.6 51.8 C40.5 52.8 27.5 52.8 16.4 51.8 Z" fill="' +
        bodyFill +
        '"/>' +
        '<circle cx="26.4" cy="27.2" r="2.35" fill="' +
        eyeFill +
        '"/><circle cx="41.6" cy="27.2" r="2.35" fill="' +
        eyeFill +
        '"/>' +
        '<path d="M31.8 31.8 Q32.9 33 34 31.5 Q35.1 33 36.2 31.8" fill="none" stroke="' +
        eyeFill +
        '" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<circle cx="53.5" cy="14" r="4.4" fill="' +
        led +
        '"/></svg>'
      );
    }
    // 1b. Other Proxy / Routing Cores (Mihomo / Nikki / PassWall / HomeProxy / sing-box / Xray / V2Ray)
    if (/^(mihomo|nikki|passwall|passwall2|homeproxy|sing-box|xray|v2ray)$/.test(nm)) {
      const c1 = up ? "#8b5cf6" : dim,
        c2 = up ? "#38bdf8" : dim,
        gold = up ? "#e5be67" : dim;
      return (
        '<svg class="sil-ico hw-ico" viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">' +
        '<path d="M16 2.5 27.5 9.2v13.6L16 29.5 4.5 22.8V9.2L16 2.5Z" class="m-body"/>' +
        '<path d="M16 6.2 24.2 11v10L16 25.8 7.8 21V11L16 6.2Z" class="m-glass"/>' +
        '<path d="M8.8 11.6 16 15.8l7.2-4.2M16 15.8v9.2" stroke="' +
        c1 +
        '" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<path d="M12.2 13.6 16 11.4l3.8 2.2" stroke="' +
        c2 +
        '" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<circle cx="16" cy="15.8" r="1.6" fill="' +
        gold +
        '"/><circle cx="24.6" cy="8.2" r="2.2" fill="' +
        led +
        '"/></svg>'
      );
    }
    // 2. WireGuard (authentic coiled dragon silhouette + live status dot)
    if (s.tunnel || nm === "wireguard") {
      const c = up ? "#e11d48" : dim;
      return (
        '<svg class="sil-ico hw-ico" viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">' +
        '<g transform="translate(3.4 2.8) scale(1.06)" opacity="' +
        (up ? "1" : ".62") +
        '"><path fill="' +
        c +
        '" d="M8.155 7.576c2.4-1.47 5.469-.571 6.618 1.638.218.419.246 1.063.108 1.503-.477 1.516-1.601 2.366-3.145 2.728.455-.39.817-.832.933-1.442a2.112 2.112 0 0 0-.364-1.677 2.14 2.14 0 0 0-2.465-.75c-.95.36-1.47 1.228-1.377 2.294.087.99.839 1.632 2.245 1.876-.21.111-.372.193-.53.281a5.113 5.113 0 0 0-1.644 1.43c-.143.192-.24.208-.458.075-2.827-1.729-3.009-6.067.078-7.956zM6.04 18.258c-.455.116-.895.286-1.359.438.227-1.532 2.021-2.943 3.539-2.782a3.91 3.91 0 0 0-.74 2.072c-.504.093-.98.155-1.44.272zM15.703 3.3c.448.017.898.01 1.347.02a2.324 2.324 0 0 1 .334.047 3.249 3.249 0 0 1-.34.434c-.16.15-.341.296-.573.069-.055-.055-.187-.042-.283-.044-.447-.005-.894-.02-1.34-.003a8.323 8.323 0 0 0-1.154.118c-.072.013-.178.25-.146.338.078.207.191.435.359.567.619.49 1.277.928 1.9 1.413.604.472 1.167.99 1.51 1.7.446.928.46 1.9.267 2.877-.322 1.63-1.147 2.98-2.483 3.962-.538.395-1.205.62-1.821.903-.543.25-1.1.465-1.644.712-.98.446-1.53 1.51-1.369 2.615.149 1.015 1.04 1.862 2.059 2.037 1.223.21 2.486-.586 2.785-1.83.336-1.397-.423-2.646-1.845-3.024l-.256-.066c.38-.17.708-.291 1.012-.458q.793-.437 1.558-.925c.15-.096.231-.096.36.014.977.846 1.56 1.898 1.724 3.187.27 2.135-.74 4.096-2.646 5.101-2.948 1.555-6.557-.215-7.208-3.484-.558-2.8 1.418-5.34 3.797-5.83 1.023-.211 1.958-.637 2.685-1.425.47-.508.697-.944.775-1.141a3.165 3.165 0 0 0 .217-1.158 2.71 2.71 0 0 0-.237-.992c-.248-.566-1.2-1.466-1.435-1.656l-2.24-1.754c-.079-.065-.168-.06-.36-.047-.23.016-.815.048-1.067-.018.204-.155.76-.38 1-.56-.726-.49-1.554-.314-2.315-.46.176-.328 1.046-.831 1.541-.888a7.323 7.323 0 0 0-.135-.822c-.03-.111-.154-.22-.263-.283-.262-.154-.541-.281-.843-.434a1.755 1.755 0 0 1 .906-.28 3.385 3.385 0 0 1 .908.088c.54.123.97.042 1.399-.324-.338-.136-.676-.26-1.003-.407a9.843 9.843 0 0 1-.942-.493c.85.118 1.671.437 2.54.32l.022-.118-2.018-.47c1.203-.11 2.323-.128 3.384.388.299.146.61.266.897.432.14.08.233.24.348.365.09.098.164.23.276.29.424.225.89.234 1.366.223l.01-.16c.479.15 1.017.702 1.017 1.105-.776 0-1.55-.003-2.325.004-.083 0-.165.061-.247.094.078.046.155.128.235.131z"/></g>' +
        '<circle cx="26" cy="25.5" r="2.5" fill="' +
        led +
        '"/></svg>'
      );
    }
    // 3. AdGuard Home / banIP / CrowdSec (sculpted shield with crisp emerald check)
    if (nm === "adguardhome" || nm === "banip" || nm === "crowdsec") {
      const accent =
        nm === "banip" || nm === "crowdsec"
          ? up
            ? "#fbbf24"
            : dim
          : up
            ? "#34d399"
            : dim;
      return (
        '<svg class="sil-ico hw-ico" viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">' +
        '<path d="M16 3 26.5 7.4v7.8c0 6.5-4.4 11.2-10.5 13.6C9.9 26.4 5.5 21.7 5.5 15.2V7.4L16 3Z" class="m-body"/>' +
        '<path d="M16 6.2 23.6 9.4v5.8c0 4.8-3.2 8.4-7.6 10.3-4.4-1.9-7.6-5.5-7.6-10.3V9.4L16 6.2Z" class="m-glass"/>' +
        '<path d="M11.6 15.8 14.7 19l5.8-6.2" stroke="' +
        accent +
        '" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
      );
    }
    // 4. SmartDNS / MosDNS (precision twin-band DNS crystal resolver)
    if (nm === "smartdns" || nm === "mosdns") {
      const c1 = up ? "#38bdf8" : dim,
        c2 = up ? "#e5be67" : dim;
      return (
        '<svg class="sil-ico hw-ico" viewBox="0 0 32 30" width="28" height="26" aria-hidden="true">' +
        '<rect x="2.5" y="4" width="27" height="9.2" rx="2.8" class="m-body"/>' +
        '<rect x="2.5" y="16.8" width="27" height="9.2" rx="2.8" class="m-body"/>' +
        '<rect x="5.5" y="6.6" width="21" height="4" rx="1.4" class="m-glass"/>' +
        '<rect x="5.5" y="19.4" width="21" height="4" rx="1.4" class="m-glass"/>' +
        '<circle cx="8.6" cy="8.6" r="1.3" fill="' +
        led +
        '"/><path d="M12.2 8.6h11.2" stroke="' +
        c2 +
        '" stroke-width="1.55" stroke-linecap="round"/>' +
        '<circle cx="8.6" cy="21.4" r="1.3" fill="' +
        c1 +
        '"/><path d="M12.2 21.4h8.6" stroke="' +
        c1 +
        '" stroke-width="1.55" stroke-linecap="round"/></svg>'
      );
    }
    // 5. dnsmasq (DNS + DHCP network resolver tag)
    if (nm === "dnsmasq") {
      const c1 = up ? "#3b82f6" : dim,
        c2 = up ? "#34d399" : dim;
      return (
        '<svg class="sil-ico hw-ico" viewBox="0 0 32 30" width="28" height="26" aria-hidden="true">' +
        '<rect x="3" y="5" width="26" height="14" rx="3.4" class="m-body"/>' +
        '<rect x="6" y="8" width="20" height="8" rx="1.8" class="m-glass"/>' +
        '<circle cx="9.6" cy="12" r="1.5" fill="' +
        led +
        '"/><path d="M13.2 12h9.4" stroke="' +
        c1 +
        '" stroke-width="1.7" stroke-linecap="round"/>' +
        '<path d="M10 19v5.5M16 19v5.5M22 19v5.5" stroke="' +
        c2 +
        '" stroke-width="1.6" stroke-linecap="round"/>' +
        '<circle cx="10" cy="25.5" r="1.8" fill="' +
        c1 +
        '"/><circle cx="16" cy="25.5" r="1.8" fill="' +
        c2 +
        '"/><circle cx="22" cy="25.5" r="1.8" fill="' +
        (up ? "#a78bfa" : dim) +
        '"/></svg>'
      );
    }
    // 6. odhcpd (IPv6 prefix / lease dual-node badge)
    if (nm === "odhcpd") {
      const c1 = up ? "#6366f1" : dim,
        c2 = up ? "#38bdf8" : dim;
      return (
        '<svg class="sil-ico hw-ico" viewBox="0 0 32 30" width="28" height="26" aria-hidden="true">' +
        '<rect x="3" y="6" width="26" height="18" rx="4.5" class="m-body"/>' +
        '<rect x="6" y="9" width="20" height="12" rx="2.4" class="m-glass"/>' +
        '<path d="M10 12.6v4.8M13.5 12.6l2.3 4.8 2.3-4.8M22 12.6a2.4 2.4 0 1 0 0 4.8 1.5 1.5 0 0 0 0-3" fill="none" stroke="' +
        c2 +
        '" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<circle cx="25.8" cy="7.2" r="2.2" fill="' +
        (up ? c1 : dim) +
        '"/></svg>'
      );
    }
    // 7. Solstice Traffic (3-way traffic spectrum bars)
    if (nm === "solstice-traffic") {
      return (
        '<svg class="sil-ico hw-ico" viewBox="0 0 32 30" width="28" height="26" aria-hidden="true">' +
        '<rect x="3" y="4.5" width="26" height="21" rx="4.5" class="m-body"/>' +
        '<rect x="6" y="7.5" width="20" height="15" rx="2.4" class="m-glass"/>' +
        '<rect x="9" y="14.5" width="3.4" height="5.5" rx="1.2" fill="' +
        (up ? "#34d399" : dim) +
        '"/><rect x="14.3" y="10.2" width="3.4" height="9.8" rx="1.2" fill="' +
        (up ? "#38bdf8" : dim) +
        '"/><rect x="19.6" y="12.5" width="3.4" height="7.5" rx="1.2" fill="' +
        (up ? "#a78bfa" : dim) +
        '"/></svg>'
      );
    }
    // 8. sysntpd / NTP (precision circular chronometer)
    if (nm === "sysntpd" || nm === "chronyd") {
      return (
        '<svg class="sil-ico hw-ico" viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">' +
        '<circle cx="16" cy="16" r="12.5" class="m-body"/>' +
        '<circle cx="16" cy="16" r="9.4" class="m-glass"/>' +
        '<path d="M16 10.2v6l4.2 2.4" stroke="' +
        (up ? "#fbbf24" : dim) +
        '" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<circle cx="16" cy="16" r="1.4" fill="' +
        (up ? "#38bdf8" : dim) +
        '"/></svg>'
      );
    }
    // 9. uhttpd / nginx / haproxy / caddy (precision web globe)
    if (nm === "uhttpd" || nm === "nginx" || nm === "haproxy" || nm === "caddy") {
      const c1 = up ? "#38bdf8" : dim,
        c2 = up ? "#34d399" : dim;
      return (
        '<svg class="sil-ico hw-ico" viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">' +
        '<circle cx="16" cy="16" r="12.2" class="m-body"/>' +
        '<circle cx="16" cy="16" r="9.2" class="m-glass"/>' +
        '<ellipse cx="16" cy="16" rx="4.4" ry="9" fill="none" stroke="' +
        c1 +
        '" stroke-width="1.4"/><path d="M7.2 16h17.6M9 11.8h14M9 20.2h14" stroke="' +
        c1 +
        '" stroke-width="1.35" stroke-linecap="round" opacity=".88"/>' +
        '<circle cx="24.5" cy="7.8" r="2.3" fill="' +
        (up ? c2 : dim) +
        '"/></svg>'
      );
    }
    // 10. dropbear / sshd / ttyd (brushed terminal console >_)
    if (nm === "dropbear" || nm === "sshd" || nm === "ttyd") {
      const c1 = up ? (nm === "ttyd" ? "#38bdf8" : "#34d399") : dim,
        c2 = up ? (nm === "ttyd" ? "#a78bfa" : "#e5be67") : dim;
      return (
        '<svg class="sil-ico hw-ico" viewBox="0 0 32 28" width="28" height="25" aria-hidden="true">' +
        '<rect x="2.5" y="4" width="27" height="20" rx="4.2" class="m-body"/>' +
        '<rect x="5.5" y="7" width="21" height="14" rx="2.2" class="m-glass"/>' +
        '<path d="m9.5 11.2 3.8 2.8-3.8 2.8" fill="none" stroke="' +
        c1 +
        '" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<path d="M15.8 16.8h6" stroke="' +
        c2 +
        '" stroke-width="1.9" stroke-linecap="round"/></svg>'
      );
    }
    // 10b. ACME (SSL certificate card with emerald lock seal)
    if (nm === "acme") {
      const c1 = up ? "#34d399" : dim,
        c2 = up ? "#38bdf8" : dim;
      return (
        '<svg class="sil-ico hw-ico" viewBox="0 0 32 30" width="28" height="26" aria-hidden="true">' +
        '<rect x="2.5" y="4" width="27" height="20" rx="4.2" class="m-body"/>' +
        '<rect x="5.5" y="7" width="21" height="14" rx="2.2" class="m-glass"/>' +
        '<path d="M8.5 11.2h8.5M8.5 15h5.8" stroke="' +
        c2 +
        '" stroke-width="1.7" stroke-linecap="round"/>' +
        '<circle cx="21.2" cy="15.5" r="4.4" fill="' +
        c1 +
        '" fill-opacity=".22" stroke="' +
        c1 +
        '" stroke-width="1.6"/>' +
        '<path d="m19.3 15.5 1.3 1.4 2.5-2.6" fill="none" stroke="' +
        c1 +
        '" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'
      );
    }
    // 10c. DDNS (dynamic DNS sync emblem)
    if (nm === "ddns") {
      const c1 = up ? "#38bdf8" : dim,
        c2 = up ? "#34d399" : dim;
      return (
        '<svg class="sil-ico hw-ico" viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">' +
        '<circle cx="16" cy="16" r="12.2" class="m-body"/>' +
        '<circle cx="16" cy="16" r="9.2" class="m-glass"/>' +
        '<path d="M10.5 14.2A6 6 0 0 1 21 12.6M21.5 17.8A6 6 0 0 1 11 19.4" fill="none" stroke="' +
        c1 +
        '" stroke-width="1.8" stroke-linecap="round"/>' +
        '<path d="M19 10.5l2.5 2.2-3 .5M13 21.5l-2.5-2.2 3-.5" fill="none" stroke="' +
        c2 +
        '" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>'
      );
    }
    // 10d. frpc / frps / cloudflared / socat / miniupnpd (tunnel & port relay)
    if (
      nm === "frpc" ||
      nm === "frps" ||
      nm === "cloudflared" ||
      nm === "socat" ||
      nm === "miniupnpd"
    ) {
      const c1 = up ? "#60a5fa" : dim,
        c2 = up ? "#a78bfa" : dim;
      return (
        '<svg class="sil-ico hw-ico" viewBox="0 0 32 28" width="28" height="25" aria-hidden="true">' +
        '<rect x="2.5" y="4" width="27" height="20" rx="4.2" class="m-body"/>' +
        '<rect x="5.5" y="7" width="21" height="14" rx="2.2" class="m-glass"/>' +
        '<path d="M9.5 11.8h12.5m-2.6-2.4 2.8 2.4-2.8 2.4" fill="none" stroke="' +
        c1 +
        '" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<path d="M22.5 16.4H10m2.6-2.4-2.8 2.4 2.8 2.4" fill="none" stroke="' +
        c2 +
        '" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>'
      );
    }
    // 10e. SQM / MWAN3 (traffic QoS & multi-WAN equalizer)
    if (nm === "sqm" || nm === "mwan3") {
      const c1 = up ? "#38bdf8" : dim,
        c2 = up ? "#34d399" : dim,
        c3 = up ? "#fbbf24" : dim;
      return (
        '<svg class="sil-ico hw-ico" viewBox="0 0 32 28" width="28" height="25" aria-hidden="true">' +
        '<rect x="2.5" y="4" width="27" height="20" rx="4.2" class="m-body"/>' +
        '<rect x="5.5" y="7" width="21" height="14" rx="2.2" class="m-glass"/>' +
        '<path d="M10.5 18.2V9.8M16 18.2V9.8M21.5 18.2V9.8" stroke="var(--sub)" stroke-width="1.5" stroke-linecap="round" opacity=".5"/>' +
        '<circle cx="10.5" cy="12" r="2.1" fill="' + c1 + '"/>' +
        '<circle cx="16" cy="15.8" r="2.1" fill="' + c2 + '"/>' +
        '<circle cx="21.5" cy="11.5" r="2.1" fill="' + c3 + '"/></svg>'
      );
    }
    // 10f. OpenVPN (encrypted VPN tunnel padlock)
    if (nm === "openvpn") {
      const c1 = up ? "#fb923c" : dim;
      return (
        '<svg class="sil-ico hw-ico" viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">' +
        '<path d="M10.5 13.5V10a5.5 5.5 0 0 1 11 0v3.5" fill="none" stroke="' +
        c1 +
        '" stroke-width="2.2" stroke-linecap="round"/>' +
        '<rect x="6" y="13" width="20" height="14.5" rx="3.8" class="m-body"/>' +
        '<rect x="8.8" y="15.8" width="14.4" height="9" rx="2" class="m-glass"/>' +
        '<circle cx="16" cy="19.8" r="1.8" fill="' +
        led +
        '"/></svg>'
      );
    }
    // 10g. Aria2 / Transmission / qBittorrent (download tray)
    if (nm === "aria2" || nm === "transmission" || nm === "qbittorrent") {
      const c1 = up ? "#34d399" : dim,
        c2 = up ? "#38bdf8" : dim;
      return (
        '<svg class="sil-ico hw-ico" viewBox="0 0 32 28" width="28" height="25" aria-hidden="true">' +
        '<rect x="2.5" y="4" width="27" height="20" rx="4.2" class="m-body"/>' +
        '<rect x="5.5" y="7" width="21" height="14" rx="2.2" class="m-glass"/>' +
        '<path d="M16 9.5v6.8m-3.2-2.8L16 16.8l3.2-3.3" fill="none" stroke="' +
        c1 +
        '" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<path d="M10.5 18.8h11" stroke="' +
        c2 +
        '" stroke-width="1.7" stroke-linecap="round"/></svg>'
      );
    }
    // 11. Tailscale / ZeroTier (3x3 mesh node constellation)
    if (nm === "tailscale" || nm === "zerotier") {
      const onC = up ? "#38bdf8" : dim,
        dimC = up ? "#64748b" : "#475569";
      return (
        '<svg class="sil-ico hw-ico" viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">' +
        '<circle cx="8" cy="8.5" r="2.6" fill="' + dimC + '"/><circle cx="16" cy="8.5" r="2.6" fill="' + onC + '"/><circle cx="24" cy="8.5" r="2.6" fill="' + dimC + '"/>' +
        '<circle cx="8" cy="16" r="2.6" fill="' + onC + '"/><circle cx="16" cy="16" r="2.8" fill="' + led + '"/><circle cx="24" cy="16" r="2.6" fill="' + onC + '"/>' +
        '<circle cx="8" cy="23.5" r="2.6" fill="' + dimC + '"/><circle cx="16" cy="23.5" r="2.6" fill="' + onC + '"/><circle cx="24" cy="23.5" r="2.6" fill="' + dimC + '"/></svg>'
      );
    }
    // 12. Docker (stacked container silhouette)
    if (nm === "dockerd") {
      const c1 = up ? "#38bdf8" : dim,
        c2 = up ? "#60a5fa" : dim;
      return (
        '<svg class="sil-ico hw-ico" viewBox="0 0 32 28" width="28" height="25" aria-hidden="true">' +
        '<rect x="7" y="6" width="4.4" height="4" rx="1" fill="' + c1 + '"/>' +
        '<rect x="12.6" y="6" width="4.4" height="4" rx="1" fill="' + c2 + '"/>' +
        '<rect x="12.6" y="11" width="4.4" height="4" rx="1" fill="' + c1 + '"/>' +
        '<rect x="18.2" y="11" width="4.4" height="4" rx="1" fill="' + c2 + '"/>' +
        '<rect x="7" y="11" width="4.4" height="4" rx="1" fill="' + c2 + '"/>' +
        '<path d="M3.5 16.5h24.5c-.6 4.8-4.5 7.5-11 7.5-7 0-12.5-2.6-13.5-7.5Z" class="m-body"/></svg>'
      );
    }
    // 13. Samba / ksmbd / vsftpd / alist (shared brass folder)
    if (nm === "samba4" || nm === "ksmbd" || nm === "vsftpd" || nm === "alist") {
      const g = up ? "#e5be67" : dim;
      return (
        '<svg class="sil-ico hw-ico" viewBox="0 0 32 28" width="28" height="25" aria-hidden="true">' +
        '<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h6.2l2.5 2.8H26.5A2.5 2.5 0 0 1 29 10.3v11.2a2.5 2.5 0 0 1-2.5 2.5h-21A2.5 2.5 0 0 1 3 21.5v-14Z" class="m-body"/>' +
        '<rect x="6.5" y="11.5" width="19" height="9" rx="2" class="m-glass"/>' +
        '<path d="M10.5 16h11" stroke="' + g + '" stroke-width="1.8" stroke-linecap="round"/>' +
        '<circle cx="22.8" cy="16" r="1.4" fill="' + led + '"/></svg>'
      );
    }
    // Default service blade
    return (
      '<svg class="sil-ico hw-ico" viewBox="0 0 32 26" width="28" height="24" aria-hidden="true">' +
      '<rect x="2.5" y="4.5" width="27" height="17" rx="4" class="m-body"/>' +
      '<rect x="5.5" y="7.5" width="21" height="11" rx="2" class="m-glass"/>' +
      '<path d="M9 11.5h10M9 15h6.5" stroke="' +
      (up ? "#60a5fa" : dim) +
      '" stroke-width="1.6" stroke-linecap="round"/>' +
      '<circle cx="22.8" cy="11.5" r="1.4" fill="' +
      led +
      '"/></svg>'
    );
  }
  function portRate(bps) {
    if (bps == null) return "—";
    if (bps >= 1e9) return (bps / 1e9).toFixed(2) + "G";
    if (bps >= 1e6) return (bps / 1e6).toFixed(bps >= 1e8 ? 0 : 1) + "M";
    if (bps >= 1e3) return Math.round(bps / 1e3) + "K";
    return bps > 0 ? Math.round(bps) + "b" : "0";
  }
  function ethernet() {
    const entries = data.links;
    return (
      heading(
        2,
        "<small>" +
          entries.filter((p) => p.up).length +
          " / " +
          entries.length +
          t(" 在线", " up") +
          "</small>",
        data.physical ? titles[2] : t("逻辑接口", "Interfaces"),
      ) +
      '<div class="ports' +
      (entries.length > 4 ? " multi" : "") +
      '" style="--items:' +
      Math.min(6, entries.length) +
      '">' +
      entries
        .map((p, i) => {
          const cls =
            "port" +
            (p.up ? " up" : " down idle") +
            (p.up && p.active ? " active" : "") +
            (p.downgraded ? " warn" : "");
          const jack = data.physical
            ? rj45Svg(p, i)
            : '<span class="jack-logical">' + icon("net", 18) + "</span>";
          const spdTxt = portSpeed(p);
          const hasLive = p.rxBps != null || p.txBps != null;
          const stat =
            p.up === false
              ? '<span class="port-down">' +
                t("未插线", "Unplugged") +
                "</span>"
              : hasLive
                ? '<span class="pr-rx"><i>↓</i>' +
                  portRate(p.rxBps || 0) +
                  '</span><span class="pr-tx"><i>↑</i>' +
                  portRate(p.txBps || 0) +
                  "</span>"
                : "<span>Tx " +
                  compactBytes(p.tx) +
                  "</span><span>Rx " +
                  compactBytes(p.rx) +
                  "</span>";
          return act(
            "port:" + i,
            '<span class="port-face">' +
              jack +
              '<span class="port-meta"><b>' +
              esc(portName(p)) +
              "</b>" +
              (spdTxt ? '<em class="port-spd">' + esc(spdTxt) + "</em>" : "") +
              '</span></span><small class="port-stat">' +
              stat +
              "</small>",
            cls,
          );
        })
        .join("") +
      "</div>"
    );
  }
  function bandName(r) {
    if (r.frequency)
      return (
        (r.frequency >= 5925 && r.frequency <= 7125
          ? "6"
          : r.frequency >= 4900 && r.frequency < 5925
            ? "5"
            : r.frequency >= 2400 && r.frequency < 2500
              ? "2.4"
              : (r.frequency / 1000).toFixed(1)) + " GHz"
      );
    return (
      { "2g": "2.4 GHz", "5g": "5 GHz", "6g": "6 GHz" }[r.band] ||
      r.band ||
      r.radio
    );
  }
  function radio() {
    return (
      heading(
        3,
        "<small>" +
          data.radios.length +
          (new Set(data.radios.map(bandName)).size === data.radios.length
            ? t(" 个频段", " bands")
            : t(" 个接口", " interfaces")) +
          "</small>",
      ) +
      '<div class="bands" style="--items:' +
      Math.min(3, data.radios.length) +
      '">' +
      data.radios
        .map((r, i) =>
          act(
            "band:" + i,
            '<span class="row"><span class="group">' +
              hwWifiSvg(r) +
              esc(bandName(r)) +
              "</span><span>" +
              fmt(r.count) +
              (r.count != null ? t(" 台", "") : "") +
              "</span>" +
              "</span><b>" +
              esc(r.ssid || r.device) +
              "</b><small>" +
              esc(
                r.up
                  ? "CH " +
                      (r.channel || "—") +
                      " · " +
                      (r.mode?.match(/(320|160|80|40|20)$/)?.[1]
                        ? r.mode.match(/(320|160|80|40|20)$/)[1] + " MHz"
                        : r.mode || r.device)
                  : t("未启用", "Inactive"),
              ) +
              "</small>",
            "band",
          ),
        )
        .join("") +
      "</div>"
    );
  }
  function sortedClients() {
    const score = (c) =>
      ranking
        ? ranking.get(c.ip) || 0
        : devMode === "today"
          ? c.todayTotal || 0
          : (c.down ?? -1) + (c.up ?? -1);
    return data.clients
      .slice()
      .sort(
        (a, b) =>
          score(b) - score(a) ||
          (b.todayTotal || 0) - (a.todayTotal || 0) ||
          Number(!!b.wireless) - Number(!!a.wireless) ||
          Number(!!b.name) - Number(!!a.name),
      );
  }
  const leaseLabel = (c) =>
    c.isStatic || c.lease === false
      ? t("静态", "Static")
      : Number.isFinite(c.lease) && c.lease > 0
        ? shortTime(c.lease)
        : "";
  const canBindStatic = (c) =>
    !!(
      c &&
      c.mac &&
      /^([A-F0-9]{2}:){5}[A-F0-9]{2}$/i.test(c.mac) &&
      c.ip &&
      /^\d{1,3}(\.\d{1,3}){3}$/.test(c.ip)
    );
  function staticEditorHtml(c, scope = "inline") {
    const defName = (c.name || "")
      .trim()
      .replace(/[^a-zA-Z0-9._-]+/g, "-")
      .replace(/^-+|-+$/g, "") ||
      "host-" + String(c.mac || "").replace(/:/g, "").slice(-4).toLowerCase();
    const fb =
      staticFeedback && staticFeedback.mac === c.mac ? staticFeedback : null;
    return (
      '<div class="static-editor" data-mac="' +
      esc(c.mac) +
      '" data-scope="' +
      esc(scope) +
      '">' +
      '<div class="st-fields">' +
      '<label><span>' +
      t("主机名", "Hostname") +
      '</span><input type="text" class="st-name" value="' +
      esc(defName) +
      '" placeholder="device-name"></label>' +
      '<label><span>IPv4</span><input type="text" class="st-ip" value="' +
      esc(c.ip || "") +
      '" placeholder="192.168.1.x"></label>' +
      '<span class="st-mac">MAC · ' +
      esc(c.mac) +
      "</span>" +
      '</div><div class="st-btns">' +
      (fb
        ? '<span class="st-msg ' +
          (fb.ok ? "ok" : "err") +
          '">' +
          esc(fb.msg) +
          "</span>"
        : "") +
      act(
        "static-cancel",
        t("取消", "Cancel"),
        "control st-cancel",
      ) +
      '<button type="button" class="st-save" data-act="static-save:' +
      esc(c.mac) +
      '"' +
      (staticBusy ? " disabled" : "") +
      ">" +
      (staticBusy ? t("保存中…", "Saving…") : t("确认绑定", "Bind Static")) +
      "</button></div></div>"
    );
  }
  function filteredDevices() {
    const q = devQuery.trim().toLowerCase();
    return sortedClients().filter((c) => {
      if (devFilter === "wired" && c.wireless) return false;
      if (devFilter === "wifi" && !c.wireless) return false;
      if (devFilter === "v6" && !c.ip6) return false;
      if (devFilter === "weak" && !(c.signal != null && c.signal < -70))
        return false;
      if (!q) return true;
      return [c.name, c.ip, c.ip6, ...(c.ip6s || []), c.mac, c.dev, c.ssid]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }
  function clientList(list) {
    const isToday = !ranking && devMode === "today";
    return list
      .map((c) => {
        const sub = [
          c.ssid || c.dev || t("租约", "Lease"),
          c.signal != null ? c.signal + " dBm" : "",
          c.mac && /^([A-F0-9]{2}:){5}[A-F0-9]{2}$/i.test(c.mac) ? c.mac : "",
        ]
          .filter(Boolean)
          .join(" · ");
        const isSt = !!(c.isStatic || c.lease === false);
        const ltxt = leaseLabel(c);
        const v6Tag = c.ip6
          ? '<em class="v6-tag" title="' +
            esc(c.ip6s?.join(" · ") || c.ip6) +
            '">IPv6</em>'
          : "";
        const stTag = isSt
          ? '<em class="st-tag">' + t("静态", "Static") + "</em>"
          : "";
        const editing = staticEditMac === c.mac;
        const bindBtn = isSt
          ? '<span class="st-done" title="' +
            esc(t("已绑定静态 DHCP 租约", "Static DHCP lease bound")) +
            '">' +
            t("已静态", "Static") +
            "</span>"
          : canBindStatic(c)
            ? act(
                editing ? "static-cancel" : "static-open:" + c.mac,
                editing ? t("收起", "Close") : t("设为静态", "Make static"),
                "static-btn" + (editing ? " is-open" : ""),
              )
            : "";
        const col1 = ranking
          ? c.ip
            ? fmt(ranking.get(c.ip) || 0)
            : "—"
          : isToday
            ? compactBytes(c.todayRx)
            : rate(c.down);
        const col2 = ranking
          ? ranking.total && c.ip
            ? ((100 * (ranking.get(c.ip) || 0)) / ranking.total).toFixed(1) + "%"
            : "—"
          : isToday
            ? compactBytes(c.todayTx)
            : rate(c.up);
        const fb =
          staticFeedback && staticFeedback.mac === c.mac && !editing
            ? '<span class="st-toast ' +
              (staticFeedback.ok ? "ok" : "err") +
              '">' +
              esc(staticFeedback.msg) +
              "</span>"
            : "";
        return (
          '<div class="dev-entry' +
          (c.ip6 ? " has-v6" : "") +
          (editing ? " is-editing" : "") +
          '">' +
          '<div class="item device">' +
          '<button type="button" class="dev-main" data-act="client:' +
          esc(c.mac) +
          '">' +
          '<span class="ico hw-slot">' +
          hwDeviceSvg(deviceKind(c)) +
          "</span>" +
          '<span class="dev-meta"><span class="dev-name-line"><b>' +
          esc(c.name || c.ip || c.mac) +
          "</b>" +
          v6Tag +
          stTag +
          '</span><small>' +
          esc(sub) +
          "</small></span>" +
          '<span class="ip"><span class="ip-v4">' +
          esc(c.ip || c.ip6 || "—") +
          (ltxt && !isSt ? '<small class="ip-lease">' + esc(ltxt) + "</small>" : "") +
          "</span>" +
          (c.ip6
            ? '<code class="ip-v6" title="' +
              esc(c.ip6s?.join(" · ") || c.ip6) +
              '">' +
              esc(c.ip6) +
              "</code>"
            : "") +
          '</span><b class="rate">' +
          col1 +
          '</b><span class="rate">' +
          col2 +
          "</span></button>" +
          '<div class="dev-act">' +
          fb +
          bindBtn +
          "</div></div>" +
          (editing ? staticEditorHtml(c, "inline") : "") +
          "</div>"
        );
      })
      .join("");
  }
  function devices() {
    if (data.count == null || data.count > 2048) ranking = null;
    const hasToday = data.clients.some((c) => (c.todayTotal || 0) > 0);
    if (!hasToday && devMode === "today") devMode = "rate";
    const isToday = !ranking && devMode === "today";
    const segButtons = [
      act(
        ranking ? "rank" : "by-rate",
        t("速率", "Rate"),
        !ranking && devMode === "rate" ? "active" : "",
      ),
      ...(hasToday
        ? [act("by-today", t("流量", "Traffic"), isToday ? "active" : "")]
        : []),
      ...(data.count != null && data.count <= 2048
        ? [
            act(
              ranking ? "by-flow" : "rank",
              t("连接", "Flows"),
              ranking ? "active" : "",
            ),
          ]
        : []),
    ];
    const allN = data.clients.length;
    const wifiN = data.clients.filter((c) => c.wireless).length;
    const wiredN = allN - wifiN;
    const v6N = data.clients.filter((c) => c.ip6).length;
    const weakN = data.clients.filter(
      (c) => c.signal != null && c.signal < -70,
    ).length;
    const fTabs = [
      ["all", t("全部", "All") + " " + allN],
      ...(wifiN
        ? [
            ["wired", t("有线", "Wired") + " " + wiredN],
            ["wifi", t("无线", "Wi-Fi") + " " + wifiN],
          ]
        : []),
      ...(v6N ? [["v6", "IPv6 " + v6N]] : []),
      ...(weakN ? [["weak", t("弱信号", "Weak") + " " + weakN]] : []),
    ];
    if (!fTabs.some(([k]) => k === devFilter)) devFilter = "all";
    const matched = filteredDevices();
    const limit = devShowAll || devQuery.trim() ? matched.length : 40;
    const shown = matched.slice(0, limit);
    return (
      '<div class="head row"><h2>' +
      titles[4] +
      ' <small class="head-cnt">' +
      allN +
      t(" 台", "") +
      "</small></h2>" +
      (segButtons.length > 1
        ? '<div class="seg">' + segButtons.join("") + "</div>"
        : "") +
      "</div>" +
      (allN
        ? '<div class="dev-toolbar">' +
          '<div class="dev-pills">' +
          fTabs
            .map(([k, txt]) =>
              act(
                "dflt:" + k,
                txt,
                "dev-pill" + (devFilter === k ? " active" : ""),
              ),
            )
            .join("") +
          "</div>" +
          '<div class="dev-search-box">' +
          icon("search", 14) +
          '<input id="dev-search" type="search" value="' +
          esc(devQuery) +
          '" placeholder="' +
          esc(t("搜索设备 / IPv4 / IPv6 / MAC", "Search name / IP / MAC")) +
          '"></div></div>'
        : "") +
      '<div class="device listhead"><span></span><span>' +
      t("设备 / 接入", "Device") +
      '</span><span class="ip">' +
      t("IPv4 / IPv6", "IPv4 / IPv6") +
      '</span><span class="rate">' +
      (ranking
        ? t("连接数", "Flows")
        : isToday
          ? "↓ " + t("下行", "Down")
          : "↓ Mbps") +
      '</span><span class="rate">' +
      (ranking
        ? t("占比", "Share")
        : isToday
          ? "↑ " + t("上行", "Up")
          : "↑ Mbps") +
      '</span><span class="act-h">' +
      t("静态租约", "Static") +
      "</span></div>" +
      (shown.length
        ? '<div class="stack dev-stack">' + clientList(shown) + "</div>"
        : empty(
            allN
              ? t("未找到匹配设备", "No matching devices")
              : data.known
                ? t("暂无设备", "No devices")
                : undefined,
          )) +
      (matched.length > limit
        ? act(
            "dev-more",
            t("展开其余 ", "Show remaining ") +
              (matched.length - limit) +
              t(" 台设备 ▾", " devices ▾"),
            "card-more",
          )
        : '<small class="dev-foot">' +
          (ranking
            ? t("按源 IPv4 连接排行 · ", "Source IPv4 flows · ") +
              time(rankingTime)
            : hasToday
              ? isToday
                ? t(
                    "已联动流量统计 · 展示各终端今日累计上下行流量",
                    "Synced with Solstice Traffic · showing today's cumulative down/up bytes",
                  )
                : t(
                    "已联动流量统计 · 含全部有线/无线终端与 IPv6 双栈地址",
                    "Synced with Solstice Traffic · full wired/Wi-Fi & IPv6 inventory",
                  )
              : !available(3)
                ? t("已展示全部活动租约与邻居表终端", "Showing all active leases & neighbors")
                : t(
                    "已展示全部在线终端 · 点击单台设备可查看完整无线与租约详情",
                    "Showing all devices · click a row for full radio & lease details",
                  )) +
          "</small>")
    );
  }
  const serviceLabel = (s) =>
    s.tunnel
      ? "WireGuard"
      : {
          openclash: "OpenClash",
          mihomo: "Mihomo",
          nikki: "Nikki",
          passwall: "PassWall",
          passwall2: "PassWall 2",
          homeproxy: "HomeProxy",
          "sing-box": "sing-box",
          xray: "Xray",
          v2ray: "V2Ray",
          smartdns: "SmartDNS",
          adguardhome: "AdGuard Home",
          mosdns: "MosDNS",
          "solstice-traffic": t("流量统计", "Solstice Traffic"),
          sqm: "SQM",
          mwan3: "MWAN3",
          miniupnpd: "UPnP",
          dnsmasq: "Dnsmasq",
          odhcpd: "odhcpd",
          tailscale: "Tailscale",
          zerotier: "ZeroTier",
          openvpn: "OpenVPN",
          frpc: "frpc",
          frps: "frps",
          cloudflared: "Cloudflared",
          socat: "Socat",
          acme: "ACME",
          ddns: "DDNS",
          dockerd: "Docker",
          samba4: "Samba",
          ksmbd: "ksmbd",
          vsftpd: "vsftpd",
          alist: "AList",
          aria2: "Aria2",
          transmission: "Transmission",
          qbittorrent: "qBittorrent",
          banip: "banIP",
          crowdsec: "CrowdSec",
          haproxy: "HAProxy",
          caddy: "Caddy",
          nginx: "Nginx",
          uhttpd: "uHTTPd",
          ttyd: "ttyd",
          dropbear: "Dropbear",
          sshd: "OpenSSH",
          sysntpd: t("时间同步", "Time sync"),
          chronyd: "Chrony",
        }[s.name] || s.name;
  const serviceRole = (s) =>
    s.tunnel
      ? s.name.split(" · ")[1]
      : {
          openclash: t("分流内核", "Routing core"),
          mihomo: t("分流内核", "Routing core"),
          nikki: t("分流内核", "Routing core"),
          passwall: t("代理分流", "Proxy"),
          passwall2: t("代理分流", "Proxy"),
          homeproxy: t("代理分流", "Proxy"),
          "sing-box": t("代理内核", "Proxy core"),
          xray: t("代理内核", "Proxy core"),
          v2ray: t("代理内核", "Proxy core"),
          smartdns: t("DNS 解析", "DNS resolver"),
          adguardhome: t("去广告 DNS", "DNS filter"),
          mosdns: t("DNS 分流", "DNS router"),
          "solstice-traffic": t("内核统计", "Traffic"),
          sqm: t("队列流控", "Traffic QoS"),
          mwan3: t("多线均衡", "Multi-WAN"),
          miniupnpd: t("端口映射", "Port mapping"),
          dnsmasq: "DHCP / DNS",
          odhcpd: "DHCPv6",
          tailscale: "Mesh VPN",
          zerotier: "Mesh VPN",
          openvpn: "VPN",
          frpc: t("内网穿透", "Tunnel client"),
          frps: t("穿透服务", "Tunnel server"),
          cloudflared: t("零信任隧道", "CF Tunnel"),
          socat: t("端口转发", "Port relay"),
          acme: t("SSL 证书", "SSL certs"),
          ddns: t("动态域名", "Dynamic DNS"),
          dockerd: t("容器引擎", "Containers"),
          samba4: t("文件共享", "SMB share"),
          ksmbd: t("内核共享", "SMB share"),
          vsftpd: t("FTP 服务", "FTP server"),
          alist: t("网盘聚合", "Cloud drive"),
          aria2: t("离线下载", "Downloader"),
          transmission: t("BT 下载", "BitTorrent"),
          qbittorrent: t("BT 下载", "BitTorrent"),
          banip: t("IP 防护", "IP blocklist"),
          crowdsec: t("入侵防御", "IPS engine"),
          haproxy: t("负载均衡", "Load balancer"),
          caddy: t("反向代理", "Reverse proxy"),
          nginx: t("Web 服务", "Web server"),
          uhttpd: t("Web 服务", "Web server"),
          ttyd: t("网页终端", "Web terminal"),
          dropbear: "SSH",
          sshd: "SSH",
          sysntpd: "NTP",
          chronyd: "NTP",
        }[s.name] || "procd";
  function serviceHref(s) {
    const items = collectMenuItems();
    const allLinks = items.flatMap((it) =>
      it.links?.length ? it.links : [{ href: it.href, name: it.name }],
    );
    const findPath = (re) => allLinks.find((l) => re.test(l.href || ""))?.href || null;
    if (s.tunnel)
      return findPath(/\/status\/wireguard\b|\/vpn\/wg\b/) || findPath(/\/network\/network\b/);
    const map = {
      openclash: /\/services\/openclash\b/,
      mihomo: /\/services\/mihomo\b/,
      nikki: /\/services\/nikki\b/,
      passwall: /\/services\/passwall\b/,
      passwall2: /\/services\/passwall2\b/,
      homeproxy: /\/services\/homeproxy\b/,
      smartdns: /\/services\/smartdns\b/,
      adguardhome: /\/services\/adguardhome\b/,
      mosdns: /\/services\/mosdns\b/,
      "solstice-traffic": /\/status\/solstice_traffic\b/,
      sqm: /\/network\/sqm\b/,
      mwan3: /\/network\/mwan/,
      miniupnpd: /\/services\/upnp\b/,
      dnsmasq: /\/network\/dhcp\b/,
      odhcpd: /\/network\/dhcp\b/,
      tailscale: /\/(?:services|vpn)\/tailscale\b/,
      zerotier: /\/(?:services|vpn)\/zerotier\b/,
      openvpn: /\/(?:services|vpn)\/openvpn\b/,
      frpc: /\/services\/frp/,
      frps: /\/services\/frp/,
      cloudflared: /\/services\/cloudflared\b/,
      socat: /\/(?:network|services)\/socat\b/,
      acme: /\/services\/acme\b|\/acme\b/,
      ddns: /\/services\/ddns\b/,
      dockerd: /\/docker\/overview\b|\/docker\/containers\b|\/services\/docker\b/,
      samba4: /\/(?:services|nas)\/samba/,
      ksmbd: /\/(?:services|nas)\/ksmbd\b/,
      alist: /\/(?:services|nas)\/alist\b/,
      aria2: /\/(?:services|nas)\/aria2\b/,
      transmission: /\/(?:services|nas)\/transmission\b/,
      qbittorrent: /\/(?:services|nas)\/qbittorrent\b/,
      banip: /\/services\/banip\b/,
      haproxy: /\/services\/haproxy\b/,
      nginx: /\/services\/nginx\b/,
      uhttpd: /\/services\/uhttpd\b/,
      ttyd: /\/(?:system|services)\/ttyd\b/,
      dropbear: /\/system\/admin\b/,
      sshd: /\/system\/admin\b/,
      sysntpd: /\/system\/system\b/,
      chronyd: /\/system\/system\b/,
    };
    const re = map[s.name];
    return re ? findPath(re) : null;
  }
  function services() {
    const visible = data.services.filter((s) => !muted.includes(s.name));
    return (
      heading(
        5,
        act(
          "services",
          t("管理监测", "Manage") +
            (visible.length ? " (" + visible.length + ") ›" : " ›"),
        ),
      ) +
      (visible.length
        ? '<div class="svc-grid">' +
          visible
            .map((s) => {
              const href = serviceHref(s);
              const meta = s.tunnel
                ? t("接口", "Interface")
                : s.kind === "cert"
                  ? fmt(s.instances) + t(" 本证书", " certs")
                  : s.kind === "uci"
                    ? fmt(s.instances) + t(" 项规则", " rules")
                    : fmt(s.instances) + t(" 实例", " inst");
              const body =
                '<span class="ico hw-slot">' +
                hwServiceSvg(s) +
                "</span>" +
                label(serviceLabel(s), serviceRole(s)) +
                '<span class="svc-tail push"><small class="svc-cnt">' +
                meta +
                "</small>" +
                (href
                  ? '<small class="svc-go">' + t("打开 ›", "Open ›") + "</small>"
                  : "") +
                '</span><span class="badge ' +
                (s.up ? "" : "warn") +
                '">' +
                serviceState(s) +
                "</span>";
              return href
                ? '<a class="item svc svc-tile svc-link no-prefetch" href="' +
                    esc(href) +
                    '">' +
                    body +
                    "</a>"
                : act(
                    "service:" + data.services.indexOf(s),
                    body,
                    "item svc svc-tile",
                  );
            })
            .join("") +
          "</div>"
        : act("services", t("选择监测服务 ›", "Select services ›")))
    );
  }
  // Patch changed nodes instead of replacing the page, preserving focus and open drawers.
  function sync(parent, html) {
    const template = document.createElement("template");
    template.innerHTML = html;
    function patch(dest, src) {
      const fresh = Array.from(src.childNodes);
      fresh.forEach((v, i) => {
        let u = dest.childNodes[i];
        // Preserve enhanced Solstice custom dropdown wrapper across 5s overview renders
        if (
          u?.nodeType === 1 &&
          u.classList.contains("sol-select-wrap") &&
          v.nodeName === "SELECT"
        ) {
          const inner = u.querySelector("select");
          if (inner) {
            if (inner.innerHTML !== v.innerHTML) inner.innerHTML = v.innerHTML;
            if (inner.disabled !== v.disabled) inner.disabled = v.disabled;
            const al = v.getAttribute("aria-label");
            if (al != null) inner.setAttribute("aria-label", al);
            return;
          }
        }
        if (!u || u.nodeName !== v.nodeName) {
          if (u) u.replaceWith(v);
          else dest.append(v);
          return;
        }
        if (v.nodeType === 3) {
          if (u.data !== v.data) u.data = v.data;
          return;
        }
        if (v.nodeType !== 1 || u.isEqualNode(v)) return;
        // Preserve user-typed values inside an active static-editor for the same MAC while still patching buttons/errors
        if (
          u.classList.contains("st-name") ||
          u.classList.contains("st-ip")
        ) {
          const uMac = u.closest(".static-editor")?.dataset.mac;
          const vMac = v.closest(".static-editor")?.dataset.mac;
          if (uMac && uMac === vMac) return;
        }
        if (
          u.classList.contains("tip") ||
          (u === root.activeElement &&
            (u.tagName === "SELECT" || u.tagName === "INPUT"))
        )
          return;
        for (const a of Array.from(u.attributes))
          if (!v.hasAttribute(a.name)) u.removeAttribute(a.name);
        for (const a of v.attributes)
          if (u.getAttribute(a.name) !== a.value)
            u.setAttribute(a.name, a.value);
        patch(u, v);
      });
      while (dest.childNodes.length > fresh.length) dest.lastChild.remove();
    }
    patch(parent, template.content);
    if ($("#iface") && root.activeElement !== $("#iface") && upstream())
      $("#iface").value = upstream().interface;
  }
  function uplinkCard() {
    const { interfaces, wan, dhcpCount } = data;
    const lan = interfaces.find((i) => i.interface === "lan");
    const fmtCidr = (a) =>
      a ? a.address + (a.mask != null ? "/" + a.mask : "") : null;
    const lanAddr = lan?.["ipv4-address"]?.[0];
    const lanV6Pd =
      lan?.["ipv6-prefix-assignment"]?.find((a) => !/^f[cd]/i.test(a.address)) ||
      lan?.["ipv6-address"]?.find((a) => !/^f[cde]/i.test(a.address));
    const v6Clients = data.clients.filter((c) => c.ip6).length;
    const kv = (k, v) =>
      v
        ? '<div class="kv"><span>' +
          esc(k) +
          '</span><b title="' +
          esc(v) +
          '">' +
          esc(v) +
          "</b></div>"
        : "";
    const uplinks = Array.isArray(data.uplinks) ? data.uplinks : [];
    const protoLabel = (p) =>
      p === "pppoe" ? "PPPoE" : p ? p.toUpperCase() : "—";

    // Multi-upstream mode (2+ logical uplinks, e.g. WAN + MODEM / Dual-WAN / 5G failover)
    if (uplinks.length >= 2) {
      const shown = uplinks.slice(0, 4);
      const footItems = [];
      if (lanAddr)
        footItems.push(
          '<span class="meta-item">' +
            dot(teal) +
            "LAN · " +
            esc(fmtCidr(lanAddr)) +
            "</span>",
        );
      if (lanV6Pd)
        footItems.push(
          '<span class="meta-item">' +
            dot(blue) +
            "IPv6 · " +
            esc(fmtCidr(lanV6Pd)) +
            "</span>",
        );
      if (data.known && v6Clients > 0)
        footItems.push(
          '<span class="meta-item">' +
            t("双栈 ", "Dual-stack ") +
            v6Clients +
            " / " +
            data.clients.length +
            t(" 台", "") +
            "</span>",
        );
      if (dhcpCount)
        footItems.push(
          '<span class="meta-item">DHCPv4 · ' + fmt(dhcpCount) + "</span>",
        );
      return (
        heading(
          6,
          '<a class="link no-prefetch" href="' +
            url("admin", "network", "network") +
            '">' +
            uplinks.length +
            t(" 路上游 · 接口 ›", " uplinks · Interfaces ›") +
            "</a>",
        ) +
        '<div class="up-list">' +
        shown
          .map((u) => {
            const dnsAll = [...(u.dns4 || []), ...(u.dns6 || [])]
              .slice(0, 2)
              .join(" · ");
            const v6Badge = u.pd6
              ? '<em class="v6-pill">/' + esc(u.pd6.split("/")[1] || "64") + " PD</em>"
              : u.ip6
                ? '<em class="v6-pill">IPv6</em>'
                : "";
            const roleBadge = u.primary
              ? '<span class="up-role primary">' + t("主出口", "Primary") + "</span>"
              : u.up
                ? '<span class="up-role">' +
                  (u.hasDef ? t("备线", "Backup") : t("上联", "Uplink")) +
                  "</span>"
                : '<span class="up-role off">' + t("离线", "Down") + "</span>";
            if (u.primary) {
              return (
                '<button type="button" class="up-item is-primary" data-act="network">' +
                '<div class="up-head"><span class="up-title">' +
                dot(u.up ? teal : orange) +
                "<b>" +
                esc(u.name.toUpperCase()) +
                "</b>" +
                roleBadge +
                '<small class="up-proto">' +
                esc(protoLabel(u.proto)) +
                "</small>" +
                v6Badge +
                '</span><small class="up-time">' +
                esc(u.uptime != null ? shortTime(u.uptime) : state(u.up)) +
                "</small></div>" +
                '<div class="up-grid">' +
                kv("IPv4", u.ip4 || "—") +
                kv(t("网关", "Gateway"), u.gw4) +
                kv(
                  u.pd6 ? t("IPv6 前缀", "IPv6 PD") : "IPv6",
                  u.pd6 || u.ip6,
                ) +
                kv("DNS", dnsAll || u.gw6) +
                "</div></button>"
              );
            }
            const metaParts = [
              u.ip4 ? "IPv4 " + u.ip4 : "",
              u.gw4 ? t("网关 ", "GW ") + u.gw4 : "",
              u.pd6 ? "PD " + u.pd6 : u.ip6 ? "IPv6 " + u.ip6 : "",
              !u.ip4 && !u.ip6 ? (u.device || state(u.up)) : "",
            ].filter(Boolean);
            return (
              '<button type="button" class="up-item' +
              (u.up ? "" : " is-off") +
              '" data-act="network">' +
              '<div class="up-head"><span class="up-title">' +
              dot(u.up ? blue : orange) +
              "<b>" +
              esc(u.name.toUpperCase()) +
              "</b>" +
              roleBadge +
              '<small class="up-proto">' +
              esc(protoLabel(u.proto)) +
              "</small>" +
              v6Badge +
              '</span><small class="up-time">' +
              esc(u.uptime != null ? shortTime(u.uptime) : state(u.up)) +
              "</small></div>" +
              '<div class="up-compact">' +
              metaParts
                .map((m) => "<span>" + esc(m) + "</span>")
                .join("") +
              "</div></button>"
            );
          })
          .join("") +
        "</div>" +
        (uplinks.length > 4
          ? act(
              "network",
              t("查看全部 ", "View all ") +
                uplinks.length +
                t(" 路上游 ›", " uplinks ›"),
              "card-more",
            )
          : "") +
        (footItems.length
          ? '<div class="meta-foot">' + footItems.join("") + "</div>"
          : "")
      );
    }

    // Single-upstream classic 2-column mode
    const wan6 = interfaces.find(
      (i) =>
        i.up &&
        (i.interface === (wan?.interface || "wan") + "6" ||
          i.interface === (wan?.interface || "wan") + "_6" ||
          (i === wan &&
            (i["ipv6-prefix"]?.length ||
              i["ipv6-address"]?.some((a) => !/^fe80:/i.test(a.address))))),
    );
    const v4Addr = wan?.["ipv4-address"]?.[0];
    const v4Gw = wan?.route?.find(
      (r) => r.target === "0.0.0.0" && +r.mask === 0,
    )?.nexthop;
    const v4Dns = wan?.["dns-server"]?.slice(0, 2).join(" · ");
    const v6Pd = wan6?.["ipv6-prefix"]?.[0];
    const v6Addr = wan6?.["ipv6-address"]?.find(
      (a) => !/^fe80:/i.test(a.address),
    );
    const v6Gw = wan6?.route?.find(
      (r) => r.target === "::" && +r.mask === 0,
    )?.nexthop;
    const v6Dns = wan6?.["dns-server"]?.slice(0, 1).join("");
    const leftRows =
      kv(t("地址", "IPv4"), fmtCidr(v4Addr) || "—") +
      kv(t("网关", "Gateway"), v4Gw) +
      kv("DNS", v4Dns) +
      kv(
        t("在线", "Uptime"),
        Number.isFinite(wan?.uptime) ? shortTime(wan.uptime) : null,
      );
    const hasV6 = !!(v6Pd || v6Addr);
    const rightHead = hasV6
      ? '<div class="col-head"><span>IPv6 · ' +
        esc((wan6.interface || "WAN6").toUpperCase()) +
        "</span><small>" +
        esc(wan6.proto?.toUpperCase() || "DHCPv6") +
        "</small></div>"
      : '<div class="col-head"><span>LAN · ' +
        esc(lan?.l3_device || lan?.device || "br-lan") +
        "</span><small>" +
        esc(lan?.proto?.toUpperCase() || "STATIC") +
        "</small></div>";
    const rightRows = hasV6
      ? kv(t("前缀 PD", "Prefix PD"), fmtCidr(v6Pd)) +
        kv(t("LAN 前缀", "LAN IPv6"), fmtCidr(lanV6Pd) || fmtCidr(v6Addr)) +
        kv("DNS", v6Dns || v6Gw) +
        (data.known
          ? kv(
              t("双栈终端", "Dual-stack"),
              v6Clients + " / " + data.clients.length + t(" 台", ""),
            )
          : kv(t("网关", "Gateway"), v6Gw))
      : kv(t("管理地址", "Address"), fmtCidr(lanAddr) || "—") +
        kv(t("设备", "Device"), lan?.l3_device || lan?.device) +
        kv(t("活动租约", "DHCPv4"), dhcpCount ? dhcpCount + t(" 条", "") : null);
    const extras = interfaces
      .filter((i) => i !== wan && i !== wan6 && i !== lan && i.up)
      .slice(0, 3)
      .map((i) => {
        const ip = i["ipv4-address"]?.[0]?.address;
        return (
          '<span class="meta-item">' +
          dot(i.proto === "wireguard" ? blue : teal) +
          esc(i.interface) +
          (ip ? " · " + esc(ip) : "") +
          "</span>"
        );
      });
    if (hasV6 && lanAddr)
      extras.unshift(
        '<span class="meta-item">' +
          dot(teal) +
          "LAN · " +
          esc(fmtCidr(lanAddr)) +
          "</span>",
      );
    if (dhcpCount)
      extras.push(
        '<span class="meta-item">DHCPv4 · ' + fmt(dhcpCount) + "</span>",
      );
    return (
      heading(
        6,
        '<a class="link no-prefetch" href="' +
          url("admin", "network", "network") +
          '">' +
          t("接口设置 ›", "Interfaces ›") +
          "</a>",
      ) +
      '<div class="two-col">' +
      '<div class="col"><div class="col-head"><span>IPv4 · ' +
      esc((wan?.interface || "WAN").toUpperCase()) +
      "</span><small>" +
      esc(protoLabel(wan?.proto)) +
      "</small></div>" +
      leftRows +
      '</div><div class="col">' +
      rightHead +
      rightRows +
      "</div></div>" +
      (extras.length ? '<div class="meta-foot">' + extras.join("") + "</div>" : "")
    );
  }
  function firmwareCard() {
    const { board, info } = data;
    const localDt = info.localtime
      ? new Date(info.localtime * 1000).toISOString().replace("T", " ").slice(0, 19)
      : new Date(data.now).toLocaleString(zh ? "zh-CN" : undefined, {
          hour12: false,
        });
    const load = info.load?.map((n) => (n / 65536).toFixed(2)).join(" · ");
    const specs = [
      [t("主机名", "Hostname"), board.hostname || "OpenWrt"],
      [t("型号", "Model"), board.model || "—"],
      [t("架构", "Architecture"), board.system || "—"],
      [t("目标平台", "Target"), board.release?.target || "—"],
      [t("固件版本", "Firmware"), board.release?.description || board.release?.version || "—"],
      [t("内核版本", "Kernel"), board.kernel || "—"],
      [t("平均负载", "Load Avg"), load || "—"],
      [t("本地时间", "Local Time"), localDt],
    ];
    return (
      heading(
        7,
        '<a class="link no-prefetch" href="' +
          url("admin", "system", "system") +
          '">' +
          t("系统属性 ›", "Settings ›") +
          "</a>",
      ) +
      '<div class="spec-list">' +
      specs
        .map(
          ([k, v]) =>
            '<div class="kv"><span>' +
            esc(k) +
            '</span><b title="' +
            esc(v) +
            '">' +
            esc(v) +
            "</b></div>",
        )
        .join("") +
      "</div>"
    );
  }
  const wgAge = (sec) => {
    if (sec == null) return t("未握手", "No handshake");
    if (sec < 60) return sec + t(" 秒前", "s ago");
    if (sec < 3600) return Math.floor(sec / 60) + t(" 分钟前", "m ago");
    if (sec < 86400) return Math.floor(sec / 3600) + t(" 小时前", "h ago");
    return Math.floor(sec / 86400) + t(" 天前", "d ago");
  };
  function wireguardCard() {
    const list = data.wg || [];
    const totalPeers = list.reduce((a, w) => a + w.peers.length, 0);
    const activePeers = list.reduce((a, w) => a + w.activePeers, 0);
    const wgHref =
      collectMenuItems()
        .flatMap((it) => (it.links?.length ? it.links : [{ href: it.href }]))
        .find((l) => /\/status\/wireguard\b|\/vpn\/wg\b/.test(l.href || ""))
        ?.href || L.url("admin", "network", "network");
    return (
      heading(
        8,
        '<a class="link no-prefetch" href="' +
          esc(wgHref) +
          '">' +
          (totalPeers
            ? activePeers + " / " + totalPeers + t(" 活跃 ›", " active ›")
            : t("VPN 状态 ›", "VPN ›")) +
          "</a>",
      ) +
      '<div class="wg-list">' +
      list
        .map(
          (w) =>
            '<div class="wg-block">' +
            act(
              "wg:" + w.name,
              '<span class="wg-id">' +
                hwServiceSvg({ name: "wireguard", tunnel: true, up: w.up }) +
                '<span><b>' +
                esc(w.name) +
                "</b><small>" +
                esc(
                  [w.ip, w.listenPort ? "UDP " + w.listenPort : ""]
                    .filter(Boolean)
                    .join(" · ") || (w.up ? t("运行中", "Up") : t("已停止", "Down")),
                ) +
                '</small></span></span><span class="wg-stats">' +
                (w.peers.length
                  ? "<span>" +
                    t("活跃 ", "Active ") +
                    "<b>" +
                    w.activePeers +
                    " / " +
                    w.peers.length +
                    "</b></span>"
                  : "") +
                (w.totalRx + w.totalTx > 0
                  ? "<span>↓" +
                    compactBytes(w.totalRx) +
                    " ↑" +
                    compactBytes(w.totalTx) +
                    "</span>"
                  : "") +
                "</span>",
              "wg-strip",
            ) +
            (w.peers.length
              ? '<div class="wg-peers">' +
                w.peers
                  .slice(0, 5)
                  .map(
                    (p) =>
                      '<span class="peer-chip' +
                      (p.active ? "" : " off") +
                      '" title="' +
                      esc(
                        [p.name, p.endpoint, "↓" + compactBytes(p.rx) + " ↑" + compactBytes(p.tx)]
                          .filter(Boolean)
                          .join(" · "),
                      ) +
                      '"><i class="pdot"></i><b>' +
                      esc(p.name) +
                      "</b><small>" +
                      esc(wgAge(p.age)) +
                      "</small></span>",
                  )
                  .join("") +
                (w.peers.length > 5
                  ? act("wg:" + w.name, "+" + (w.peers.length - 5), "peer-chip more")
                  : "") +
                "</div>"
              : "") +
            "</div>",
        )
        .join("") +
      "</div>"
    );
  }
  function available(k) {
    if (k === 0) return data.history.size > 0;
    if (k === 4) return data.known;
    if (k === 6) return data.interfaces.length > 0;
    if (k === 7) return !!(data.board && (data.board.model || data.board.hostname || data.board.kernel));
    if (k === 8) return (data.wg?.length || 0) > 0;
    return k === 3
      ? data.radios.length
      : k === 5
        ? data.services.length
        : k === 2
          ? data.links.length
          : true;
  }
  let dismissed = "";
  function render() {
    if (!data) return;
    const items = order.filter((k) => available(k) && !hidden.includes(k));
    const hasRow2All3 =
      items.includes(2) && items.includes(3) && items.includes(8);
    let left = 0;
    const html = items
      .map((k, j) => {
        const wide = (n) =>
          widths[n] === 12 ||
          (n === 2 &&
            (data.links.length > 4 ||
              (!data.radios.length &&
                !(data.wg?.length) &&
                order.join() === baseOrder.join()))) ||
          (n === 3 && data.radios.length > 3) ||
          (n === 8 && (hasRow2All3 || (data.wg?.length || 0) > 2));
        let span = left;
        if (left) left = 0;
        else if (wide(k) || j === items.length - 1 || wide(items[j + 1]))
          span = 12;
        else {
          span = [5, 6, 7].includes(widths[k]) ? widths[k] : 6;
          left = 12 - span;
        }
        return (
          '<article id="' +
          (k === 4 ? "devices" : "card" + k) +
          '" class="' +
          (span === 12 ? "full" : "") +
          (k === 6 || k === 7 ? " quiet" : "") +
          '" style="--span:' +
          span +
          '">' +
          [
            traffic,
            health,
            ethernet,
            radio,
            devices,
            services,
            uplinkCard,
            firmwareCard,
            wireguardCard,
          ][k]() +
          "</article>"
        );
      })
      .join("");
    const { memory } = data.info;
    const alarm = [
      data.temp >= 85 && t("温度偏高", "High temperature"),
      memory.available != null &&
        memory.available < memory.total * 0.08 &&
        t("可用内存低", "Low memory"),
      pct(data.count, data.limit) >= 90 &&
        t("连接表接近上限", "Connection table nearly full"),
    ]
      .filter(Boolean)
      .join(" · ");
    if (!alarm) dismissed = "";
    const port = data.links.findIndex((p) => p.downgraded);
    sync(
      $("#alert"),
      alarm && alarm !== dismissed
        ? act("dismiss", alarm + " ×", "badge warn")
        : port < 0
          ? ""
          : act(
              "port:" + port,
              "● " +
                esc(portName(data.links[port])) +
                t(" 降速至 ", " down to ") +
                speed(data.links[port]) +
                " ›",
              "badge warn",
            ),
    );
    sync(
      $("#dashboard"),
      summary() +
        '<div class="grid">' +
        (html || act("layout", t("添加卡片", "Add cards"), "control")) +
        "</div>",
    );
    window.solEnhanceSelects?.($("#dashboard"));

    const hn = $("#hostname");
    if (hn) {
      hn.textContent = data.board.hostname || "OpenWrt";
      hn.title = hn.textContent;
    }
    $("#model").textContent = [
      data.board.model || data.board.system || "OpenWrt",
      data.board.release?.version,
    ]
      .filter(Boolean)
      .join(" · ");
    $("#model").title = $("#model").textContent;
  }
  async function refresh() {
    if (busyorHidden()) return;
    busy = true;
    const stamp = $("#state");
    try {
      data = await adapter.sample();
      readFailed = false;
      recordRtt(data.rtt);
      render();
      if (native) return;
      reveal();
      stamp.classList.remove("bad");
      stamp.textContent = "";
      updateLivePill();
      const destination = location.hash.slice(5);
      if (
        location.hash.startsWith("#sol-") &&
        [
          "network",
          "flow",
          "clients",
          "wifi",
          "ports",
          "system",
          "services",
        ].includes(destination)
      ) {
        history.replaceState(
          history.state,
          "",
          location.pathname + location.search,
        );
        action(destination);
      }
    } catch (err) {
      readFailed = true;
      stamp.classList.add("bad");
      stamp.textContent =
        t("读取失败 · ", "Read failed · ") + (data ? time(data.now) : linkText);
      updateLivePill();
      if (!data || page.dataset.solBoot) setNative(true);
      console.warn("Solstice:", err.message);
    } finally {
      busy = false;
    }
  }
  function busyorHidden() {
    return busy || paused || document.hidden || !adapter || native;
  }
  function menu() {
    const links = [
      ...document.querySelectorAll("#topmenu a[href],#modemenu a[href]"),
    ].filter(
      (a) => a.getAttribute("href") !== "#" && a.origin === location.origin,
    );
    return (
      '<input type="search" id="find" placeholder="' +
      t("快速查找 LuCI 页面", "Search LuCI pages") +
      '"><div id="native-links">' +
      links
        .map(
          (a) =>
            '<a class="no-prefetch" href="' +
            esc(a.href) +
            '">' +
            esc(a.textContent.trim()) +
            "</a>",
        )
        .join("") +
      "</div>" +
      act("native", linkText, "control")
    );
  }
  let closeTimer = null;
  function closePanel(instant = false) {
    const panel = $("#panel");
    staticEditMac = null;
    if (!panel || !panel.open) return;
    if (
      instant ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      clearTimeout(closeTimer);
      panel.classList.remove("closing");
      panel.close();
      return;
    }
    if (panel.classList.contains("closing")) return;
    panel.classList.add("closing");
    const finish = () => {
      clearTimeout(closeTimer);
      closeTimer = null;
      if (!panel.classList.contains("closing")) return;
      panel.classList.remove("closing");
      if (panel.open) panel.close();
    };
    panel.addEventListener("animationend", finish, { once: true });
    closeTimer = setTimeout(finish, 260);
  }
  function dialog(title, html, opts = {}) {
    const panel = $("#panel");
    clearTimeout(closeTimer);
    closeTimer = null;
    panel.classList.remove("closing");
    panel.dataset.size = opts.size || "md";
    const subHtml = opts.sub
      ? '<span class="dlg-sub">' + esc(opts.sub) + "</span>"
      : "";
    panel.innerHTML =
      '<div class="head dlg-head"><div class="dlg-title-wrap"><h2>' +
      esc(title) +
      "</h2>" +
      subHtml +
      "</div>" +
      act("close", icon("close", 18), "dlg-close", t("关闭", "Close")) +
      '</div><div class="dlg-body">' +
      html +
      "</div>";
    if (!panel.open) panel.showModal();
    const bodyEl = panel.querySelector(".dlg-body");
    if (bodyEl) bodyEl.scrollTop = 0;
    panel.querySelector("input[type=search]")?.focus();
  }
  function listFilter() {
    const q = ($("#filter")?.value || "").toLowerCase();
    const list = sortedClients().filter((c) => {
      if (drawerTab === "wired" && c.wireless) return false;
      if (drawerTab === "wifi" && !c.wireless) return false;
      if (drawerTab === "v6" && !c.ip6) return false;
      if (drawerTab === "weak" && !(c.signal != null && c.signal < -70))
        return false;
      return [c.name, c.ip, c.ip6, ...(c.ip6s || []), c.mac, c.dev, c.ssid]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
    $("#results").innerHTML =
      list
        .map((c) => {
          const right =
            c.down != null || c.up != null
              ? "↓" + rate(c.down) + " ↑" + rate(c.up)
              : c.todayTotal > 0
                ? compactBytes(c.todayTotal)
                : leaseLabel(c);
          const isSt = !!(c.isStatic || c.lease === false);
          const editing = staticEditMac === c.mac;
          const v6Tag = c.ip6
            ? '<em class="v6-tag" title="' +
              esc(c.ip6s?.join(" · ") || c.ip6) +
              '">IPv6</em>'
            : "";
          const stTag = isSt
            ? '<em class="st-tag">' + t("静态", "Static") + "</em>"
            : "";
          const bindBtn = isSt
            ? '<span class="st-done">' + t("已静态", "Static") + "</span>"
            : canBindStatic(c)
              ? act(
                  editing ? "static-cancel" : "static-open:" + c.mac,
                  editing ? t("收起", "Close") : t("设为静态", "Make static"),
                  "static-btn" + (editing ? " is-open" : ""),
                )
              : "";
          return (
            '<div class="drw-client' +
            (c.ip6 ? " has-v6" : "") +
            (editing ? " is-editing" : "") +
            '"><div class="drw-row">' +
            '<button type="button" class="drw-main" data-act="client:' +
            esc(c.mac) +
            '">' +
            '<span class="ico hw-slot">' +
            hwDeviceSvg(deviceKind(c)) +
            "</span>" +
            '<span class="drw-info"><span class="dev-name-line"><b>' +
            esc(c.name || c.ip || c.mac) +
            "</b>" +
            v6Tag +
            stTag +
            "</span><small>" +
            esc(
              [
                c.ip,
                c.ssid || c.dev || t("租约", "Lease"),
                c.signal != null ? c.signal + " dBm" : "",
              ]
                .filter(Boolean)
                .join(" · "),
            ) +
            "</small>" +
            (c.ip6
              ? '<code class="ip-v6" title="' +
                esc(c.ip6s?.join(" · ") || c.ip6) +
                '">' +
                esc(c.ip6) +
                "</code>"
              : "") +
            "</span></button>" +
            '<div class="drw-side">' +
            (right ? "<small>" + esc(right) + "</small>" : "") +
            bindBtn +
            "</div></div>" +
            (editing ? staticEditorHtml(c, "drawer") : "") +
            "</div>"
          );
        })
        .join("") || empty();
  }
  function layout() {
    const presets = [
      t("均衡", "Balanced"),
      t("精简", "Compact"),
      t("软路由", "Wired"),
      t("无线", "Wireless"),
    ];
    return (
      '<div class="tools">' +
      presets
        .map((name, i) =>
          data && ((i === 3 && !available(3)) || (i === 2 && !available(2)))
            ? ""
            : act("preset:" + i, name, "control"),
        )
        .join("") +
      "</div><p>" +
      t(
        "相邻两卡宽度互补。多口设备和窄屏自动重排。",
        "Paired cards share a row. Narrow screens and multi-port devices reflow.",
      ) +
      "</p>" +
      order
        .map((k, i) =>
          data && !available(k)
            ? ""
            : '<div class="row"><label><input type="checkbox" data-toggle="' +
              k +
              '" ' +
              (hidden.includes(k) ? "" : "checked") +
              ">" +
              titles[k] +
              '</label><div class="tools"><select class="width-pick" aria-label="' +
              titles[k] +
              '" data-width="' +
              k +
              '">' +
              [5, 6, 7, 12]
                .map(
                  (n) =>
                    '<option value="' +
                    n +
                    '" ' +
                    (widths[k] === n ? "selected" : "") +
                    ">" +
                    n +
                    "/12</option>",
                )
                .join("") +
              "</select>" +
              (i ? act("move:" + i, "↑", "control") : "") +
              (i < order.length - 1 ? act("down:" + i, "↓", "control") : "") +
              "</div></div>",
        )
        .join("")
    );
  }
  function details(key, arg) {
    const { info, board, interfaces, wan, clients } = data;
    const kvGrid = (arr) => {
      const valid = arr.filter(([, v]) => v != null && v !== "" && v !== "—");
      if (!valid.length) return "";
      return (
        '<div class="dlg-kv-grid">' +
        valid
          .map(
            ([k, v, wide]) =>
              '<div class="dlg-kv' +
              (wide || String(v).length > 34 ? " is-wide" : "") +
              '"><span>' +
              esc(k) +
              "</span><b>" +
              esc(v) +
              "</b></div>",
          )
          .join("") +
        "</div>"
      );
    };
    switch (key) {
      case "network":
        return dialog(
          t("网络接口", "Interfaces"),
          interfaces
            .map(
              (i) =>
                '<div class="dlg-subcard"><div class="dlg-subcard-head"><b>' +
                esc(i.interface) +
                '</b><span class="badge ' +
                (i.up ? "" : "warn") +
                '">' +
                esc(state(i.up)) +
                "</span></div>" +
                kvGrid([
                  ["Protocol", i.proto],
                  ["Device", i.l3_device || i.device],
                  [
                    "IPv4",
                    i["ipv4-address"]
                      ?.map((a) => a.address + "/" + a.mask)
                      .join(", ") || null,
                  ],
                  [
                    "IPv6",
                    i["ipv6-address"]
                      ?.map((a) => a.address + "/" + a.mask)
                      .join(", ") || null,
                    true,
                  ],
                  [
                    "IPv6 PD",
                    i["ipv6-prefix"]
                      ?.map((a) => a.address + "/" + a.mask)
                      .join(", ") || null,
                  ],
                  ["DNS", i["dns-server"]?.join(", ") || null],
                  ["Gateway", i.route?.find((r) => +r.mask === 0)?.nexthop],
                  ["Uptime", duration(i.uptime)],
                ]) +
                "</div>",
            )
            .join("") || empty(),
          { size: "lg", sub: interfaces.filter((i) => i.up).length + " / " + interfaces.length },
        );
      case "sources":
        return dialog(
          t("数据说明", "Data sources"),
          "<p>" +
            t(
              "吞吐来自接口字节计数，仅显示本页已采样的时间。管理响应是浏览器到 LuCI 的读取耗时。",
              "Throughput covers this page session. Management time measures LuCI.",
            ) +
            "</p>" +
            (split?.total
              ? "<p>" +
                t(
                  "OpenClash 比例按当前活动连接累计字节计算，不包含绕过内核的流量。",
                  "OpenClash counts active connections only and excludes bypass traffic.",
                ) +
                "</p>"
              : "") +
            (data.known
              ? "<p>" +
                t(
                  "发现的终端不一定都在线。",
                  "Discovered devices may be offline.",
                ) +
                "</p>"
              : "") +
            (available(5)
              ? "<p>" +
                t(
                  "服务按实例或接口状态显示，未主动探测外网。",
                  "Services report process or interface state.",
                ) +
                "</p>"
              : "") +
            '<div class="tools">' +
            act("native", linkText, "control") +
            "</div>",
          { size: "sm" },
        );
      case "quality":
        return dialog(
          t("管理响应", "Management"),
          kvGrid([["LuCI RPC", data.rtt + " ms"]]) +
            "<p>" +
            t(
              "浏览器读取 system.info 所用的时间。接口启用不保证公网可达。",
              "Time to read system.info. Interface state does not prove Internet access.",
            ) +
            "</p>",
          { size: "sm" },
        );
      case "system":
        return dialog(
          titles[1],
          kvGrid([
            ["Model", board.model, true],
            ["Hostname", board.hostname],
            ["Uptime", duration(info.uptime)],
            ["CPU", board.system, true],
            ["OpenWrt", board.release?.description, true],
            ["Target", board.release?.target],
            ["Kernel", board.kernel],
            [
              "Load · 1 / 5 / 15 min",
              info.load?.map((n) => (n / 65536).toFixed(2)).join(" / "),
            ],
            ["RAM", bytes(info.memory.total)],
            ["Cache", bytes(info.memory.cached)],
            ["Root", bytes(info.root?.total * 1024 || null)],
            [
              "Conntrack",
              data.count != null && data.limit
                ? fmt(data.count) + " / " + fmt(data.limit)
                : null,
            ],
          ]),
          { size: "md", sub: board.hostname || "" },
        );
      case "split":
        if (!split) return;
        return dialog(
          t("OpenClash 分流统计", "OpenClash traffic"),
          kvGrid([
            [t("采样时间", "Sample time"), time(split.at)],
            [t("活动连接", "Active connections"), fmt(split.count)],
            [t("上下行合计", "Combined bytes"), bytes(split.total)],
            ...split.sizes.map((size, i) => [
              splitLabels[i],
              bytes(size) + " · " + split.ratios[i].toFixed(2) + "%",
            ]),
          ]) +
            "<p>" +
            t(
              "按当前活动连接自建立以来的上下行字节合计，按最终出口分类。其他包含无法识别的出口。已关闭的连接和绕过 OpenClash 的流量不计入。",
              "Upload and download bytes since each active connection began, grouped by exit. Unknown exits go into Other. Closed and bypassed traffic are excluded.",
            ) +
            '</p><div class="tools">' +
            act("flow", t("查看接口统计 ›", "Interface statistics ›"), "control") +
            "</div>",
          { size: "md" },
        );
      case "flow": {
        const s = points();
        return dialog(
          titles[0],
          kvGrid([
            ["Interface", upstream()?.interface],
            [t("样本", "Samples"), String(s.length)],
            ...(s.length
              ? ["down", "up"].map((k, j) => [
                  ["RX", "TX"][j] + " peak",
                  rate(Math.max(...s.map((x) => x[k]))) + " Mbps",
                ])
              : []),
          ]) +
            "<p>" +
            t(
              "仅统计本页打开期间的真实采样。切换接口或时段可查看已采集的数据，计数器重置后重新开始。",
              "Samples are held in this tab only. A counter reset starts a new series.",
            ) +
            "</p>",
          { size: "sm" },
        );
      }
      case "clients": {
        const all = data.clients.length;
        const wifiN = data.clients.filter((c) => c.wireless).length;
        const wiredN = all - wifiN;
        const v6N = data.clients.filter((c) => c.ip6).length;
        const tabs = [
          ["all", t("全部", "All") + " (" + all + ")"],
          ["wired", t("有线", "Wired") + " (" + wiredN + ")"],
          ...(wifiN ? [["wifi", t("无线", "Wi-Fi") + " (" + wifiN + ")"]] : []),
          ...(v6N ? [["v6", "IPv6 (" + v6N + ")"]] : []),
          ...(wifiN ? [["weak", t("弱信号", "Weak")]] : []),
        ];
        if (!tabs.some(([k]) => k === drawerTab)) drawerTab = "all";
        dialog(
          titles[4],
          '<input id="filter" type="search" placeholder="IP / IPv6 / MAC / ' +
            t("名称", "Name") +
            '"><div class="seg">' +
            tabs
              .map(([k, txt]) =>
                act("dtab:" + k, txt, drawerTab === k ? "active" : ""),
              )
              .join("") +
            '</div><div id="results"></div>',
          { size: "lg", sub: all + t(" 台", " devices") },
        );
        return listFilter();
      }
      case "client": {
        const c = clients.find((x) => x.mac === arg);
        if (!c) return dialog(titles[4], empty(), { size: "sm" });
        const isSt = !!(c.isStatic || c.lease === false);
        const editing = staticEditMac === c.mac;
        const heroHtml =
          '<div class="dlg-hero">' +
          '<span class="ico hw-slot">' +
          hwDeviceSvg(deviceKind(c)) +
          "</span>" +
          '<div class="dlg-hero-meta"><b>' +
          esc(c.name || c.ip || c.mac) +
          "</b><small>" +
          esc([c.ip, c.mac].filter(Boolean).join(" · ")) +
          "</small></div>" +
          '<span class="badge">' +
          esc(isSt ? t("静态", "Static") : c.wireless ? "Wi-Fi" : "LAN") +
          "</span></div>";
        return dialog(
          c.name || c.mac,
          heroHtml +
            kvGrid([
              ["MAC", c.mac],
              ["IPv4", c.ip],
              ["IPv6", c.ip6s?.length ? c.ip6s.join(" / ") : c.ip6, true],
              ["Device", c.dev],
              ["SSID", c.ssid],
              [
                "RSSI",
                c.signal != null
                  ? c.signal + (c.noise != null ? " / " + c.noise : "") + " dBm"
                  : null,
              ],
              [
                t("协商速率", "Link rate"),
                c.rxRate || c.txRate
                  ? (c.rxRate ? Math.round(c.rxRate) : "—") +
                    " / " +
                    (c.txRate ? Math.round(c.txRate) : "—") +
                    " Mbps"
                  : null,
              ],
              ["DHCP", isSt ? t("永久静态", "Static") : duration(c.lease)],
              ["Source", c.wireless ? "Wi-Fi" : c.arp ? "ARP" : "DHCP"],
              ["↓ Mbps", rate(c.down)],
              ["↑ Mbps", rate(c.up)],
              [
                t("今日累计", "Today"),
                c.todayTotal
                  ? "↓ " + bytes(c.todayRx) + " · ↑ " + bytes(c.todayTx)
                  : null,
              ],
            ]) +
            (editing ? staticEditorHtml(c, "detail") : "") +
            '<div class="tools">' +
            (!isSt && canBindStatic(c)
              ? act(
                  editing ? "static-cancel" : "static-open:" + c.mac,
                  editing
                    ? t("收起绑定", "Close")
                    : t("设为静态租约", "Make static lease"),
                  "control",
                )
              : "") +
            '<a class="control no-prefetch" href="' +
            url("admin", "network", "dhcp") +
            '">' +
            t("静态租约设置 ›", "Static leases ›") +
            "</a></div>",
          { size: "md", sub: c.ip || "" },
        );
      }
      case "ports":
        return dialog(
          data.physical ? titles[2] : t("逻辑接口", "Interfaces"),
          ethernet(),
          {
            size: "lg",
            sub:
              data.links.filter((p) => p.up).length +
              " / " +
              data.links.length +
              t(" 在线", " up"),
          },
        );
      case "port": {
        const p = data.links[arg];
        if (!p) return;
        const errs = (p.rxErrors || 0) + (p.txErrors || 0);
        const drops = (p.rxDropped || 0) + (p.txDropped || 0);
        const portHero =
          '<div class="dlg-hero">' +
          '<span class="ico hw-slot">' +
          (data.physical ? rj45Svg(p, arg) : icon("net", 20)) +
          "</span>" +
          '<div class="dlg-hero-meta"><b>' +
          esc(p.device) +
          "</b><small>" +
          esc([p.role, data.physical ? speed(p) : null].filter(Boolean).join(" · ")) +
          "</small></div>" +
          '<span class="badge ' +
          (p.up ? "" : "warn") +
          '">' +
          esc(state(p.up)) +
          "</span></div>";
        return dialog(
          p.device,
          portHero +
            kvGrid([
              ["Role", p.role],
              ["Status", state(p.up)],
              ...(data.physical
                ? [["Link", speed(p) + (p.duplex ? " · " + p.duplex : "")]]
                : []),
              [
                t("数据活动", "Activity"),
                p.up
                  ? p.active
                    ? t("传输中", "Active")
                    : t("空闲", "Idle")
                  : t("无链路", "No link"),
              ],
              ["MAC", p.mac],
              ["TX", bytes(p.tx)],
              ["RX", bytes(p.rx)],
              [
                t("错包 / 丢包", "Errors / Dropped"),
                errs || drops ? fmt(errs) + " / " + fmt(drops) : "0 / 0",
              ],
            ]),
          { size: "md", sub: p.role || "" },
        );
      }
      case "wifi":
        return dialog(titles[3], data.radios.length ? radio() : empty(), {
          size: "md",
        });
      case "band": {
        const r = data.radios[arg];
        if (!r) return;
        const bandClients = clients.filter((c) => c.dev === r.device);
        return dialog(
          r.ssid || r.device,
          kvGrid([
            ["Radio", r.radio],
            ["Device", r.device],
            ["Channel", r.channel],
            ["MHz", r.frequency],
            ["Mode", r.mode],
          ]) +
            (bandClients.length
              ? '<div style="margin-top:12px">' +
                bandClients
                  .map((c) =>
                    act(
                      "client:" + c.mac,
                      '<span class="ico hw-slot">' +
                        hwDeviceSvg(deviceKind(c)) +
                        "</span>" +
                        label(
                          c.name || c.mac,
                          c.signal != null ? c.signal + " dBm" : null,
                        ),
                      "item",
                    ),
                  )
                  .join("") +
                "</div>"
              : ""),
          { size: "md", sub: r.band || r.device },
        );
      }
      case "wg": {
        const list = arg
          ? (data.wg || []).filter((w) => w.name === arg)
          : data.wg || [];
        return dialog(
          titles[8],
          list.length
            ? list
                .map(
                  (w) =>
                    '<div class="dlg-subcard"><div class="dlg-subcard-head"><b>' +
                    esc(w.name) +
                    "</b><small>" +
                    esc(
                      [w.ip || state(w.up), w.listenPort ? "UDP " + w.listenPort : ""]
                        .filter(Boolean)
                        .join(" · "),
                    ) +
                    "</small></div>" +
                    (w.peers.length
                      ? w.peers
                          .map((p) =>
                            kvGrid([
                              [
                                p.name,
                                (p.active ? "● " : "○ ") + wgAge(p.age),
                              ],
                              [t("对端地址", "Endpoint"), p.endpoint],
                              [t("允许网段", "Allowed IPs"), p.ips.join(", "), true],
                              [
                                t("累计流量", "Transfer"),
                                "↓ " + bytes(p.rx) + " · ↑ " + bytes(p.tx),
                              ],
                            ]),
                          )
                          .join('<div style="height:8px"></div>')
                      : empty(t("暂无节点配置", "No peers configured"))) +
                    "</div>",
                )
                .join("")
            : empty(),
          { size: "lg", sub: list.length + t(" 个隧道", " tunnels") },
        );
      }
      case "services":
        return dialog(
          titles[5],
          '<p class="sub" style="margin:0 0 12px">' +
            t(
              "勾选要在总览展示的核心服务。进程运行不等于服务可用。",
              "Select services to show on Overview. Process state is not a health check.",
            ) +
            '</p><div class="svc-drawer-list">' +
            (data.services
              .map(
                (s, i) =>
                  '<label class="item svc svc-pick">' +
                  '<input type="checkbox" class="svc-chk" data-service="' +
                  i +
                  '" ' +
                  (muted.includes(s.name) ? "" : "checked") +
                  ">" +
                  '<span class="ico hw-slot">' +
                  hwServiceSvg(s, "drw") +
                  "</span>" +
                  label(serviceLabel(s), serviceRole(s)) +
                  '<span class="badge push ' +
                  (s.up ? "" : "warn") +
                  '">' +
                  serviceState(s) +
                  "</span></label>",
              )
              .join("") || empty()) +
            "</div>",
          { size: "lg", sub: data.services.length + t(" 项", " items") },
        );
      case "service": {
        const s = data.services[arg];
        if (s)
          dialog(
            serviceLabel(s),
            '<div class="dlg-hero">' +
              '<span class="ico hw-slot">' +
              hwServiceSvg(s, "drw") +
              "</span>" +
              '<div class="dlg-hero-meta"><b>' +
              esc(serviceLabel(s)) +
              "</b><small>" +
              esc(serviceRole(s) || (s.tunnel ? "Interface" : "procd")) +
              "</small></div>" +
              '<span class="badge ' +
              (s.up ? "" : "warn") +
              '">' +
              esc(serviceState(s)) +
              "</span></div>" +
              '<div class="tools">' +
              act("services", titles[5] + " ›", "control") +
              "</div>",
            { size: "sm" },
          );
        break;
      }
    }
  }
  function storeLayout() {
    save("order", order);
    save("hidden", hidden);
    save("widths", widths);
    if (data) render();
  }
  async function action(value) {
    const [key, ...rest] = value.split(":"),
      arg = rest.join(":"),
      i = Number(arg),
      panel = $("#panel");
    switch (key) {
      case "close":
        return closePanel();
      case "nav":
        return dialog(
          "Solstice",
          '<div class="menu-tree">' + navigation() + "</div>" + themeControl(),
          { size: "nav" },
        );
      case "menu":
        return dialog(t("全部菜单", "All pages"), menu());
      case "theme":
        return window.solsticeCycle();
      case "poll-toggle":
        return setPaused(!paused);
      case "rail": {
        const collapsed = host.classList.toggle("folded");
        save("folded", collapsed);
        page.dataset.solFolded = String(collapsed);
        hideFlyout();
        $(".rail-toggle").setAttribute("aria-expanded", String(!collapsed));
        return;
      }
      case "native":
      case "home":
        closePanel();
        setNative(key === "native" ? !native : false);
        window.scrollTo(0, 0);
        return;
      case "layout":
        return dialog(t("布局与场景", "Layout"), layout());
      case "move":
      case "down": {
        const step = key === "move" ? -1 : 1;
        let j = i + step;
        while (order[j] != null && data && !available(order[j])) j += step;
        if (order[j] == null) return;
        [order[i], order[j]] = [order[j], order[i]];
        storeLayout();
        return action("layout");
      }
      case "preset":
        order = [
          [...baseOrder],
          [0, 1, 4, 2, 3, 8, 6, 7, 5],
          [0, 1, 2, 8, 6, 7, 5, 4, 3],
          [3, 0, 1, 8, 6, 7, 5, 4, 2],
        ][i];
        hidden = [[], [2, 3, 8, 5, 6, 7], [3], [2]][i];
        widths = [...baseWidths];
        storeLayout();
        return action("layout");
      case "scroll-devices": {
        const el = $("#devices");
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "start" });
          const box = $("#dev-search");
          if (box) setTimeout(() => box.focus({ preventScroll: true }), 260);
          return;
        }
        return details("clients");
      }
      case "dflt":
        devFilter = arg;
        devShowAll = false;
        render();
        return;
      case "dev-more":
        devShowAll = true;
        render();
        return;
      case "static-open":
        staticEditMac = arg;
        staticFeedback = null;
        if (panel?.open && $("#results")) listFilter();
        else if (panel?.open) details("client", arg);
        else render();
        return;
      case "static-cancel": {
        if (staticBusy) return;
        const prevMac = staticEditMac;
        staticEditMac = null;
        if (panel?.open && $("#results")) listFilter();
        else if (panel?.open && prevMac) details("client", prevMac);
        else render();
        return;
      }
      case "static-save": {
        if (staticBusy || !adapter?.bindStaticLease) return;
        const selEd = '.static-editor[data-mac="' + CSS.escape(arg) + '"]';
        const ed =
          (panel?.open && panel.querySelector(selEd)) ||
          root.querySelector(selEd);
        const nameVal = ed?.querySelector(".st-name")?.value || "";
        const ipVal = ed?.querySelector(".st-ip")?.value || "";
        const scope = ed?.dataset.scope || "inline";
        staticBusy = true;
        staticFeedback = null;
        if (scope === "drawer") listFilter();
        else if (scope === "detail") details("client", arg);
        else render();
        try {
          const res = await adapter.bindStaticLease({
            mac: arg,
            ip: ipVal,
            name: nameVal,
          });
          const target = data?.clients?.find((x) => x.mac === arg);
          if (target) {
            target.isStatic = true;
            target.lease = false;
            target.name = res.name;
            target.ip = res.ip;
          }
          staticEditMac = null;
          staticFeedback = {
            mac: arg,
            ok: true,
            msg: t("已绑定 ", "Bound ") + res.ip,
          };
          setTimeout(() => {
            if (staticFeedback?.mac === arg && staticFeedback.ok) {
              staticFeedback = null;
              if (data) render();
            }
          }, 4200);
        } catch (err) {
          staticFeedback = {
            mac: arg,
            ok: false,
            msg:
              err?.message === "Invalid IPv4"
                ? t("IPv4 格式无效", "Invalid IPv4")
                : err?.message === "IP already bound"
                  ? t("该 IP 已被其他静态设备占用", "IP already bound to another host")
                  : err?.message === "Uncommitted UCI changes"
                    ? t("存在其他未保存配置，请先在顶栏保存或撤销", "Commit or revert other unsaved UCI changes first")
                    : t("绑定失败，请检查权限", "Failed to save static lease"),
          };
        } finally {
          staticBusy = false;
          if (scope === "drawer" && panel?.open) listFilter();
          else if (scope === "detail" && panel?.open) details("client", arg);
          else if (data) render();
        }
        return;
      }
      case "dtab":
        drawerTab = arg;
        root
          .querySelectorAll('#panel [data-act^="dtab:"]')
          .forEach((b) =>
            b.classList.toggle("active", b.dataset.act === "dtab:" + drawerTab),
          );
        listFilter();
        return;
      case "by-rate":
        devMode = "rate";
        ranking = null;
        render();
        return;
      case "by-today":
        devMode = "today";
        ranking = null;
        render();
        return;
      case "by-flow":
        return;
      case "dismiss":
        dismissed = $("[data-act=dismiss]").textContent.slice(0, -2);
        return render();
    }
    if (!data) {
      if (native && !home) {
        location.assign(L.url("admin", "status", "overview") + "#sol-" + key);
        return;
      }
      return dialog(
        "Solstice",
        empty(t("尚未取得设备数据", "Waiting for device data")),
      );
    }
    if (key === "rank") {
      if (ranking) {
        ranking = null;
        return render();
      }
      const result = await adapter.connections(data);
      if (!result)
        return dialog(
          titles[4],
          empty(
            t(
              "连接表不可用或超过 2,048 项，已跳过读取。",
              "Unavailable or over 2,048 flows. Snapshot skipped.",
            ),
          ),
        );
      ranking = result;
      rankingTime = Date.now();
      return render();
    }
    return details(key, arg);
  }
  function onGlobalKeydown(event) {
    if (event.key === "Escape") {
      closeNav();
      hideFlyout();
      return;
    }
    if ((event.metaKey || event.ctrlKey) && event.key === "\\") {
      if (window.innerWidth >= 1024) {
        event.preventDefault();
        action("rail");
      }
    }
  }
  function closeNav() {
    host.classList.remove("nav-open");
  }
  let flyoutTimer = null;
  function hideFlyout() {
    const fly = $("#flyout");
    if (!fly) return;
    fly.classList.remove("show");
    fly.setAttribute("aria-hidden", "true");
  }
  function showFlyout(btn) {
    const fly = $("#flyout");
    const grp = btn?.closest(".nav-group");
    if (!fly || !grp || !host.classList.contains("folded") || window.innerWidth < 1024)
      return;
    clearTimeout(flyoutTimer);
    const idx = Number(grp.dataset.gidx);
    const item = cachedMenuItems[idx];
    if (!item || !item.links?.length) return;
    fly.innerHTML =
      '<div class="flyout-title">' +
      esc(item.name) +
      "</div>" +
      item.links
        .map((l) => {
          const here = isHereHref(l.href);
          return (
            '<a class="leaf no-prefetch' +
            (here ? " on" : "") +
            '" href="' +
            esc(l.href) +
            '">' +
            esc(l.name) +
            "</a>"
          );
        })
        .join("");
    const rect = btn.getBoundingClientRect();
    const sideRect = $("aside").getBoundingClientRect();
    fly.style.left = Math.round(sideRect.right + 10) + "px";
    fly.style.top = Math.max(14, Math.min(window.innerHeight - 240, Math.round(rect.top - 4))) + "px";
    fly.setAttribute("aria-hidden", "false");
    fly.classList.add("show");
  }
  function toggleNavGroup(grp) {
    const isOpen = grp.classList.contains("open");
    const tree = grp.closest(".tree");
    // Accordion: smoothly collapse sibling open groups in the same tree
    if (!isOpen && tree) {
      tree.querySelectorAll(".nav-group.open").forEach((other) => {
        if (other !== grp) {
          other.classList.remove("open");
          other.querySelector(":scope > .nav-head")?.setAttribute("aria-expanded", "false");
        }
      });
    }
    grp.classList.toggle("open", !isOpen);
    grp.querySelector(":scope > .nav-head")?.setAttribute("aria-expanded", String(!isOpen));
  }
  root.addEventListener("pointerover", (e) => {
    if (!host.classList.contains("folded") || window.innerWidth < 1024) return;
    const head = e.target.closest("aside .nav-head");
    if (head) return showFlyout(head);
    if (e.target.closest("#flyout")) clearTimeout(flyoutTimer);
  });
  root.addEventListener("pointerout", (e) => {
    if (!host.classList.contains("folded")) return;
    const related = e.relatedTarget;
    if (
      (e.target.closest("aside .nav-head") || e.target.closest("#flyout")) &&
      !related?.closest?.("#flyout") &&
      !related?.closest?.("aside .nav-head")
    ) {
      clearTimeout(flyoutTimer);
      flyoutTimer = setTimeout(hideFlyout, 150);
    }
  });
  root.addEventListener("click", (e) => {
    const panel = $("#panel");
    if (panel && e.target === panel && panel.open) {
      const r = panel.getBoundingClientRect();
      if (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      ) {
        closePanel();
        return;
      }
    }
    const navLink = e.target.closest(
      "aside a[href], #panel a[href], #flyout a[href], #dashboard a[href]",
    );
    if (navLink?.classList?.contains("logout-btn")) {
      try {
        sessionStorage.removeItem(MENU_CACHE_KEY);
      } catch {}
    }
    const isSameDocHash = (a) =>
      a.pathname === location.pathname &&
      a.search === location.search &&
      Boolean(a.hash);
    if (
      navLink &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.shiftKey &&
      !e.altKey &&
      e.button === 0 &&
      !navLink.hasAttribute("download") &&
      (!navLink.target || navLink.target === "_self") &&
      navLink.origin === location.origin &&
      navLink.getAttribute("href") &&
      !navLink.getAttribute("href").startsWith("#") &&
      !navLink.getAttribute("href").startsWith("javascript:") &&
      !isSameDocHash(navLink)
    ) {
      startProgress(navLink);
      closeNav();
      hideFlyout();
      closePanel();
    }
    const head = e.target.closest(".nav-head");
    if (head) {
      e.preventDefault();
      const grp = head.closest(".nav-group");
      if (!grp) return;
      if (head.closest("aside") && host.classList.contains("folded") && window.innerWidth >= 1024) {
        showFlyout(head);
      } else {
        toggleNavGroup(grp);
      }
      return;
    }
    if (!e.target.closest("#flyout")) hideFlyout();
    const control = e.target.closest("[data-act]");
    if (control) {
      if (control.dataset.act === "close-nav") {
        closeNav();
        return;
      }
      if (control.dataset.act === "nav") {
        host.classList.toggle("nav-open");
        return;
      }
      action(control.dataset.act);
    }
  });
  // Monitor slow Light-DOM links, form submissions & LuCI async .spinning buttons (non-invasive)
  if (main) {
    let formReleaseTimer = 0;
    main.addEventListener("click", (e) => {
      const a = e.target?.closest?.("a[href]");
      const sameDocHash =
        a &&
        a.pathname === location.pathname &&
        a.search === location.search &&
        Boolean(a.hash);
      if (
        a &&
        !e.defaultPrevented &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.shiftKey &&
        !e.altKey &&
        e.button === 0 &&
        !a.hasAttribute("download") &&
        (!a.target || a.target === "_self") &&
        a.origin === location.origin &&
        a.getAttribute("href") &&
        !a.getAttribute("href").startsWith("#") &&
        !a.getAttribute("href").startsWith("javascript:") &&
        !sameDocHash
      ) {
        startProgress(a);
      }
    });
    main.addEventListener("submit", (e) => {
      if (e.defaultPrevented) return;
      const formEl = e.target;
      if (formEl?.target && formEl.target !== "_self") return;
      const act = formEl?.getAttribute?.("action") || formEl?.action || "";
      if (/\/cgi-backup\b|download|export/i.test(act)) return;
      const sub =
        e.submitter ||
        formEl?.querySelector?.('button[type="submit"], input[type="submit"]');
      const lbl = sub?.value || sub?.textContent || "";
      beginPending({ kind: "form", label: lbl, el: sub || null, cancellable: false });
      clearTimeout(formReleaseTimer);
      // Release if form returned a file download (Content-Disposition: attachment) without unloading
      formReleaseTimer = setTimeout(() => {
        if (pendingState?.kind === "form" && !document.hidden) {
          finishPending(true);
        }
      }, 8000);
    });
    window.addEventListener("beforeunload", () => clearTimeout(formReleaseTimer));
    let spinWatchTimer = 0;
    const syncSpinState = () => {
      if (document.body?.classList.contains("modal-overlay-active")) {
        if (pendingState?.kind === "action") finishPending(true);
        return;
      }
      const busyBtn = main.querySelector(
        "button.spinning, .btn.spinning, .cbi-button.spinning",
      );
      if (busyBtn) {
        if (!pendingState || pendingState.kind === "action") {
          if (pendingState?.el !== busyBtn) {
            beginPending({
              kind: "action",
              label: busyBtn.value || busyBtn.textContent || "",
              el: busyBtn,
              cancellable: false,
            });
          }
        }
      } else if (pendingState?.kind === "action") {
        finishPending(false);
      }
    };
    const spinObs = new MutationObserver(() => {
      clearTimeout(spinWatchTimer);
      spinWatchTimer = setTimeout(syncSpinState, 250);
    });
    spinObs.observe(main, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class"],
    });
    if (document.body) {
      new MutationObserver(() => {
        if (
          document.body.classList.contains("modal-overlay-active") &&
          pendingState?.kind === "action"
        ) {
          finishPending(true);
        }
      }).observe(document.body, {
        attributes: true,
        attributeFilter: ["class"],
      });
    }
  }

  root.addEventListener(
    "cancel",
    (e) => {
      if (e.target?.id === "panel") {
        e.preventDefault();
        closePanel();
      }
    },
    true,
  );
  root.addEventListener("input", (e) => {
    if (e.target.id === "dev-search") {
      devQuery = e.target.value;
      render();
      return;
    }
    if (e.target.id === "filter" || e.target.id === "weak") listFilter();
    if (e.target.id === "find")
      root
        .querySelectorAll("#native-links a")
        .forEach(
          (a) =>
            (a.hidden = !a.textContent
              .toLowerCase()
              .includes(e.target.value.toLowerCase())),
        );
  });
  root.addEventListener("change", (e) => {
    const el = e.target;
    if (el.id === "iface") {
      selected = el.value;
      render();
      return;
    }
    if (el.dataset.service != null) {
      const svc = data?.services[el.dataset.service];
      if (!svc) return;
      muted = el.checked
        ? muted.filter((x) => x !== svc.name)
        : [...muted, svc.name];
      save("muted", muted);
      render();
      return;
    }
    if (el.dataset.toggle != null) {
      const k = Number(el.dataset.toggle);
      hidden = el.checked ? hidden.filter((v) => v !== k) : [...hidden, k];
      storeLayout();
    }
    if (el.dataset.width != null) {
      const key = Number(el.dataset.width);
      widths[key] = Number(el.value);
      const seq = order.filter(
        (k) => !hidden.includes(k) && (!data || available(k)),
      );
      for (let j = 0; j < seq.length - 1; j++) {
        const a = seq[j],
          b = seq[j + 1];
        if (
          [a, b].some(
            (k) =>
              widths[k] === 12 ||
              (k === 2 && data?.links.length > 4) ||
              (k === 3 && data?.radios.length > 3),
          )
        )
          continue;
        if (a === key) widths[b] = 12 - widths[a];
        if (b === key) widths[a] = 12 - widths[b];
        j++;
      }
      storeLayout();
      action("layout");
    }
  });
  let tipRaf = 0;
  let lastPointerEvent = null;
  root.addEventListener("pointermove", (event) => {
    if (native || !data) return;
    lastPointerEvent = event;
    if (tipRaf) return;
    tipRaf = requestAnimationFrame(() => {
      tipRaf = 0;
      const ev = lastPointerEvent;
      const plot = ev?.target?.closest?.(".plot"),
        tip = $(".tip");
      if (!tip) return;
      const dataPoints = plot ? points() : [];
      if (!dataPoints.length || !plot.clientWidth) {
        if (!tip.hidden) tip.hidden = true;
        return;
      }
      const rect = plot.getBoundingClientRect();
      const pw = rect.width;
      if (!pw) return;
      const x = Math.min(1, Math.max(0, (ev.clientX - rect.left) / pw));
      const target =
        dataPoints[0].time + x * (dataPoints.at(-1).time - dataPoints[0].time);
      // Binary search sorted timestamp array in O(log N)
      let lo = 0,
        hi = dataPoints.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (dataPoints[mid].time < target) lo = mid + 1;
        else hi = mid;
      }
      const s =
        lo > 0 &&
        Math.abs(dataPoints[lo - 1].time - target) <
          Math.abs(dataPoints[lo].time - target)
          ? dataPoints[lo - 1]
          : dataPoints[lo];
      tip.textContent =
        time(s.time) + " ↓ " + rate(s.down) + " ↑ " + rate(s.up) + " Mbps";
      if (tip.hidden) tip.hidden = false;
      tip.style.left =
        Math.max(0, Math.min(pw - tip.offsetWidth, pw * x)) + "px";
    });
  });
  host.addEventListener("pointerleave", () => {
    const tip = $(".tip");
    if (tip && !tip.hidden) tip.hidden = true;
  });
  async function start() {
    if (page.dataset.solShell === "native") return;
    shell();
    const style = $("link");
    let cssDone = false;
    const cssReady = new Promise((resolve, reject) => {
      const ok = () => {
        if (cssDone) return;
        cssDone = true;
        resolve();
      };
      const fail = (err) => {
        if (cssDone) return;
        cssDone = true;
        reject(err);
      };
      style.onload = ok;
      style.onerror = fail;
      if (style.sheet) ok();
    });
    host.hidden = true;
    main.before(host);
    if (style.sheet && !cssDone) style.onload?.();
    await cssReady;
    if (home) adapter = window.solsticeSource(await L.require("rpc"));
    if (page.dataset.solShell === "native") return host.remove();
    if (nativeHeader) {
      nativeHeader.slot = "bar";
      host.append(nativeHeader);
    }
    main.slot = "native";
    host.append(main);
    document.body.classList.add("sol-active");
    host.hidden = false;
    document.addEventListener("solstice-appearance", appearance);
    document.addEventListener("keydown", onGlobalKeydown);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && !paused) refresh();
    });
    document.addEventListener("solstice-native", () => setNative(true), {
      once: true,
    });
    if (indicators) {
      new MutationObserver(() => syncNativePollBadge()).observe(indicators, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["data-style"],
      });
    }
    if (typeof PerformanceObserver === "function") {
      try {
        new PerformanceObserver((list) => {
          for (const e of list.getEntries()) {
            if (e.duration > 0 && /\/ubus\b/.test(e.name)) {
              recordRtt(e.duration);
            }
          }
        }).observe({ type: "resource", buffered: true });
      } catch {}
    }
    updateMenu();
    setNative(native);
    if (menuSource)
      new MutationObserver(() => {
        updateMenu();
      }).observe(menuSource, { childList: true, subtree: true });
    if (home) {
      const pollSec = Math.max(
        3,
        Math.min(
          60,
          Number(document.documentElement.dataset.solPoll) ||
            Number(L.env.pollinterval) ||
            5,
        ),
      );
      window.setInterval(refresh, pollSec * 1000);
    }
    if (document.documentElement.dataset.solCustomSelect !== "0") {
      const enhanceAll = () => {
        window.solEnhanceSelects?.(main);
        const modal = document.getElementById("modal_overlay");
        if (modal) window.solEnhanceSelects?.(modal);
      };
      enhanceAll();
      let selRaf = 0;
      const scheduleEnhance = () => {
        if (selRaf) return;
        selRaf = requestAnimationFrame(() => {
          selRaf = 0;
          enhanceAll();
        });
      };
      new MutationObserver(scheduleEnhance).observe(main, {
        childList: true,
        subtree: true,
      });
      // Also watch LuCI #modal_overlay (mounted directly on document.body outside #maincontent)
      let observedModal = null;
      const modalObs = new MutationObserver(scheduleEnhance);
      const attachModalObs = () => {
        const modal = document.getElementById("modal_overlay");
        if (modal && modal !== observedModal) {
          observedModal = modal;
          modalObs.observe(modal, { childList: true, subtree: true });
          scheduleEnhance();
        }
      };
      attachModalObs();
      if (document.body) {
        new MutationObserver(attachModalObs).observe(document.body, {
          childList: true,
        });
      }
    }
  }
  // Cross-system Solstice Air V custom dropdown enhancer (Light DOM + Shadow DOM)
  let activeSelectClose = null;
  const selChev =
    '<svg class="sol-sel-chev" aria-hidden="true" width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m4 6 4 4 4-4"/></svg>';
  const selCheck =
    '<svg class="sol-sel-chk" aria-hidden="true" width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m3.5 8.5 3 3 6-6.5"/></svg>';
  window.solEnhanceSelects = function solEnhanceSelects(scope) {
    if (
      !scope ||
      document.documentElement.dataset.solCustomSelect === "0"
    )
      return;
    const list = scope.querySelectorAll?.("select") || [];
    for (const sel of list) {
      if (
        sel.dataset.solSelect === "1" ||
        sel.multiple ||
        sel.size > 1 ||
        sel.hidden ||
        sel.hasAttribute("data-depends") ||
        sel.getAttribute("aria-hidden") === "true" ||
        sel.classList.contains("cbi-dropdown") ||
        sel.closest(".cbi-dropdown, .oc-actions-menu, .sol-select-wrap")
      )
        continue;
      if (sel.style.display === "none") continue;
      sel.dataset.solSelect = "1";
      const parent = sel.parentElement;
      // Check ONLY direct binding on parent (L.dom.findClassInstance walks ancestors to UITable/CBIMap!)
      const boundInst =
        parent && window.L?.dom?.data
          ? window.L.dom.data(parent, "_class")
          : null;
      // Preserve LuCI UISelect's `this.node.firstChild === select` invariant by enhancing
      // single-child widget containers (div#cbid.*, .cbi-select, or direct UIElement) in-place,
      // while never mutating table cells or .cbi-value-field containers.
      const inPlace = Boolean(
        parent &&
          parent.children.length === 1 &&
          parent.tagName !== "TD" &&
          parent.tagName !== "TH" &&
          !parent.classList.contains("cbi-value-field") &&
          (boundInst ||
            parent.classList.contains("cbi-select") ||
            (parent.tagName === "DIV" &&
              typeof parent.id === "string" &&
              parent.id.startsWith("cbid."))),
      );
      const wrap = inPlace ? parent : document.createElement("span");
      wrap.classList.add("sol-select-wrap");
      if (inPlace) wrap.classList.add("sol-select-inplace");
      if (sel.classList.contains("cfg-select")) wrap.classList.add("is-flex");
      if (sel.id === "iface") wrap.classList.add("is-ghost");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sol-select-btn";
      btn.setAttribute("aria-haspopup", "listbox");
      btn.setAttribute("aria-expanded", "false");
      if (sel.getAttribute("aria-label"))
        btn.setAttribute("aria-label", sel.getAttribute("aria-label"));
      const lbl = document.createElement("span");
      lbl.className = "sol-select-lbl";
      btn.append(lbl);
      btn.insertAdjacentHTML("beforeend", selChev);
      if (inPlace) {
        sel.insertAdjacentElement("afterend", btn);
      } else {
        sel.parentNode.insertBefore(wrap, sel);
        wrap.append(sel, btn);
      }
      sel.classList.add("sol-native-select");
      sel.tabIndex = -1;

      const syncLabel = () => {
        const opt =
          sel.selectedOptions?.[0] ||
          sel.options?.[sel.selectedIndex] ||
          sel.options?.[0];
        lbl.textContent = opt ? opt.textContent.trim() : "";
        btn.disabled = !!sel.disabled;
        wrap.classList.toggle("is-disabled", !!sel.disabled);
        const invalid = sel.classList.contains("cbi-input-invalid");
        btn.classList.toggle("cbi-input-invalid", invalid);
        const tt = sel.getAttribute("data-tooltip");
        if (tt != null) btn.setAttribute("data-tooltip", tt);
        else btn.removeAttribute("data-tooltip");
        const tts = sel.getAttribute("data-tooltip-style");
        if (tts != null) btn.setAttribute("data-tooltip-style", tts);
        else btn.removeAttribute("data-tooltip-style");
      };
      syncLabel();
      sel.addEventListener("change", syncLabel);
      sel.addEventListener("focus", () => {
        if (!sel.disabled) btn.focus();
      });
      sel.form?.addEventListener("reset", () => queueMicrotask(syncLabel));
      if (
        boundInst &&
        typeof boundInst.setValue === "function" &&
        !boundInst._solPatched
      ) {
        const origSetValue = boundInst.setValue.bind(boundInst);
        boundInst.setValue = function (val) {
          const rv = origSetValue(val);
          syncLabel();
          return rv;
        };
        boundInst._solPatched = true;
      }
      new MutationObserver(syncLabel).observe(sel, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: [
          "disabled",
          "selected",
          "label",
          "class",
          "data-tooltip",
          "data-tooltip-style",
        ],
      });

      let pop = null;
      const onPopKeydown = (ev) => {
        if (!pop) return;
        const path = ev.composedPath ? ev.composedPath() : [];
        if (!path.includes(pop)) return;
        const items = Array.from(
          pop.querySelectorAll(".sol-select-opt:not(:disabled)"),
        );
        const idx = items.indexOf(path[0]);
        if (ev.key === "Escape") {
          ev.preventDefault();
          close(true);
        } else if (ev.key === "Tab") {
          close(false);
        } else if (ev.key === "ArrowDown") {
          ev.preventDefault();
          items[(idx + 1) % items.length]?.focus();
        } else if (ev.key === "ArrowUp") {
          ev.preventDefault();
          items[(idx - 1 + items.length) % items.length]?.focus();
        }
      };
      const close = (refocus) => {
        if (!pop) return;
        pop.remove();
        pop = null;
        wrap.classList.remove("is-open");
        btn.setAttribute("aria-expanded", "false");
        document.removeEventListener("pointerdown", onOutside, true);
        document.removeEventListener("keydown", onPopKeydown);
        window.removeEventListener("resize", onScrollOrResize);
        window.removeEventListener("scroll", onScrollOrResize, true);
        if (activeSelectClose === close) activeSelectClose = null;
        if (refocus) btn.focus();
      };
      const onOutside = (ev) => {
        if (!wrap.isConnected) return close(false);
        const path = ev.composedPath ? ev.composedPath() : [];
        if (path.includes(wrap) || path.includes(pop)) return;
        close(false);
      };
      const onScrollOrResize = (ev) => {
        if (!wrap.isConnected) return close(false);
        if (pop && ev?.target && pop.contains(ev.target)) return;
        close(false);
      };
      const pick = (val) => {
        if (sel.value !== val) {
          sel.value = val;
          syncLabel();
          sel.dispatchEvent(new Event("input", { bubbles: true }));
          sel.dispatchEvent(new Event("change", { bubbles: true }));
        }
        close(true);
      };
      const open = () => {
        if (sel.disabled || !sel.options?.length) return;
        if (activeSelectClose) activeSelectClose(false);
        pop = document.createElement("div");
        pop.className = "sol-select-pop";
        pop.setAttribute("role", "listbox");
        const opts = Array.from(sel.options);
        opts.forEach((o, idx) => {
          if (o.hidden) return;
          const item = document.createElement("button");
          item.type = "button";
          item.className = "sol-select-opt";
          item.setAttribute("role", "option");
          item.dataset.idx = String(idx);
          const selected = o.value === sel.value && idx === sel.selectedIndex;
          if (selected) {
            item.classList.add("is-selected");
            item.setAttribute("aria-selected", "true");
          }
          if (o.disabled) item.disabled = true;
          item.innerHTML =
            '<span class="sol-opt-txt">' +
            esc(o.textContent.trim()) +
            "</span>" +
            (selected ? selCheck : "");
          item.addEventListener("click", (ev) => {
            ev.stopPropagation();
            if (!o.disabled) pick(o.value);
          });
          pop.append(item);
        });
        const rNode = sel.getRootNode();
        const container =
          rNode && rNode !== document ? rNode : document.body;
        container.append(pop);
        const rect = btn.getBoundingClientRect();
        const w = Math.min(
          Math.max(rect.width, 136),
          Math.min(360, window.innerWidth - 16),
        );
        pop.style.minWidth = w + "px";
        const ph = Math.min(264, pop.scrollHeight || 180);
        const spaceBelow = window.innerHeight - rect.bottom - 10;
        const spaceAbove = rect.top - 10;
        const left = Math.max(
          8,
          Math.min(rect.left, window.innerWidth - w - 8),
        );
        pop.style.left = left + "px";
        if (spaceBelow >= ph || spaceBelow >= spaceAbove) {
          pop.style.top = rect.bottom + 6 + "px";
          pop.style.maxHeight = Math.max(120, Math.min(264, spaceBelow)) + "px";
        } else {
          pop.style.bottom = window.innerHeight - rect.top + 6 + "px";
          pop.style.maxHeight = Math.max(120, Math.min(264, spaceAbove)) + "px";
          pop.classList.add("is-up");
        }
        wrap.classList.add("is-open");
        btn.setAttribute("aria-expanded", "true");
        activeSelectClose = close;
        const active = pop.querySelector(".sol-select-opt.is-selected");
        if (active) active.scrollIntoView({ block: "nearest" });
        requestAnimationFrame(() => pop?.classList.add("show"));
        document.addEventListener("pointerdown", onOutside, true);
        document.addEventListener("keydown", onPopKeydown);
        window.addEventListener("resize", onScrollOrResize);
        window.addEventListener("scroll", onScrollOrResize, true);
      };
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (pop) close(false);
        else open();
      });
      btn.addEventListener("keydown", (ev) => {
        if (ev.key === "Escape") {
          if (pop) {
            ev.preventDefault();
            close(true);
          }
          return;
        }
        if (
          ev.key === "ArrowDown" ||
          ev.key === "ArrowUp" ||
          ev.key === " " ||
          ev.key === "Enter"
        ) {
          ev.preventDefault();
          if (!pop) open();
          const items = pop
            ? Array.from(pop.querySelectorAll(".sol-select-opt:not(:disabled)"))
            : [];
          if (!items.length) return;
          const cur = Math.max(
            0,
            items.findIndex((i) => i.classList.contains("is-selected")),
          );
          const next =
            ev.key === "ArrowDown"
              ? items[(cur + 1) % items.length]
              : ev.key === "ArrowUp"
                ? items[(cur - 1 + items.length) % items.length]
                : items[cur];
          next?.focus();
        }
      });
      wrap.addEventListener("keydown", (ev) => {
        if (!pop) return;
        if (ev.key === "Escape") {
          ev.preventDefault();
          close(true);
        }
      });
    }
  };
  function fallback(err) {
    document.body.classList.remove("sol-active", "sol-overview");
    if (indicators && nativeHeader) nativeHeader.append(indicators);
    if (nativeHeader && host.contains(nativeHeader)) host.before(nativeHeader);
    if (host.contains(main)) host.before(main);
    host.remove();
    reveal(true);
    console.warn("Solstice: native fallback", err);
  }
  function initOcPopupScrim() {
    if (document.documentElement.dataset.solOcStyle === "0") return;
    const popup = document.getElementById("selectPopup");
    if (!popup || popup.classList.contains("select-popup-tab")) return;
    if (document.getElementById("sol-oc-popup-scrim")) return;
    const scrim = document.createElement("div");
    scrim.id = "sol-oc-popup-scrim";
    scrim.setAttribute("aria-hidden", "true");
    document.body.appendChild(scrim);
    const closePopup = () => {
      if (typeof window.closeSelectPopup === "function")
        window.closeSelectPopup();
      else popup.classList.add("hidden");
    };
    const sync = () => {
      const open = !popup.classList.contains("hidden");
      scrim.classList.toggle("is-open", open);
    };
    scrim.addEventListener("click", closePopup);
    document.addEventListener("keydown", (ev) => {
      if (
        ev.key === "Escape" &&
        !popup.classList.contains("hidden") &&
        !document.querySelector(".oc-confirm-overlay, .oc-prompt-overlay")
      ) {
        ev.preventDefault();
        closePopup();
      }
    });
    new MutationObserver(sync).observe(popup, {
      attributes: true,
      attributeFilter: ["class"],
    });
    sync();
  }
  // Mount Solstice shell & preload dashboard.css immediately on DOMContentLoaded for subpages
  // so navigation swaps without waiting for luci-loaded/probeRPCBaseURL; overview awaits L.loaded for RPC.
  const boot = () => {
    initOcPopupScrim();
    return start().catch(fallback);
  };
  if (!home) {
    if (document.readyState === "loading")
      document.addEventListener("DOMContentLoaded", boot, { once: true });
    else boot();
  } else if (L.loaded) boot();
  else document.addEventListener("luci-loaded", boot, { once: true });
})();
