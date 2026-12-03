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

`build-apk.sh` 会在产物目录生成 `sha256sums`。安装前可在该目录执行 `sha256sum -c sha256sums` 校验 APK。本仓库发布的包未使用 OpenWrt release key 签名，因此仍需要 `--allow-untrusted`；请只从本仓库的 Releases 下载，并核对校验和。

仓库提供的 `scripts/build-apk.sh` 会自动下载 SDK、编译并把三个 APK 和 `packages.adb` 一起整理到平铺的 `dist/<target>/` 目录，可直接作为本地 APK feed 使用。SDK 会解压到 `$RUNNER_TEMP`（或 `$TMPDIR`）而不是仓库目录，避免 OpenWrt feed 扫描器递归进入 SDK 自带的 `feeds/`。下载后会按 `scripts/sdk-sha256sums` 中固定的 SHA-256 校验 SDK；构建其他 target 时可用环境变量 `GOGOGO_SDK_SHA256=<hash>` 显式提供校验和。脚本拒绝把 `/`、`$HOME`、当前目录或包含 checkout 的父目录作为输出目录，并且只删除输出目录中旧的 gogogo APK。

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
git tag v0.1.1-r2
git push origin v0.1.1-r2
```

需要其他路由器架构时，在 `release.yml` 的 `matrix.include` 中增加对应 target 和 SDK 文件名即可。本地也可以复用同一个脚本：

```bash
./scripts/build-apk.sh x86/64 \
  https://downloads.openwrt.org/releases/25.12.6/targets/x86/64/openwrt-sdk-25.12.6-x86-64_gcc-14.3.0_musl.Linux-x86_64.tar.zst \
  dist/x86-64
```

## 测试

不连接路由器也可以校验 init 逻辑、LuCI 视图语法和中文翻译：

```sh
sh -n gogogo/files/gogogo.init
sh tests/init_test.sh
for file in luci-app-gogogo/htdocs/luci-static/resources/view/gogogo/*.js; do
  node --check "$file"
done
msgfmt -c -o /dev/null luci-app-gogogo/po/zh_Hans/gogogo.po
```

`tests/init_test.sh` 用 stub 替代 procd 和 UCI，覆盖 `client`、`relay`、`both`、总开关关闭、单个角色配置无效以及状态文件清理等场景。GitHub Actions 的构建和发布流程也会执行这些检查。

## 路由器配置

安装后服务默认不启动。先在 LuCI 的 **Services → gogogo → General Settings** 选择角色并勾选 **Enable**，再填写对应的设置页。角色可选 **Client**、**Relay** 或 **Both**；选择 **Both** 时需要同时填写客户端和中继两个设置页。

UCI 配置文件为 `/etc/config/gogogo`：

- `main.enabled`：是否启动。默认 `0`。
- `main.role`：`client`、`relay` 或 `both`。`both` 会在同一个 procd 服务下同时启动 relay 和 client 两个实例。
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

### 同一路由器同时运行 relay 和 client

把 `main.role` 设为 `both` 后，init 脚本会在同一个 `gogogo` 服务里启动两个 procd 实例：

```text
gogogo server ...   → 实例 relay
gogogo client ...   → 实例 client
```

两个实例独立校验、独立重启。其中一个角色的配置不完整或证书不可读时，另一个角色仍会继续运行。确认实例状态：

```sh
ubus call service list '{"name":"gogogo"}'
```

同时运行两种角色时需要注意：

- relay 和 client 使用各自的证书目录 `/etc/gogogo/relay/` 和 `/etc/gogogo/client/`，需要分别签发证书；两者可以共用同一个离线 CA。
- 本机客户端连接本机 relay 时，把 **Relay address** 设为 `127.0.0.1:7000`，并把 **Relay TLS name** 设为中继证书中存在的名称，例如 `relay.example.com`。不要依赖 `127.0.0.1` 去匹配证书中的 DNS 名称。
- 如果 relay 的 **Allowed clients** 非空，要把本机客户端名称加入列表，否则本机客户端会被中继拒绝。
- 直连候选会拒绝 loopback 地址，因此与 relay 同机的客户端可能无法建立直连并自动回退到 relay。客户端 **Direct listen address** 保持默认 `:0`，避免占用 relay 的 UDP 观测器端口（默认 7000）。
- 防火墙要求不变：relay 仍需放行入站 TCP/UDP 7000；本机客户端通过回环地址访问 relay，不需要额外规则。
- 两个进程的日志都使用 `gogogo` 标签，procd 会在标签中附带 PID；可以在 Logs 页面结合 PID 区分。

## relay 状态文件

relay 启动时由 init 脚本传入：

```text
--status-file /var/run/gogogo/status.json
```

该文件只由 relay 写入，供 LuCI 读取，不开放网络端口。目录权限 `0700`，文件权限 `0600`，写入采用临时文件加原子重命名。`/var/run` 在 OpenWrt 上位于 tmpfs，不会磨损 flash。

状态写入是事件驱动的：启动快照、客户端注册/断开、流数变化（最多每秒合并一次）。`updated_at` 表示最后一次写入时间，不是心跳。正常停止、切换到仅客户端角色，或 relay 角色未启用/启动失败时，init 脚本会删除该文件；`both` 模式下由 relay 实例写入。异常退出后，LuCI 会把 PID 与 procd 中运行的 relay 进程比对，并把不匹配的快照标记为过期。

LuCI 概览页在 relay 或 both 角色下显示 relay 状态、在线客户端、远端地址、证书序列号、连接时间、relay 流数和已暴露服务；在 client 或 both 角色下显示客户端实例状态以及本机配置的 expose/forward 列表。客户端不写状态文件，因此客户端连接状态和 relay 侧的流数只在 relay 上可见。`both` 模式下，本机客户端也会作为普通客户端出现在 relay 的在线客户端列表中。

## 日志

procd 把进程 stdout/stderr 写入 syslog，标签为 `gogogo[pid]`。LuCI 的 Logs 页面按 `gogogo` 过滤显示。默认日志级别为 `info`；不需要日志时可在对应页面设为 `off`。

## 安全提示

- relay 只转发端到端加密的业务数据，但服务名、目标客户端、连接时间和流量大小对 relay 可见。不要在服务名中放入敏感信息。
- 客户端页的 **Allowed clients**（`--allow-client`）和 relay 页的 **Allowed clients**（`--allowed-client`）留空时表示允许同一 CA 签发的所有客户端，而不是拒绝所有。多设备或设备可信度不一致时，请显式配置 allowlist。
- 发布的 APK 未使用 OpenWrt release key 签名，安装时依赖 `--allow-untrusted`。安装前请校验发布包中的 `sha256sums`，并只使用本仓库 Releases 的产物。

## 许可

本 feed 与 gogogo 主项目均以 MIT 许可证发布，见 `LICENSE`。`gogogo/Makefile` 与 `luci-app-gogogo/Makefile` 中的 `PKG_LICENSE` 均为 `MIT`。
