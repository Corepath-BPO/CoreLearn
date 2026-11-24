# Deploying CoreLearn

CoreLearn runs with Docker Compose on a server it shares with Texas Renters and Crystal
Creek Air, behind the Caddy that server already runs, at corelearn.academy (DECISIONS
218–223):

| Address                    | What it is                                  |
| -------------------------- | ------------------------------------------- |
| `corelearn.academy`        | The marketing site (`www.` redirects there) |
| `app.corelearn.academy`    | The front door: sign in, sign up            |
| `<slug>.corelearn.academy` | Each organisation                           |

Everything CoreLearn runs is in [`deploy/`](../deploy). This page goes from nothing to
a running installation, then covers updates, backups and restores.

## What you need

- **The server**: the Hostinger KVM 2 at `2.25.108.43` (Ubuntu 24.04, 2 vCPUs, 8GB),
  which already runs Docker and, in `/opt/texasrenters`, the Caddy that holds ports 80
  and 443 for every site on it. CoreLearn adds containers and three lines to that
  Caddy's configuration, and changes nothing else there. Its images are built on GitHub,
  so nothing is ever built on the server.
- **The domain's DNS at Hostinger**, where corelearn.academy is registered, in hPanel
  under **Domains → corelearn.academy → DNS / Nameservers**.
- **Two R2 buckets**: the uploads bucket the development `.env` already uses (or a new
  one for production), and a new one for database backups.
- **Microsoft 365 administrator access**, to add corelearn.academy to the tenant and
  create the mailbox email is sent from, and the Entra app registration that sends it:
  the `MICROSOFT_*` values in the development `.env`.

Steps 1 to 3 need nothing on the server, so email can be ready before CoreLearn is.

## 1. The domain's DNS

The DNS stays at Hostinger, where the domain is registered (DECISIONS 223). Every record
below is added in hPanel under **Domains → corelearn.academy → DNS / Nameservers → DNS
records**. Hostinger's records have a 50-second TTL, so a change is visible within a
minute or so.

Hostinger starts the domain on a parking page: an `A` record for `@` to `2.57.91.91`, and
`www` pointing at `@`. Leave both until step 4, which points them at the server.

While you are in hPanel, consider turning on **auto-renewal** for the domain. It is off,
and the registration ends on 12 November 2027.

## 2. Prepare email: no-reply@corelearn.academy

Every email CoreLearn sends comes from one Microsoft 365 mailbox, through Microsoft Graph,
and shows that mailbox's display name: **CoreLearn** (DECISIONS 222). Replies go to each
organisation's own reply-to address or help contact.

**Add the domain to Microsoft 365.** Microsoft 365 admin center → **Settings → Domains →
Add domain** → `corelearn.academy`. Verify it with the **TXT record** it offers, added in
hPanel. When it asks how to connect the domain, choose to **add the DNS records
yourself**, and add every record it lists in hPanel exactly as shown. That is the MX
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
in hPanel, wait until they resolve, then turn signing on.

**Publish DMARC.** A TXT record in hPanel named `_dmarc`:

```text
v=DMARC1; p=quarantine; adkim=s; aspf=s
```

Mail that claims to be from corelearn.academy and fails both SPF and DKIM then goes to
junk instead of the inbox. Start with `p=none` instead if you would rather watch first.
Either way, the test email below should pass all three.

**Give CoreLearn an app of its own.** Granted in Entra, Graph's `Mail.Send` application
permission lets an app send as _any_ mailbox in the tenant. The registration development
has used may serve other things too, so it is left as it is, and production gets one that
never has that permission. Entra admin center → **App registrations → New
registration**: name it **CoreLearn mail**, accounts in this organisational directory
only, no redirect URI. Note its **Application (client) ID** and **Directory (tenant) ID**.
Under **Certificates & secrets → New client secret**, make one (the longest expiry offered)
and copy its **Value** at once: it is shown only once. Under **API permissions**, give it
nothing; remove any permission Entra added by default.

**Let it send as that one mailbox, and no other.** Exchange Online's RBAC for
Applications grants `Mail.Send` for one mailbox only. In PowerShell, as an Exchange
administrator:

