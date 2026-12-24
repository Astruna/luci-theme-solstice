#!/usr/bin/env node
/**
 * Solstice Updater & Installer End-to-End Verification Suite
 * Tests tools/package.py, root/usr/libexec/solstice/update.sh, and install.sh
 * against a local mock GitHub HTTP server and sandboxed root filesystem.
 */
"use strict";

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { execFileSync, spawn } = require("node:child_process");

function runSh(script, args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn("sh", [script, ...args], { env, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "", stderr = "";
    child.stdout.on("data", (d) => { stdout += d; });
    child.stderr.on("data", (d) => { stderr += d; });
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, stdout, stderr }));
  });
}

const ROOT = path.resolve(__dirname, "..");
const UPDATE_SH = path.join(ROOT, "root/usr/libexec/solstice/update.sh");
const INSTALL_SH = path.join(ROOT, "install.sh");

function createUcodeShim(dir) {
  const shim = path.join(dir, "ucode-shim.js");
  fs.writeFileSync(
    shim,
    `#!/usr/bin/env node
"use strict";
const fs = require("node:fs");
const args = process.argv.slice(2);
if (args[0] !== "-") {
  console.error("Expected '-' as first arg");
  process.exit(2);
}
const ARGV = args.slice(1);
let code = fs.readFileSync(0, "utf8");
// Translate minimal ucode constructs used by install.sh / update.sh to JS
code = code
  .replace(/^\\s*import\\s+\\{\\s*readfile\\s*\\}\\s+from\\s+['"]fs['"];?/gm, "")
  .replace(/\\bfor\\s*\\(\\s*let\\s+(\\w+)\\s+in\\s+([^)]+)\\)/g, "for (let $1 of $2)");

const readfile = (p) => fs.readFileSync(p, "utf8");
const json = (s) => JSON.parse(s);
const trim = (s) => String(s || "").trim();
const lc = (s) => String(s || "").toLowerCase();
const replace = (s, re, rep) => String(s || "").replace(re, rep);
const match = (s, re) => String(s || "").match(re);
const index = (s, sub) => String(s || "").indexOf(sub);
const substr = (s, start, len) => {
  const str = String(s || "");
  const st = start < 0 ? Math.max(0, str.length + start) : start;
  return len === undefined ? str.slice(st) : str.slice(st, st + len);
};
const length = (s) => (s ? s.length : 0);
const split = (s, sep) => String(s || "").split(sep);
const int = (x) => parseInt(x, 10) || 0;
const type = (x) => (x === null ? "null" : Array.isArray(x) ? "array" : typeof x);
const sprintf = (fmt, val) => {
  if (fmt === "%J\\n") return JSON.stringify(val) + "\\n";
  return String(val);
};
const print = (s) => process.stdout.write(String(s));
const warn = (s) => process.stderr.write(String(s));
const exit = (c) => process.exit(c || 0);

new Function(
  "ARGV","readfile","json","trim","lc","replace","match","index","substr","length","split","int","type","sprintf","print","warn","exit",
  code
)(ARGV, readfile, json, trim, lc, replace, match, index, substr, length, split, int, type, sprintf, print, warn, exit);
`,
    { mode: 0o755 }
  );
  return shim;
}

