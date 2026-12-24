#!/bin/sh
# Solstice Theme — One-line installer & uninstaller for OpenWrt 23.05+
# Source: https://github.com/Astruna/luci-theme-solstice
#
# Usage:
#   sh -c "$(wget -qO- https://raw.githubusercontent.com/Astruna/luci-theme-solstice/master/install.sh)"
#   sh install.sh [--version v1.0] [--no-activate] [--uninstall]
set -eu

REPO="Astruna/luci-theme-solstice"
GITHUB_BASE="${SOLSTICE_GITHUB_BASE:-https://github.com}"
API_BASE="${SOLSTICE_API_BASE:-https://api.github.com}"
ROOT="${SOLSTICE_ROOT:-}"
UCODE_BIN="${SOLSTICE_UCODE:-ucode}"

TARGET_VERSION="latest"
ACTIVATE="1"
UNINSTALL="0"

while [ "$#" -gt 0 ]; do
	case "$1" in
		--version)
			[ "$#" -ge 2 ] || { echo "Error: --version requires a value" >&2; exit 1; }
			TARGET_VERSION="$2"
			shift 2
			;;
		--activate)
			ACTIVATE="1"
			shift
			;;
		--no-activate)
			ACTIVATE="0"
			shift
			;;
		--uninstall)
			UNINSTALL="1"
			shift
			;;
		-h|--help)
			cat <<'EOF'
Solstice Theme Installer (OpenWrt 23.05+)

Options:
  --version <ver>  Install a specific release tag (e.g. v1.0 or v1.0-rc1) or "latest" (default)
  --activate       Set Solstice as the active LuCI theme after install (default)
  --no-activate    Install only; keep current LuCI theme active
  --uninstall      Remove Solstice and switch back to Bootstrap if active
  -h, --help       Show this help
EOF
			exit 0
			;;
		*)
			echo "Error: unknown option '$1'" >&2
			exit 1
			;;
	esac
done

log() { printf '[solstice] %s\n' "$*"; }
err() { printf '[solstice] ERROR: %s\n' "$*" >&2; }
die() { err "$*"; exit 1; }

