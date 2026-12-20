#!/bin/sh
# ensure-ego-browser.sh —— macOS：检测 ego-browser 是否可用；不可用就装官方 ego lite 浏览器。
# 用法：sh scripts/ensure-ego-browser.sh
# 退出码 0 = 已可用或安装完成并已启动（首次引导还需用户在窗口里点完）；非 0 = 失败。
set -eu

log() { printf '%s\n' "$*" >&2; }
die() { log "error: $*"; exit 1; }

APP_NAME="ego lite"
APP_BUNDLE="$APP_NAME.app"
APP_PATH="/Applications/$APP_BUNDLE"
USER_APP_PATH="$HOME/Applications/$APP_BUNDLE"

find_cli() {
  if command -v ego-browser >/dev/null 2>&1; then return 0; fi
  for b in "$HOME/.local/bin/ego-browser" "/Applications/ego lite.app/Contents/Frameworks/ego Framework.framework/Versions/Current/Helpers/ego-browser"; do
    if [ -x "$b" ]; then EGOCLI="$b"; return 0; fi
  done
  return 1
}

egocli() {
  if command -v ego-browser >/dev/null 2>&1; then ego-browser "$@"; else "$HOME/.local/bin/ego-browser" "$@"; fi
}

# 1) 已装好？先看命令是否可用且能打印使用指南（旧版本会报 Unknown command: skill）
if command -v ego-browser >/dev/null 2>&1; then
  if ego-browser skill >/dev/null 2>&1; then
    log "ego-browser 已就绪：$(command -v ego-browser)"
    exit 0
  fi
  log "ego-browser 版本过旧（不支持 skill 子命令）。请用户同意后执行：ego-browser upgrade；或重装本脚本。"
  exit 3
fi
if [ -x "$HOME/.local/bin/ego-browser" ]; then
  if "$HOME/.local/bin/ego-browser" skill >/dev/null 2>&1; then
    log "ego-browser 已就绪：$HOME/.local/bin/ego-browser（把 ~/.local/bin 加到 PATH，或重开终端）"
    exit 0
  fi
fi

# 2) 没装：下载官方 DMG 安装（与 https://lite.ego.app/ 官方安装步骤一致）
case "$(uname -m)" in
  arm64) DMG_URL="https://cdn.ego.app/setup/macos/arm64/egolite-fHoqgZ74bOEM.dmg" ;;
  *)     DMG_URL="https://cdn.ego.app/setup/macos/x64/egolite-fHoqgZ74bOEM.dmg" ;;
esac

TMP="$(mktemp -d "${TMPDIR:-/tmp}/ego-lite-install.XXXXXX")"
MOUNT="$TMP/mount"; mkdir -p "$MOUNT"; DMG="$TMP/egolite.dmg"
cleanup() { [ -d "$MOUNT" ] && hdiutil detach "$MOUNT" -quiet >/dev/null 2>&1 || true; rm -rf "$TMP" >/dev/null 2>&1 || true; }
trap cleanup EXIT HUP INT TERM

log "下载 ego lite：$DMG_URL"
curl -fL --retry 3 --output "$DMG" "$DMG_URL" || die "下载失败，请检查网络后重试，或手动打开 https://lite.ego.app/ 安装"
log "挂载安装包…"
hdiutil attach "$DMG" -nobrowse -readonly -mountpoint "$MOUNT" >/dev/null || die "挂载 DMG 失败"

SRC="$(find "$MOUNT" -maxdepth 2 -type d -iname "$APP_BUNDLE" | head -n 1)"
[ -n "$SRC" ] || die "安装包里找不到 $APP_BUNDLE，请手动从 https://lite.ego.app/ 安装"
STAGED="$TMP/$APP_BUNDLE"
ditto "$SRC" "$STAGED" || die "复制 $APP_NAME 失败"
xattr -dr com.apple.quarantine "$STAGED" >/dev/null 2>&1 || true

DEST="$APP_PATH"
if [ ! -w "/Applications" ]; then DEST="$USER_APP_PATH"; mkdir -p "$HOME/Applications"; fi
if [ -d "$DEST" ]; then
  log "替换已有的 $DEST（需要管理员权限时会提示）"
  if [ -w "$(dirname "$DEST")" ]; then mv "$STAGED" "$DEST" || die "替换失败"; else sudo mv "$STAGED" "$DEST" || die "替换失败"; fi
else
  mv "$STAGED" "$DEST" 2>/dev/null || { sudo mv "$STAGED" "$DEST" || die "安装失败（没有写入权限）"; }
fi
log "已安装到 $DEST，正在打开。请在弹出的 ego lite 窗口里完成首次引导（Onboarding）。"
open "$DEST"

log "用户完成引导后，验证：command -v ego-browser && ego-browser skill"
log "若提示 command not found：export PATH=\"\$HOME/.local/bin:\$PATH\" 后再试，或重开终端。"
exit 0
