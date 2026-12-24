#!/usr/bin/env bash
# Installed on the VPS as /usr/local/bin/hayzen-receive-site by setup.sh. It is the only command the
# GitHub Actions key can run: it reads a .tar.gz of the built site on stdin and replaces the static
# files in place, so the nginx bind mount stays valid and no Docker access is needed.
set -euo pipefail
umask 002
SITE="${HAYZEN_SITE_DIR:-/var/www/hayzen/site}"
MAX_ARCHIVE_BYTES=$((50 * 1024 * 1024))
MAX_FILE_KIB=$((50 * 1024))
UPLOAD_SECONDS="${HAYZEN_UPLOAD_SECONDS:-120}"

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
mkdir "$work/new"

timeout "$UPLOAD_SECONDS" head -c "$((MAX_ARCHIVE_BYTES + 1))" >"$work/site.tar.gz"
if (($(stat -c %s "$work/site.tar.gz") > MAX_ARCHIVE_BYTES)); then
  echo "Archive is too large" >&2
  exit 1
fi
(
  ulimit -f "$MAX_FILE_KIB"
  tar -xzf "$work/site.tar.gz" -C "$work/new" --no-same-owner --no-same-permissions
)

if [[ -n "$(find "$work/new" ! -type f ! -type d -print -quit)" ]]; then
  echo "Archive may only contain regular files and directories" >&2
  exit 1
fi
if [[ ! -s "$work/new/index.html" || ! -d "$work/new/assets" ]]; then
  echo "Archive is not a built site" >&2
  exit 1
fi

exec 9<"$SITE"
flock -w 60 9

# New files first, index.html last, then drop what the new build no longer has.
cp "$work/new/index.html" "$SITE/.index.html.new"
(cd "$work/new" && find . -type f ! -path ./index.html -print0 | tar --null -T - -cf -) |
  tar -xf - -C "$SITE" --no-same-owner
mv "$SITE/.index.html.new" "$SITE/index.html"
(cd "$SITE" && find . -type f -print0) | while IFS= read -r -d '' file; do
  [[ -f "$work/new/$file" ]] || rm -f -- "$SITE/$file"
done
find "$SITE" -mindepth 1 -type d -empty -delete
echo "Site updated"
