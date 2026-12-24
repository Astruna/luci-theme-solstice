-- Optional, called only by the authenticated overview template. No connection
-- metadata, node names or controller credentials leave the router.
local nixio = require "nixio"
local json = require "luci.jsonc"
local uci = require("luci.model.uci").cursor()
local function option(name) return uci:get("openclash", "config", name) end
if option("enable") ~= "1" then return nil end
local raw_port = option("cn_port")
local port = tonumber((raw_port and raw_port ~= "") and raw_port or "9090")
local secret = option("dashboard_password") or ""
if not port or port ~= math.floor(port) or port < 1 or port > 65535 or secret:find("[%c]") then return nil end

local function get(path)
    local sock = assert(nixio.socket("inet", "stream"))
    local function read()
        assert(sock:setopt("socket", "rcvtimeo", 1))
        assert(sock:setopt("socket", "sndtimeo", 1))
        assert(sock:connect("127.0.0.1", port))
        local request = "GET " .. path .. " HTTP/1.0\r\nHost: 127.0.0.1\r\nAuthorization: Bearer "
            .. secret .. "\r\nConnection: close\r\n\r\n"
        assert(sock:send(request) == #request)
        local chunks, size, started = {}, 0, os.time()
        repeat
            local chunk = assert(sock:recv(8192))
            if #chunk == 0 then break end
            size = size + #chunk
            assert(size <= 2097152 and os.time() - started <= 2)
            chunks[#chunks + 1] = chunk
        until false
        local response = table.concat(chunks)
        assert(response:match("^HTTP/1%.[01] 200 "))
        local start = assert(response:find("\r\n\r\n", 1, true))
        return assert(json.parse(response:sub(start + 4)))
    end
    local ok, data = pcall(read)
    sock:close()
    if ok then return data end
end

local snapshot = get("/connections")
if type(snapshot) ~= "table" or type(snapshot.downloadTotal) ~= "number" then return nil end
local connections = snapshot.connections or {}
local nodes = #connections > 0 and (get("/proxies") or {}).proxies or {}
-- Subscription exits are not necessarily in /proxies. Prefer the named
-- provider for duplicate names, and leave ambiguous exits unclassified.
local needProviders = false
for _, c in ipairs(connections) do
    if (c.providerChains or {})[1] or not nodes[(c.chains or {})[1]] then needProviders = true; break end
end
local byProvider, byName = {}, {}
if needProviders then
    for name, group in pairs((get("/providers/proxies") or {}).providers or {}) do
        local types = {}
        for _, node in ipairs(group.proxies or {}) do
            types[node.name] = node.type
            local old = byName[node.name]
            byName[node.name] = (old and old ~= node.type) and "Ambiguous" or node.type
        end
        byProvider[name] = types
    end
end
local totals = {proxy=0, direct=0, other=0, count=#connections}
local proxies = {}
for name in ("Shadowsocks ShadowsocksR Snell Socks5 Http Vmess Vless Trojan Hysteria Hysteria2 WireGuard Tuic Ssh Mieru AnyTLS TrustTunnel Masque Relay"):gmatch("%S+") do
    proxies[name:lower()] = true
end
for _, c in ipairs(connections) do
    local exit = (c.chains or {})[1]
    local provider = (c.providerChains or {})[1]
    local kind = (byProvider[provider] or {})[exit] or (nodes[exit] or {}).type or byName[exit]
    local bucket = "other"
    if kind == "Direct" or (not kind and exit == "DIRECT") then
        bucket = "direct"
    elseif kind and proxies[kind:lower()] then
        bucket = "proxy"
    end
    totals[bucket] = totals[bucket] + math.max(0, tonumber(c.download) or 0)
        + math.max(0, tonumber(c.upload) or 0)
end
return json.stringify(totals)
