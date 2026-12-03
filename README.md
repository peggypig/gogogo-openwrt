# gogogo OpenWrt feed

为 [gogogo](https://github.com/peggypig/gogogo) 提供 OpenWrt 25.12 软件包，使用 APK 3 打包。

包含两个包：

- `gogogo`：中继/客户端二进制、UCI 配置和 procd 服务。
- `luci-app-gogogo`：LuCI 配置页、状态页、日志页和防火墙/证书提示。
- `luci-i18n-gogogo-zh-cn`：简体中文翻译（由 LuCI 构建系统从 `po/zh_Hans` 生成）。

本 feed 不修改防火墙规则。relay 需要放行入站 TCP 7000；启用自动直连时还需要 UDP 7000。客户端只需要出站访问 relay。具体提示见 LuCI 的“Firewall and Certificates”页面。

## 构建

需要 Linux 上的 OpenWrt 25.12.6 SDK。以 `x86/64` 为例：

```bash
curl -1 -LO https://downloads.openwrt.org/releases/25.12.6/targets/x86/64/openwrt-sdk-25.12.6-x86-64_gcc-14.3.0_musl.Linux-x86_64.tar.zst
tar --zstd -xf openwrt-sdk-25.12.6-x86-64_gcc-14.3.0_musl.Linux-x86_64.tar.zst
cd openwrt-sdk-25.12.6-x86-64_gcc-14.3.0_musl.Linux-x86_64
```

把本 feed 加入 `feeds.conf.default`，同时保留 `packages` 和 `luci` feed（Go 工具链与 `luci.mk` 来自这两个 feed）。使用已发布的仓库：

```bash
cat >> feeds.conf.default <<'EOF'
src-git gogogo https://github.com/peggypig/gogogo-openwrt.git
EOF
```

或者直接使用本地 checkout：

```bash
cat >> feeds.conf.default <<'EOF'
src-link gogogo /path/to/gogogo-openwrt
EOF
```

然后安装并生成配置：

```bash
./scripts/feeds update -a
./scripts/feeds install -a
make defconfig
```

编译：

```bash
make package/feeds/gogogo/gogogo/compile V=s
make package/feeds/gogogo/luci-app-gogogo/compile V=s
```

产物位于 `bin/packages/<arch>/gogogo/`（LuCI 包和翻译包同样来自 `gogogo` feed，因此也在该目录）。其中 APK 文件可直接复制到路由器安装：

```sh
apk add --allow-untrusted /tmp/gogogo-*.apk /tmp/luci-app-gogogo-*.apk
# 可选：安装简体中文翻译
apk add --allow-untrusted /tmp/luci-i18n-gogogo-zh-cn-*.apk
```

如果自建 APK feed，可将产物和 `packages.adb` 放到 HTTP 服务目录，再在路由器上配置仓库地址。签名相关配置沿用 OpenWrt 的 APK 签名机制。

仓库提供的 `scripts/build-apk.sh` 会自动下载 SDK、编译并把三个 APK 和 `packages.adb` 一起整理到平铺的 `dist/<target>/` 目录，可直接作为本地 APK feed 使用。SDK 会解压到 `$RUNNER_TEMP`（或 `$TMPDIR`）而不是仓库目录，避免 OpenWrt feed 扫描器递归进入 SDK 自带的 `feeds/`。

### 使用本地源码构建

默认从 GitHub 拉取 `gogogo/Makefile` 中固定的完整 commit，保证发布构建可复现。升级源码时更新该文件里的 `GOGOGO_SOURCE_VERSION`，或临时在命令行覆盖：

```bash
make package/feeds/gogogo/gogogo/compile V=s \
  GOGOGO_SOURCE_VERSION=<full-commit-hash>
```

调试本地未提交修改时，可直接指向本地仓库：

```bash
make package/feeds/gogogo/gogogo/compile V=s \
  GOGOGO_SOURCE_URL=file:///path/to/gogogo \
  GOGOGO_SOURCE_VERSION=$(git -C /path/to/gogogo rev-parse HEAD)
```

`golang-build.sh` 只复制 `.go`、`go.mod`、`go.sum` 和 `testdata`，不复制 `vendor/`。如果项目以后引入 vendoring，需要在 `gogogo/Makefile` 中增加 `GO_PKG_INSTALL_EXTRA:=vendor`。

### GitHub Actions 构建与发布

`.github/workflows/build.yml` 会在 push、pull request 或手动触发时下载 OpenWrt 25.12.6 x86/64 SDK，编译 `gogogo`、`luci-app-gogogo` 和 `luci-i18n-gogogo-zh-cn`，并把 APK 上传为构建产物。日志中会显示 `GOGOGO_SOURCE_VERSION` 指向的源码 commit；发布前请确认该 commit 已推送。

推送 `v*` 标签会触发 `.github/workflows/release.yml`，并行构建以下目标：

- `x86/64`
- `mediatek/filogic`
- `mediatek/mt7622`
- `ramips/mt7621`
- `qualcommax/ipq807x`
- `ath79/generic`

每个目标生成一个 `gogogo-openwrt-25.12.6-<target>-<tag>.tar.gz`，其中包含三个 APK、`packages.adb` 和安装说明；同时发布 `checksums.txt`。例如：

```bash
git tag v0.1.0-r1
git push origin v0.1.0-r1
```

需要其他路由器架构时，在 `release.yml` 的 `matrix.include` 中增加对应 target 和 SDK 文件名即可。本地也可以复用同一个脚本：

```bash
./scripts/build-apk.sh x86/64 \
  https://downloads.openwrt.org/releases/25.12.6/targets/x86/64/openwrt-sdk-25.12.6-x86-64_gcc-14.3.0_musl.Linux-x86_64.tar.zst \
  dist/x86-64
```

## 路由器配置

安装后服务默认不启动。先在 LuCI 的 **Services → gogogo → General Settings** 选择角色并勾选 **Enable**，再填写对应的 relay 或 client 页面。

UCI 配置文件为 `/etc/config/gogogo`，一个路由器只运行一种角色：

- `main.enabled`：是否启动。默认 `0`。
- `main.role`：`client` 或 `relay`。
- `relay.*`：监听地址、证书、客户端 CA、直连、限制、日志。
- `client.*`：relay 地址、客户端名称、证书、`expose`、`forward`、访问控制、日志。

`--expose name=host:port` 和 `--forward listen=target/service` 的语法与命令行版本完全一致，只是分别存为 UCI 列表：

```sh
uci add_list gogogo.client.expose='web=192.168.1.50:8080'
uci add_list gogogo.client.forward='127.0.0.1:8080=office/openwrt'
uci commit gogogo
/etc/init.d/gogogo restart
```

证书放在：

- relay：`/etc/gogogo/relay/tls.crt`、`tls.key`、`ca.crt`
- client：`/etc/gogogo/client/tls.crt`、`tls.key`、`ca.crt`

私钥必须只允许 root 读取（`0600`），gogogo 启动时会拒绝权限过宽的文件。可以用 LuCI 提示页中的 `gogogo pki` 命令在离线机器上签发证书。

## relay 状态文件

relay 启动时由 init 脚本传入：

```text
--status-file /var/run/gogogo/status.json
```

该文件只由 relay 写入，供 LuCI 读取，不开放网络端口。目录权限 `0700`，文件权限 `0600`，写入采用临时文件加原子重命名。`/var/run` 在 OpenWrt 上位于 tmpfs，不会磨损 flash。

状态写入是事件驱动的：启动快照、客户端注册/断开、流数变化（最多每秒合并一次）。`updated_at` 表示最后一次写入时间，不是心跳。正常停止或切换到客户端角色时，init 脚本会删除该文件；异常退出后，LuCI 会把 PID 与 procd 中运行的进程比对，并把不匹配的快照标记为过期。

LuCI 概览页在 relay 角色下显示在线客户端、远端地址、证书序列号、连接时间、relay 流数和已暴露服务；客户端角色下显示本机配置的 expose/forward 列表。客户端不写状态文件，因此客户端连接状态和 relay 侧的流数只在 relay 上可见。

## 日志

procd 把进程 stdout/stderr 写入 syslog，标签为 `gogogo[pid]`。LuCI 的 Logs 页面按 `gogogo` 过滤显示。默认日志级别为 `info`；不需要日志时可在对应页面设为 `off`。

## 许可

本 feed 与 gogogo 主项目均以 MIT 许可证发布，见 `LICENSE`。`gogogo/Makefile` 与 `luci-app-gogogo/Makefile` 中的 `PKG_LICENSE` 均为 `MIT`。
