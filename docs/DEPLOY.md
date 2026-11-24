# Deploying CoreLearn

CoreLearn runs on one Linux server with Docker Compose, behind Caddy, at
corelearn.academy (DECISIONS 218–221):

| Address                    | What it is                                  |
| -------------------------- | ------------------------------------------- |
| `corelearn.academy`        | The marketing site (`www.` redirects there) |
| `app.corelearn.academy`    | The front door: sign in, sign up            |
| `<slug>.corelearn.academy` | Each organisation                           |

Everything the server runs is in [`deploy/`](../deploy). This page goes from nothing to
a running installation, then covers updates, backups and restores.

## What you need

- **A server.** Ubuntu 24.04 LTS, x86-64, 2 vCPUs, **8GB of memory** (the images are
  built on the server, and building the apps needs room alongside the running ones),
  80GB of disk, a public IPv4 address. Hostinger, Hetzner and DigitalOcean all sell
  these for roughly $10–25 a month.
- **Cloudflare**, on the free plan, for the domain's DNS. The domain stays registered at
  Hostinger.
- **Two R2 buckets**: the uploads bucket the development `.env` already uses (or a new
  one for production), and a new one for database backups.
- **Microsoft 365 administrator access**, to add corelearn.academy to the tenant and
  create the mailbox email is sent from, and the Entra app registration that sends it:
  the `MICROSOFT_*` values in the development `.env`.

Steps 1 to 3 need no server, so email can be ready before there is anywhere to run.

## 1. Move the domain's DNS to Cloudflare

1. In Cloudflare, **Add a domain**: `corelearn.academy`, the Free plan. Let it import the
   existing records, then **delete every one of them**. They point at Hostinger's parking
   page.
2. Cloudflare shows two nameservers. In Hostinger's hPanel, under **Domains →
   corelearn.academy → DNS / Nameservers → Change nameservers**, replace Hostinger's two
   with Cloudflare's. Turn DNSSEC off at Hostinger first if it is on.
3. Wait for Cloudflare to say the domain is **Active**. That usually takes minutes, and at
   most a day.

The records that point the site at the server come in step 4, once there is a server.

While you are in hPanel, consider turning on **auto-renewal** for the domain. It is off,
and the registration ends on 12 November 2027.

## 2. Prepare email: no-reply@corelearn.academy

Every email CoreLearn sends comes from one Microsoft 365 mailbox, through Microsoft Graph,
and shows that mailbox's display name: **CoreLearn** (DECISIONS 222). Replies go to each
organisation's own reply-to address or help contact.

**Add the domain to Microsoft 365.** Microsoft 365 admin center → **Settings → Domains →
Add domain** → `corelearn.academy`. Verify it with the **TXT record** it offers, added at
Cloudflare. When it asks how to connect the domain, choose to **add the DNS records
yourself**, and add every record it lists at Cloudflare exactly as shown. That is the MX
record, the SPF TXT record (`v=spf1 include:spf.protection.outlook.com -all`) and the
`autodiscover` CNAME. Microsoft generates the MX value for each domain, so copy it rather
than guessing it. A domain may have only one SPF record.

**Create the mailbox.** Exchange admin center → **Recipients → Mailboxes → Add a shared
mailbox**. Display name **CoreLearn**, address **no-reply@corelearn.academy**. A shared
mailbox needs no licence. Its display name is what every recipient sees, so get it right
here.

**Sign mail with DKIM.** Microsoft Defender portal → **Email & collaboration → Policies &
rules → Threat policies → Email authentication settings → DKIM** → `corelearn.academy`.
It shows two CNAME records (`selector1._domainkey` and `selector2._domainkey`). Add both
at Cloudflare, wait until they resolve, then turn signing on.

**Publish DMARC.** A TXT record at Cloudflare named `_dmarc`:

```text
v=DMARC1; p=quarantine; adkim=s; aspf=s
```

Mail that claims to be from corelearn.academy and fails both SPF and DKIM then goes to
junk instead of the inbox. Start with `p=none` instead if you would rather watch first.
Either way, the test email below should pass all three.

**Lock the app to that one mailbox.** Granted in Entra, Graph's `Mail.Send` application
permission lets the app send as _any_ mailbox in the tenant. Exchange Online's RBAC for
Applications grants the same right for one mailbox only. In PowerShell, as an Exchange
administrator:

```powershell
Install-Module ExchangeOnlineManagement -Scope CurrentUser
Connect-ExchangeOnline

# Entra admin center → Enterprise applications → the app → Overview:
# its Application ID, and the enterprise application's own Object ID
# (not the app registration's).
$appId    = "<Application ID>"
$objectId = "<Object ID>"

New-ServicePrincipal -AppId $appId -ObjectId $objectId -DisplayName "CoreLearn mail"
New-ManagementScope -Name "CoreLearn sender" `
  -RecipientRestrictionFilter "PrimarySmtpAddress -eq 'no-reply@corelearn.academy'"
