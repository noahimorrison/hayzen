# 05 · Deploying hayzen.ca

Every merge to `main` builds `apps/site` and publishes the static files ([deploy-site.yml](../../.github/workflows/deploy-site.yml)). Changes to `nginx.conf`, `compose.yml` or the feedback relay still need [deploy.sh](../../apps/site/deploy/deploy.sh), because the automatic key cannot touch Docker.

## What the key can do

- The key signs in as `hayzen-deploy`, a user with no sudo and no Docker access. A forced command allows only [receive-site.sh](../../apps/site/deploy/ci/receive-site.sh), with no shell, forwarding or file copy. A leaked key could replace the public site's files, and nothing else.
- The secrets live in the `hayzen.ca` GitHub environment, which only `main` can use. Pull requests and forks never receive them.
- The job that installs dependencies has no secrets. The job that holds the key runs no repository code.
- The server's host key is pinned, so the workflow refuses an impostor.

## Set up or rotate

1. Create a key: `ssh-keygen -t ed25519 -N "" -C hayzen-ca-deploy -f key`
2. Copy `apps/site/deploy/ci/` to the VPS and run `setup.sh "<contents of key.pub>"` as root. It replaces any earlier key.
3. Set the environment secrets with `gh secret set <name> --env hayzen.ca`: `HAYZEN_DEPLOY_HOST`, `HAYZEN_DEPLOY_KEY` (the private key) and `HAYZEN_DEPLOY_KNOWN_HOSTS` (a `known_hosts` line you have checked against the server).
4. Delete the local key files.

To revoke access, run `userdel hayzen-deploy` on the VPS and delete the secrets.
