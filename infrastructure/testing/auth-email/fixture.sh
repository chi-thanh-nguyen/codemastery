#!/usr/bin/env bash
# Test-only helpers. Caller creates the isolated network and owns cleanup.
AUTH_EMAIL_TEST_JAVA='attempt=0; while [ ! -s /tmp/smtp.pem ]; do attempt=$((attempt+1)); [ "$attempt" -lt 300 ] || exit 1; sleep 0.1; done; rm -f /tmp/smtp.p12; keytool -importcert -noprompt -alias smtp -file /tmp/smtp.pem -keystore /tmp/smtp.p12 -storepass changeit >/dev/null 2>&1; exec java -Djavax.net.ssl.trustStore=/tmp/smtp.p12 -Djavax.net.ssl.trustStorePassword=changeit -jar /app/codemastery-backend.jar'
export AUTH_EMAIL_TEST_JAVA
auth_email_fixture_start() { # prefix network private-work
  local prefix="$1" network="$2" work="$3"
  docker build --quiet --iidfile "$work/smtp.iid" infrastructure/testing/auth-email >/dev/null
  (umask 077; printf 'SMTP_USERNAME=synthetic\nSMTP_PASSWORD=%s\n' "$(openssl rand -hex 24)" > "$work/smtp.env")
  AUTH_EMAIL_FIXTURE_SINK="$(docker run -d --name "$prefix-smtp" --network "$network" --network-alias smtp \
      --env-file "$work/smtp.env" "$(cat "$work/smtp.iid")")"
  export AUTH_EMAIL_FIXTURE_SINK
  for _ in $(seq 1 30); do
    if docker exec "$AUTH_EMAIL_FIXTURE_SINK" python3 -c 'import urllib.request; urllib.request.urlopen("http://127.0.0.1:8025/certificate",timeout=2).read()' >/dev/null 2>&1; then return; fi
    sleep 1
  done
  echo 'Isolated SMTP sink did not become ready.' >&2; return 1
}
auth_email_fixture_config() { # backend-env smtp-env
  cat "$2" >> "$1"
  printf 'REGISTRATION_EMAIL_ENABLED=true\nREGISTRATION_OTP_SECRET=%s\nSMTP_HOST=smtp\nPASSWORD_RESET_EMAIL_FROM=auth@example.test\nPASSWORD_RESET_FRONTEND_ORIGIN=https://codemastery.example.test\nAUTH_EMAIL_DAILY_LIMIT=100000\nAUTH_EMAIL_MONTHLY_LIMIT=10000000\nAUTH_EMAIL_RECOVERY_DAILY_RESERVE=1000\nAUTH_EMAIL_RECOVERY_MONTHLY_RESERVE=10000\n' "$(openssl rand -hex 32)" >> "$1"
}
auth_email_fixture_proof() { # owned-backend-name closed-registration-json
  printf '%s' "$2" | docker exec -i "$AUTH_EMAIL_FIXTURE_SINK" python3 /proof.py "$1"
}
auth_email_fixture_reset() { # synthetic-email
  printf '{"email":"%s"}' "$1" | docker exec -i "$AUTH_EMAIL_FIXTURE_SINK" python3 /proof.py --reset
}
auth_email_fixture_capacity() { # owned-backend-container
  docker exec "$AUTH_EMAIL_FIXTURE_SINK" python3 /capacity.py "$1"
}

auth_email_fixture_trust() { # owned-backend-container
  docker exec "$AUTH_EMAIL_FIXTURE_SINK" python3 -c 'import urllib.request,sys; sys.stdout.buffer.write(urllib.request.urlopen("http://127.0.0.1:8025/certificate",timeout=5).read())' \
    | docker exec -i "$1" sh -c 'cat > /tmp/smtp.pem'
}
