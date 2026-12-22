# Linux build runbook (DSH desktop artefact)

English | [中文](linux-build-runbook.zh.md)

Produce a runnable DSH Linux desktop package from scratch on a clean host. Every step carries an acceptance command: **no output, or a non-zero exit code, does not count as passing**. This file comes from one complete rehearsal, failures included; it is not copied from upstream documentation.

## 0. Prerequisites

- Distribution-independent; examples use bash.
- The toolchain comes from Guix (channels pinned in the `astra-guix` repository). **Do not** hand-unpack a node tarball to fake headers; that is debt, not a solution.
- If the build host is **headless**, the GUI libraries in step 2 are mandatory.

## 1. Network egress

A build host often has only a system proxy (GUI and browser proxied, CLI direct). Confirm the shape before configuring anything:

```bash
ss -tlnp | grep 7890                      # 有监听 = 有代理端口
ip route show table all | grep -ci tun    # 0 = 不是 TUN 模式，CLI 不会自动走
env | grep -iE '^(http|https|all|no)_proxy'   # 空 = 需要显式导出
```

Export at build time, replacing the port as needed:

```bash
export http_proxy=http://127.0.0.1:7890 https_proxy=http://127.0.0.1:7890
export no_proxy=localhost,127.0.0.1,::1,.internal,registry.npmmirror.com,npmmirror.com
export NODE_OPTIONS=--use-env-proxy          # 关键：Node 的 fetch 不认 NODE_USE_ENV_PROXY
export npm_config_proxy=http://127.0.0.1:7890
export npm_config_https_proxy=http://127.0.0.1:7890
```

Acceptance:

```bash
node -e "fetch('https://registry.npmjs.org/-/ping').then(r=>console.log(r.status))"
pnpm config get proxy                       # 必须回显代理地址，不是 undefined
```

> `NODE_USE_ENV_PROXY=1` has **no effect** on `fetch` in current Node releases. The packaging chain spawns pnpm children, so `--use-env-proxy` must reach the whole tree; the orchestration layer hands children a sanitised environment, so pnpm also needs its own `npm_config_*` keys.

Mirrors are only for **verifiable** artefacts: lockfile integrity, `SHASUMS256`, and an upstream tag compared against a commit sha. An unverifiable third-party GitHub proxy must be checked after use.

## 2. GUI runtime on a headless host

Electron's `--version` succeeds while the window segfaults, so **do not** use it as a readiness check:

```bash
E=<解包后的 electron>
ldd "$E" | grep -c "not found"     # 必须打印 0
```

If it is not 0, symlink the libraries from the Guix closures into one flat directory and point `LD_LIBRARY_PATH` at it. Do not install a profile; transitive conflicts are the reason:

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

`guix install --profile=... gtk+ ... glib ...` fails on transitive conflicts; that is why no profile is used.

## 3. Build

### 3.0 Put the toolchain in a shell

```bash
guix shell -L ~/Projects/astra/astra-guix \
  --manifest=$HOME/Projects/astra/astra-guix/manifests/dsh-desktop-build.scm
export PATH="$GUIX_ENVIRONMENT/bin:$PATH"
export SSL_CERT_DIR="$GUIX_ENVIRONMENT/etc/ssl/certs"   # 否则 HTTPS 取包报证书错，像网络故障
corepack enable                                          # pnpm 由 node 的 corepack 提供，不装全局包
node --version                                           # 24.x
```

The manifest deliberately carries **no** electron, electron-builder, or runtime archive: those are dependencies of the repository under build and are fetched by the packaging chain. The manifest supplies the compiler, make, pkg-config (native addons such as flock are compiled on the spot), git, and certificates.

```bash
git clone --filter=blob:none https://github.com/deepseek-ai/deepseek-harness.git   # 或从镜像取后核 sha
cd deepseek-harness && git checkout <tag>
pnpm install --frozen-lockfile
pnpm run build --profile local
```

**The repository must keep `.git`**: the build stamps versions with `git rev-parse HEAD`, and a tarball fails within two seconds.

The run cache lives **outside the tree** (`dsh-desktop-build/` under `$XDG_CACHE_HOME` or `~/.cache`), so switching worktrees does not lose it; `DSH_DESKTOP_PACKAGE_CACHE_DIR` overrides the location. Its Python runtime can only be fetched from GitHub releases. Back it up before switching worktrees, or reseed it by sha256:

```bash
sha256sum cpython-*-install_only_stripped.tar.gz   # 与 lock.json 中的值比对
cp <archive> apps/desktop/.desktop-build/downloads/<sha256>
```

## 4. Package

```bash
pnpm run package:linux:x64:unsigned        # 产出 tar.gz + linux-unpacked
pnpm run package:linux:x64:dir             # 只要目录，跳过归档
```