function sha256(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

(async () => {
  // 0. Static OpenWrt 23.05 ucode compatibility & POSIX shell syntax checks
  for (const script of [INSTALL_SH, UPDATE_SH]) {
    execFileSync("sh", ["-n", script]);
    const src = fs.readFileSync(script, "utf8");
    const ucodeBlocks = [...src.matchAll(/<<'UCODE_EOF'([\s\S]*?)UCODE_EOF/g)].map((m) => m[1]).join("\n");
    assert(ucodeBlocks.length > 0, `${path.basename(script)} should contain ucode blocks`);
    assert(!/\?\.|\?\.\[/.test(ucodeBlocks), `${path.basename(script)} ucode must not use optional chaining`);
    assert(!/let\s*\[/.test(ucodeBlocks), `${path.basename(script)} ucode must not use array destructuring`);
    assert(!/\(\?:|\\x[0-9a-fA-F]{2}|\[[^\]]*\\[sSdDwW]/.test(ucodeBlocks), `${path.basename(script)} ucode regexes must be POSIX ERE compatible`);
  }

  // 1. Test tools/package.py --release-meta & tarball permissions
  execFileSync("python3", [path.join(ROOT, "tools/package.py"), "--release-meta", "--notes", "Initial release"], {
    cwd: ROOT,
  });
  const tarPath = path.join(ROOT, "dist/luci-theme-solstice-1.0.tar.gz");
  const latestMetaPath = path.join(ROOT, "dist/latest.json");
  const sumsPath = path.join(ROOT, "dist/SHA256SUMS");
  assert(fs.existsSync(tarPath), "Tarball must be created");
  assert(fs.existsSync(latestMetaPath), "latest.json must be created");
  assert(fs.existsSync(sumsPath), "SHA256SUMS must be created");

  const tarList = execFileSync("tar", ["-tvzf", tarPath], { encoding: "utf8" });
  assert.match(tarList, /^-rwxr-xr-x.*usr\/libexec\/solstice\/update\.sh$/m, "update.sh must have 0755 mode in tarball");
  assert.match(tarList, /^-rwxr-xr-x.*etc\/uci-defaults\/90_luci-theme-solstice$/m, "uci-defaults must have 0755 mode");
  assert.match(tarList, /usr\/share\/solstice\/version$/m, "version file must be packaged in tarball");

  const tarBytes = fs.readFileSync(tarPath);
  const tarHash = sha256(tarBytes);

  // 2. Spin up mock GitHub HTTP server
  let mode = "latest";
  let corruptHash = false;
  let omitHash = false;
  let badAssetName = false;
  let serveIpk = false;
  const fakeIpkBytes = Buffer.from("FAKE_IPK_PACKAGE_DATA");
  const fakeIpkHash = sha256(fakeIpkBytes);
  const server = http.createServer((req, res) => {
    if (req.url === "/Astruna/luci-theme-solstice/releases/latest/download/latest.json") {
      if (mode === "api-fallback") {
        res.writeHead(404);
        return res.end("Not Found");
      }
      const assets = {};
      if (serveIpk) {
        assets.ipk = {
          name: "luci-theme-solstice_1.0-1_all.ipk",
          sha256: fakeIpkHash,
        };
      }
      assets.tar = {
        name: badAssetName ? "../evil-solstice.tar.gz" : "luci-theme-solstice-1.0.tar.gz",
        ...(omitHash ? {} : { sha256: corruptHash ? "0".repeat(64) : tarHash }),
      };
      const body = {
        version: "1.0",
        tag: "v1.0",
        notes: "- Added GitHub one-click updater\n- Improved performance",
        published_at: "2026-12-24T12:00:00Z",
        assets,
      };
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify(body));
    }

    if (req.url === "/repos/Astruna/luci-theme-solstice/releases/latest") {
      const base = `http://127.0.0.1:${server.address().port}`;
      const body = {
        tag_name: "v1.0",
        body: "API fallback release notes",
        published_at: "2026-12-24T12:00:00Z",
        html_url: `${base}/Astruna/luci-theme-solstice/releases/tag/v1.0`,
        assets: [
          {
            name: "luci-theme-solstice-1.0.tar.gz",
            browser_download_url: `${base}/Astruna/luci-theme-solstice/releases/download/v1.0/luci-theme-solstice-1.0.tar.gz`,
          },
          {
            name: "SHA256SUMS",
            browser_download_url: `${base}/Astruna/luci-theme-solstice/releases/download/v1.0/SHA256SUMS`,
          },
        ],
      };
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify(body));
    }

    if (req.url === "/Astruna/luci-theme-solstice/releases/download/v1.0/SHA256SUMS") {
      res.writeHead(200, { "Content-Type": "text/plain" });
      return res.end(`${corruptHash ? "f".repeat(64) : tarHash}  luci-theme-solstice-1.0.tar.gz\n`);
    }

    if (req.url === "/Astruna/luci-theme-solstice/releases/download/v1.0/luci-theme-solstice-1.0.tar.gz") {
      res.writeHead(200, { "Content-Type": "application/gzip" });
      return res.end(tarBytes);
    }

    if (req.url === "/Astruna/luci-theme-solstice/releases/download/v1.0/luci-theme-solstice_1.0-1_all.ipk") {
      res.writeHead(200, { "Content-Type": "application/octet-stream" });
      return res.end(fakeIpkBytes);
    }

    res.writeHead(404);
    res.end("Not Found");
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "solstice-upd-test-"));
  const fakeRoot = path.join(workDir, "root");
  const lockDir = path.join(workDir, "update.lock");
  const ucodeShim = createUcodeShim(workDir);

  try {
    fs.mkdirSync(path.join(fakeRoot, "usr/share/solstice"), { recursive: true });
    fs.mkdirSync(path.join(fakeRoot, "etc/config"), { recursive: true });
    fs.writeFileSync(path.join(fakeRoot, "usr/share/solstice/version"), "1.0-rc1\n");
    const customCfg = "config solstice 'main'\n\toption appearance 'night'\n\toption poll_interval '10'\n";
    fs.writeFileSync(path.join(fakeRoot, "etc/config/solstice"), customCfg);

    const env = {
      ...process.env,
      SOLSTICE_GITHUB_BASE: baseUrl,
      SOLSTICE_API_BASE: baseUrl,
      SOLSTICE_ROOT: fakeRoot,
      SOLSTICE_UCODE: ucodeShim,
      SOLSTICE_PKG_MGR: "tar",
      SOLSTICE_LOCK_DIR: lockDir,
    };

    const runUpd = async (arg) => {
      const r = await runSh(UPDATE_SH, [arg], env);
      return { status: r.status, json: JSON.parse(r.stdout.trim()), stderr: r.stderr };
    };

    // 3. Invalid action rejected
    const bad = await runUpd("rm -rf /");
    assert.notEqual(bad.status, 0);
    assert.equal(bad.json.ok, false);

    // 4. version
    const ver = await runUpd("version");
    assert.equal(ver.status, 0);
    assert.equal(ver.json.ok, true);
    assert.equal(ver.json.current, "1.0-rc1");
    assert.equal(ver.json.pkg_mgr, "tar");

    // 5. check via latest.json (1.0-rc1 -> 1.0)
    const chk = await runUpd("check");
    assert.equal(chk.status, 0);
    assert.equal(chk.json.ok, true);
    assert.equal(chk.json.has_update, true);
    assert.equal(chk.json.latest, "1.0");
    assert.equal(chk.json.sha256, tarHash);

    // 6. check via GitHub Releases API fallback
    mode = "api-fallback";
    const chkApi = await runUpd("check");
    assert.equal(chkApi.status, 0);
    assert.equal(chkApi.json.ok, true);
    assert.equal(chkApi.json.has_update, true);
    assert.equal(chkApi.json.latest, "1.0");
    assert.match(chkApi.json.sums_url, /SHA256SUMS$/);
    mode = "latest";

    // 7. upgrade rejects corrupted SHA256 (fail closed)
    corruptHash = true;
    const badUpg = await runUpd("upgrade");
    assert.notEqual(badUpg.status, 0);
    assert.equal(badUpg.json.ok, false);
    assert.match(badUpg.json.error, /SHA256 checksum mismatch/);
    assert.equal(fs.readFileSync(path.join(fakeRoot, "usr/share/solstice/version"), "utf8").trim(), "1.0-rc1");
    corruptHash = false;

    // 7b. upgrade fails closed when SHA256 is missing
    omitHash = true;
    const noHashUpg = await runUpd("upgrade");
    assert.notEqual(noHashUpg.status, 0);
    assert.equal(noHashUpg.json.ok, false);
    assert.match(noHashUpg.json.error, /missing valid SHA256/);
    omitHash = false;

    // 7c. path-traversal asset name is rejected
    badAssetName = true;
    const badNameUpg = await runUpd("upgrade");
    assert.notEqual(badNameUpg.status, 0);
    assert.equal(badNameUpg.json.ok, false);
    assert.match(badNameUpg.json.error, /No compatible release asset/);
    badAssetName = false;

    // 7d. opkg (.ipk) asset dispatch works (verifies ipk|opkg case branch)
    serveIpk = true;
    const fakeBin = path.join(workDir, "bin");
    fs.mkdirSync(fakeBin, { recursive: true });
    const opkgLog = path.join(workDir, "opkg.called");
    fs.writeFileSync(
      path.join(fakeBin, "opkg"),
      `#!/bin/sh\nprintf '%s\\n' "$*" > "${opkgLog}"\nexit 0\n`,
      { mode: 0o755 }
    );
    const ipkRes = await runSh(UPDATE_SH, ["upgrade"], {
      ...env,
      SOLSTICE_PKG_MGR: "opkg",
      PATH: `${fakeBin}:${env.PATH}`,
    });
    assert.equal(ipkRes.status, 0, ipkRes.stderr || ipkRes.stdout);
    const ipkJson = JSON.parse(ipkRes.stdout.trim());
    assert.equal(ipkJson.ok, true);
    assert.equal(ipkJson.pkg_mgr, "ipk");
    assert.match(fs.readFileSync(opkgLog, "utf8"), /install --force-reinstall .*luci-theme-solstice_1\.0-1_all\.ipk/);
    serveIpk = false;

    // 8. upgrade succeeds with valid SHA256 & preserves /etc/config/solstice
    const okUpg = await runUpd("upgrade");
    assert.equal(okUpg.status, 0, okUpg.stderr);
    assert.equal(okUpg.json.ok, true);
    assert.equal(okUpg.json.from, "1.0-rc1");
    assert.equal(okUpg.json.to, "1.0");
    assert.equal(fs.readFileSync(path.join(fakeRoot, "usr/share/solstice/version"), "utf8").trim(), "1.0");
    assert.equal(fs.readFileSync(path.join(fakeRoot, "etc/config/solstice"), "utf8"), customCfg, "User /etc/config/solstice must be preserved!");
    assert(fs.existsSync(path.join(fakeRoot, "www/luci-static/solstice/cascade.css")), "Theme assets must be installed");

    // 9. check after upgrade reports up-to-date
    const chkAfter = await runUpd("check");
    assert.equal(chkAfter.json.ok, true);
    assert.equal(chkAfter.json.has_update, false);
    assert.equal(chkAfter.json.current, "1.0");

    // 10. install.sh fresh install + uninstall
    const freshRoot = path.join(workDir, "fresh-root");
    fs.mkdirSync(freshRoot, { recursive: true });
    const instRes = await runSh(INSTALL_SH, ["--no-activate"], { ...env, SOLSTICE_ROOT: freshRoot });
    assert.equal(instRes.status, 0, instRes.stderr || instRes.stdout);
    assert.match(instRes.stdout, /SHA256 verified/);
    assert(fs.existsSync(path.join(freshRoot, "www/luci-static/solstice/cascade.css")));
    assert(fs.existsSync(path.join(freshRoot, "usr/libexec/solstice/update.sh")));
    assert.equal(fs.readFileSync(path.join(freshRoot, "usr/share/solstice/version"), "utf8").trim(), "1.0");

    const uninstRes = await runSh(INSTALL_SH, ["--uninstall"], { ...env, SOLSTICE_ROOT: freshRoot });
    assert.equal(uninstRes.status, 0, uninstRes.stderr || uninstRes.stdout);
    assert(!fs.existsSync(path.join(freshRoot, "www/luci-static/solstice")), "Uninstall must remove theme static files");
    assert(!fs.existsSync(path.join(freshRoot, "usr/libexec/solstice")), "Uninstall must remove updater backend");

    // Clean up temporary release metadata in dist/ so working tree stays clean
    fs.rmSync(latestMetaPath, { force: true });
    fs.rmSync(sumsPath, { force: true });

    console.log("ALL UPDATER & INSTALLER TESTS PASSED");
  } finally {
    server.close();
    fs.rmSync(workDir, { recursive: true, force: true });
  }
})();
