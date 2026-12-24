/* Runs synchronously in <head> before first paint to guarantee zero flash across modes and navigation. */
(() => {
  const root = document.documentElement;
  const mq = matchMedia("(prefers-color-scheme: dark)");
  let mode = root.dataset.solDefaultMode || "auto";
  let folded = false;
  try {
    mode = localStorage.getItem("solstice:appearance") || mode;
    folded = localStorage.getItem("solstice:folded") === "true";
  } catch {}
  if (!["auto", "day", "night"].includes(mode)) mode = "auto";

  function apply() {
    const dark = mode === "auto" ? mq.matches : mode === "night";
    root.dataset.darkmode = String(dark);
    root.style.colorScheme = dark ? "dark" : "light";
    root.dataset.solMode = mode;
    root.dataset.solFolded = String(folded);
    document.dispatchEvent(new CustomEvent("solstice-appearance"));
  }

  // A slow response never changes the selected view.
  if (root.dataset.solShell === "1") {
    root.dataset.solBoot = "1";
    window.__solVT = null;
    window.addEventListener("pagereveal", (ev) => {
      if (ev && ev.viewTransition) {
        if (!root.dataset.solBoot) {
          try {
            ev.viewTransition.skipTransition();
          } catch {}
          return;
        }
        window.__solVT = ev.viewTransition;
        ev.viewTransition.finished.finally(() => {
          if (window.__solVT === ev.viewTransition) window.__solVT = null;
        });
      }
    });
    // Pre-hide legacy OpenClash main cards before <body> parses to prevent first-frame flash
    try {
      const p = location.pathname.replace(/\/+$/, "");
      if (
        root.dataset.solOcCockpitEn !== "0" &&
        (p.endsWith("/services/openclash") ||
          p.endsWith("/services/openclash/client")) &&
        sessionStorage.getItem("solstice:oc_native") !== "1"
      ) {
        root.dataset.solOcCockpit = "1";
      }
    } catch {}
    window.solNative = () => {
      root.dataset.solShell = "native";
      delete root.dataset.solBoot;
      delete root.dataset.solOcCockpit;
      try {
        window.__solVT?.skipTransition?.();
        window.__solVT = null;
      } catch {}
      document.dispatchEvent(new Event("solstice-native"));
    };
    const onBootError = (event) => {
      if (!root.dataset.solBoot) {
        window.removeEventListener("error", onBootError, true);
        return;
      }
      const el = event.target;
      const url = el?.getAttribute?.("src") || el?.getAttribute?.("href") || "";
      if (
        el?.matches?.("script[src],link[rel=stylesheet]") &&
        /(?:\/solstice\/|\/cbi\.js|\/luci\.js)/.test(url)
      )
        window.solNative();
    };
    window.addEventListener("error", onBootError, true);
  }

  mq.addEventListener("change", apply);
  window.solsticeSetMode = (next) => {
    mode = ["auto", "day", "night"].includes(next) ? next : "auto";
    try {
      localStorage.setItem("solstice:appearance", mode);
    } catch {}
    apply();
  };
  window.solsticeCycle = () => {
    window.solsticeSetMode({ auto: "day", day: "night", night: "auto" }[mode]);
  };
  apply();
})();
