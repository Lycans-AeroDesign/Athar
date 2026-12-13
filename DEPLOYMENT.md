# Deploying Athar

This is the checklist for taking `docker-compose.prod.yml` from a laptop to a real server (Oracle Cloud, or any VM/host that can run Docker). It only covers **what to change** — see [`README.md`](README.md#quickstart-docker) for general Docker Compose usage.

nginx terminates HTTPS itself using a free certificate from [Let's Encrypt](https://letsencrypt.org/), auto-renewed by a `certbot` sidecar container — no CDN/third party sits in front of your traffic. DNS points straight at your server's IP.

## 1. Prerequisites

- A **static** public IP for your server, with a DNS `A` (and `AAAA`, if using IPv6) record pointed at it. On Google Cloud specifically: a fresh GCE instance's IP is ephemeral by default and can change on restart — reserve it as static first (**VPC network → IP addresses** → find the VM's IP → **Convert to static address**) before pointing DNS at it.
- Docker + the Docker Compose plugin installed on the server, usable by your login user without `sudo`: `sudo usermod -aG docker $USER`, then log out and back in (otherwise every `docker compose` command fails with `permission denied ... docker.sock`). Membership of the `docker` group is root-equivalent - only give it to the server's admins.
- Inbound TCP ports **80 and 443** open in both the instance's cloud-side firewall and its OS-level firewall.
  - **Oracle Cloud**: open them in the instance's **Security List/Network Security Group**, *and* in the OS firewall (`iptables`/`firewalld`) — Oracle's images typically block these at the OS level even after the cloud-side security list allows them.
  - **Google Cloud (GCE)**: create a firewall rule under **VPC network → Firewall** (ingress, allow, `tcp:80,443`, source `0.0.0.0/0`) targeted at your VM via a network tag — then add that *same* tag to the VM itself (VM details → **Edit** → **Networking → Network tags**), and make sure you scroll down and click **Save** on the edit page, not just add the tag chip. A rule with no matching tag on the VM silently does nothing.
- Port 80 has to stay reachable permanently, not just during setup — Let's Encrypt re-verifies domain ownership on every renewal (roughly every 60 days) the same way it does on first issuance.
- At least ~2GB RAM is recommended. This setup pulls prebuilt images (step 2) rather than building on the server, but Postgres + Redis + Django + Celery + Next.js + nginx + certbot running together can still get tight on a 1GB instance (e.g. GCP's free-tier `e2-micro`). If you're stuck on 1GB, add swap as a safety net so memory pressure slows things down instead of freezing the instance/killing SSH:
  ```bash
  sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
  ```
  Swap only softens the failure mode (slower instead of the kernel SIGKILL-ing processes) - a 1GB instance is genuinely tight for this full stack (gunicorn's 2 workers and Celery's child, each a full Django process, plus Postgres/Redis/Next.js/nginx/certbot; tune them with `WEB_CONCURRENCY`/`CELERY_CONCURRENCY` in `.env`, see `.env.example`), and can still see workers OOM-killed mid-request under real usage, not just during a build. If that happens, resizing the instance up is the real fix, not further tuning.

## 2. Publish the images (once, before first deploy)

`docker-compose.prod.yml` pulls prebuilt images from GHCR rather than building on the server - important on small/free-tier VMs, where building the frontend and backend locally can exhaust RAM. Publish them from GitHub instead:

1. Tag a release and push it: `git tag v1.0.0 && git push origin v1.0.0`. This triggers `.github/workflows/docker-publish.yml`, which builds both images on GitHub's runners and pushes them to `ghcr.io/<owner>/<repo>-backend` and `-frontend`, tagged both `v1.0.0` and `latest`. (You can also trigger it manually from the Actions tab for a one-off build.) **Note:** if `release.yml`'s semantic-release creates the tag for you instead of a manual `git tag`, this auto-trigger only fires once a `RELEASE_TOKEN` secret is configured (see the comment at the top of `release.yml`) — GitHub doesn't let the default `GITHUB_TOKEN` trigger other workflows. Until then, trigger `docker-publish.yml` manually from the Actions tab after each release.
2. Decide whether the images stay public or private:
   - **Public** (simplest if the repo is already public): repo/org → **Packages** tab → open each of `<repo>-backend` and `<repo>-frontend` → package settings → **Change visibility → Public**.
   - **Private**: on the server, log in once before pulling: `echo <PAT> | docker login ghcr.io -u <github-username> --password-stdin`, using a PAT scoped to just `read:packages`. Persists in `~/.docker/config.json`, so this is a one-time step per server (until the PAT expires).

No `NEXT_PUBLIC_API_URL` setup needed - the published frontend image ships with no domain baked in at all, since `docker-compose.prod.yml`'s bundled nginx already proxies both it and the backend under whichever `DOMAIN` you set in step 4 below (see that section's note). This is also why anyone can reuse `ghcr.io/lycans-aerodesign/athar-frontend` directly behind their own domain without publishing their own build - only rebuild it yourself (via `docker-publish.yml`'s `workflow_dispatch` input) if you need the API reachable at a *different* origin than the one serving the frontend.

Repeat step 1 (a new tag) whenever you want to ship a new version - see [Every deploy after the first](#6-every-deploy-after-the-first) below.

## 3. Clone and generate secrets

```bash
git clone https://github.com/Lycans-AeroDesign/Athar.git
cd Athar
python scripts/generate_env.py --prod
```

This creates the root `.env` (the only one production reads - `backend/.env` and `frontend/.env` are for local development and `--prod` skips them) with a random `SECRET_KEY`, `POSTGRES_PASSWORD` and `BACKUP_ENCRYPTION_KEY` already filled in. Never deploy with the `.env.example` placeholder values.

- Run it **once**, before the first `docker compose up`. Re-running it with `--force` later generates new secrets: a new `SECRET_KEY` signs everyone out and breaks share links, and Postgres keeps the password it was first created with, so the backend can no longer connect.
- Keep a copy of the finished `.env` in a password manager - nothing else holds these values. The file is created readable only by you (`chmod 600`).

## 4. Edit `.env`

| Variable | Set it to | Notes |
|---|---|---|
| `DOMAIN` | your real domain, e.g. `athar.example.com` | nginx's `server_name` and the certificate's domain — required |
| `LETSENCRYPT_EMAIL` | an email you actually check | Let's Encrypt sends expiry/renewal-problem notices here — required |
| `ALLOWED_HOSTS` | same domain, e.g. `athar.example.com` | Django rejects requests for any host not listed here — required |
| `CORS_ALLOWED_ORIGINS` | `https://athar.example.com` | required — scheme + host (a bare domain is read as `https://`, a trailing slash is dropped, anything with a path stops startup with an error); emailed password reset links are only ever sent to an address on this list |
| `IMAGE_TAG` | a published tag, e.g. `v1.0.0`, or `latest` | which GHCR image build to pull — see step 1 |
| `ENABLE_REGISTRATION` | `True` or `False` | your call — whether public self-signup (via invitation code) should be open |
| `ENABLE_ORGANIZATION_REGISTRATION` | `True` or `False` | your call — whether the public "Create a Team" self-service signup (a brand-new org, not joining yours) should be open; most single-team deployments want this `False` |
| `AWS_STORAGE_BUCKET_NAME` + the 4 `AWS_*` vars below it | only if using S3/R2/B2/MinIO | optional — leave blank to keep local-disk storage |
| `EMAIL_HOST` + the `EMAIL_*`/`DEFAULT_FROM_EMAIL` vars below it | your SMTP provider's settings | optional — see [Outgoing email](#outgoing-email-optional) below; leave `EMAIL_HOST` blank to keep email off |

`NEXT_PUBLIC_API_URL` in this file is **not** used in production at all — the published frontend image ships with it empty (see [Publish the images](#2-publish-the-images-once-before-first-deploy) above), relying on `DOMAIN` (and the bundled nginx) instead. `DEBUG` doesn't matter either: `docker-compose.prod.yml` always runs with it off. Everything else in `.env` (`POSTGRES_*`, `JWT_*`, `NGINX_PORT`/`NGINX_SSL_PORT`, `SECRET_KEY`, `BACKUP_ENCRYPTION_KEY`) is already either generated for you or fine to leave at its default - leave `JWT_REFRESH_COOKIE_SECURE` empty, which makes production's login cookie HTTPS-only.

Only the variables `docker-compose.prod.yml` names reach the backend - besides the ones above, that includes `LOG_LEVEL`, `SENTRY_DSN`/`SENTRY_ENVIRONMENT`/`SENTRY_TRACES_SAMPLE_RATE` (error tracking, see [`docs/operations/monitoring.md`](docs/operations/monitoring.md)), `MAX_UPLOAD_SIZE_MB`, `MAX_ORG_UPLOAD_SIZE_CEILING_MB`, `UPLOAD_EXTRA_EXTENSIONS` and `BACKUP_UPLOAD_MAX_SIZE_MB`; see `backend/.env.example` for what each does.

Keep any value that contains spaces or `<`/`>` in double quotes (e.g. `DEFAULT_FROM_EMAIL="Athar <noreply@example.com>"`).

### Outgoing email (optional)

Email is used for password resets: admins can email a reset link from **Settings → Users**, and members can use **Forgot password?** on the login page. With `EMAIL_HOST` blank, email is off — both options are hidden, and admins copy reset links by hand instead. Any SMTP provider works; for example, with [Resend](https://resend.com):

```env
EMAIL_HOST=smtp.resend.com
EMAIL_PORT=587
EMAIL_HOST_USER=resend
EMAIL_HOST_PASSWORD=<your Resend API key>
EMAIL_USE_TLS=True
EMAIL_USE_SSL=False
DEFAULT_FROM_EMAIL=Your Team <noreply@mail.example.com>
```

- `DEFAULT_FROM_EMAIL` must be on a domain you've verified with your provider (SPF/DKIM DNS records), or messages are rejected or land in spam.
- **Use port 587 (STARTTLS) or 465 (SSL), never 25.** Most clouds block outbound port 25 — Google Cloud blocks it on every VM, with no exception process. For 465, set `EMAIL_PORT=465`, `EMAIL_USE_TLS=False`, `EMAIL_USE_SSL=True`. No firewall rule is needed: outbound traffic is allowed by default.
- `celery-worker` must be running — it sends the **Forgot password?** emails in the background (so the response never reveals whether an account exists).
- After changing these, restart the backend services so they pick them up: `docker compose -f docker-compose.prod.yml up -d backend celery-worker`.

## 5. First deploy — one-time certificate bootstrap

```bash
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d db redis backend celery-worker celery-beat frontend
bash scripts/init_letsencrypt.sh
```

Wait until `docker compose -f docker-compose.prod.yml ps` shows the backend as `healthy` (the first start runs every migration, up to ~3 minutes) before running the script. DNS for `DOMAIN` must already point at this server, or Let's Encrypt's check fails.

Why this extra step exists: nginx refuses to start with `ssl_certificate` pointing at a file that doesn't exist, but Let's Encrypt's verification needs nginx already running on port 80 to serve the challenge that proves you own the domain. `scripts/init_letsencrypt.sh` breaks that chicken-and-egg loop for you — see the comments at the top of that script for exactly what it does. It prints progress as it goes and takes under a minute.

After it finishes successfully, everything is up (the script's last step starts any service still stopped, `celery-beat` and `certbot` included) and `https://<your-domain>` is live with a real, trusted certificate.

## 6. Every deploy after the first

Publish a new tag on GitHub first (step 2), set `IMAGE_TAG` in `.env` to it (or leave as `latest` to always track the newest push), then:

```bash
git pull   # docker-compose.prod.yml itself can change between versions (e.g. new env vars it passes through)
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d
```

No certificate steps needed again — the `certbot` service checks twice a day and renews automatically well before the 90-day Let's Encrypt certificate would expire.

The `deploy` job in `.github/workflows/docker-publish.yml` does exactly this over SSH after every release, checking out the release's tag. Point it at your server with the repo secrets `DEPLOY_HOST`, `DEPLOY_USER` and `DEPLOY_SSH_KEY`, plus `DEPLOY_PATH` if the clone isn't at `~/athar` (e.g. `/opt/athar`). Keep server-specific settings in `.env`, not in edits to tracked files - an edited tracked file makes the checkout (and so the deploy) fail.

Check `docker compose -f docker-compose.prod.yml logs -f` for startup issues, and `https://<your-domain>/api/v1/health/` to confirm the backend is reachable end-to-end.

## 7. After it's running

- Create your first admin account. Every install already has one organization (slug `default`); put yourself in it as its admin and platform admin with `docker compose -f docker-compose.prod.yml exec backend python manage.py bootstrap_admin --email <you@example.com> --organization default`, then sign in. (The "Create a Team" signup makes a *second* organization instead.)
- Moving from another server? Restore into that `default` organization - see [Moving to a new server](docs/BACKUPS.md#moving-to-a-new-server).
- Set up periodic `manage.py create_full_backup` runs (cron, or your own scheduler) if you want off-server backups. Give them a passphrase through `BACKUP_PASSPHRASE` or `--passphrase-file`, since cron can't answer a prompt. See [`docs/BACKUPS.md`](docs/BACKUPS.md).
- Once HTTPS is confirmed working, consider setting `SECURE_HSTS_SECONDS=31536000` in `.env`. Browsers will then refuse plain HTTP to your domain for a year.

### Keeping images up to date

The compose file uses floating tags (`postgres:18-alpine`, `redis:7-alpine`, `nginx:stable-alpine`). Upstream keeps publishing patch and security builds under those tags, but the server keeps running whatever it pulled last until you run the `pull` + `up -d` from [step 6](#6-every-deploy-after-the-first).

- **On the server (optional):** the `diun` service checks every running container's tag once a day and reports when a newer build exists. It never pulls or restarts anything itself. It's off by default; turn it on with `docker compose -f docker-compose.prod.yml --profile updates up -d` (or add `COMPOSE_PROFILES=updates` to `.env` so plain `up -d` includes it). Diun reaches Docker only through the `docker-socket-proxy` service, which allows reading the container and image lists and refuses everything else; the raw Docker socket gives full control of the host, even when mounted `:ro`. Without setup it only logs (`docker compose -f docker-compose.prod.yml logs diun`). To get an email, copy `diun.env.example` to `diun.env`, fill in your SMTP details (usually the same account as `EMAIL_*`), then run `docker compose -f docker-compose.prod.yml --profile updates up -d diun`. If your GHCR packages are private, Diun can't see the `athar-*` images and logs an error for them; the other images are still checked.
- **In CI:** the weekly *Security scans* workflow also scans the images the server runs (the published app images plus postgres/redis/nginx/certbot) for known vulnerabilities, and checks that the pinned Postgres, Redis, Python and Node versions aren't past end-of-life (`scripts/check_eol.py`). If either job fails, pull newer images, or move the flagged tag to a supported version.

## Troubleshooting

- **`nano`/`dig`: command not found** — minimal cloud VM images (e.g. GCE's `ubuntu-minimal` family) often ship without either. Use `vi` in place of `nano`, and in place of `dig` for checking DNS propagation: `getent hosts <your-domain>`, or `curl -s "https://dns.google/resolve?name=<your-domain>&type=A"` if you want to bypass the server's own resolver cache.
- **`docker compose` hangs, then SSH stops responding entirely** — almost always the out-of-memory case described in Prerequisites above, not an actual hang. Check the VM's serial console output (cloud console → Logs → serial port, doesn't need SSH) for `Under memory pressure` / OOM-killer messages. Recovery is a hard reset of the instance (safe — nothing on disk is lost) followed by adding swap before retrying.
- **"Restore from File" in Settings → Backups fails on a large archive** — uploads are capped at 5 GB. Beyond that, raise `client_max_body_size` for `/api/v1/backups/restores/upload/` in `nginx/templates/locations.inc.template` and `BACKUP_UPLOAD_MAX_SIZE_MB` in `.env` together.
- **`permission denied while trying to connect to the docker API`** — your user isn't in the `docker` group; see [Prerequisites](#1-prerequisites).
- **Backend keeps restarting, logs mention `CORS_ALLOWED_ORIGINS`** — it must be an origin like `https://athar.example.com` (no path). Fix it in `.env`, then `docker compose -f docker-compose.prod.yml up -d`.
- **`POSTGRES_PASSWORD must be set`, or the backend logs `password authentication failed`** — set `POSTGRES_PASSWORD` in `.env` to the password the database was created with (older installs that never set it used `lycans`). Postgres only reads it when its volume is first created, so changing it later needs `ALTER ROLE` inside the database too.
- **No "email the link" checkbox in Settings → Users, or Forgot password? says to ask an admin** — the backend isn't seeing `EMAIL_HOST`. Check it's set in `.env`, that you've `git pull`ed a `docker-compose.prod.yml` that passes the `EMAIL_*` vars through, then `docker compose -f docker-compose.prod.yml up -d backend celery-worker`.
- **Reset emails don't arrive** — check `docker compose -f docker-compose.prod.yml logs backend celery-worker | grep -i -A5 "password reset email"` for the SMTP error (wrong credentials, unverified sender domain, or a blocked port — see [Outgoing email](#outgoing-email-optional)). **Forgot password?** returning a 400 instead usually means `CORS_ALLOWED_ORIGINS` doesn't exactly match the address you're browsing.

## Not using this exact setup?

- **Prefer a CDN (Cloudflare, etc.) in front instead of nginx handling certs directly?** That's a different, simpler nginx config (no certbot, no cert volumes) but needs its own trusted-proxy handling for real visitor IPs. Ask if you want this wired up instead.
- **No domain yet, just want to try it on a VM's bare IP?** Skip section 5 entirely and use `docker-compose.yml` (the dev stack) instead of `docker-compose.prod.yml` — plain HTTP, no certs, not meant to stay running for real users. Its backend only listens on the VM itself by default, so also set `DEV_BIND_ADDRESS=0.0.0.0` (plus `NEXT_PUBLIC_API_URL`/`CORS_ALLOWED_ORIGINS` pointing at the VM's IP) in `.env`. That exposes Django's debug server, so only do it briefly, behind a firewall rule limited to your own IP — and never for real data. The dev stack's Postgres only listens on the VM itself, but it uses the default password, so still keep port 5432 closed in the VM's firewall.