New-ManagementRoleAssignment -App $objectId -Role "Application Mail.Send" `
  -CustomResourceScope "CoreLearn sender"

# InScope should be True for the mailbox, and False for anybody else's.
Test-ServicePrincipalAuthorization -Identity $objectId -Resource "no-reply@corelearn.academy"
Test-ServicePrincipalAuthorization -Identity $objectId -Resource "<another mailbox>"
```

Then, in the Entra admin center → **App registrations → the app → API permissions**,
remove **Microsoft Graph · Mail.Send (Application)**. Exchange adds the two grants
together: while the Entra one stays, the app can still send as anybody, whatever the
scope says. Exchange caches app permissions, so give it a while before testing.

**Check the secret's expiry.** Under the app registration's **Certificates & secrets**,
note when the client secret expires and put it in a calendar. Email stops the day it does.
To rotate it, make a new secret, put it in `deploy/.env` as `MICROSOFT_CLIENT_SECRET`, and
run `docker compose up -d api`.

**Settings.** `MICROSOFT_MAILBOX=no-reply@corelearn.academy` in `deploy/.env`. The other
three `MICROSOFT_*` values stay as they are.

**Test it** through CoreLearn's own Graph transport, to an address of yours outside the
tenant. Before the server exists, that is one send from the development machine with
`MICROSOFT_MAILBOX` set to the new mailbox; afterwards, invite yourself to an organisation.
Then, in the message's headers (in Gmail, **Show original**), look for `spf=pass`,
`dkim=pass` and `dmarc=pass`, and check that it arrives from **CoreLearn**.

## 3. Make the API tokens

**Cloudflare, for the certificates.** My Profile → API Tokens → **Create Token** → _Edit
zone DNS_. Under Permissions keep **Zone · DNS · Edit** and add **Zone · Zone · Read**.
Under Zone Resources choose **Include · Specific zone · corelearn.academy**. Create it and
copy it: this is `CF_API_TOKEN`.

**R2, for backups.** R2 → **Create bucket**, named for example `corelearn-backups`. Then
R2 → **Manage API tokens** → **Create API token**, with **Object Read & Write** applied to
that bucket only. Copy the access key ID and secret: these are `BACKUP_ACCESS_KEY_ID` and
`BACKUP_SECRET_ACCESS_KEY`. The endpoint, `BACKUP_ENDPOINT`, is
`https://<account id>.r2.cloudflarestorage.com`. The account ID is on the R2 overview page.

## 4. Prepare the server

**Point the domain at it.** At Cloudflare, add three records with **Proxy status: DNS
only** (the grey cloud). The proxy caps uploads at 100MB, and lesson videos are up to 1GB
(DECISIONS 219):

| Type | Name  | Content           |
| ---- | ----- | ----------------- |
| A    | `@`   | the server's IPv4 |
| A    | `*`   | the server's IPv4 |
| A    | `www` | the server's IPv4 |

Add the same three as AAAA records if the server has an IPv6 address. The mail records
from step 2 stay as they are: `*` never answers for a name that has records of its own.

Then, signed in over SSH as a user with sudo:

```sh
# Updates, and a firewall that lets in SSH and the web, nothing else.
sudo apt update && sudo apt upgrade -y
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw allow 443/udp
sudo ufw enable
```

Install Docker Engine and the compose plugin from Docker's own repository, following
<https://docs.docker.com/engine/install/ubuntu/>. Then let your user run it, and sign out
and back in:

```sh
sudo usermod -aG docker "$USER"
```

Only Caddy publishes ports (80 and 443). Postgres, the API and the Next servers are
reachable only on the compose network. Docker's published ports bypass ufw, so nothing
else should ever get a `ports:` line in `deploy/compose.yaml`.

**A read-only key for the repository.** The server builds from a checkout of the repo:

```sh
ssh-keygen -t ed25519 -f ~/.ssh/corelearn_deploy -N "" -C "corelearn server"
cat ~/.ssh/corelearn_deploy.pub
```

Add that public key on GitHub under the repository's **Settings → Deploy keys → Add
deploy key**, with **Allow write access** left unticked. Then:

```sh
cat >> ~/.ssh/config <<'CONFIG'
Host github.com
  IdentityFile ~/.ssh/corelearn_deploy
  IdentitiesOnly yes
CONFIG

git clone git@github.com:Corepath-BPO/CoreLearn.git ~/corelearn
```

