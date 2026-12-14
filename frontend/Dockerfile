FROM node:22.23.3-bookworm-slim@sha256:3ed98443660ff48413b5af19ecefce3b9d50845a901a43420d47cc63a9fddbe9 AS dependencies

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY tsconfig.json vite.config.ts index.html ./
COPY src/ src/
COPY public/ public/

# ---------------------------------------------------------------------------
# Release target for the one-VM HTTPS deployment (docs/deployment.md, DP01).
# Build it off the VM: docker build --target release \
#   --build-arg PUBLIC_ORIGIN=https://<approved-hostname> ./frontend
# The default target at the end of this file remains the local HTTP image.
# ---------------------------------------------------------------------------

# Single-origin API base (CT16/CT17 P1, B2).
FROM dependencies AS release-build
ARG PUBLIC_ORIGIN
RUN PUBLIC_ORIGIN="$PUBLIC_ORIGIN" VITE_API_BASE_URL=/api npm run build \
    && mv dist/seo-locations.conf /app/seo-locations.conf

# Renders the ingress for exactly one origin. PUBLIC_ORIGIN is public build
# input (https://hostname, as passed to deploy.sh --origin); it has no default.
FROM node:22.23.3-bookworm-slim@sha256:3ed98443660ff48413b5af19ecefce3b9d50845a901a43420d47cc63a9fddbe9 AS release-config
ARG PUBLIC_ORIGIN
ARG MAX_UPLOAD_SIZE
COPY <<'NGINX' /render/default.conf
# HTTPS ingress for the single approved origin (CT17 P1/P7, B2/B3).

# Only the socket peer identifies the client: forwarding headers remain discarded.
# Separate budgets allow a 50-person campus NAT burst without unbounded admission.
limit_req_zone $binary_remote_addr zone=auth_email_ip:1m rate=30r/m;
limit_req_zone $server_name zone=auth_email_global:1m rate=5r/s;
limit_req_zone $binary_remote_addr zone=auth_proof_ip:1m rate=30r/m;

# Missing or unexpected TLS server name: refuse the handshake, show no
# certificate. Requests whose Host is not the approved name also land here.
server {
    listen 8080 ssl default_server;
    ssl_reject_handshake on;
    return 421;
}

