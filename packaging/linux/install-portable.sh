#!/bin/sh
# Install the packaged DSH desktop artefact: the application tree, a launcher, and a desktop entry.
#
# The artefact is the desktop application — a window over the same DSH home (`~/.dsh`: sessions, workspaces),
# not a DSH node of its own. It therefore gets no `dsh` CLI shim: a CLI node is a separate thing, and pointing
# one at this tree is how a machine ends up running one product twice. The profile the window uses belongs to
# the application, which creates it on first launch and manages its plugins through its own market — this
# script neither creates that profile nor writes into it.
#
# Under the home rather than ~/.local/lib so an upgrade is "install a version directory, move current", and so
# the launcher the desktop entry points at is inside the same tree the app runs from.
set -eu

DESKTOP_NAME=deepseek-harness
LAUNCHER_NAME=deepseek-harness          # electron-builder's executableName for this target
DSH_HOME_DIR="${DSH_HOME:-$HOME/.dsh}"
BIN_DIR="$DSH_HOME_DIR/bin"
APPLICATIONS="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
LD_PATH=""
PREFIX=""

usage() {
  cat <<EOF
usage: $0 <artefact> [--prefix DIR] [--ld-path DIR]

  <artefact>     -linux-x64 tar.gz archive or an unpacked application directory
  --prefix DIR   installed tree (default: $DSH_HOME_DIR/desktop/<harness version>)
  --ld-path DIR  directory providing shared libraries the system lacks; recorded in the launcher

Installs the desktop application: the code tree, the window launcher $BIN_DIR/$DESKTOP_NAME, and
$APPLICATIONS/$DESKTOP_NAME.desktop. A tree installed under .../desktop/ also becomes .../desktop/current.
No `dsh` CLI is installed: a CLI node is a separate thing, and the window's profile belongs to the app.
EOF
  exit 2
}

[ "$#" -ge 1 ] || usage
SOURCE=$1
shift
while [ "$#" -gt 0 ]; do
  case "$1" in
    --prefix) PREFIX=$2; shift 2 ;;
    --ld-path) LD_PATH=$2; shift 2 ;;
    -h|--help) usage ;;
    *) echo "unknown option: $1" >&2; usage ;;
  esac
done

STAGING=""
cleanup() { [ -n "$STAGING" ] && rm -rf "$STAGING"; }
trap cleanup EXIT

case "$SOURCE" in
  *.tar.gz)
    [ -f "$SOURCE" ] || { echo "no such archive: $SOURCE" >&2; exit 1; }
    STAGING=$(mktemp -d)
    tar -xzf "$SOURCE" -C "$STAGING"
    ROOT=$(find "$STAGING" -mindepth 1 -maxdepth 1 -type d | head -1)
    [ -n "$ROOT" ] || { echo "archive did not contain an application directory" >&2; exit 1; }
    ;;
  *)
    [ -d "$SOURCE" ] || { echo "no such directory: $SOURCE" >&2; exit 1; }
    ROOT=$SOURCE
    ;;
esac

# The launcher is the product's executableName. Only scan when that name is absent, and never treat a shared
# object as a launcher: Electron ships many ELF .so files that would otherwise match.
if [ -x "$ROOT/$LAUNCHER_NAME" ]; then
  EXEC="$ROOT/$LAUNCHER_NAME"
else
  EXEC=""
  for candidate in "$ROOT"/*; do
    [ -f "$candidate" ] && [ -x "$candidate" ] || continue
    case "$(basename "$candidate")" in
      chrome-sandbox|chrome_crashpad_handler|lib*|*.so*) continue ;;
    esac
    head -c 4 "$candidate" | od -An -tx1 | grep -q '7f 45 4c 46' && { EXEC=$candidate; break; }
  done
fi
[ -n "$EXEC" ] || { echo "no launcher found in $ROOT" >&2; exit 1; }

ASAR="$ROOT/resources/app.asar"
CLI_REL="dsh/node_modules/@deepseek-ai/dsh/lib/bin.js"
[ -f "$ASAR" ] || { echo "not a DSH desktop artefact: $ASAR is missing" >&2; exit 1; }

ENV_LD=""
[ -n "$LD_PATH" ] && ENV_LD="LD_LIBRARY_PATH=$LD_PATH"

# Ask the artefact itself which harness it carries; the version names the installation directory.
VERSION=$(env $ENV_LD ELECTRON_RUN_AS_NODE=1 "$EXEC" "$ASAR/$CLI_REL" --version 2>/dev/null | tail -1)
case "$VERSION" in
  [0-9]*) ;;
  *) echo "could not read the harness version from the artefact" >&2; exit 1 ;;
esac

[ -n "$PREFIX" ] || PREFIX="$DSH_HOME_DIR/desktop/$VERSION"
LINK_ROOT=""
case "$PREFIX" in
  */desktop/*) LINK_ROOT=$(dirname "$PREFIX") ;;
esac

mkdir -p "$PREFIX"
cp -a "$ROOT/." "$PREFIX/"
[ -n "$LINK_ROOT" ] && ln -sfn "$PREFIX" "$LINK_ROOT/current"

# One entry point: the window. An upgrade is "install the new version, move current".
mkdir -p "$BIN_DIR"
cat > "$BIN_DIR/$DESKTOP_NAME" <<EOF
#!/bin/sh
# Window for the desktop application installed at $PREFIX.
exec env $ENV_LD "$PREFIX/$LAUNCHER_NAME" "\$@"
EOF
chmod +x "$BIN_DIR/$DESKTOP_NAME"

ICON=""
for candidate in "$PREFIX/resources/icon.png" "$PREFIX/icon.png"; do
  [ -f "$candidate" ] && { ICON=$candidate; break; }
done

mkdir -p "$APPLICATIONS"
TEMPLATE="$(dirname "$0")/$DESKTOP_NAME.desktop"
[ -f "$TEMPLATE" ] || { echo "missing $TEMPLATE — run this script from its own directory" >&2; exit 1; }
# An entry without Icon is still valid; a path to a missing file renders as a generic tile, so drop the key.
sed -e "s|^Exec=@EXEC@ %U|Exec=$BIN_DIR/$DESKTOP_NAME %U|" -e "s|^Icon=@ICON@|${ICON:+Icon=$ICON}|" "$TEMPLATE" \
  | grep -v '^Icon=$' > "$APPLICATIONS/$DESKTOP_NAME.desktop"
command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database "$APPLICATIONS" || true

# A launcher that cannot start is worse than none: report unresolved libraries instead of failing silently.
MISSING=$(ldd "$PREFIX/$LAUNCHER_NAME" 2>/dev/null | grep -c 'not found' || true)
if [ "$MISSING" -gt 0 ]; then
  echo "warning: $MISSING shared libraries unresolved for the window (ldd $PREFIX/$LAUNCHER_NAME | grep 'not found')."
  [ -z "$LD_PATH" ] && echo "         Pass --ld-path DIR to record their location in the launcher."
  [ -n "$LD_PATH" ] && echo "         The launchers export LD_LIBRARY_PATH=$LD_PATH."
fi

echo "app        $PREFIX  (harness $VERSION)"
echo "window     $BIN_DIR/$DESKTOP_NAME"
echo "entry      $APPLICATIONS/$DESKTOP_NAME.desktop"
echo "profile    $DSH_HOME_DIR/profiles/desktop  (owned by the application: add plugins through its market)"
echo "home       $DSH_HOME_DIR  (shared with other surfaces: sessions and workspaces are the same ones)"
