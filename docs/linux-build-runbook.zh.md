# Linux 构建机 runbook（DSH 桌面产物）

[English](linux-build-runbook.md) | 中文

在干净主机上从零产出一个可运行的 DSH Linux 桌面包。每一步都给验收命令：**没有输出/没有退出码为 0 的，不算过**。 本文件由一次完整的预演得出（含失败过程），不是从上游文档抄的。

## 0. 前置假设

- 发行版无关；示例命令用 bash。
- 工具链由 Guix 管（`astra-guix` 仓钉住的 channels）。**不要**手工解压 node tarball 去凑头文件——那是债，不是解法。
- 构建机若是**无桌面服务器**，第 2 步的 GUI 库准备不可跳过。

## 1. 网络出口

构建机通常只有"系统代理"（GUI/浏览器走代理，CLI 直连）。先确认形态，再决定配置：

```bash
ss -tlnp | grep 7890                      # 有监听 = 有代理端口
ip route show table all | grep -ci tun    # 0 = 不是 TUN 模式，CLI 不会自动走
env | grep -iE '^(http|https|all|no)_proxy'   # 空 = 需要显式导出
```

构建时导出（按需替换端口）：

```bash
export http_proxy=http://127.0.0.1:7890 https_proxy=http://127.0.0.1:7890
export no_proxy=localhost,127.0.0.1,::1,.internal,registry.npmmirror.com,npmmirror.com
export NODE_OPTIONS=--use-env-proxy          # 关键：Node 的 fetch 不认 NODE_USE_ENV_PROXY
export npm_config_proxy=http://127.0.0.1:7890
export npm_config_https_proxy=http://127.0.0.1:7890
```

验收：

```bash
node -e "fetch('https://registry.npmjs.org/-/ping').then(r=>console.log(r.status))"
pnpm config get proxy                       # 必须回显代理地址，不是 undefined
```

> `NODE_USE_ENV_PROXY=1` 对新版 Node 的 `fetch` **无效**。打包链里 pnpm 会 spawn 子进程，必须用 `--use-env-proxy` 让整棵树都带上；而编排层给子进程的是净化环境，所以还要给 pnpm 配它自己的 `npm_config_*` 键。

镜像只用于**可校验**产物：lockfile integrity、`SHASUMS256`、官方 tag → commit sha 比对。不可校验的第三方 GitHub 代理用完必须核验。

## 2. 无桌面主机的 GUI 运行时

Electron 的 `--version` 会成功，窗口才会段错误——**不要用它判断环境就绪**。

```bash
E=<解包后的 electron>
ldd "$E" | grep -c "not found"     # 必须打印 0
```

若不为 0，把 Guix 闭包里的库软链到一个扁平目录，再用 `LD_LIBRARY_PATH` 指过去（不装 profile，避免传递依赖冲突）：

```bash
mkdir -p ~/dsh-gui-libs
for p in $(guix build -q gtk+ nss alsa-lib libdrm mesa libx11 libxcb libxcomposite \
                       libxdamage libxext libxfixes libxrandr libxkbcommon cups dbus \
                       at-spi2-core eudev nspr); do
  find "$p/lib" -maxdepth 1 -name '*.so*' -exec ln -sf {} ~/dsh-gui-libs/ \;
done
# 仍缺失的（glib/nss/cairo/pango/expat/libgcc 等）逐个在 /gnu/store 里定位后软链
export LD_LIBRARY_PATH=$HOME/dsh-gui-libs
```

`guix install --profile=… gtk+ … glib …` 会因传递依赖冲突失败；这就是不用 profile 的原因。

## 3. 构建

### 3.0 先把工具链装进 shell

```bash
guix shell -L ~/Projects/astra/astra-guix \
  --manifest=$HOME/Projects/astra/astra-guix/manifests/dsh-desktop-build.scm
export PATH="$GUIX_ENVIRONMENT/bin:$PATH"
export SSL_CERT_DIR="$GUIX_ENVIRONMENT/etc/ssl/certs"   # 否则 HTTPS 取包报证书错，像网络故障
corepack enable                                          # pnpm 由 node 的 corepack 提供，不装全局包
node --version                                           # 24.x
```

清单里**没有** electron / electron-builder / 运行时归档：它们是被构建仓库的依赖，由打包链自己取。 清单提供的是编译器、make、pkg-config（原生 addon 如 flock 要现编）、git、证书。

```bash
git clone --filter=blob:none https://github.com/deepseek-ai/deepseek-harness.git   # 或从镜像取后核 sha
cd deepseek-harness && git checkout <tag>
pnpm install --frozen-lockfile
pnpm run build --profile local
```

**仓库必须带 `.git`**：构建脚本用 `git rev-parse HEAD` 做版本戳，tarball 会 2 秒失败。

运行缓存默认在**树外**（`$XDG_CACHE_HOME` 或 `~/.cache` 下的 `dsh-desktop-build/`），换工作副本不会丢；`DSH_DESKTOP_PACKAGE_CACHE_DIR` 可覆盖。其中的 Python 运行时只能从 GitHub release 取。换副本前备份，或按 sha256 重新播种：

```bash
sha256sum cpython-*-install_only_stripped.tar.gz   # 与 lock.json 中的值比对
cp <archive> apps/desktop/.desktop-build/downloads/<sha256>
```