server {
    listen 8080 ssl;
    server_name @PUBLIC_HOST@;

    # Read-only certificate directory bind (CT17 B3); never part of the image.
    ssl_certificate     /etc/nginx/tls/fullchain.pem;
    ssl_certificate_key /etc/nginx/tls/privkey.pem;
    ssl_protocols       TLSv1.2 TLSv1.3;

    root  /usr/share/nginx/html;
    index index.html;

    # Resolve the private backend through Docker's embedded DNS when proxying,
    # so ingress start does not depend on backend start order and an
    # unavailable backend is an HTTP 502, not a stale address.
    resolver 127.0.0.11 valid=10s ipv6=off;
    set $backend http://backend:8080;

    # CT17 P7: no caller-supplied Forwarded/X-Forwarded-* or other identity or
    # routing claim reaches the backend, which also ignores forwarding headers
    # (forward-headers-strategy NONE); none are added. Nginx cannot drop a
    # header family by prefix, so client headers are not passed at all except
    # this allowlist: the bearer credential, representation, and the CORS
    # inputs the backend checks. Nginx itself sets Host (the private upstream)
    # and the body framing.
    proxy_http_version 1.1;
    proxy_pass_request_headers off;
    proxy_set_header Connection                     "";
    proxy_set_header Authorization                  $http_authorization;
    proxy_set_header Accept                         $http_accept;
    proxy_set_header Content-Type                   $content_type;
    proxy_set_header If-Match                       $http_if_match;
    proxy_set_header If-None-Match                  $http_if_none_match;
    proxy_set_header Origin                         $http_origin;
    proxy_set_header Access-Control-Request-Method  $http_access_control_request_method;
    proxy_set_header Access-Control-Request-Headers $http_access_control_request_headers;

    # Same total multipart request ceiling as Spring; the body includes framing.
    client_max_body_size @MAX_UPLOAD_SIZE@;

    # REST: exact /api and the /api/ subtree, before any SPA fallback. With no
    # URI part, proxy_pass forwards the original path and query unchanged, and
    # backend statuses, content types and headers are passed through.
    #
    # Tomcat drops ";" path parameters, so "..;" acts as ".." behind this proxy.
    # Locations match the normalized $uri, which can lose such a segment
    # ("/api/x/..;/../actuator" becomes "/api/x/actuator"), while the raw target
    # is what gets forwarded. So the raw path, $request_uri up to the first "?",
    # must hold no ";" or "%3B" in any case. REST paths never contain one; the
    # query string is not checked.
    location = /api {
        add_header X-Robots-Tag noindex always;
        if ($request_uri ~* "^[^?]*(;|%3b)") {
            return 400;
        }
        proxy_pass $backend;
    }
    location ^~ /api/ {
        add_header X-Robots-Tag noindex always;
        if ($request_uri ~* "^[^?]*(;|%3b)") {
            return 400;
        }
        proxy_pass $backend;
    }

    location = /api/auth/registration-email-requests {
        add_header X-Robots-Tag noindex always;
        add_header Cache-Control no-store always;
        if ($request_uri ~* "^[^?]*(;|%3b)") { return 400; }
        client_max_body_size 8k;
        limit_req zone=auth_email_ip burst=100 nodelay;
        limit_req zone=auth_email_global burst=100 nodelay;
        limit_req_status 429;
        proxy_pass $backend;
    }
    location = /api/auth/registration-email-resends {
        add_header X-Robots-Tag noindex always;
        add_header Cache-Control no-store always;
        if ($request_uri ~* "^[^?]*(;|%3b)") { return 400; }
        client_max_body_size 8k;
        limit_req zone=auth_email_ip burst=100 nodelay;
        limit_req zone=auth_email_global burst=100 nodelay;
        limit_req_status 429;
        proxy_pass $backend;
    }
    location = /api/auth/register {
        add_header X-Robots-Tag noindex always;
        add_header Cache-Control no-store always;
        if ($request_uri ~* "^[^?]*(;|%3b)") { return 400; }
        client_max_body_size 8k;
        limit_req zone=auth_proof_ip burst=60 nodelay;
        limit_req zone=auth_email_global burst=100 nodelay;
        limit_req_status 429;
        proxy_pass $backend;
    }
    location = /api/auth/password-reset-requests {
        add_header X-Robots-Tag noindex always;
        add_header Cache-Control no-store always;
        if ($request_uri ~* "^[^?]*(;|%3b)") { return 400; }
        client_max_body_size 8k;
        limit_req zone=auth_email_ip burst=100 nodelay;
        limit_req zone=auth_email_global burst=100 nodelay;
        limit_req_status 429;
        proxy_pass $backend;
    }
    location = /api/auth/password-resets {
        add_header X-Robots-Tag noindex always;
        add_header Cache-Control no-store always;
        if ($request_uri ~* "^[^?]*(;|%3b)") { return 400; }
        client_max_body_size 8k;
        limit_req zone=auth_proof_ip burst=60 nodelay;
        limit_req zone=auth_email_global burst=100 nodelay;
        limit_req_status 429;
        proxy_pass $backend;
    }

    # ADR014 refresh-cookie operations: the only locations that forward the
    # caller's Cookie (the HttpOnly refresh cookie) and the Fetch Metadata the
    # backend's CSRF guard checks. A location with its own proxy_set_header
    # inherits none from the server level, so the full allowlist is repeated.
    # Exact matches only; every other /api path keeps dropping Cookie.
    # Set-Cookie responses pass through unchanged.
    location = /api/auth/login {
        add_header X-Robots-Tag noindex always;
        if ($request_uri ~* "^[^?]*(;|%3b)") {
            return 400;
        }
        proxy_set_header Connection                     "";
        proxy_set_header Authorization                  $http_authorization;
        proxy_set_header Accept                         $http_accept;
        proxy_set_header Content-Type                   $content_type;
        proxy_set_header Origin                         $http_origin;
        proxy_set_header Access-Control-Request-Method  $http_access_control_request_method;
        proxy_set_header Access-Control-Request-Headers $http_access_control_request_headers;
        proxy_set_header Cookie                         $http_cookie;
        proxy_set_header Sec-Fetch-Site                 $http_sec_fetch_site;
        proxy_set_header Sec-Fetch-Mode                 $http_sec_fetch_mode;
        proxy_pass $backend;
    }
    location = /api/auth/refresh {
        add_header X-Robots-Tag noindex always;
        if ($request_uri ~* "^[^?]*(;|%3b)") {
            return 400;
        }
        proxy_set_header Connection                     "";
        proxy_set_header Authorization                  $http_authorization;
        proxy_set_header Accept                         $http_accept;
        proxy_set_header Content-Type                   $content_type;
        proxy_set_header Origin                         $http_origin;
        proxy_set_header Access-Control-Request-Method  $http_access_control_request_method;
        proxy_set_header Access-Control-Request-Headers $http_access_control_request_headers;
        proxy_set_header Cookie                         $http_cookie;
        proxy_set_header Sec-Fetch-Site                 $http_sec_fetch_site;
        proxy_set_header Sec-Fetch-Mode                 $http_sec_fetch_mode;
        proxy_pass $backend;
    }
    location = /api/auth/logout {
        add_header X-Robots-Tag noindex always;
        if ($request_uri ~* "^[^?]*(;|%3b)") {
            return 400;
        }
        proxy_set_header Connection                     "";
        proxy_set_header Authorization                  $http_authorization;
        proxy_set_header Accept                         $http_accept;
        proxy_set_header Content-Type                   $content_type;
        proxy_set_header Origin                         $http_origin;
        proxy_set_header Access-Control-Request-Method  $http_access_control_request_method;
        proxy_set_header Access-Control-Request-Headers $http_access_control_request_headers;
        proxy_set_header Cookie                         $http_cookie;
        proxy_set_header Sec-Fetch-Site                 $http_sec_fetch_site;
        proxy_set_header Sec-Fetch-Mode                 $http_sec_fetch_mode;
        proxy_pass $backend;
    }

    # A missing build asset or other file is a real 404, never index.html.
    location /assets/ {
        try_files $uri =404;
    }
    location ~ \.[A-Za-z0-9]+$ {
        try_files $uri =404;
    }

    # Build-generated public shells; all other SPA documents start with noindex.
    include /etc/nginx/seo-locations.conf;

    # Client-side routes (deep links) load the SPA.
    location / {
        try_files $uri $uri/ /index.html;
    }
}
NGINX
COPY <<'SH' /render/healthcheck
#!/bin/sh
# Private probe of the TLS listener. It verifies the served chain against the
# image CA store, its validity and the approved hostname; verification is never
# disabled and no health route is added.
exec curl --fail --silent --show-error --output /dev/null \
    --proto '=https' --tlsv1.2 \
    --resolve '@PUBLIC_HOST@:8080:127.0.0.1' 'https://@PUBLIC_HOST@:8080/'
