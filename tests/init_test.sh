#!/bin/sh
#
# Exercise gogogo.init without procd or UCI. The init script is sourced into a
# subshell with small stubs, so this test runs on any POSIX shell.

set -u

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
INIT="$ROOT/gogogo/files/gogogo.init"
TMP=$(mktemp -d "${TMPDIR:-/tmp}/gogogo-init-test.XXXXXX")
trap 'rm -rf "$TMP"' EXIT INT TERM

CERTS="$TMP/certs"
mkdir -p "$CERTS"
for f in relay.crt relay.key relay-ca.crt client.crt client.key client-ca.crt; do
	: > "$CERTS/$f"
done

PASS=0
FAIL=0

pass() {
	PASS=$((PASS + 1))
}

fail() {
	printf 'FAIL: %s\n' "$*" >&2
	FAIL=$((FAIL + 1))
}

expect_eq() {
	label=$1
	want=$2
	got=$3

	if [ "$want" = "$got" ]; then
		pass
	else
		fail "$label: got '$got', want '$want'"
	fi
}

expect_contains() {
	label=$1
	needle=$2
	file=$3

	if grep -q -e "$needle" "$file" 2>/dev/null; then
		pass
	else
		fail "$label: '$needle' not found in $file"
	fi
}

expect_missing() {
	label=$1
	needle=$2
	file=$3

	if grep -q -e "$needle" "$file" 2>/dev/null; then
		fail "$label: '$needle' unexpectedly found in $file"
	else
		pass
	fi
}

# --- procd, UCI and logging stubs -------------------------------------------

logger() {
	:
}

procd_append_param() {
	[ "$1" = command ] || return 0
	shift
	printf '%s ' "$*" >> "$CMD_DIR/$CURRENT_INSTANCE"
}

procd_open_instance() {
	CURRENT_INSTANCE=$1
	INSTANCES="${INSTANCES}${INSTANCES:+ }$1"
	: > "$CMD_DIR/$1"
}

procd_set_param() {
	[ "$1" = command ] || return 0
	shift
	printf '%s ' "$*" >> "$CMD_DIR/$CURRENT_INSTANCE"
}

procd_close_instance() {
	printf '\n' >> "$CMD_DIR/$CURRENT_INSTANCE"
}

config_load() {
	:
}

# config_get VAR SECTION OPTION [DEFAULT]
config_get() {
	var=$1
	section=$2
	option=$3
	def=${4-}

	eval "value=\${CFG_${section}_${option}-}"
	[ -n "$value" ] || value=$def
	eval "$var=\$value"
}

config_get_bool() {
	config_get "$@"
}

config_list_foreach() {
	:
}

# --- test environment -------------------------------------------------------

init_env() {
	. "$INIT"
	STATUS_FILE="$TMP/run/gogogo/status.json"
	INSTANCES=
	CURRENT_INSTANCE=
	CMD_DIR="$TMP/cmd"
	rm -rf "$CMD_DIR" "$TMP/run"
	mkdir -p "$CMD_DIR"
}

make_status_file() {
	mkdir -p "${STATUS_FILE%/*}"
	printf '{}\n' > "$STATUS_FILE"
}

status_present() {
	if [ -e "$STATUS_FILE" ]; then
		printf 'yes'
	else
		printf 'no'
	fi
}

relay_config() {
	CFG_relay_cert="$CERTS/relay.crt"
	CFG_relay_key="$CERTS/relay.key"
	CFG_relay_client_ca="$CERTS/relay-ca.crt"
}

client_config() {
	CFG_client_server='relay.example.com:7000'
	CFG_client_name='router'
	CFG_client_cert="$CERTS/client.crt"
	CFG_client_key="$CERTS/client.key"
	CFG_client_ca="$CERTS/client-ca.crt"
}

# Each case runs inside command substitution, which gives it a subshell.

case_legacy_relay() {
	init_env
	CFG_main_enabled=1
	CFG_main_role=relay
	relay_config

	start_service
	rc=$?
	printf 'rc=%s instances=%s status=%s\n' "$rc" "$INSTANCES" "$(status_present)"
}