## 4. 打包

```bash
pnpm run package:linux:x64:unsigned        # 产出 tar.gz + linux-unpacked
pnpm run package:linux:x64:dir             # 只要目录，跳过归档
```

产物在 `apps/desktop/.desktop-build/targets/linux-x64/unsigned-artifacts/`： `linux-unpacked/` 与 `deepseek-harness-<version>-linux-x64-unsigned.tar.gz`。 `apps/desktop/dist/` **始终为空**——找错目录会误报失败。

失败先读阶段名，别只看退出码：

```bash
R=apps/desktop/.desktop-build/packaging-runs/<最近时间戳>/
python3 -c "import json;[print(d.get('stage')) for d in map(json.loads,open('$R/events.jsonl')) if d.get('type')=='stage-end' and d.get('success') is False]"
tail -40 $R/stderr.log
```

阶段名里出现 `mac`、`.app`、`Contents` 或 `windows-package` = 目标数据不全；阶段名正常但报模块/路径缺失 = 运行期假设。

## 4.5 安装：桌面端是同一 home 上的另一个界面，不是节点

产物是**桌面应用**（Electron 外壳 + 内嵌 harness），它是同一 `~/.dsh` 上的一个窗口：会话、工作区与其它界面 是同一份。它不是 DSH 节点——不要给它装 CLI 别名，也不要把某个 profile 说成「这个节点的」。

```
~/.dsh/desktop/<version>/          应用代码树（版本目录由产物自己报，便于升级与回滚）
~/.dsh/desktop/current -> <version>
~/.dsh/bin/deepseek-harness        窗口启动器
~/.dsh/profiles/desktop/           应用自己的 profile（应用创建并管理；插件走应用内市场）
~/.local/share/applications/astra-harness.desktop   Exec 指向上面那个启动器
```

`packaging/linux/install-portable.sh` 只做三件事：放代码树、建启动器、写桌面条目。**它不创建 profile， 也不往里写**——那个 profile 归应用所有，手写会和应用的写入互相覆盖（同一个文件两个写者，最后得到「文件对、 状态不对」的中间态）。

要挂自己的模型/插件，写成应用内市场或它自己的设置，而不是往 `profiles/desktop/cordis.patch.yml` 里塞。

注意三点实测结论：

- 桌面端**不读 `DSH_HOME`**（`lib/main.js` 里 `homedir()/.dsh` 写死）。导出 `DSH_HOME` 只会让 CLI 去别处， 而窗口仍写 `~/.dsh`，得到分裂状态。要真正隔离只能换 OS 用户。
- Electron 是**单实例**（userData 在 `~/.config/@deepseek-ai/dsh-desktop`）。残留旧进程会让新启动静默退出， 表现为「装了但点不开」；先确认没有旧实例再判断安装是否失败。
- 内嵌 harness 可用 Node 模式跑起来做诊断，但它**不是**这台机器的 CLI 出口：

```bash
ELECTRON_RUN_AS_NODE=1 <tree>/deepseek-harness <tree>/resources/app.asar/dsh/node_modules/@deepseek-ai/dsh/lib/bin.js --version
```

## 5. 验收（三连，缺一不算完）

```bash
pnpm exec tsc -p tsconfig.host.json                      # 用构建门禁那条命令，不是 --noEmit
pnpm exec vitest run apps/desktop/tests                  # 期望 0 failed
# 然后必须真的启动产物：
Xvfb :99 -screen 0 1440x900x24 & DISPLAY=:99 ./deepseek-harness-0.2.2-alpha.2-linux-x64-unsigned/deepseek-harness --no-sandbox
import -window root /tmp/shot.png                        # 看窗口，不看日志
```

三条运行期冒烟（CLI 离线插件装卸、`dsh web` 起服务、DOCX/XLSX/PPTX→PDF）**全过也不代表主进程能起**： 它们测的是打包进来的运行时，不是 Electron 主进程。

## 6. 已知坑（都踩过）

1. `@pnpm/exe`（ELF）会让编排器崩：它执行 `node $npm_execpath`。必须用 JS 版 pnpm。
2. 新的 `apps/desktop/scripts/*.mjs` 必须配 `.d.mts`，否则 emit 的 `tsc` 门禁报 TS7016；`--noEmit` 会因为增量缓存看不到。
3. pre-push 钩子（lefthook）在独立 shell 里跑 `pnpm typecheck`，**不带我们的 PATH**；推送命令里要先 export 工具链 PATH，否则 127 看起来像远端拒绝。
4. 强制更新策略只应附加到 `selfUpdate` 为真的目标；否则便携包带一个它无法履行的策略，主进程直接 `unsupported platform` 拒绝启动。
5. `libreoffice-kit` 用「目录能否 `lstat`」判断原生引擎是否安装，在 asar 内对所有路径都为真，导致 Linux 走不到 WASM 回退——由 fork 的声明式补丁修（`apps/desktop/patches/`，版本锚 + 失败即停）。
6. 首次运行 LibreOffice 转换可能超时（profile 初始化），重试即可；稳定复现才需要处理。
7. 无显示环境启动要 `--no-sandbox`，或给 `chrome-sandbox` 正确属主与 4755 权限。