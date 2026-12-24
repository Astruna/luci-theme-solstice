include $(TOPDIR)/rules.mk

LUCI_TITLE:=Solstice - responsive LuCI dashboard and theme
LUCI_DEPENDS:=+luci-base +luci-mod-status
LUCI_PKGARCH:=all
PKG_VERSION:=1.0
PKG_RELEASE:=1
PKG_LICENSE:=Apache-2.0
CONFIG_LUCI_CSSTIDY:=
CONFIG_LUCI_JSMIN:=

define Package/luci-theme-solstice/conffiles
/etc/config/solstice
endef

define Package/luci-theme-solstice/postinst
#!/bin/sh
[ -n "$${IPKG_INSTROOT}" ] && exit 0
if [ -x /etc/uci-defaults/90_luci-theme-solstice ]; then
  sh /etc/uci-defaults/90_luci-theme-solstice && rm -f /etc/uci-defaults/90_luci-theme-solstice
fi
rm -rf /tmp/luci-indexcache* /tmp/luci-modulecache 2>/dev/null || true
if [ -z "$${SOLSTICE_UPDATER:-}" ] && [ -x /etc/init.d/rpcd ]; then
  /etc/init.d/rpcd reload >/dev/null 2>&1 || true
fi
exit 0
endef

define Package/luci-theme-solstice/postrm
#!/bin/sh
[ -n "$${IPKG_INSTROOT}" ] && exit 0
[ "$$1" = "upgrade" ] && exit 0
[ -n "$${SOLSTICE_UPDATER:-}" ] && exit 0
d="$$(mktemp -d)"
trap 'rm -rf "$$d"' EXIT
if [ "$$(uci -q get luci.main.mediaurlbase)" = /luci-static/solstice ]; then
  fallback="$$(uci -q get luci.themes.Bootstrap)"
  if [ -z "$$fallback" ]; then
    fallback="$$(uci -q show luci.themes | sed -n "/\.Solstice=/d; s/^luci\.themes\.[^=]*='\(.*\)'$$/\1/p" | head -n1)"
  fi
  if [ -n "$$fallback" ]; then
    uci -t "$$d" set "luci.main.mediaurlbase=$$fallback"
  else
    uci -t "$$d" delete luci.main.mediaurlbase
  fi
fi
uci -t "$$d" -q delete luci.themes.Solstice
uci -t "$$d" commit luci
rm -rf /tmp/luci-indexcache* /tmp/luci-modulecache 2>/dev/null || true
endef

include $(TOPDIR)/feeds/luci/luci.mk
# call BuildPackage