TMPDIR_WORK="$(mktemp -d "${TMPDIR:-/tmp}/solstice-install.XXXXXX")"
cleanup() {
	if [ -n "$TMPDIR_WORK" ] && [ -d "$TMPDIR_WORK" ]; then
		rm -rf "$TMPDIR_WORK"
	fi
	TMPDIR_WORK=""
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

clear_luci_cache() {
	if [ -z "$ROOT" ]; then
		rm -rf /tmp/luci-indexcache* /tmp/luci-modulecache 2>/dev/null || true
	fi
}

detect_pkg_mgr() {
	if [ -n "${SOLSTICE_PKG_MGR:-}" ]; then
		printf '%s' "$SOLSTICE_PKG_MGR"
		return
	fi
	if command -v apk >/dev/null 2>&1; then
		printf 'apk'
	elif command -v opkg >/dev/null 2>&1; then
		printf 'opkg'
	else
		printf 'tar'
	fi
}

fetch_to() {
	url="$1"
	out="$2"
	if command -v curl >/dev/null 2>&1; then
		curl -fsSL --connect-timeout 10 --max-time 60 -H "User-Agent: luci-theme-solstice-installer" "$url" -o "$out"
	elif command -v wget >/dev/null 2>&1; then
		wget -q -T 25 -U "luci-theme-solstice-installer" -O "$out" "$url"
	elif command -v uclient-fetch >/dev/null 2>&1; then
		uclient-fetch -q -T 25 -U "luci-theme-solstice-installer" -O "$out" "$url"
	else
		die "No HTTP client found (need curl, wget, or uclient-fetch)."
	fi
}

sha256_file() {
	if command -v sha256sum >/dev/null 2>&1; then
		sha256sum "$1" | awk '{print $1}'
	elif command -v shasum >/dev/null 2>&1; then
		shasum -a 256 "$1" | awk '{print $1}'
	else
		die "No sha256sum/shasum binary found."
	fi
}

do_uninstall() {
	log "Uninstalling luci-theme-solstice..."
	if [ -z "$ROOT" ] && command -v uci >/dev/null 2>&1; then
		cur="$(uci -q get luci.main.mediaurlbase || true)"
		if [ "$cur" = "/luci-static/solstice" ]; then
			fallback="$(uci -q get luci.themes.Bootstrap || true)"
			if [ -z "$fallback" ]; then
				fallback="$(uci -q show luci.themes | sed -n "/\.Solstice=/d; s/^luci\.themes\.[^=]*='\(.*\)'$/\1/p" | head -n 1 || true)"
			fi
			if [ -n "$fallback" ]; then
				uci set "luci.main.mediaurlbase=${fallback}"
				log "Switched active LuCI theme to ${fallback}."
			else
				uci -q delete luci.main.mediaurlbase || true
			fi
			uci commit luci || true
		fi
		uci -q delete luci.themes.Solstice || true
		uci commit luci || true
	fi

	mgr="$(detect_pkg_mgr)"
	if [ -z "$ROOT" ]; then
		case "$mgr" in
			apk) apk del luci-theme-solstice 2>/dev/null || true ;;
			opkg) opkg remove luci-theme-solstice 2>/dev/null || true ;;
		esac
	fi

	rm -rf \
		"${ROOT}/www/luci-static/solstice" \
		"${ROOT}/www/luci-static/resources/menu-solstice.js" \
		"${ROOT}/www/luci-static/resources/view/solstice" \
		"${ROOT}/usr/share/ucode/luci/template/themes/solstice" \
		"${ROOT}/usr/share/luci/menu.d/luci-theme-solstice.json" \
		"${ROOT}/usr/share/rpcd/acl.d/luci-theme-solstice.json" \
		"${ROOT}/usr/libexec/solstice" \
		"${ROOT}/usr/share/solstice" \
		"${ROOT}/etc/uci-defaults/90_luci-theme-solstice"

	clear_luci_cache
	if [ -z "$ROOT" ] && [ -x /etc/init.d/rpcd ]; then
		/etc/init.d/rpcd reload >/dev/null 2>&1 || true
	fi
	log "Solstice theme removed."
	exit 0
}

if [ "$UNINSTALL" = "1" ]; then
	do_uninstall
fi

# Environment checks on real router
if [ -z "$ROOT" ]; then
	if [ "$(id -u)" -ne 0 ]; then
		die "Please run as root."
	fi
	if [ ! -d /usr/share/ucode/luci/template ]; then
		die "OpenWrt 23.05+ (ucode LuCI) is required. Legacy Lua LuCI (22.03 and earlier) is not supported."
	fi
fi

PKG_MGR="$(detect_pkg_mgr)"
log "Detected package manager: ${PKG_MGR}"

# Fetch release metadata (prefer latest.json to avoid GitHub API rate limits; fallback to GitHub Releases API)
META_FILE="${TMPDIR_WORK}/meta.json"
META_KIND=""

if [ "$TARGET_VERSION" = "latest" ]; then
	LATEST_URL="${GITHUB_BASE}/${REPO}/releases/latest/download/latest.json"
	API_URL="${API_BASE}/repos/${REPO}/releases/latest"
else
	case "$TARGET_VERSION" in
		v*) TAG="$TARGET_VERSION" ;;
		*)  TAG="v$TARGET_VERSION" ;;
	esac
	LATEST_URL="${GITHUB_BASE}/${REPO}/releases/download/${TAG}/latest.json"
	API_URL="${API_BASE}/repos/${REPO}/releases/tags/${TAG}"
fi

log "Fetching release metadata from GitHub (${REPO})..."
if fetch_to "$LATEST_URL" "$META_FILE" 2>/dev/null && [ -s "$META_FILE" ]; then
	META_KIND="latest"
elif fetch_to "$API_URL" "$META_FILE" 2>/dev/null && [ -s "$META_FILE" ]; then
	META_KIND="api"
else
	die "Failed to fetch release metadata from GitHub. Check network/HTTPS (ca-bundle) or verify a release exists at ${GITHUB_BASE}/${REPO}/releases."
fi