```powershell
Install-Module ExchangeOnlineManagement -Scope CurrentUser
Connect-ExchangeOnline

# Entra admin center → Enterprise applications → CoreLearn mail → Overview:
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

Keep **API permissions** empty for good. Exchange adds an Entra grant and its own
together, so a `Mail.Send` granted there later would let the app send as anybody, whatever
the scope says. Exchange caches app permissions, so give it a while before testing.

**Check the secret's expiry** and put it in a calendar. Email stops the day it does. To
rotate it, make a new secret, put it in `deploy/.env` as `MICROSOFT_CLIENT_SECRET`, and run
`docker compose up -d corelearn-api`.

**Settings.** In `deploy/.env`: `MICROSOFT_TENANT_ID`, `MICROSOFT_CLIENT_ID` and
`MICROSOFT_CLIENT_SECRET` from **CoreLearn mail**, and
`MICROSOFT_MAILBOX=no-reply@corelearn.academy` (already filled in).

**Test it** through CoreLearn's own Graph transport, to an address of yours outside the
tenant. Before the server exists, that is one send from the development machine with
`MICROSOFT_MAILBOX` set to the new mailbox; afterwards, invite yourself to an organisation.
Then, in the message's headers (in Gmail, **Show original**), look for `spf=pass`,
`dkim=pass` and `dmarc=pass`, and check that it arrives from **CoreLearn**.

## 3. Make the backup bucket

R2 → **Create bucket**, named for example `corelearn-backups`. Then R2 → **Manage API
tokens** → **Create API token**, with **Object Read & Write** applied to that bucket only.
Copy the access key ID and secret: these are `BACKUP_ACCESS_KEY_ID` and
`BACKUP_SECRET_ACCESS_KEY`. The endpoint, `BACKUP_ENDPOINT`, is
`https://<account id>.r2.cloudflarestorage.com`. The account ID is on the R2 overview page.

## 4. Prepare the server

**Point the domain at it**, in hPanel. Change the parking page's `A` record for `@` from
`2.57.91.91` to the server, add one for `*`, and leave `www` pointing at `@`:

| Type  | Name  | Content             |
| ----- | ----- | ------------------- |
| A     | `@`   | `2.25.108.43`       |
| A     | `*`   | `2.25.108.43`       |
| CNAME | `www` | `corelearn.academy` |

IPv4 only, like the other sites on this server. Nothing proxies these names: the
certificate checks have to reach the server's Caddy itself, and lesson videos are up to
1GB (DECISIONS 219, 223).

The mail records from step 2 stay as they are: `*` never answers for a name that has
records of its own.

**The checkout.** Signed in as root, like the other sites on this server. Docker is already
installed, and the firewall is left as it is: the other sites depend on it.

```sh
ssh-keygen -t ed25519 -f ~/.ssh/corelearn_deploy -N "" -C "corelearn server"
cat ~/.ssh/corelearn_deploy.pub
```

Add that public key on GitHub under the CoreLearn repository's **Settings → Deploy keys →
Add deploy key**, with **Allow write access** left unticked. Corepath-BPO has to allow
deploy keys first: an organisation owner turns on **Settings → Member privileges → Deploy
keys**. Then:

```sh
git clone -c core.sshCommand="ssh -i /root/.ssh/corelearn_deploy -o IdentitiesOnly=yes" \
  git@github.com:Corepath-BPO/CoreLearn.git /opt/corelearn
```

The key is set on this checkout alone, not in `~/.ssh/config`, so nothing else on the
server picks it up: the other sites pull from GitHub with keys of their own.

**The images.** The server pulls CoreLearn's images from GitHub's registry, where they are
private like the repository. It is already signed in there for Texas Renters' images.
Check that the same account can see CoreLearn's:

```sh
docker pull ghcr.io/corepath-bpo/corelearn-web:main
```

If that says `denied`, sign in with an account in the Corepath-BPO organisation, using a
GitHub personal access token (classic) with only **read:packages**:

```sh
docker login ghcr.io -u <github user>
```

The images exist once the first commit with this setup is on `main` and its **Images**
workflow has finished.

## 5. Fill in the settings

```sh
cd /opt/corelearn/deploy
cp .env.example .env
chmod 600 .env
nano .env
```

Every empty value needs filling. [`deploy/.env.example`](../deploy/.env.example)
describes each one; `DOMAIN` and the three `PROXY_*` values are already right for this
server. Generate the three secrets with:

```sh
openssl rand -hex 32      # POSTGRES_PASSWORD
openssl rand -hex 32      # APP_DB_PASSWORD
openssl rand -base64 48   # SESSION_SECRET
```

Keep a copy of `.env` somewhere safe off the server, such as a password manager. It holds
every secret the installation has, and a backup cannot be restored without the
database passwords.

## 6. Start it

**Once: teach the server's Caddy about CoreLearn.** Its Caddyfile is
`/opt/texasrenters/docker/proxy/Caddyfile`. Copy it first, then add an `on_demand_tls`
block to the global options at the top, and one `import` after the existing one:

```sh
cp /opt/texasrenters/docker/proxy/Caddyfile \
   /opt/texasrenters/docker/proxy/Caddyfile.bak-before-corelearn
nano /opt/texasrenters/docker/proxy/Caddyfile
```