SH
# Same origin rules as deploy.sh validate_origin: a bare https://hostname.
RUN set -eu; \
    origin="${PUBLIC_ORIGIN:-}"; \
    printf '%s\n' "${origin}" | grep -Eqx 'https://[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+' \
      || { echo 'PUBLIC_ORIGIN must be a bare https://hostname origin (no port, path or wildcard).' >&2; exit 1; }; \
    host="${origin#https://}"; \
    if printf '%s\n' "${host}" | grep -Eqx '[0-9.]+'; then echo 'PUBLIC_ORIGIN must be a hostname, not an IP address.' >&2; exit 1; fi; \
    case "${host}" in (*localhost*) echo 'PUBLIC_ORIGIN must not be localhost.' >&2; exit 1 ;; esac; \
    printf '%s\n' "${MAX_UPLOAD_SIZE:-}" | grep -Eqx '[1-9][0-9]{0,9}' \
      && [ "${MAX_UPLOAD_SIZE}" -le 2147483647 ] \
      || { echo 'MAX_UPLOAD_SIZE must be explicit bytes in 1..2147483647.' >&2; exit 1; }; \
    sed -i "s/@PUBLIC_HOST@/${host}/g; s/@MAX_UPLOAD_SIZE@/${MAX_UPLOAD_SIZE}/g" /render/default.conf /render/healthcheck; \
    ! grep -q '@PUBLIC_HOST@' /render/default.conf /render/healthcheck