# Resolve asset name, download URL, version, and optional SHA256 using ucode
PARSED_FILE="${TMPDIR_WORK}/parsed.env"
"$UCODE_BIN" - "$META_FILE" "$META_KIND" "$PKG_MGR" "$GITHUB_BASE" "$REPO" > "$PARSED_FILE" <<'UCODE_EOF'
import { readfile } from 'fs';

let metaPath = ARGV[0], kind = ARGV[1], mgr = ARGV[2], ghBase = ARGV[3], repo = ARGV[4];
let raw = readfile(metaPath);
let data = null;
try { data = json(raw); } catch (e) {}
if (!data || type(data) != 'object') {
	warn("Invalid JSON metadata\n");
	exit(2);
}

function isSafeVer(v) {
	return type(v) == 'string' && !!match(v, /^[0-9]+\.[0-9]+(?:\.[0-9]+)?(?:-[A-Za-z0-9._-]+)?$/);
}

function isSafeTag(t) {
	return type(t) == 'string' && !!match(t, /^v?[0-9]+\.[0-9]+(?:\.[0-9]+)?(?:-[A-Za-z0-9._-]+)?$/);
}

function isSafeName(n) {
	return type(n) == 'string' && !!match(n, /^luci-theme-solstice[A-Za-z0-9._-]*\.(ipk|apk|tar\.gz)$/) && index(n, '..') < 0;
}

function isSafeUrl(u) {
	if (type(u) != 'string' || !u || match(u, /[\s\x00-\x1f]/)) return false;
	return index(u, ghBase + '/' + repo + '/') == 0
		|| index(u, 'https://objects.githubusercontent.com/') == 0
		|| index(u, 'https://release-assets.githubusercontent.com/') == 0;
}

let prefOrder = mgr == 'apk' ? ['apk', 'tar']
	: mgr == 'opkg' ? ['ipk', 'tar']
	: ['tar'];

let version = '';
let tag = '';
let assetKind = '';
let assetName = '';
let assetUrl = '';
let sha256 = '';
let sumsUrl = '';

if (kind == 'latest') {
	let rawVer = replace(trim(data.version || ''), /^v/i, '');
	let rawTag = trim(data.tag || (rawVer ? 'v' + rawVer : ''));
	version = isSafeVer(rawVer) ? rawVer : '';
	tag = isSafeTag(rawTag) ? rawTag : (version ? 'v' + version : '');
	let assets = data.assets || {};
	for (let k in prefOrder) {
		if (assets[k] && isSafeName(assets[k].name)) {
			let candUrl = assets[k].url || (tag ? `${ghBase}/${repo}/releases/download/${tag}/${assets[k].name}` : '');
			if (!isSafeUrl(candUrl)) continue;
			assetKind = k;
			assetName = assets[k].name;
			assetUrl = candUrl;
			sha256 = lc(trim(assets[k].sha256 || ''));
			break;
		}
	}
} else {
	let rawTag = trim(data.tag_name || '');
	let rawVer = replace(rawTag, /^v/i, '');
	tag = isSafeTag(rawTag) ? rawTag : '';
	version = isSafeVer(rawVer) ? rawVer : '';
	let list = data.assets || [];
	for (let a in list) {
		if (a && a.name == 'SHA256SUMS' && isSafeUrl(a.browser_download_url)) {
			sumsUrl = a.browser_download_url;
		}
	}
	for (let k in prefOrder) {
		let suffix = k == 'tar' ? '.tar.gz' : '.' + k;
		for (let a in list) {
			if (a && isSafeName(a.name) && substr(a.name, -length(suffix)) == suffix && isSafeUrl(a.browser_download_url)) {
				assetKind = k;
				assetName = a.name;
				assetUrl = a.browser_download_url;
				break;
			}
		}
		if (assetUrl) break;
	}
}

if (!assetUrl || !assetName) {
	warn("No matching release asset found for package manager: " + mgr + "\n");
	exit(3);
}