## 5. Fill in the settings

```sh
cd ~/corelearn/deploy
cp .env.example .env
chmod 600 .env
nano .env
```

Every empty value needs filling. [`deploy/.env.example`](../deploy/.env.example)
describes each one. Generate the three secrets with:

```sh
openssl rand -hex 32      # POSTGRES_PASSWORD
openssl rand -hex 32      # APP_DB_PASSWORD
openssl rand -base64 48   # SESSION_SECRET
```

Keep a copy of `.env` somewhere safe off the server, such as a password manager. It holds
every secret the installation has, and a backup cannot be restored without the
database passwords.

## 6. Start it

```sh
~/corelearn/deploy/deploy.sh
```

The first run builds every image (several minutes), creates the database and runs every
migration, then starts everything. Watch Caddy get its certificates:

```sh
cd ~/corelearn/deploy
docker compose logs -f caddy
```

Wait for `certificate obtained successfully` for `corelearn.academy` and
`*.corelearn.academy`. Then:

- <https://corelearn.academy> shows the marketing site.
- <https://app.corelearn.academy/signup> creates the first organisation. The
  confirmation email comes through Microsoft 365, and its link opens the new
  organisation at `https://<slug>.corelearn.academy`, signed in as its administrator.

To create an organisation without sign-up (and invite its administrator), run the
command as the owner role:

```sh
cd ~/corelearn/deploy
owner_password=$(grep '^POSTGRES_PASSWORD=' .env | cut -d= -f2-)
docker compose run --rm \
  -e DATABASE_URL="postgresql://corelearn:${owner_password}@postgres:5432/corelearn?schema=public" \
  api node dist/cli/create-organisation.js --slug corepath --name "Corepath BPO" --admin you@example.com
```

The API itself never gets the owner's connection string; this one command does, for as
long as it runs.

## Updating

```sh
~/corelearn/deploy/deploy.sh
```

This fast-forwards the checkout to `main`, builds the new images while the old containers
keep serving, runs the migrations on their own, and then swaps the containers. If a
migration fails, the deploy stops there with the old API still running. It refuses to run
if the server's checkout has changes of its own.

Useful while it runs, and after:

```sh
cd ~/corelearn/deploy
docker compose ps                 # what is running, and healthy
docker compose logs -f api        # one service's log
docker compose logs --since 1h    # everything, recently
```

## Backups

Every night at `BACKUP_AT` (UTC), the `backup` service writes a `pg_dump` to
`deploy/backups/` and copies it to `BACKUP_BUCKET`. It keeps `BACKUP_KEEP_DAYS` days on
the server; the bucket keeps everything until you set a lifecycle rule on it in R2.

```sh
cd ~/corelearn/deploy
docker compose exec backup backup now   # one now: do this once, to see it work
docker compose logs backup              # what each night did
ls -lh backups/
```

Uploaded files are not in the dump. They live in the R2 uploads bucket.

## Restoring

Rehearse this once, before there is anything to lose.

**Into the running installation**, for example to undo a mistake:

```sh
cd ~/corelearn/deploy
docker compose stop api webapp web backup
docker compose exec -T postgres \
  pg_restore -U corelearn -d corelearn --clean --if-exists --single-transaction \
  < backups/corelearn-YYYYMMDDTHHMMSSZ.dump
docker compose up -d
```

**Onto a new server:** do steps 4 and 5 with the **same** `.env`, pointing the three
records at the new server's address. Copy the dump into
`deploy/backups/`, then:

```sh
cd ~/corelearn/deploy
docker compose up -d postgres          # creates the empty database and both roles
docker compose exec -T postgres \
  pg_restore -U corelearn -d corelearn --clean --if-exists --single-transaction \
  < backups/corelearn-YYYYMMDDTHHMMSSZ.dump
./deploy.sh
```

To fetch a dump from the bucket, use any S3 client with the backup token, for example
`aws s3 cp s3://corelearn-backups/postgres/<file> . --endpoint-url "$BACKUP_ENDPOINT"`.

## Changing a database password

The passwords in `.env` are read when the database is first created. To change one
later, change it in Postgres first, then in `.env`, then restart:

```sh
cd ~/corelearn/deploy
docker compose exec postgres psql -U corelearn -d corelearn \
  -c "ALTER ROLE corelearn_app WITH PASSWORD 'the-new-hex-password'"
nano .env                              # APP_DB_PASSWORD
docker compose up -d                   # the API reconnects with it
```

For the owner, it is the same with `ALTER ROLE corelearn` and `POSTGRES_PASSWORD`.
`SESSION_SECRET` can be changed in `.env` alone; it signs everybody out.