# The non-slim variant of the same Nginx image supplies curl, which can probe
# the listener by hostname over loopback with full certificate verification.
# Pinned by digest to the Nginx 1.30.6 Alpine index (linux/amd64 is deployed).
# The Alpine runtime packages are raised to exactly the reviewed 3.24 security
# updates (2 November 2026: they clear the base's CRITICAL brotli and HIGH curl
# findings; 3 November: libexpat 2.10.0 for two further HIGH findings;
# 7 November: the v3.24 index replaced alpine-release 3.24.3-r0 and zlib
# 1.3.2-r1 with 3.24.4-r0 and 1.4-r0, which also fixes CVE-2026-4738, so the old
# pins no longer resolved; 23 November: libxml2 2.13.9-r3 and libxslt 1.1.43-r4
# for HIGH findings, libcrypto3/libssl3 3.5.9-r1 for MEDIUM/LOW findings;
# 25 November: libexpat 2.11.0-r0 replaces the unavailable 2.10.0-r0 pin,
# preserving its fixes and adding the upstream 2.11.0 security fixes;
# 26 November: libxml2 2.13.9-r5 replaces the retired r3, retaining its fixes;
# 1 December: libcrypto3/libssl3 3.5.9-r2 replace the retired r1, retaining its
# fixes and adding those for CVE-2026-107493 and CVE-2026-124709; 2 December:
# libcrypto3/libssl3 3.5.10-r0 retain those fixes and add the upstream 3.5.10
# security fixes, from signed v3.24/main aports cfb6d6707229), which
# apk verifies against the signing keys in the pinned base. Unlike an unbounded
# `apk upgrade`, the build fails if the index no longer offers one of these
# versions; re-scan and update the list instead (docs/deployment.md, "DP01
# pre-release security hardening").
# Nginx 1.30.7 fixes the base's four CRITICAL and two HIGH Nginx findings, and
# no nginx-unprivileged 1.30.7 image was published (23 November 2026). The base
# installed Nginx and its four dynamic modules from nginx.org's signed Alpine
# repository, so they are raised there, together and to exact versions: the
# packages upstream's Dockerfiles install. The 1.30.8 security revision retains
# those fixes and addresses CVE-2026-132779. apk verifies them against
# nginx.org's signing key, which the base already trusts and whose SHA-512 is
# checked first (upstream's pin). Only that repository is consulted for them,
# so Alpine's differently built nginx package can never be selected. The base's
# unprivileged nginx.conf and default.conf are kept; apk writes the stock
# privileged ones beside them as *.apk-new, which are removed.
# The base leaves /etc/nginx owned by UID 101 and group-writable, so the
# runtime user could rewrite nginx.conf or replace conf.d entries. Nginx only
# writes /var/cache/nginx and /tmp, which stay as the base sets them. The
# base's non-root UID 101 is then restored.
# BusyBox's pinned security revision also covers its binsh/ssl_client packages.
FROM nginxinc/nginx-unprivileged@sha256:f5116ed4606f3eb015dd4a8e28cb9b351476dc0ad4bc6e9f93b19cec130cdf03 AS release
ARG MAX_UPLOAD_SIZE
LABEL com.codemastery.max-upload-size-bytes="${MAX_UPLOAD_SIZE}"