case_legacy_client() {
	init_env
	CFG_main_enabled=1
	CFG_main_role=client
	client_config
	make_status_file

	start_service
	rc=$?
	printf 'rc=%s instances=%s status=%s\n' "$rc" "$INSTANCES" "$(status_present)"
}

case_both() {
	init_env
	CFG_main_enabled=1
	CFG_main_role=both
	relay_config
	client_config
	make_status_file

	start_service
	rc=$?
	printf 'rc=%s instances=%s status=%s\n' "$rc" "$INSTANCES" "$(status_present)"
}

case_both_relay_invalid() {
	init_env
	CFG_main_enabled=1
	CFG_main_role=both
	CFG_relay_cert="$CERTS/missing.crt"
	CFG_relay_key="$CERTS/relay.key"
	CFG_relay_client_ca="$CERTS/relay-ca.crt"
	client_config
	make_status_file

	start_service
	rc=$?
	printf 'rc=%s instances=%s status=%s\n' "$rc" "$INSTANCES" "$(status_present)"
}

case_both_client_invalid() {
	init_env
	CFG_main_enabled=1
	CFG_main_role=both
	relay_config
	CFG_client_server=''
	CFG_client_name=''
	CFG_client_cert=''
	CFG_client_key=''
	CFG_client_ca=''

	start_service
	rc=$?
	printf 'rc=%s instances=%s status=%s\n' "$rc" "$INSTANCES" "$(status_present)"
}

case_both_invalid() {
	init_env
	CFG_main_enabled=1
	CFG_main_role=both
	CFG_relay_cert="$CERTS/missing.crt"
	CFG_relay_key="$CERTS/relay.key"
	CFG_relay_client_ca="$CERTS/relay-ca.crt"
	make_status_file

	start_service
	rc=$?
	printf 'rc=%s instances=%s status=%s\n' "$rc" "$INSTANCES" "$(status_present)"
}

case_disabled() {
	init_env
	CFG_main_enabled=0
	CFG_main_role=both
	make_status_file

	start_service
	rc=$?
	printf 'rc=%s instances=%s status=%s\n' "$rc" "$INSTANCES" "$(status_present)"
}

case_invalid_role() {
	init_env
	CFG_main_enabled=1
	CFG_main_role=bogus

	start_service
	rc=$?
	printf 'rc=%s instances=%s status=%s\n' "$rc" "$INSTANCES" "$(status_present)"
}

case_client_invalid() {
	init_env
	CFG_main_enabled=1
	CFG_main_role=client
	make_status_file

	start_service
	rc=$?
	printf 'rc=%s instances=%s status=%s\n' "$rc" "$INSTANCES" "$(status_present)"
}

# --- assertions -------------------------------------------------------------

out=$(case_legacy_relay)
expect_eq 'legacy relay role' 'rc=0 instances=relay status=no' "$out"

out=$(case_legacy_client)
expect_eq 'legacy client role removes stale relay status' 'rc=0 instances=client status=no' "$out"

out=$(case_both)
expect_eq 'both roles' 'rc=0 instances=relay client status=yes' "$out"
expect_contains 'relay writes the status file' '--status-file' "$TMP/cmd/relay"
expect_missing 'client does not write the status file' '--status-file' "$TMP/cmd/client"
expect_contains 'relay command runs server' ' server' "$TMP/cmd/relay"
expect_contains 'client command runs client' ' client' "$TMP/cmd/client"

out=$(case_both_relay_invalid)
expect_eq 'invalid relay does not stop client' 'rc=0 instances=client status=no' "$out"

out=$(case_both_client_invalid)
expect_eq 'invalid client does not stop relay' 'rc=0 instances=relay status=no' "$out"

out=$(case_both_invalid)
expect_eq 'both invalid fails' 'rc=1 instances= status=no' "$out"

out=$(case_disabled)
expect_eq 'disabled service starts nothing and clears status' 'rc=0 instances= status=no' "$out"

out=$(case_invalid_role)
expect_eq 'invalid role fails' 'rc=1 instances= status=no' "$out"

out=$(case_client_invalid)
expect_eq 'invalid client fails and clears status' 'rc=1 instances= status=no' "$out"

printf '\n%d passed, %d failed\n' "$PASS" "$FAIL"
[ "$FAIL" -eq 0 ]
