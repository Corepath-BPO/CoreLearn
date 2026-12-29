# Deploying CoreLearn

CoreLearn runs with Docker Compose on a server it shares with Texas Renters and Crystal
Creek Air, behind the edge proxy every site there shares, at corelearn.academy (DECISIONS
218–225):

| Address                    | What it is                                  |
| -------------------------- | ------------------------------------------- |
| `corelearn.academy`        | The marketing site (`www.` redirects there) |
| `app.corelearn.academy`    | The front door: sign in, sign up            |
| `<slug>.corelearn.academy` | Each organisation                           |

Everything CoreLearn runs is in [`deploy/`](../deploy). This page goes from nothing to
a running installation, then covers updates, backups and restores.

## What you need

- **The server**: the Hostinger KVM 2 at `2.25.108.43` (Ubuntu 24.04, 2 vCPUs, 8GB),
  which already runs Docker and, in `/opt/edge`, the one Caddy that holds ports 80 and 443
  for every site on it. CoreLearn adds containers and one file of routes to that proxy,
  and touches nothing of the other sites'. Its images are built on GitHub, so nothing is
  ever built on the server.
- **The domain's DNS at Hostinger**, where corelearn.academy is registered, in hPanel
  under **Domains → corelearn.academy → DNS / Nameservers**.
- **Two R2 buckets of production's own**, made in step 3 in the Texas Renters Cloudflare
  account: `corelearn-uploads` for uploaded files and `corelearn-backups` for database
  backups. Development keeps its own `corelearn` bucket.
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

**Keep the mailbox to itself, and its Sent Items short.** CoreLearn hands Graph each email
as MIME, so it can carry a plain-text version beside the HTML, and Graph then keeps a copy
in Sent Items (DECISIONS 270). Those copies hold live invitation and password-reset links,
so nobody is given access to the mailbox, and a retention tag deletes them after a day:

```powershell
# Only NT AUTHORITY\SELF should be listed: no person has Full Access.
Get-MailboxPermission no-reply@corelearn.academy | Where-Object { -not $_.IsInherited }

New-RetentionPolicyTag -Name "CoreLearn sent items" -Type SentItems `
  -AgeLimitForRetention 1 -RetentionAction PermanentlyDelete
New-RetentionPolicy -Name "CoreLearn no-reply" -RetentionPolicyTagLinks "CoreLearn sent items"
Set-Mailbox no-reply@corelearn.academy -RetentionPolicy "CoreLearn no-reply"

# Exchange applies retention about once a week; this runs it now.
Start-ManagedFolderAssistant -Identity no-reply@corelearn.academy
```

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
`dkim=pass` and `dmarc=pass`, and check that it arrives from **CoreLearn**. Its
`Content-Type` should be `multipart/alternative`, with a `text/plain` part that reads like
the email rather than like a web page with the tags taken out.

## 3. Make the buckets

Both go in the Texas Renters Cloudflare account, beside the `corelearn` bucket that
development uses (DECISIONS 224). In the dashboard, **R2 Object Storage → Create bucket**,
twice:

| Bucket              | Holds                        | Its setting      |
| ------------------- | ---------------------------- | ---------------- |
| `corelearn-uploads` | Uploaded files               | `STORAGE_BUCKET` |
| `corelearn-backups` | The nightly database backups | `BACKUP_BUCKET`  |

For each, open **Provide a location hint** and choose **Eastern North America (ENAM)**,
where the server is. Without the hint, R2 puts the bucket near the browser that creates
it. Keep the **Standard** storage class, and keep the bucket private: the API streams
every file itself, so neither bucket needs a public URL, a custom domain or CORS.

Then, in `corelearn-backups` → **Settings**:

- **Object Lifecycle Rules → Add**: prefix `postgres/`, delete uploaded objects after
  **90 days**.
- **Bucket Lock Rules → Add**: prefix `postgres/`, retention period **Days**, **30**.
  Not **Indefinite**, the form's default: that would keep every backup forever, whatever
  the lifecycle rule says.

**A token for each bucket.** R2 → **Manage API Tokens** → **Create Account API token**:
an account token keeps working if the person who made it leaves the account. Make two,
each with **Object Read & Write**, **Apply to specific buckets only** with its one
bucket, and TTL **Forever**:

| Token name                              | Bucket              | Access Key ID           | Secret Access Key           |
| --------------------------------------- | ------------------- | ----------------------- | --------------------------- |
| `corelearn-uploads (production server)` | `corelearn-uploads` | `STORAGE_ACCESS_KEY_ID` | `STORAGE_SECRET_ACCESS_KEY` |
| `corelearn-backups (production server)` | `corelearn-backups` | `BACKUP_ACCESS_KEY_ID`  | `BACKUP_SECRET_ACCESS_KEY`  |

Cloudflare shows each secret once, so save both values (32 and 64 characters) where the
copy of `.env` will live (step 5) before leaving the page. The **Token value** above
them is not needed: the S3 API uses the other two. `STORAGE_ENDPOINT` and
`BACKUP_ENDPOINT` are the same address, `https://<account id>.r2.cloudflarestorage.com`,
shown as **S3 API** on the R2 overview page.