function sq(s) {
	return "'" + replace(s || '', /'/g, "'\\''") + "'";
}

print("REL_VERSION=" + sq(version) + "\n");
print("REL_TAG=" + sq(tag) + "\n");
print("ASSET_KIND=" + sq(assetKind) + "\n");
print("ASSET_NAME=" + sq(assetName) + "\n");
print("ASSET_URL=" + sq(assetUrl) + "\n");
print("ASSET_SHA256=" + sq(sha256) + "\n");
print("SUMS_URL=" + sq(sumsUrl) + "\n");
UCODE_EOF

# shellcheck disable=SC1090
. "$PARSED_FILE"

# If SHA256 wasn't inline in latest.json, try SHA256SUMS from the release
if [ -z "$ASSET_SHA256" ] && [ -n "$SUMS_URL" ]; then
	SUMS_FILE="${TMPDIR_WORK}/SHA256SUMS"
	if fetch_to "$SUMS_URL" "$SUMS_FILE" 2>/dev/null; then
		ASSET_SHA256="$(awk -v name="$ASSET_NAME" '{ sub(/\r$/, ""); if ($2 == name || $2 == ("*" name)) { print tolower($1); exit } }' "$SUMS_FILE")"
	fi
fi

PKG_FILE="${TMPDIR_WORK}/${ASSET_NAME}"
log "Downloading ${ASSET_NAME} (${REL_TAG:-$REL_VERSION})..."
fetch_to "$ASSET_URL" "$PKG_FILE" || die "Failed to download ${ASSET_URL}"

case "$ASSET_SHA256" in
	[0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f])
		RAW_SHA256="$(sha256_file "$PKG_FILE")"
		ACTUAL_SHA256="$(printf '%s' "$RAW_SHA256" | tr 'A-F' 'a-f')"
		if [ -z "$ACTUAL_SHA256" ] || [ "$ACTUAL_SHA256" != "$ASSET_SHA256" ]; then
			die "SHA256 mismatch for ${ASSET_NAME}! expected=${ASSET_SHA256} actual=${ACTUAL_SHA256}"
		fi
		log "SHA256 verified: ${ACTUAL_SHA256}"
		;;
	*)
		die "Release is missing a valid SHA256 checksum for ${ASSET_NAME}; refusing to install unverified package."
		;;
esac

log "Installing via ${ASSET_KIND}..."
case "$ASSET_KIND" in
	apk)
		apk add --allow-untrusted "$PKG_FILE"
		;;
	ipk|opkg)
		opkg install --force-reinstall "$PKG_FILE"
		;;
	tar)
		CFG_BAK=""
		if [ -f "${ROOT}/etc/config/solstice" ]; then
			CFG_BAK="${TMPDIR_WORK}/solstice.cfg.bak"
			cp "${ROOT}/etc/config/solstice" "$CFG_BAK"
		fi
		tar_rc=0
		tar -xzf "$PKG_FILE" -C "${ROOT:-/}" || tar_rc=$?
		if [ -n "$CFG_BAK" ]; then
			mkdir -p "${ROOT}/etc/config"
			cp "$CFG_BAK" "${ROOT}/etc/config/solstice"
		fi
		[ "$tar_rc" -eq 0 ] || die "Failed to extract ${ASSET_NAME}"
		if [ -n "$REL_VERSION" ]; then
			mkdir -p "${ROOT}/usr/share/solstice"
			printf '%s\n' "$REL_VERSION" > "${ROOT}/usr/share/solstice/version"
		fi
		if [ -z "$ROOT" ] && [ -x /etc/uci-defaults/90_luci-theme-solstice ]; then
			sh /etc/uci-defaults/90_luci-theme-solstice
			rm -f /etc/uci-defaults/90_luci-theme-solstice
		fi
		;;
	*)
		die "Unsupported asset type: ${ASSET_KIND}"
		;;
esac

clear_luci_cache
if [ -z "$ROOT" ] && [ -x /etc/init.d/rpcd ]; then
	/etc/init.d/rpcd reload >/dev/null 2>&1 || true
fi

if [ "$ACTIVATE" = "1" ] && [ -z "$ROOT" ] && command -v uci >/dev/null 2>&1; then
	uci set luci.main.mediaurlbase='/luci-static/solstice'
	uci commit luci
	log "Solstice theme is now active."
fi

log "Installation complete (${REL_VERSION:-installed})!"
log "Recovery fallback: uci set luci.main.mediaurlbase='/luci-static/bootstrap' && uci commit luci"
