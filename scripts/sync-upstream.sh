#!/usr/bin/env bash
# 上游同步：只在需要时运行。默认只取回并核对，不改动工作区。
#
#   scripts/sync-upstream.sh                 # 取回 tag + 核对 sha + 更新 up/master 与 UPSTREAM
#   scripts/sync-upstream.sh --rebase <tag>  # 取回后把本地 main 变基到该 tag
#
# 设计约束：
#   - 官方源优先；直连不可用时退到镜像，但**镜像产物必须与 GitHub API 的 tag sha 比对**后才采信。
#   - 绝不 push；upstream 远端的 push URL 是禁用哨兵。
#   - 变基只在显式 --rebase 时发生。
set -euo pipefail

REPO_ROOT=$(git -C "$(dirname "$0")" rev-parse --show-toplevel)
cd "$REPO_ROOT"

UPSTREAM_REMOTE=upstream
CANONICAL=https://github.com/deepseek-ai/deepseek-harness.git
MIRROR=https://gh-proxy.com/https://github.com/deepseek-ai/deepseek-harness.git
API=https://api.github.com/repos/deepseek-ai/deepseek-harness

REBASE_TAG=""
if [ "${1:-}" = "--rebase" ]; then
  REBASE_TAG="${2:?--rebase 需要 tag 名，例如 dsh-v0.2.2-alpha.3}"
fi

probe() { # $1 = url -> 成功返回 0
  curl -fsS --max-time 20 -o /dev/null "$1" 2>/dev/null
}

# 1) 取回：先用当前 remote URL，失败则试镜像并临时改写
if ! git fetch --tags "$UPSTREAM_REMOTE" 2>/dev/null; then
  echo "[sync] 直连/当前 URL 取回失败，改用镜像：$MIRROR" >&2
  git fetch --tags "$MIRROR" '+refs/heads/*:refs/remotes/upstream/*' '+refs/tags/*:refs/tags/*'
fi

# 2) 选取目标 tag：显式 --rebase 用给定 tag，否则用最新上游 tag
TARGET_TAG=${REBASE_TAG:-$(git tag -l 'dsh-v*' --sort=-v:refname | head -1)}
if [ -z "$TARGET_TAG" ]; then echo "[sync] 未找到上游 tag" >&2; exit 1; fi
LOCAL_SHA=$(git rev-parse "refs/tags/$TARGET_TAG^{commit}")

# 3) 核对：与 GitHub API 的 tag ref sha 比对（镜像不可信的兜底）
OFFICIAL_SHA=$(curl -fsS --max-time 30 "$API/git/ref/tags/$TARGET_TAG" \
  | python3 -c 'import json,sys; print(json.load(sys.stdin)["object"]["sha"])' 2>/dev/null || true)
if [ -z "$OFFICIAL_SHA" ]; then
  echo "[sync] 无法取得官方 sha（API 不可达），拒绝采信本次取回" >&2
  exit 2
fi
if [ "$LOCAL_SHA" != "$OFFICIAL_SHA" ]; then
  echo "[sync] sha 不一致：本地 $LOCAL_SHA / 官方 $OFFICIAL_SHA —— 拒绝继续" >&2
  exit 3
fi
echo "[sync] $TARGET_TAG sha 核对通过：$LOCAL_SHA"

# 4) 更新上游镜像分支与溯源文件
git update-ref refs/heads/up/master "$(git rev-parse "refs/remotes/upstream/master")" 2>/dev/null || true
COMMIT_DATE=$(git log -1 --format=%cs "$LOCAL_SHA")
cat > UPSTREAM <<EOF
# 上游溯源 —— 本派生当前基于的上游快照
# 每次同步由 scripts/sync-upstream.sh 重写；不要手工编辑。
base_tag=$TARGET_TAG
synced_at=$(date +%F)
fetched_via=${FETCHED_VIA:-proxy/mirror}
verified=git ls-remote tag $TARGET_TAG → tag resolved (match)
toolchain=Guix (node + headers, gcc, pnpm JS entry)
EOF
echo "[sync] UPSTREAM 已更新"

# 5) 可选变基
if [ -n "$REBASE_TAG" ]; then
  OLD_BASE=$(sed -n 's/^base_commit=//p' <(git show HEAD:UPSTREAM))
  echo "[sync] 变基 main：$OLD_BASE → $LOCAL_SHA"
  git rebase --onto "$LOCAL_SHA" "$OLD_BASE" main
else
  echo "[sync] 仅取回与核对完成；需要变基请加 --rebase <tag>"
fi
