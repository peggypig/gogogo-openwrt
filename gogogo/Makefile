# SPDX-License-Identifier: MIT
#
# OpenWrt package for the gogogo relay/client.

include $(TOPDIR)/rules.mk

PKG_NAME:=gogogo
PKG_VERSION:=0.1.1
PKG_RELEASE:=2

# Override these for a development build, for example:
#   make package/feeds/gogogo/gogogo/compile GOGOGO_SOURCE_URL=file:///path/to/gogogo
#
# GOGOGO_SOURCE_VERSION is a full commit for reproducible release builds.
# Override it on the make command line to build another revision.
GOGOGO_SOURCE_URL?=https://github.com/peggypig/gogogo.git
GOGOGO_SOURCE_VERSION?=3a6bb95bd901888a06477038d23ee883b364e68e

PKG_SOURCE_PROTO:=git
PKG_SOURCE_URL:=$(GOGOGO_SOURCE_URL)
PKG_SOURCE_VERSION:=$(GOGOGO_SOURCE_VERSION)

PKG_LICENSE:=MIT
PKG_LICENSE_FILES:=LICENSE
PKG_MAINTAINER:=gogogo maintainers

PKG_BUILD_DEPENDS:=golang/host
PKG_BUILD_PARALLEL:=1
PKG_BUILD_FLAGS:=no-mips16

GO_PKG:=gogogo
GO_PKG_BUILD_PKG:=gogogo/cmd/gogogo
GO_PKG_LDFLAGS_X:=gogogo/internal/cli.Version=$(PKG_VERSION)

include $(INCLUDE_DIR)/package.mk
include $(TOPDIR)/feeds/packages/lang/golang/golang-package.mk

define Package/gogogo
  SECTION:=net
  CATEGORY:=Network
  SUBMENU:=Web Servers/Proxies
  TITLE:=Private reverse relay with end-to-end TLS
  URL:=https://github.com/peggypig/gogogo
  DEPENDS:=$(GO_ARCH_DEPENDS) +ca-bundle
endef

define Package/gogogo/description
  gogogo is a private reverse relay. Clients connect outbound to a relay,
  expose only explicitly named TCP services, and other authenticated clients
  reach those services through local forwarders. The relay forwards
  end-to-end TLS ciphertext and cannot read the payload.
endef

define Package/gogogo/conffiles
/etc/config/gogogo
endef

define Package/gogogo/install
	$(INSTALL_DIR) $(1)/usr/bin $(1)/etc/init.d $(1)/etc/config
	$(INSTALL_DIR) $(1)/etc/gogogo/relay $(1)/etc/gogogo/client
	chmod 0700 $(1)/etc/gogogo/relay $(1)/etc/gogogo/client
	$(INSTALL_BIN) $(GO_PKG_BUILD_BIN_DIR)/gogogo $(1)/usr/bin/gogogo
	$(INSTALL_BIN) ./files/gogogo.init $(1)/etc/init.d/gogogo
	$(INSTALL_CONF) ./files/gogogo.config $(1)/etc/config/gogogo
endef

# Keep the procd service registered at boot. The UCI "enabled" option still
# gates the actual start, so a fresh install does not start an unconfigured
# relay or client.
define Package/gogogo/postinst
#!/bin/sh
[ -n "$${IPKG_INSTROOT}" ] || /etc/init.d/gogogo enable
exit 0
endef

define Package/gogogo/prerm
#!/bin/sh
[ -n "$${IPKG_INSTROOT}" ] || /etc/init.d/gogogo disable
exit 0
endef

$(eval $(call BuildPackage,gogogo))