## 4. Prepare the server

**Point the domain at it**, in hPanel. Change the parking page's `A` record for `@` from
`2.57.91.91` to the server, add one for `*`, and leave `www` pointing at `@`:

| Type  | Name  | Content             |
| ----- | ----- | ------------------- |
| A     | `@`   | `2.25.108.43`       |
| A     | `*`   | `2.25.108.43`       |
| CNAME | `www` | `corelearn.academy` |

IPv4 only, like the other sites on this server. Nothing proxies these names: the
certificate checks have to reach the server's edge proxy itself, and lesson videos are up
to 1GB (DECISIONS 219, 223).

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

**The edge proxy.** Every site on this server shares one Caddy, in `/opt/edge`, which
alone publishes ports 80 and 443 (DECISIONS 225). Each site keeps its routes in a file of
its own in `/opt/edge/caddy/sites/`; CoreLearn's is `corelearn.caddy`, which `deploy.sh`
writes. The edge's Caddyfile holds only what the sites share, including the question
Caddy asks CoreLearn's API before issuing an organisation's address a certificate:

```caddy
{
	email {$ACME_EMAIL}

	# CoreLearn: a certificate for each organisation's address on its first
	# visit, once CoreLearn's API says the name is one of its own.
	on_demand_tls {
		ask http://corelearn-api:4000/tls/ask
	}
}

import sites/*.caddy
```

It is already running on this server, and `/opt/edge/README.md` describes it. On a server
that has none, make one before deploying: `/opt/edge/compose.yaml` runs
`caddy:2.11.4-alpine` with ports 80, 443 and 443/udp, `./caddy` mounted at `/etc/caddy`,
volumes for `/data` and `/config`, and a network named `edge`. The three `PROXY_*` values
in `deploy/.env` name its network, its `sites/` directory and its container.