USER root
RUN set -eu; \
    apk add --no-cache \
        alpine-release=3.24.4-r0 brotli-libs=1.2.1-r0 \
        busybox=1.37.0-r32 busybox-binsh=1.37.0-r32 c-ares=1.34.9-r0 \
        ca-certificates=20261020-r0 ca-certificates-bundle=20261020-r0 \
        curl=8.23.0-r0 libcrypto3=3.5.10-r0 libcurl=8.23.0-r0 libexpat=2.11.0-r0 \
        libssl3=3.5.10-r0 libxml2=2.13.9-r5 libxslt=1.1.43-r4 musl=1.2.6-r3 \
        musl-utils=1.2.6-r3 ssl_client=1.37.0-r32 zlib=1.4-r0; \
    echo 'e09fa32f0a0eab2b879ccbbc4d0e4fb9751486eedda75e35fac65802cc9faa266425edf83e261137a2f4d16281ce2c1a5f4502930fe75154723da014214f0655  /etc/apk/keys/nginx_signing.rsa.pub' \
        | sha512sum -c -; \
    apk add --no-cache --repositories-file /dev/null \
        -X https://nginx.org/packages/alpine/v3.24/main \
        nginx=1.30.8-r1 nginx-module-geoip=1.30.8-r1 nginx-module-image-filter=1.30.8-r1 \
        nginx-module-njs=1.30.8.1.0.2-r1 nginx-module-xslt=1.30.8-r1; \
    rm /etc/nginx/nginx.conf.apk-new /etc/nginx/conf.d/default.conf.apk-new; \
    [ "$(nginx -v 2>&1)" = 'nginx version: nginx/1.30.8' ]; \
    chown -R -h root:root /etc/nginx; \
    chmod -R go-w /etc/nginx
USER 101

COPY --from=release-build /app/dist/ /usr/share/nginx/html/
COPY --from=release-build --chown=root:root --chmod=0444 /app/seo-locations.conf /etc/nginx/seo-locations.conf
COPY --from=release-config --chown=root:root --chmod=0444 \
    /render/default.conf /etc/nginx/conf.d/default.conf
COPY --from=release-config --chown=root:root --chmod=0555 \
    /render/healthcheck /usr/local/bin/codemastery-https-healthcheck
EXPOSE 8080
# Timings reuse the local Compose frontend healthcheck values.
HEALTHCHECK --interval=5s --timeout=5s --retries=12 --start-period=5s \
    CMD ["/usr/local/bin/codemastery-https-healthcheck"]

# ---------------------------------------------------------------------------
# Local development image (default target): plain HTTP on 8080, unchanged.
# ---------------------------------------------------------------------------
FROM dependencies AS build

# Optional public Vite build input; never pass secrets here.
ARG VITE_API_BASE_URL
RUN if [ -n "${VITE_API_BASE_URL:-}" ]; then \
        VITE_API_BASE_URL="$VITE_API_BASE_URL" npm run build; \
    else \
        npm run build; \
    fi \
    && mv dist/seo-locations.conf /app/seo-locations.conf

FROM nginxinc/nginx-unprivileged:1.30.6-alpine-slim@sha256:5d8bb9437d74a600ec5dbf90c035451c724dc33eac8d3a71078f6f8612c345f6 AS runtime

# Apply the same reviewed Alpine fixes, Nginx 1.30.8 from nginx.org and
# configuration ownership as the release target, limited to packages present
# in the slim HTTP runtime (it has no dynamic modules).
USER root
RUN set -eu; \
    apk add --no-cache \
        alpine-release=3.24.4-r0 busybox=1.37.0-r32 busybox-binsh=1.37.0-r32 \
        ca-certificates-bundle=20261020-r0 \
        libcrypto3=3.5.10-r0 libssl3=3.5.10-r0 \
        musl=1.2.6-r3 musl-utils=1.2.6-r3 zlib=1.4-r0; \
    echo 'e09fa32f0a0eab2b879ccbbc4d0e4fb9751486eedda75e35fac65802cc9faa266425edf83e261137a2f4d16281ce2c1a5f4502930fe75154723da014214f0655  /etc/apk/keys/nginx_signing.rsa.pub' \
        | sha512sum -c -; \
    apk add --no-cache --repositories-file /dev/null \
        -X https://nginx.org/packages/alpine/v3.24/main nginx=1.30.8-r1; \
    rm /etc/nginx/nginx.conf.apk-new /etc/nginx/conf.d/default.conf.apk-new; \
    [ "$(nginx -v 2>&1)" = 'nginx version: nginx/1.30.8' ]; \
    chown -R -h root:root /etc/nginx; \
    chmod -R go-w /etc/nginx
USER 101

COPY --from=build /app/dist/ /usr/share/nginx/html/
COPY --from=build --chown=root:root --chmod=0444 /app/seo-locations.conf /etc/nginx/seo-locations.conf
COPY --chown=root:root --chmod=0444 nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 8080