Artefacts land in `apps/desktop/.desktop-build/targets/linux-x64/unsigned-artifacts/`: `linux-unpacked/` and `deepseek-harness-<version>-linux-x64-unsigned.tar.gz`. `apps/desktop/dist/` is **always empty**; looking there reports a false failure.

On failure read the stage name first, not only the exit code:

```bash
R=apps/desktop/.desktop-build/packaging-runs/<最近时间戳>/
python3 -c "import json;[print(d.get('stage')) for d in map(json.loads,open('$R/events.jsonl')) if d.get('type')=='stage-end' and d.get('success') is False]"
tail -40 $R/stderr.log
```

A stage named `mac`, `.app`, `Contents`, or `windows-package` means the target data is incomplete. A normal stage name with a missing module or path means a runtime assumption.

## 4.5 Install: the desktop is another surface on the same home, not a node

The artefact is a **desktop application** (an Electron shell plus an embedded harness). It is one window onto the same `~/.dsh`: sessions and workspaces are shared with the other surfaces. It is not a DSH node: do not install a CLI alias for it, and do not describe a profile as belonging to "this node".

```
~/.dsh/desktop/<version>/          应用代码树（版本目录由产物自己报，便于升级与回滚）
~/.dsh/desktop/current -> <version>
~/.dsh/bin/deepseek-harness        窗口启动器
~/.dsh/profiles/desktop/           应用自己的 profile（应用创建并管理；插件走应用内市场）
~/.local/share/applications/astra-harness.desktop   Exec 指向上面那个启动器
```

`packaging/linux/install-portable.sh` does three things only: place the tree, create the launcher, and write the desktop entry. **It does not create or write a profile**; that profile belongs to the application, and hand-writing it races the application's own writes, leaving a state where the file looks correct while the state is not.

To attach your own models or plugins, use the in-app market or the application's settings rather than editing `profiles/desktop/cordis.patch.yml`.

Three measured conclusions:

- The desktop **does not read `DSH_HOME`** (`lib/main.js` hard-codes `homedir()/.dsh`). Exporting `DSH_HOME` only moves the CLI elsewhere while the window keeps writing `~/.dsh`, which splits state. Real isolation needs a different OS user.
- Electron is **single-instance** (userData under `~/.config/@deepseek-ai/dsh-desktop`). A stale old process makes a new launch exit silently, which looks like "installed but will not open"; confirm no old instance exists before judging the install.
- The embedded harness can run in Node mode for diagnosis, but it is **not** this machine's CLI exit:

```bash
ELECTRON_RUN_AS_NODE=1 <tree>/deepseek-harness <tree>/resources/app.asar/dsh/node_modules/@deepseek-ai/dsh/lib/bin.js --version
```

## 5. Acceptance (three checks, all required)

```bash
pnpm exec tsc -p tsconfig.host.json                      # 用构建门禁那条命令，不是 --noEmit
pnpm exec vitest run apps/desktop/tests                  # 期望 0 failed
# 然后必须真的启动产物：
Xvfb :99 -screen 0 1440x900x24 & DISPLAY=:99 ./deepseek-harness-0.2.2-alpha.2-linux-x64-unsigned/deepseek-harness --no-sandbox
import -window root /tmp/shot.png                        # 看窗口，不看日志
```

Three runtime smokes (offline CLI plugin install and removal, `dsh web` serving, DOCX/XLSX/PPTX to PDF) **can all pass while the main process cannot start**: they exercise the packaged runtime, not the Electron main process.

## 6. Known traps (all hit)

1. `@pnpm/exe` (an ELF) crashes the orchestrator because it runs `node $npm_execpath`. Use the JS build of pnpm.
2. A new `apps/desktop/scripts/*.mjs` needs a `.d.mts`, or the emitting `tsc` gate reports TS7016; `--noEmit` hides it because of the incremental cache.
3. The pre-push hook (lefthook) runs `pnpm typecheck` in its own shell **without our PATH**; export the toolchain PATH in the push command, or 127 looks like a remote rejection.
4. A mandatory update policy belongs only on a target whose `selfUpdate` is true; otherwise a portable package carries a policy it cannot honour and the main process refuses to start with `unsupported platform`.
5. `libreoffice-kit` decides whether the native engine is installed by `lstat`-ing a directory, which is true for every path inside asar, so Linux never reaches the WASM fallback; the fork's declarative patch fixes it (`apps/desktop/patches/`, version anchored, fail closed).
6. The first LibreOffice conversion can time out while the profile initialises; retry once, and treat only a stable reproduction as a defect.
7. A headless launch needs `--no-sandbox`, or correct ownership and 4755 on `chrome-sandbox`.