**Publish the first release** (see [Releasing](#releasing)), wait for its **Images**
workflow to finish, then deploy it and turn on the updates:

```sh
/opt/corelearn/deploy/deploy.sh
install -m 0644 /opt/corelearn/deploy/systemd/corelearn-update.* /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now corelearn-update.timer
```

The first run pulls every image, creates the database and runs every migration, starts
everything, then installs CoreLearn's routes and reloads the edge. The other sites keep
serving throughout: a reload swaps the configuration in place, and Caddy keeps the old
one if the new one is refused. From then on the timer deploys each new release by
itself.

The first visit to each address gets its certificate, which takes a second or two. Watch:

```sh
docker logs -f --since 5m edge-caddy-1 2>&1 | grep -i corelearn
```

Then:

- <https://corelearn.academy> shows the marketing site.
- <https://app.corelearn.academy/signup> asks for the first organisation. The
  confirmation email comes through Microsoft 365; following its link puts the request
  in the console's queue, and approving it there creates the organisation at
  `https://<slug>.corelearn.academy` (DECISIONS 230).
- <https://console.corelearn.academy> is the staff console (DECISIONS 228). It needs a
  first member of staff, below.

To create the first super admin, who then invites everybody else from the console's
Staff page:

```sh
cd /opt/corelearn/deploy
docker compose exec corelearn-api node dist/cli/create-staff.js \
  --email you@example.com --first Ada --last Lovelace
```

It emails that address a link to choose a password; nobody else ever sees it. Add
`--resend` to send the link again, or `--role MANAGER` or `--role VIEWER` for somebody
who should not be a super admin. It needs no owner connection: the API's own role can
do this and nothing wider.

After choosing a password they set up two-factor sign-in with an authenticator app,
which every member of staff must have (DECISIONS 260). Somebody who has lost their
phone and their recovery codes has it reset by a super admin, from their page in the
console. If nobody is left who can — the only super admin is the one locked out —
reset it from the server; their password still stands between that and their account:

```sh
cd /opt/corelearn/deploy
docker compose exec corelearn-api node dist/cli/create-staff.js \
  --email you@example.com --reset-two-factor
```

**Do not change `SESSION_SECRET` once staff have set two-factor up.** Each
authenticator's secret is stored encrypted under a key derived from it, so a new value
makes them all unreadable: nobody on the staff could get past the code step until
their two-factor was reset with the command above, one account at a time. Changing it
also signs everybody out of every organisation, as it always has.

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

## Releasing

The server runs releases, not `main` (DECISIONS 226). To ship what is on `main`, publish
a GitHub release whose tag is the next version, `vMAJOR.MINOR.PATCH`:

```sh
gh release create v1.4.0 --target main --generate-notes
```

or **Releases → Draft a new release** on GitHub, with a new tag on `main`. The release's
**Images** workflow first checks, in its **Release passed CI on main** job, that the
release's commit is on `main` and that the **CI** workflow (lint, types, unit and
integration tests, both end-to-end runs) passed for that commit there. If CI is still
running, it waits for it, up to 50 minutes. Only then does it build and check the
images, as for every commit, and publish them tagged `1.4.0`. A pre-release, or a tag
that is not a plain `vX.Y.Z`, is built but never deployed.

**If the gate fails, nothing is deployed:** no image gets the version, so the server never
picks the release up. The job's log says why: CI failed or was cancelled, it never ran,
it did not finish in time, or the commit is not on `main`. Fix `main` (or re-run its CI
if the failure was a flake) and publish a **new** version. Re-running the release's
Images workflow once CI has passed also works, for the same version.

**The gate only guards releases whose commit has it.** GitHub runs a release's workflow
from the tagged commit, so a release on a commit from before the gate was added (or on
a branch that changes it) is not checked. Release only from current `main`. The server
checks the one thing such a release could get past: before it checks a release out,
`deploy.sh` refuses any whose commit is not on `main`, and the copy of the script that
does this is the one already on the server, so a release cannot change it.

**Never push a bare `v` tag** (`git tag v1.4.0 && git push --tags`): tag only by
publishing a release. A tag with no release behind it has no images, so the server skips
it, but it still takes the version number, and the next release has to be newer than it
to deploy. Delete a stray one with `git push origin :refs/tags/v1.4.0`.

## Updating

Nothing to do: within five minutes of a release's images being published, the server
deploys it. `corelearn-update.timer` runs `deploy/deploy.sh`, which:

1. Finds the newest `vX.Y.Z` tag whose `X.Y.Z` images are published, through the
   checkout's read-only deploy key and `docker manifest inspect`. A newer tag with no
   images (one pushed on its own, a pre-release, a release whose **Images** workflow
   failed or is still running) is skipped with a line in the log, so it never holds a
   hotfix back; a release still building is picked up at a later run. If the one found
   is the release already running, or one that already failed here, it stops.
2. Refuses the release if its commit is not on `main`, by hand too, and says so in the
   log; what runs keeps running.
3. Checks out the release's code and pulls its images, with nothing running touched. If
   the images are not published yet (only a release named by hand gets this far
   without them), it tries again at the next run.
4. Runs the migrations on their own. If one fails, it stops, with the old release still
   serving.
5. Swaps the containers, then waits up to two minutes for the release to answer through
   the edge's network: the API's `/health/ready` (it reaches its database), the site and
   the app.
6. Installs its routes in the edge, if they changed.

If 5 or 6 fails, it puts the previous release back: its code, its images and its routes.
**Not the database:** migrations only go forward, so the log says loudly when a rollback
crossed one, and the old release then runs against the newer schema. Keep migrations
backward compatible: add columns and tables, and drop or rename only in a later release,
once nothing uses the old shape. The **Migrations** workflow holds every pull request to
this: a new migration that drops or renames a table or column, or makes one required
that the previous release does not fill in, fails it, unless the pull request is
labelled `migration-not-rollback-safe` and says why. A release that was rolled back is not tried again until
a newer one is published, or it is deployed by hand.

By hand:

```sh
/opt/corelearn/deploy/deploy.sh --check     # what runs, and what is published
/opt/corelearn/deploy/deploy.sh             # the newest release, now
/opt/corelearn/deploy/deploy.sh v1.3.2      # that release: a rollback, or a retry
journalctl -u corelearn-update --since today   # what the timer did
```

It refuses to deploy if the server's checkout has changes of its own. Changes to the two
files in `deploy/systemd/` take effect only once they are installed again (step 6).

To rehearse a rollback, make the new release's readiness check fail; the one put back is
checked as usual:

```sh
CORELEARN_READY_URL=http://corelearn-api:1/ /opt/corelearn/deploy/deploy.sh v1.4.0
```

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
the server. The bucket keeps each backup 90 days, and nothing can delete or overwrite one
there in its first 30, not even the server's own key (step 3). Anything else written
under `postgres/`, a test file included, stays those 30 days too, so test elsewhere in
the bucket.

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
three records at its address. If that server has no edge proxy yet, make one first (step
6). Copy the dump into `deploy/backups/`, then:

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
