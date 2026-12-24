#!/usr/bin/env bash
# Run once on the VPS as root, and again to rotate the key: setup.sh "<ssh-ed25519 public key>"
# Needs receive-site.sh beside it. Creates a user that can only replace the static site files.
set -euo pipefail
KEY="${1:?pass the public key}"
SITE=/var/www/hayzen/site
HERE="$(cd "$(dirname "$0")" && pwd)"

if [[ ! "$KEY" =~ ^ssh-ed25519\ [A-Za-z0-9+/=]+(\ [A-Za-z0-9@._-]+)?$ ]]; then
  echo "Expected one ssh-ed25519 public key" >&2
  exit 1
fi

id -u hayzen-deploy >/dev/null 2>&1 ||
  useradd --system --user-group --home-dir /var/lib/hayzen-deploy --shell /bin/sh hayzen-deploy
install -m 755 -o root -g root "$HERE/receive-site.sh" /usr/local/bin/hayzen-receive-site

# Root owns the key file, so the deploy user cannot loosen its own restrictions.
install -d -m 755 -o root -g root /var/lib/hayzen-deploy /var/lib/hayzen-deploy/.ssh
printf 'restrict,command="/usr/local/bin/hayzen-receive-site" %s\n' "$KEY" \
  >/var/lib/hayzen-deploy/.ssh/authorized_keys
chmod 644 /var/lib/hayzen-deploy/.ssh/authorized_keys

# The site's owner keeps it and joins the group, so deploy.sh still works without root.
usermod -aG hayzen-deploy "$(stat -c %U "$SITE")"
chgrp -R hayzen-deploy "$SITE"
chmod -R g+rwX "$SITE"
find "$SITE" -type d -exec chmod g+s {} +
echo "Ready: hayzen-deploy can only run hayzen-receive-site"
