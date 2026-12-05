#!/usr/bin/env bash
# CodeMastery - infrastructure/vm/cd/nsg-gate.sh   (ADR017, optional network gate)
#
# GitHub-hosted runners have changing public addresses, while the VM's Azure Network
# Security Group admits SSH only from the operator's address. When the protected
# `production` environment defines the variables below, the Deploy workflow opens SSH for
# exactly this runner's /32 and attempts cleanup on every ordinary job exit.
# A lost runner needs the independent operator cleanup described in docs/deployment.md.
#
#   nsg-gate.sh open    create inbound rule cm-deploy-run-<run id>: TCP 22 from <runner>/32
#   nsg-gate.sh close   delete that rule (idempotent; also run when the job fails)
#
# Required environment (protected environment variables, not secrets):
#   AZURE_CLIENT_ID, AZURE_TENANT_ID, AZURE_SUBSCRIPTION_ID   federated identity (GitHub OIDC,
#     immutable subject repo:chi-thanh-nguyen@212181152/codemastery@1391772534:environment:production)
#     with networkSecurityGroups/read and securityRules/{read,write,delete}
#     on this NSG (no VM, storage or role-assignment rights)
#   NSG_RESOURCE_GROUP, NSG_NAME, NSG_RULE_PRIORITY
#   NSG_DESTINATION_PREFIX (VM /32) is required only to open the gate.
# Without them the gate is disabled and the job needs an SSH path that already admits it.
set -Eeuo pipefail
umask 077
fail() { printf 'NSG GATE FAILED: %s\n' "$*" >&2; exit 2; }
action="${1:-}"
for v in AZURE_CLIENT_ID AZURE_TENANT_ID AZURE_SUBSCRIPTION_ID NSG_RESOURCE_GROUP NSG_NAME NSG_RULE_PRIORITY GITHUB_RUN_ID; do
  [[ -n "${!v:-}" ]] || fail "${v} is not set."
done
if [[ "${action}" == open ]]; then
  [[ -n "${NSG_DESTINATION_PREFIX:-}" ]] || fail "NSG_DESTINATION_PREFIX is not set."
fi
[[ "${NSG_RULE_PRIORITY}" =~ ^[1-9][0-9]{2,3}$ ]] || fail "NSG_RULE_PRIORITY must be 100-4096."
(( NSG_RULE_PRIORITY >= 100 && NSG_RULE_PRIORITY <= 4096 )) || fail "NSG_RULE_PRIORITY must be 100-4096."
[[ "${GITHUB_RUN_ID}" =~ ^[0-9]+$ ]] || fail "malformed run ID."
rule="cm-deploy-run-${GITHUB_RUN_ID}"
command -v az >/dev/null || fail "the Azure CLI is required."
work="$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/cm-azure.XXXXXXXX")"
trap 'rm -rf "$work"' EXIT
export AZURE_CONFIG_DIR="$work/config"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

login() {
  [[ -n "${ACTIONS_ID_TOKEN_REQUEST_URL:-}" && -n "${ACTIONS_ID_TOKEN_REQUEST_TOKEN:-}" ]] \
    || fail "no GitHub OIDC token endpoint (the job needs id-token: write)."
  local token
  token="$(curl -fsS -H "Authorization: bearer ${ACTIONS_ID_TOKEN_REQUEST_TOKEN}" \
    "${ACTIONS_ID_TOKEN_REQUEST_URL}&audience=api://AzureADTokenExchange" | python3 -I -c 'import json,sys; print(json.load(sys.stdin)["value"])')" \
    || fail "could not obtain a GitHub OIDC token."
  echo "::add-mask::${token}"
  az login --service-principal --username "${AZURE_CLIENT_ID}" --tenant "${AZURE_TENANT_ID}" \
    --federated-token "${token}" --allow-no-subscriptions --output none || fail "Azure federated login failed."
  az account set --subscription "${AZURE_SUBSCRIPTION_ID}" --output none
}

case "${action}" in
  (open)
    ip="$(curl -fsS --max-time 10 https://api.ipify.org)" || fail "cannot determine the runner's public address."
    login
    az network nsg show --resource-group "${NSG_RESOURCE_GROUP}" --name "${NSG_NAME}" --output json > "$work/nsg.json" \
      || fail "cannot inspect the target NSG."
    check=(python3 -I "$HERE/cd.py" nsg-check --nsg "$work/nsg.json" --run "$GITHUB_RUN_ID"
           --priority "$NSG_RULE_PRIORITY" --source "$ip/32" --destination "$NSG_DESTINATION_PREFIX")
    "${check[@]}" || fail "unsafe NSG attachment, source, destination or priority."
    az network nsg rule create --resource-group "${NSG_RESOURCE_GROUP}" --nsg-name "${NSG_NAME}" --name "${rule}" \
      --priority "${NSG_RULE_PRIORITY}" --direction Inbound --access Allow --protocol Tcp \
      --source-address-prefixes "${ip}/32" --source-port-ranges '*' --destination-address-prefixes "$NSG_DESTINATION_PREFIX" \
      --destination-port-ranges 22 --description "CodeMastery Deploy run ${GITHUB_RUN_ID} (temporary)" --output none \
      || fail "could not create the temporary SSH rule."
    az network nsg show --resource-group "${NSG_RESOURCE_GROUP}" --name "${NSG_NAME}" --output json > "$work/nsg.json" \
      || fail "cannot read back the temporary rule; cleanup is required."
    "${check[@]}" --opened || fail "temporary rule did not match; cleanup is required."
    echo "NSG gate open: ${rule} admits ${ip}/32 on TCP 22."
    ;;
  (close)
    login
    # A failed lookup is not evidence of absence (auth/network errors previously
    # left a rule open while reporting success). List and verify the final state.
    rules="$(az network nsg rule list --resource-group "${NSG_RESOURCE_GROUP}" --nsg-name "${NSG_NAME}" --output json)" \
      || fail "cannot inspect temporary rules; remove ${rule} manually."
    if printf '%s' "${rules}" | python3 -I -c 'import json,sys; sys.exit(0 if any(x["name"]==sys.argv[1] for x in json.load(sys.stdin)) else 1)' "${rule}"; then
      az network nsg show --resource-group "${NSG_RESOURCE_GROUP}" --name "${NSG_NAME}" --output json > "$work/nsg.json" \
        || fail "cannot verify temporary-rule ownership; inspect ${rule} manually."
      python3 -I "$HERE/cd.py" nsg-close-check --nsg "$work/nsg.json" --run "$GITHUB_RUN_ID" --priority "$NSG_RULE_PRIORITY" \
        || fail "rule ownership or scope is unverified; do not delete ${rule} automatically."
      az network nsg rule delete --resource-group "${NSG_RESOURCE_GROUP}" --nsg-name "${NSG_NAME}" --name "${rule}" --output none \
        || fail "could not delete ${rule}; remove it manually."
    fi
    rules="$(az network nsg rule list --resource-group "${NSG_RESOURCE_GROUP}" --nsg-name "${NSG_NAME}" --output json)" \
      || fail "cannot verify rule removal; inspect ${rule} manually."
    printf '%s' "${rules}" | python3 -I -c 'import json,sys; sys.exit(1 if any(x["name"]==sys.argv[1] for x in json.load(sys.stdin)) else 0)' "${rule}" \
      || fail "${rule} is still present or removal cannot be verified."
    echo "NSG gate closed: ${rule} absent."
    ;;
  (*) fail "usage: nsg-gate.sh open|close" ;;
esac
