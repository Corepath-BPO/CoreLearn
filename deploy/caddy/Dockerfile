# Caddy, with the Cloudflare DNS module compiled in.
#
# Every organisation is a subdomain, so the site needs a wildcard certificate,
# and Let's Encrypt issues those only through the DNS challenge: Caddy proves
# it controls corelearn.academy by writing a TXT record through Cloudflare's
# API. The official image has no DNS providers, so it is rebuilt here with the
# one we use. See docs/DECISIONS.md 219.
#
# Both versions pinned. The module's tag is the latest on
# github.com/caddy-dns/cloudflare; bump them together and rebuild.

FROM caddy:2.11.9-builder AS builder
# Up to three tries. The build fetches its Go modules and checks them against
# sum.golang.org, and one dropped connection there fails the whole deploy
# (it did, once, in CI).
RUN for attempt in 1 2 3; do \
      xcaddy build --with github.com/caddy-dns/cloudflare@v0.2.4 && exit 0; \
      echo "xcaddy build failed (attempt $attempt); trying again" >&2; \
      sleep 15; \
    done; \
    exit 1

FROM caddy:2.11.9
COPY --from=builder /usr/bin/caddy /usr/bin/caddy