```caddy
{
	email {$ACME_EMAIL}

	# CoreLearn: a certificate for each organisation's address on its first
	# visit, once CoreLearn's API says the name is one of its own.
	on_demand_tls {
		ask http://corelearn-api:4000/tls/ask
	}
}

import sites.caddy
import corelearn*.caddy
```

The glob means a missing `corelearn.caddy` is skipped rather than fatal, so this Caddy, and
every site on it, still starts if CoreLearn is ever removed. `on_demand_tls` does nothing
for a site that does not ask for it; only CoreLearn's wildcard does. Do not reload yet:
`deploy.sh` writes `corelearn.caddy` and reloads.

**Then deploy:**

```sh
/opt/corelearn/deploy/deploy.sh
```

The first run pulls every image, creates the database and runs every migration, starts
everything, then installs CoreLearn's routes and reloads the Caddy. The other sites keep
serving throughout: a reload swaps the configuration in place, and Caddy keeps the old
one if the new one is refused.

The first visit to each address gets its certificate, which takes a second or two. Watch:

```sh
docker logs -f --since 5m texasrenters-prod-caddy-1 2>&1 | grep -i corelearn
```

Then:

- <https://corelearn.academy> shows the marketing site.
- <https://app.corelearn.academy/signup> creates the first organisation. The
  confirmation email comes through Microsoft 365, and its link opens the new
  organisation at `https://<slug>.corelearn.academy`, signed in as its administrator.

To create an organisation without sign-up (and invite its administrator), run the
command as the owner role:

```sh
cd /opt/corelearn/deploy
owner_password=$(grep '^POSTGRES_PASSWORD=' .env | cut -d= -f2-)
docker compose run --rm \
  -e DATABASE_URL="postgresql://corelearn:${owner_password}@postgres:5432/corelearn?schema=public" \
  corelearn-api node dist/cli/create-organisation.js --slug corepath --name "Corepath BPO" --admin you@example.com
```

The API itself never gets the owner's connection string; this one command does, for as
long as it runs.

## Updating

Merge to `main`, wait for that commit's **Images** workflow to finish (it publishes the
images), then:

```sh
/opt/corelearn/deploy/deploy.sh
```

This fast-forwards the checkout to `main` and pulls the images built for exactly that
commit. If they are not published yet, it stops there. It then runs the migrations on
their own, and only after that swaps the containers. If a migration fails, the deploy
stops with the old API still running. Last, it updates CoreLearn's routes in the shared
Caddy, if they changed, and puts the previous ones back if Caddy refuses the new ones. It
refuses to run if the server's checkout has changes of its own.

Useful while it runs, and after:

```sh
cd /opt/corelearn/deploy
docker compose ps                       # what is running, and healthy
docker compose logs -f corelearn-api    # one service's log
docker compose logs --since 1h          # everything, recently
```

## Backups

Every night at `BACKUP_AT` (UTC), the `backup` service writes a `pg_dump` to
`deploy/backups/` and copies it to `BACKUP_BUCKET`. It keeps `BACKUP_KEEP_DAYS` days on
the server; the bucket keeps everything until you set a lifecycle rule on it in R2.

```sh
cd /opt/corelearn/deploy
docker compose exec backup backup now   # one now: do this once, to see it work
docker compose logs backup              # what each night did
ls -lh backups/
```

Uploaded files are not in the dump. They live in the R2 uploads bucket.

## Restoring

Rehearse this once, before there is anything to lose.

**Into the running installation**, for example to undo a mistake:

```sh
cd /opt/corelearn/deploy
docker compose stop corelearn-api corelearn-webapp corelearn-web backup
docker compose exec -T postgres \
  pg_restore -U corelearn -d corelearn --clean --if-exists --single-transaction \
  < backups/corelearn-YYYYMMDDTHHMMSSZ.dump
docker compose up -d
```

**Onto another server:** do steps 4 to 6 there with the **same** `.env`, pointing the
three records at its address. If that server runs no Caddy of its own, one will have to be
added there first. Copy the dump into `deploy/backups/`, then:

```sh
cd /opt/corelearn/deploy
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
cd /opt/corelearn/deploy
docker compose exec postgres psql -U corelearn -d corelearn \
  -c "ALTER ROLE corelearn_app WITH PASSWORD 'the-new-hex-password'"
nano .env                              # APP_DB_PASSWORD
docker compose up -d                   # the API reconnects with it
```

For the owner, it is the same with `ALTER ROLE corelearn` and `POSTGRES_PASSWORD`.
`SESSION_SECRET` can be changed in `.env` alone; it signs everybody out.
