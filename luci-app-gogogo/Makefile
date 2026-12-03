# SPDX-License-Identifier: MIT
#
# LuCI application for gogogo.

include $(TOPDIR)/rules.mk

LUCI_TITLE:=LuCI support for gogogo
LUCI_DESCRIPTION:=Configure and monitor the gogogo relay and client
LUCI_DEPENDS:=+luci-base +gogogo
LUCI_PKGARCH:=all

PKG_LICENSE:=MIT
PKG_MAINTAINER:=gogogo maintainers

include $(TOPDIR)/feeds/luci/luci.mk

# call BuildPackage - OpenWrt buildroot signature
