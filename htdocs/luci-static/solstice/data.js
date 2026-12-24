/* Solstice: read-only LuCI RPC adapter. No extra ACL, shell command or network probe. */
window.solsticeSource = function (rpc) {
  const declare = (object, method, ...params) => {
    const request = rpc.declare({ object, method, params, reject: true });
    return (...args) =>
      Promise.resolve()
        .then(() => request(...args))
        .catch(() => null);
  };
  const system = declare("system", "info"),
    board = declare("system", "board");
  const dump = declare("network.interface", "dump"),
    devices = declare("luci-rpc", "getNetworkDevices");
  const read = declare("file", "read", "path"),
    wireless = declare("luci-rpc", "getWirelessDevices");
  const ports = declare("luci", "getBuiltinEthernetPorts"),
    leases = declare("luci-rpc", "getDHCPLeases"),
    hostHints = declare("luci-rpc", "getHostHints"),
    wgInstances = declare("luci.wireguard", "getWgInstances"),
    mountPoints = declare("luci", "getMountPoints"),
    trafficSummary = declare("luci.solstice-traffic", "summary");
  const assoc = declare("iwinfo", "assoclist", "device"),
    allServices = declare("service", "list");
  const conntrack = declare("luci", "getConntrackList");
  const uciGet = declare("uci", "get", "config", "type");
  const uciGetRaw = rpc.declare({
    object: "uci",
    method: "get",
    params: ["config", "type"],
    reject: true,
  });
  const uciRevertRaw = rpc.declare({
    object: "uci",
    method: "revert",
    params: ["config"],
    reject: true,
  });
  const uciAddRaw = rpc.declare({
    object: "uci",
    method: "add",
    params: ["config", "type", "values"],
    reject: true,
  });
  const uciSetRaw = rpc.declare({
    object: "uci",
    method: "set",
    params: ["config", "section", "values"],
    reject: true,
  });
  const uciApplyRaw = rpc.declare({
    object: "uci",
    method: "apply",
    params: ["timeout", "rollback"],
    reject: true,
  });
  const uciChangesRaw = rpc.declare({
    object: "uci",
    method: "changes",
    expect: { changes: {} },
    reject: true,
  });
  const names = [
    // Proxy / routing cores
    "openclash",
    "mihomo",
    "nikki",
    "passwall",
    "passwall2",
    "homeproxy",
    "sing-box",
    "xray",
    "v2ray",
    // DNS resolvers & filters
    "smartdns",
    "adguardhome",
    "mosdns",
    // Traffic & network control
    "solstice-traffic",
    "sqm",
    "mwan3",
    "miniupnpd",
    // Core DHCP / DNS
    "dnsmasq",
    "odhcpd",
    // VPN / Mesh / Remote Tunnels
    "tailscale",
    "zerotier",
    "openvpn",
    "frpc",
    "frps",
    "cloudflared",
    "socat",
    // Certificates & DDNS
    "acme",
    "ddns",
    // Containers, NAS & Downloads
    "dockerd",
    "samba4",
    "ksmbd",
    "vsftpd",
    "alist",
    "aria2",
    "transmission",
    "qbittorrent",
    // Security
    "banip",
    "crowdsec",
    // Web / Remote / Time
    "haproxy",
    "caddy",
    "nginx",
    "uhttpd",
    "ttyd",
    "dropbear",
    "sshd",
    "sysntpd",
    "chronyd",
  ];
  const number = (x) =>
    x != null && String(x).trim() !== "" && Number.isFinite(+x) ? +x : null;
  const readNumber = async (path) => number((await read(path))?.data);
  const fileCount = "/proc/sys/net/netfilter/nf_conntrack_";
  let boardCache = null,
    portsCache = undefined,
    latestCore = null,
    lastSlow = 0,
    slow = null,
    slowPending = null,
    oldCpu,
    prevTime,
    uptime;
  const previous = new Map(),
    prevPortBytes = new Map(),
    history = new Map(),
    cores = [],
    stationBytes = new Map(),
    devTrafficBytes = new Map(),
    peakSpeed = new Map();

  // Hydrate recent 2-min wave samples from sessionStorage for zero-blank return transitions
  const WAVE_KEY = "solstice:wave_v1:" + location.host;
  (function hydrateWave() {
    try {
      const raw = sessionStorage.getItem(WAVE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      const cutoff = Date.now() - 180000;
      if (saved?.history && typeof saved.history === "object") {
        for (const [k, pts] of Object.entries(saved.history)) {
          if (!Array.isArray(pts)) continue;
          const valid = pts.filter((p) => p && p.time >= cutoff && Number.isFinite(p.down) && Number.isFinite(p.up));
          if (valid.length) history.set(k, valid);
        }
      }
      if (Array.isArray(saved?.cores)) {
        for (const c of saved.cores) {
          if (c && c.time >= cutoff && Number.isFinite(c.usage)) cores.push(c);
        }
      }
    } catch {}
  })();
  function persistWave(now) {
    try {
      const cutoff = now - 180000;
      const hObj = {};
      for (const [k, pts] of history) {
        const recent = pts.filter((p) => p.time >= cutoff).slice(-40);
        if (recent.length) hObj[k] = recent;
      }
      const cArr = cores.filter((c) => c.time >= cutoff).slice(-40);
      sessionStorage.setItem(WAVE_KEY, JSON.stringify({ history: hObj, cores: cArr }));
    } catch {}
  }

  const rate = (a, b, seconds) =>
    a != null && b != null && a >= b && seconds > 0 && seconds < 90
      ? ((a - b) * 8) / seconds / 1e6
      : null;

  function cpu(text) {
    const values = /^cpu\s+(.+)$/m
      .exec(text || "")?.[1]
      .trim()
      .split(/\s+/)
      .slice(0, 8)
      .map(Number);
    if (!values || values.length < 4) return null;
    const total = values.reduce((a, b) => a + b, 0),
      idle = values[3] + (values[4] || 0);
    const before = oldCpu;
    oldCpu = { total, idle };
    if (!before || total <= before.total || idle < before.idle) return null;
    return Math.max(
      0,
      Math.round(100 * (1 - (idle - before.idle) / (total - before.total))),
    );
  }

  // Only retain selected fields. Never copy wireless keys or process arguments to the UI.
  async function inventory(now) {
    const [
      wifi,
      dhcp,
      hints,
      wgRes,
      arp,
      mntRes,
      trRes,
      svcMap,
      staticRes,
      acmeRes,
      ddnsRes,
      sqmRes,
    ] = await Promise.all([
      wireless(),
      leases(),
      hostHints(),
      wgInstances(),
      read("/proc/net/arp"),
      mountPoints(),
      trafficSummary(),
      allServices(),
      uciGet("dhcp", "host"),
      uciGet("acme", "cert"),
      uciGet("ddns", "service"),
      uciGet("sqm", "queue"),
    ]);
    const uciList = (res, type) => {
      const vals = res?.values || (res && !res.values ? res : null);
      if (!vals || typeof vals !== "object") return [];
      return Object.values(vals).filter((v) => v && v[".type"] === type);
    };
    const isUciOn = (v, defaultOn = false) =>
      v == null ? defaultOn : v !== "0" && v !== 0 && v !== false && v !== "false";
    const acmeCerts = uciList(acmeRes, "cert");
    const ddnsRules = uciList(ddnsRes, "service");
    const sqmQueues = uciList(sqmRes, "queue");
    const states = names.map((name) => {
      const svc = svcMap?.[name];
      const instances = svc ? Object.values(svc.instances || {}) : [];
      if (instances.length) {
        const running = instances.filter((s) => s.running).length;
        return {
          name,
          up: running > 0,
          instances: instances.length,
        };
      }
      // Cron / oneshot UCI-backed services that do not stay resident in procd
      if (name === "acme" && acmeCerts.length) {
        const enabled = acmeCerts.filter((c) => isUciOn(c.enabled, true)).length;
        return {
          name: "acme",
          up: enabled > 0,
          instances: enabled,
          total: acmeCerts.length,
          kind: "cert",
        };
      }
      if (name === "ddns" && ddnsRules.length) {
        const enabled = ddnsRules.filter((r) => isUciOn(r.enabled, false)).length;
        return {
          name: "ddns",
          up: enabled > 0,
          instances: enabled,
          total: ddnsRules.length,
          kind: "uci",
        };
      }
      if (name === "sqm" && sqmQueues.length) {
        const enabled = sqmQueues.filter((q) => isUciOn(q.enabled, false)).length;
        return {
          name: "sqm",
          up: enabled > 0,
          instances: enabled,
          total: sqmQueues.length,
          kind: "uci",
        };
      }
      if (!svc) return null;
      return {
        name,
        up: null,
        instances: 0,
      };
    });
    const hosts = new Map();
    function host(mac) {
      mac = String(mac || "").toUpperCase();
      if (
        !/^([A-F0-9]{2}:){5}[A-F0-9]{2}$/.test(mac) ||
        mac === "00:00:00:00:00:00"
      )
        return;
      if (!hosts.has(mac)) hosts.set(mac, { mac });
      return hosts.get(mac);
    }
    const dhcp4 = (dhcp?.dhcp_leases || []).filter((e) => e.expires !== 0);
    const dhcp6 = (dhcp?.dhcp6_leases || []).filter((e) => e.expires !== 0);
    for (const entry of dhcp4) {
      const h = host(entry.macaddr);
      if (h)
        Object.assign(h, {
          name: entry.hostname,
          ip: entry.ipaddr,
          lease: entry.expires,
        });
    }
    for (const line of (arp?.data || "").split("\n")) {
      const [ip, , flags, mac, , dev] = line.trim().split(/\s+/);
      if (!(Number(flags) & 2)) continue;
      const h = host(mac);
      if (h) Object.assign(h, { ip, dev, arp: true });
    }
    // Attach IPv6 addresses from DHCPv6 leases + getHostHints (covers SLAAC & DHCPv6)
    const addIp6 = (h, addr) => {
      const s = String(addr || "").split("/")[0].trim();
      if (!s || !s.includes(":") || /^fe80:/i.test(s) || s === "::1") return;
      if (!h.ip6s) h.ip6s = [];
      if (!h.ip6s.includes(s)) h.ip6s.push(s);
    };
    for (const l6 of dhcp6) {
      const addrs = Array.isArray(l6.ip6addrs)
        ? l6.ip6addrs
        : l6.ip6addr
          ? [l6.ip6addr]
          : [];
      const byMac = l6.macaddr ? hosts.get(String(l6.macaddr).toUpperCase()) : null;
      if (byMac) {
        for (const a of addrs) addIp6(byMac, a);
        if (l6.duid) byMac.duid = l6.duid;
        continue;
      }
      const hn = (l6.hostname || "").trim().toLowerCase();
      if (!hn || hn === "*") continue;
      for (const h of hosts.values()) {
        if ((h.name || "").trim().toLowerCase() === hn) {
          for (const a of addrs) addIp6(h, a);
          if (l6.duid) h.duid = l6.duid;
        }
      }
    }
    if (hints && typeof hints === "object") {
      for (const [mac, info] of Object.entries(hints)) {
        const h = hosts.get(String(mac).toUpperCase());
        if (!h || !info) continue;
        if (!h.name && info.name) h.name = info.name;
        for (const a of info.ip6addrs || []) addIp6(h, a);
      }
    }
    for (const h of hosts.values()) {
      if (h.ip6s?.length) {
        h.ip6s.sort((a, b) => Number(/^f[cd]/i.test(a)) - Number(/^f[cd]/i.test(b)));
        h.ip6 = h.ip6s[0];
      }
    }
    // Tag devices that already have a static DHCP reservation in /etc/config/dhcp
    const staticByMac = new Map();
    const staticVals = staticRes?.values || (staticRes && !staticRes.values ? staticRes : null);
    if (staticVals && typeof staticVals === "object") {
      for (const [sid, entry] of Object.entries(staticVals)) {
        if (!entry || entry[".type"] !== "host") continue;
        const macs = Array.isArray(entry.mac)
          ? entry.mac
          : entry.mac
            ? String(entry.mac).split(/\s+/)
            : [];
        for (const rawM of macs) {
          const m = String(rawM || "").trim().toUpperCase();
          if (m) staticByMac.set(m, { sid, ip: entry.ip || null, name: entry.name || null });
        }
      }
    }
    for (const h of hosts.values()) {
      const st = staticByMac.get(h.mac);
      if (st) {
        h.isStatic = true;
        h.staticSid = st.sid;
        if (!h.name && st.name) h.name = st.name;
        if (h.lease === undefined) h.lease = false;
      }
    }
    const radios = [];
    for (const [radio, r] of Object.entries(wifi || {})) {
      if (!Array.isArray(r?.interfaces)) continue;
      for (const iface of r.interfaces) {
        if (!iface.ifname) continue;
        const iw = iface.iwinfo || r.iwinfo || {};
        const ifaceDisabled =
          iface.config?.disabled === true ||
          iface.config?.disabled === 1 ||
          iface.config?.disabled === "1";
        radios.push({
          radio,
          device: iface.ifname,
          ssid: iw.ssid || iface.config?.ssid,
          channel: iw.channel || r.config?.channel,
          frequency: iw.frequency,
          txpower: number(iw.txpower),
          noise: number(iw.noise),
          mode: r.config?.htmode,
          band: r.config?.band,
          up: Boolean(r.up && !r.disabled && !ifaceDisabled),
        });
      }
    }
    const next = new Map();
    await Promise.all(
      radios.map(async (r) => {
        if (!r.up) return;
        const stations = (await assoc(r.device))?.results;
        if (!Array.isArray(stations)) return;
        r.count = stations.length;
        for (const station of stations) {
          const h = host(station.mac);
          if (!h) continue;
          const key = r.device + "/" + h.mac,
            prior = stationBytes.get(key);
          const rx = number(station.rx?.bytes ?? station.rx_bytes),
            tx = number(station.tx?.bytes ?? station.tx_bytes);
          const elapsed = (now - prior?.time) / 1000;
          const rxRate = number(station.rx?.rate);
          const txRate = number(station.tx?.rate);
          Object.assign(h, {
            wireless: true,
            dev: r.device,
            ssid: r.ssid,
            signal: number(station.signal),
            noise: number(station.noise),
            rxRate: rxRate != null ? rxRate / 1000 : null,
            txRate: txRate != null ? txRate / 1000 : null,
            down: rate(tx, prior?.tx, elapsed),
            up: rate(rx, prior?.rx, elapsed),
          });
          next.set(key, { rx, tx, time: now });
        }
      }),
    );
    stationBytes.clear();
    for (const [k, v] of next) stationBytes.set(k, v);

    // Optional solstice-traffic integration: today's totals + wired/wireless per-device traffic
    let todayTraffic = null;
    if (trRes?.ok) {
      const dtNow = new Date(now);
      const todayKey =
        dtNow.getFullYear() +
        "-" +
        String(dtNow.getMonth() + 1).padStart(2, "0") +
        "-" +
        String(dtNow.getDate()).padStart(2, "0");
      const dayList = Array.isArray(trRes.days) ? trRes.days : [];
      const dayEntry = dayList.find((d) => (d.k || d.date) === todayKey) || null;
      if (dayEntry) {
        const kd = number(dayEntry.kd) || 0,
          ku = number(dayEntry.ku) || 0,
          md = number(dayEntry.md) || 0,
          mu = number(dayEntry.mu) || 0,
          pd = number(dayEntry.pd) || 0,
          pu = number(dayEntry.pu) || 0,
          od = number(dayEntry.od) || 0,
          ou = number(dayEntry.ou) || 0;
        const hasV2 = kd + ku + md + mu + pd + pu + od + ou > 0;
        const direct = hasV2 ? kd + ku + md + mu : number(dayEntry.direct) || 0;
        const mihomo = hasV2 ? pd + pu : number(dayEntry.mihomo) || 0;
        const other = hasV2 ? od + ou : number(dayEntry.other) || 0;
        const rx = hasV2 ? kd + md + pd + od : number(dayEntry.rx) ?? direct + mihomo + other;
        const tx = hasV2 ? ku + mu + pu + ou : number(dayEntry.tx) || 0;
        todayTraffic = {
          rx,
          tx,
          total: rx + tx,
          direct,
          mihomo,
          other,
        };
      }
      const nextDevT = new Map();
      const byIp = new Map();
      for (const h of hosts.values()) if (h.ip) byIp.set(h.ip, h);
      for (const d of trRes.devices || []) {
        const keyMac = String(d.mac || "").toUpperCase();
        const existing =
          (keyMac && hosts.get(keyMac)) || (d.ip && byIp.get(d.ip));
        const h = existing || (d.mac && host(d.mac));
        if (!h) continue;
        if (!existing) h.trOnly = true;
        if (!h.name && d.name && d.name !== d.ip) h.name = d.name;
        if (!h.ip && d.ip) h.ip = d.ip;
        if (!h.dev && d.iface) h.dev = d.iface;
        const dMap = d.days || {};
        const dEntry = dMap[todayKey] || null;
        const trx = Array.isArray(dEntry)
          ? number(dEntry[0]) || 0
          : number(dEntry?.rx ?? dEntry?.down) || 0;
        const ttx = Array.isArray(dEntry)
          ? number(dEntry[1]) || 0
          : number(dEntry?.tx ?? dEntry?.up) || 0;
        h.todayRx = trx;
        h.todayTx = ttx;
        h.todayTotal = trx + ttx;
        const tKey = h.mac || h.ip;
        const prior = devTrafficBytes.get(tKey);
        const dt = prior ? (now - prior.time) / 1000 : 0;
        if (h.down == null && prior && dt > 0 && dt < 120) {
          const rDown = rate(trx, prior.rx, dt),
            rUp = rate(ttx, prior.tx, dt);
          if (rDown != null) h.down = rDown;
          if (rUp != null) h.up = rUp;
        }
        nextDevT.set(tKey, { rx: trx, tx: ttx, time: now });
      }
      devTrafficBytes.clear();
      for (const [k, v] of nextDevT) devTrafficBytes.set(k, v);
    }

    // Real external mount points (excluding virtual / duplicate filesystems)
    const skipMounts = new Set(["/", "/tmp", "/dev", "/proc", "/sys", "/rom", "/overlay", "/var"]);
    const seenMnt = new Set();
    const mounts = [];
    for (const m of mntRes?.result || []) {
      if (
        !m?.mount ||
        skipMounts.has(m.mount) ||
        /^\/(dev|proc|sys|run|rom|overlay)\b/.test(m.mount) ||
        seenMnt.has(m.mount) ||
        !m.size
      )
        continue;
      seenMnt.add(m.mount);
      mounts.push({
        mount: m.mount,
        device: m.device || "",
        total: number(m.size) || 0,
        free: number(m.avail ?? m.free) || 0,
      });
    }

    return {
      clients: [...hosts.values()],
      radios,
      services: states.filter(Boolean),
      mounts,
      wgRaw: wgRes && typeof wgRes === "object" ? wgRes : null,
      todayTraffic,
      dhcpCount: dhcp4.length,
      dhcp6Count: dhcp6.length,
      known: !!(
        dhcp?.dhcp_leases ||
        arp?.data ||
        radios.some((r) => r.count != null)
      ),
    };
  }

  function buildSnapshot(core, inv) {
    const {
      now,
      rtt,
      boardInfo,
      info,
      interfaces,
      wan,
      uplinks,
      physical,
      links,
      usage,
      count,
      limit,
      temp,
    } = core;
    const tunnels = interfaces
      .filter((i) => i.proto === "wireguard")
      .map((i) => ({
        name: "WireGuard · " + i.interface,
        up: i.up,
        tunnel: true,
      }));
    const extra = inv || {
      clients: [],
      radios: [],
      services: [],
      mounts: [],
      wgRaw: null,
      todayTraffic: null,
      dhcpCount: 0,
      dhcp6Count: 0,
      known: false,
    };
    const nowSec = Math.floor(now / 1000);
    const wgRaw = extra.wgRaw || {};
    const wg = interfaces
      .filter((i) => i.proto === "wireguard")
      .map((i) => {
        const inst = wgRaw[i.interface] || wgRaw[i.l3_device || i.device] || null;
        const rawPeers = Array.isArray(inst?.peers) ? inst.peers : [];
        let totalRx = 0, totalTx = 0, activePeers = 0;
        const peers = rawPeers
          .map((p, idx) => {
            const hs = number(p.latest_handshake) || 0;
            const age = hs > 0 ? Math.max(0, nowSec - hs) : null;
            const active = age != null && age <= 180;
            const rx = number(p.transfer_rx) || 0;
            const tx = number(p.transfer_tx) || 0;
            totalRx += rx;
            totalTx += tx;
            if (active) activePeers++;
            return {
              name: p.name || p.description || "Peer " + (idx + 1),
              active,
              age,
              rx,
              tx,
              endpoint: p.endpoint && p.endpoint !== "(none)" ? p.endpoint : null,
              ips: Array.isArray(p.allowed_ips) ? p.allowed_ips : [],
            };
          })
          .sort(
            (a, b) =>
              Number(b.active) - Number(a.active) ||
              (a.age ?? 1e12) - (b.age ?? 1e12) ||
              b.rx + b.tx - (a.rx + a.tx),
          );
        const v4 = i["ipv4-address"]?.[0];
        return {
          name: i.interface,
          up: !!i.up,
          ip: v4 ? v4.address + (v4.mask != null ? "/" + v4.mask : "") : null,
          listenPort: inst?.listen_port && inst.listen_port !== "0" ? inst.listen_port : null,
          peers,
          activePeers,
          totalRx,
          totalTx,
        };
      });
    // Filter out upstream WAN-port ARP neighbors (e.g. ISP / upstream office LAN on dedicated WAN NIC)
    const wanDev = wan?.l3_device || wan?.device;
    const lanIface = interfaces.find((i) => i.interface === "lan");
    const lanDev = lanIface?.l3_device || lanIface?.device;
    const lanV4 = lanIface?.["ipv4-address"]?.[0];
    const ipToInt = (ip) => {
      const p = String(ip || "").split(".").map(Number);
      return p.length === 4 && p.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)
        ? (((p[0] << 24) | (p[1] << 16) | (p[2] << 8) | p[3]) >>> 0)
        : null;
    };
    const lanNetInt = lanV4?.address ? ipToInt(lanV4.address) : null;
    const lanMaskBits = Number.isInteger(lanV4?.mask) && lanV4.mask >= 0 && lanV4.mask <= 32
      ? (lanV4.mask === 0 ? 0 : (0xffffffff << (32 - lanV4.mask)) >>> 0)
      : null;
    const inLanSubnet = (ip) => {
      if (lanNetInt == null || lanMaskBits == null) return true;
      const n = ipToInt(ip);
      return n == null || ((n & lanMaskBits) >>> 0) === ((lanNetInt & lanMaskBits) >>> 0);
    };
    const dedicatedWan = !!(wanDev && lanDev && wanDev !== lanDev);
    const clients = (extra.clients || []).filter((c) => {
      if (!dedicatedWan) return true;
      if (c.wireless || c.lease !== undefined) return true;
      if (c.dev === wanDev) return false;
      if (c.trOnly && c.ip && !inLanSubnet(c.ip)) return false;
      return true;
    });
    return {
      ...extra,
      clients,
      wg,
      inventoryReady: !!inv,
      services: [
        ...extra.services.filter((s) => s.name === "openclash"),
        ...tunnels,
        ...extra.services.filter((s) => s.name !== "openclash"),
      ],
      now,
      rtt,
      board: boardInfo,
      info,
      interfaces,
      wan,
      uplinks,
      physical,
      links,
      history,
      usage,
      cores,
      count,
      limit,
      temp,
    };
  }

  async function sample(opts = {}) {
    const { onInventory, coreOnly } = opts;
    const now = Date.now();
    const t0 = performance.now();

    // Measure management latency strictly on the lightweight system.info RPC
    const infoPromise = system().then((res) => {
      const ms = performance.now() - t0;
      return {
        res,
        rtt:
          ms < 10
            ? Math.max(0.1, Math.round(ms * 10) / 10)
            : Math.round(ms),
      };
    });

    const needSlow = !coreOnly && (!slow || now - lastSlow >= 15000);
    if (needSlow && !slowPending) {
      slowPending = inventory(now)
        .then((res) => {
          slow = res;
          lastSlow = Date.now();
          slowPending = null;
          return res;
        })
        .catch(() => {
          slowPending = null;
          return null;
        });
    }

    const [infoWrap, net, dev, proc, count, limit, temp, boardRes, portsRes] =
      await Promise.all([
        infoPromise,
        dump(),
        devices(),
        read("/proc/stat"),
        readNumber(fileCount + "count"),
        readNumber(fileCount + "max"),
        readNumber("/sys/class/thermal/thermal_zone0/temp"),
        boardCache ? Promise.resolve(boardCache) : board(),
        portsCache !== undefined ? Promise.resolve(portsCache) : ports(),
      ]);

    const info = infoWrap.res;
    if (!info?.memory || !Array.isArray(net?.interface))
      throw Error("LuCI RPC unavailable");

    if (info.uptime < uptime || now - prevTime > 90000) {
      history.clear();
      previous.clear();
      prevPortBytes.clear();
      cores.length = 0;
      oldCpu = null;
      stationBytes.clear();
    }
    uptime = info.uptime;
    if (boardRes) boardCache = boardRes;
    if (portsCache === undefined) portsCache = portsRes || null;
    const identity = [boardCache, portsCache];

    const interfaces = net.interface.filter((i) => i.interface !== "loopback");
    const isPrivateV4 = (ip) => {
      const m = /^(\d+)\.(\d+)\./.exec(String(ip || ""));
      if (!m) return true;
      const a = +m[1], b = +m[2];
      return (
        a === 10 ||
        a === 127 ||
        (a === 172 && b >= 16 && b <= 31) ||
        (a === 192 && b === 168) ||
        (a === 100 && b >= 64 && b <= 127) ||
        (a === 169 && b === 254)
      );
    };
    const wanScore = (i) => {
      if (!i?.up) return -1e6;
      const hasDef = !!i.route?.some((r) => r.target === "0.0.0.0" && +r.mask === 0);
      if (!hasDef) return -1e4;
      let sc = 0;
      const ip4 = i["ipv4-address"]?.[0]?.address;
      if (ip4 && !isPrivateV4(ip4)) sc += 100;
      if (i.interface === "wan") sc += 60;
      else if (/^wan\d*$/i.test(i.interface)) sc += 45;
      if (i.proto === "pppoe") sc += 30;
      if (i["dns-server"]?.length) sc += 20;
      if (/modem|bridge|mgmt/i.test(i.interface)) sc -= 40;
      sc -= (Number(i.metric) || 0) * 0.01;
      return sc;
    };
    const defaultWans = interfaces
      .filter((i) => i.up && i.route?.some((r) => r.target === "0.0.0.0" && +r.mask === 0))
      .sort((a, b) => wanScore(b) - wanScore(a));
    const wan =
      defaultWans[0] ||
      interfaces.find((i) => i.interface === "wan") ||
      interfaces.find((i) => i.up) ||
      interfaces[0];

    // Collect ALL upstream interfaces and merge IPv6 companions (e.g. wan + wan6) into logical uplinks
    const isLanOrInternal = (i) =>
      !i ||
      i.interface === "loopback" ||
      /^lan\d*$/i.test(i.interface) ||
      /^docker/i.test(i.interface) ||
      i.proto === "wireguard" ||
      i.proto === "none";
    const isV6CompanionProto = (p) =>
      ["dhcpv6", "6in4", "6rd", "dslite", "map"].includes(String(p || "").toLowerCase());
    const isUpstreamCandidate = (i) => {
      if (isLanOrInternal(i)) return false;
      const hasDef = !!i.route?.some(
        (r) => (r.target === "0.0.0.0" || r.target === "::") && +r.mask === 0,
      );
      if (hasDef) return true;
      if (/^(wan|wwan|modem|lte|5g|mobile|usb|pppoe)/i.test(i.interface)) return true;
      if (["pppoe", "dhcp", "dhcpv6", "qmi", "mbim", "ncm", "3g", "modemmanager", "wwan"].includes(i.proto))
        return true;
      return false;
    };
    const upCandidates = interfaces.filter(isUpstreamCandidate);
    const v6Only = new Set();
    const v6Parent = new Map();
    const v6Score = (i) =>
      (i?.up ? 100 : 0) +
      (i?.["ipv6-prefix"]?.length ? 50 : 0) +
      (i?.["ipv6-address"]?.some((a) => !/^fe80:/i.test(a.address)) ? 20 : 0);
    for (const c of upCandidates) {
      const hasV4 = !!(c["ipv4-address"]?.length);
      const isV6Name = /(?:[_-]?v?6)$/i.test(c.interface);
      if (hasV4 || (!isV6Name && !isV6CompanionProto(c.proto))) continue;
      const base = c.interface.replace(/(?:[_-]?v?6)$/i, "");
      const parent = upCandidates.find(
        (p) =>
          p !== c &&
          !v6Only.has(p) &&
          (p.interface === base ||
            (p.l3_device &&
              c.l3_device &&
              p.l3_device === c.l3_device &&
              p["ipv4-address"]?.length)),
      );
      if (parent) {
        v6Only.add(c);
        const prev = v6Parent.get(parent);
        if (!prev || v6Score(c) > v6Score(prev)) v6Parent.set(parent, c);
      }
    }
    const uplinks = upCandidates
      .filter((i) => !v6Only.has(i))
      .map((i) => {
        const i6 =
          v6Parent.get(i) ||
          (i["ipv6-prefix"]?.length ||
          i["ipv6-address"]?.some((a) => !/^fe80:/i.test(a.address))
            ? i
            : null);
        const v4 = i["ipv4-address"]?.[0] || null;
        const gw4 =
          i.route?.find((r) => r.target === "0.0.0.0" && +r.mask === 0)?.nexthop ||
          v4?.ptpaddress ||
          null;
        const v6 =
          i6?.["ipv6-address"]?.find((a) => !/^fe80:/i.test(a.address)) || null;
        const pd6 = i6?.["ipv6-prefix"]?.[0] || null;
        const gw6 =
          i6?.route?.find((r) => r.target === "::" && +r.mask === 0)?.nexthop ||
          null;
        const dns4 = Array.isArray(i["dns-server"]) ? i["dns-server"] : [];
        const dns6 =
          i6 && i6 !== i && Array.isArray(i6["dns-server"])
            ? i6["dns-server"]
            : [];
        const hasDef = !!(
          i.route?.some((r) => r.target === "0.0.0.0" && +r.mask === 0) ||
          i6?.route?.some((r) => r.target === "::" && +r.mask === 0)
        );
        return {
          name: i.interface,
          iface6: i6 && i6 !== i ? i6.interface : null,
          primary: i === wan,
          up: !!(i.up || i6?.up),
          hasDef,
          proto: i.proto || "",
          proto6: i6?.proto || null,
          device: i.l3_device || i.device || "",
          ip4: v4 ? v4.address + (v4.mask != null ? "/" + v4.mask : "") : null,
          gw4,
          dns4,
          ip6: v6 ? v6.address + (v6.mask != null ? "/" + v6.mask : "") : null,
          pd6: pd6 ? pd6.address + (pd6.mask != null ? "/" + pd6.mask : "") : null,
          gw6,
          dns6,
          uptime: Number.isFinite(i.uptime)
            ? i.uptime
            : Number.isFinite(i6?.uptime)
              ? i6.uptime
              : null,
          metric: Number(i.metric) || 0,
          _score: i === wan ? 1e9 : wanScore(i),
        };
      })
      .sort((a, b) => Number(b.primary) - Number(a.primary) || Number(b.up) - Number(a.up) || b._score - a._score);

    const elapsed = (now - prevTime) / 1000;
    prevTime = now;
    const current = new Map();
    for (const i of interfaces) {
      const key = i.l3_device || i.device;
      const s = dev?.[key]?.stats;
      if (!key || !s || current.has(key)) continue;
      const rx = number(s.rx_bytes),
        tx = number(s.tx_bytes),
        before = previous.get(key);
      current.set(key, { rx, tx });
      if (!history.has(key)) history.set(key, []);
      const points = history.get(key);
      const down = rate(rx, before?.rx, elapsed),
        up = rate(tx, before?.tx, elapsed);
      if (down != null && up != null) points.push({ time: now, down, up });
      while (points.length > 240 || points[0]?.time < now - 600000)
        points.shift();
    }
    previous.clear();
    for (const [k, v] of current) previous.set(k, v);
    for (const key of history.keys())
      if (!current.has(key)) history.delete(key);

    const usage = cpu(proc?.data);
    if (usage != null) cores.push({ time: now, usage });
    while (cores[0]?.time < now - 300000) cores.shift();
    persistWave(now);

    const physical = (identity[1]?.result || []).filter(
      (p) =>
        dev?.[p.device] && !dev[p.device].wireless && !/^br-|\./.test(p.device),
    );
    const list = physical.length
      ? physical
      : interfaces
          .map((i) => ({ device: i.l3_device || i.device, role: i.interface }))
          .filter((p) => p.device);

    const nextPortBytes = new Map();
    const links = list.map((p) => {
      const entry = dev?.[p.device],
        link = entry?.link;
      const up = physical.length
        ? !!link?.carrier
        : !!interfaces.find((i) => i.interface === p.role)?.up;
      const spd =
        physical.length && up && link.speed > 0 ? link.speed : null;
      if (spd != null) {
        const best = peakSpeed.get(p.device) || 0;
        if (spd > best) peakSpeed.set(p.device, spd);
      }
      const downgraded =
        spd != null && spd <= 100 && (peakSpeed.get(p.device) || 0) >= 1000;
      const rx = number(entry?.stats?.rx_bytes),
        tx = number(entry?.stats?.tx_bytes);
      const prior = prevPortBytes.get(p.device);
      let active = false,
        bps = 0,
        rxBps = null,
        txBps = null;
      if (up && prior && elapsed > 0 && elapsed < 90) {
        const dRx =
          rx != null && prior.rx != null && rx >= prior.rx ? rx - prior.rx : 0;
        const dTx =
          tx != null && prior.tx != null && tx >= prior.tx ? tx - prior.tx : 0;
        rxBps = (dRx * 8) / elapsed;
        txBps = (dTx * 8) / elapsed;
        const delta = dRx + dTx;
        if (delta > 0) {
          active = true;
          bps = (delta * 8) / elapsed;
        }
      }
      if (rx != null || tx != null) nextPortBytes.set(p.device, { rx, tx });
      return {
        ...p,
        up,
        speed: spd,
        duplex: link?.duplex && link.duplex !== "unknown" ? link.duplex : null,
        downgraded,
        active,
        bps,
        rxBps,
        txBps,
        mac: entry?.mac || null,
        rx: entry?.stats?.rx_bytes,
        tx: entry?.stats?.tx_bytes,
        rxErrors: number(entry?.stats?.rx_errors) || 0,
        txErrors: number(entry?.stats?.tx_errors) || 0,
        rxDropped: number(entry?.stats?.rx_dropped) || 0,
        txDropped: number(entry?.stats?.tx_dropped) || 0,
      };
    });
    prevPortBytes.clear();
    for (const [k, v] of nextPortBytes) prevPortBytes.set(k, v);

    const core = {
      now,
      rtt: infoWrap.rtt,
      boardInfo: identity[0] || {},
      info,
      interfaces,
      wan,
      uplinks,
      physical: !!physical.length,
      links,
      usage,
      count,
      limit,
      temp: temp != null && temp > 0 && temp < 150000 ? temp / 1000 : null,
    };

    latestCore = core;

    // On progressive cold start, if inventory is still in-flight, return core immediately
    // and notify caller as soon as inventory settles using latestCore.
    if (!slow && slowPending) {
      if (onInventory) {
        slowPending.then((inv) => {
          if (inv && latestCore) onInventory(buildSnapshot(latestCore, inv));
        });
      } else {
        await slowPending;
      }
    } else if (slowPending && onInventory) {
      slowPending.then((inv) => {
        if (inv && latestCore) onInventory(buildSnapshot(latestCore, inv));
      });
    }

    return buildSnapshot(core, slow);
  }

  return {
    sample,
    cpu,
    async connections(snapshot) {
      // Avoid pulling a large connection table on every poll.
      if (snapshot.count == null || snapshot.count > 2048) return null;
      const rows = (await conntrack())?.result;
      if (!Array.isArray(rows)) return null;
      const hits = new Map();
      for (const c of rows)
        if (c.src) hits.set(c.src, 1 + (hits.get(c.src) || 0));
      hits.total = rows.length;
      return hits.size || !rows.length ? hits : null;
    },
    async bindStaticLease({ mac, ip, name }) {
      const cleanMac = String(mac || "").trim().toUpperCase();
      const cleanIp = String(ip || "").trim();
      if (!/^([A-F0-9]{2}:){5}[A-F0-9]{2}$/.test(cleanMac))
        throw Error("Invalid MAC");
      const parts = cleanIp.split(".");
      if (
        parts.length !== 4 ||
        parts.some((s) => !/^(0|[1-9]\d{0,2})$/.test(s) || Number(s) > 255) ||
        cleanIp === "0.0.0.0" ||
        cleanIp === "255.255.255.255"
      )
        throw Error("Invalid IPv4");
      const rawName = String(name || "")
        .trim()
        .replace(/[^a-zA-Z0-9._-]+/g, "-")
        .replace(/^-+|-+$/g, "");
      const cleanName =
        rawName || "host-" + cleanMac.replace(/:/g, "").slice(-4).toLowerCase();
      const chg = await uciChangesRaw();
      const chgMap = chg && typeof chg === "object" ? chg : {};
      const anyDirty = Object.keys(chgMap).filter(
        (k) => Array.isArray(chgMap[k]) && chgMap[k].length > 0,
      );
      if (anyDirty.length) throw Error("Uncommitted UCI changes");
      const existing = await uciGetRaw("dhcp", "host");
      const vals = existing?.values || (existing && !existing.values ? existing : {});
      let foundSid = null;
      let existingMacs = null;
      if (vals && typeof vals === "object") {
        for (const [sid, entry] of Object.entries(vals)) {
          if (!entry || entry[".type"] !== "host") continue;
          const macs = Array.isArray(entry.mac)
            ? entry.mac.map((m) => String(m || "").trim().toUpperCase()).filter(Boolean)
            : entry.mac
              ? String(entry.mac).trim().split(/\s+/).map((m) => m.toUpperCase()).filter(Boolean)
              : [];
          if (macs.includes(cleanMac)) {
            foundSid = sid;
            existingMacs = macs;
          } else if (String(entry.ip || "").trim() === cleanIp) {
            throw Error("IP already bound");
          }
        }
      }
      const payload = {
        name: cleanName,
        ip: cleanIp,
        mac: existingMacs?.length ? existingMacs : [cleanMac],
      };
      if (foundSid) await uciSetRaw("dhcp", foundSid, payload);
      else await uciAddRaw("dhcp", "host", payload);
      try {
        await uciApplyRaw(10, false);
      } catch (e) {
        // rpcd returns UBUS_STATUS_NO_DATA (5) if staged values match committed config
        if (e?.code !== 5 && !/\bubus code 5\b|No data/i.test(String(e?.message || e))) {
          try { await uciRevertRaw("dhcp"); } catch {}
          throw e;
        }
      }
      try {
        window.L?.ui?.changes?.init?.();
      } catch {}
      lastSlow = 0;
      return { name: cleanName, ip: cleanIp, mac: cleanMac, updated: !!foundSid };
    },
  };
};
