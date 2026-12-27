#!/usr/bin/env bash
# T-35: how long a lock lasts, measured through the real sign-in form. Needs bash, curl and GNU date.
#
# From the root of the repository, against a stack from an empty database:
#   bash docs/ai-log/T-35/lock.sh         the numbers of the realm file. About 22 minutes.
#   bash docs/ai-log/T-35/lock.sh limit   the upper limit. A lock of 15 minutes is reached only after 105 minutes
#                                         of waiting, so this run changes numbers in the running realm and sets
#                                         the old ones back at the end. About 12 minutes. Two parts:
#                                         1. The limit of the realm itself. The step becomes 1000 s, so the 5th
#                                            wrong password must already give the limit: 900 s by Keycloak's own
#                                            times. Nobody waits for it. With another limit the run stops here.
#                                         2. How the lock grows and where it stops, with 4 s and 60 s (1/15 of
#                                            60 s and 900 s).
#
# It makes its own people through Keycloak's admin API and deletes them at the end, so no demo user is locked.
# Each sign-in is what a browser does: open the sign-in page, send its form.
# It prints no password of `.env`. After Ctrl+C in the run "limit", check the two numbers in the console.
set -u
value() { grep -m1 -E "^$1=" .env | cut -d= -f2- | tr -d '\r'; }
[ -f .env ] || { echo "run it from the root of the repository: no .env here"; exit 1; }
BASE="$(value PUBLIC_URL)"; BASE="${BASE:-http://localhost:8090}"
CONSOLE_PASSWORD="$(value KEYCLOAK_BOOTSTRAP_ADMIN_PASSWORD)"
REALM="$BASE/auth/admin/realms/feedbackhub"
FORM="$BASE/auth/realms/feedbackhub/protocol/openid-connect/auth?client_id=feedbackhub-web&response_type=code&scope=openid&redirect_uri=$BASE/&code_challenge=E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM&code_challenge_method=S256"
RIGHT="the right one $RANDOM$RANDOM"
REFUSED='refused, the page says "Invalid username or password."'
PEOPLE=''; restore=0; bad=0
# Git Bash on Windows: curl there needs the Windows form of the path.
DIR="$(mktemp -d)"; command -v cygpath > /dev/null && DIR="$(cygpath -m "$DIR")"

c() { curl --noproxy '*' -s --max-time 30 "$@"; }
# A token of the console lives for one minute, so each call gets its own.
# The password goes in through stdin: a command line can be read by other programs of the machine.
token() {
  printf '%s' "$CONSOLE_PASSWORD" | c -d grant_type=password -d client_id=admin-cli -d username=admin --data-urlencode password@- \
    "$BASE/auth/realms/master/protocol/openid-connect/token" | grep -o '"access_token":"[^"]*"' | cut -d'"' -f4
}
admin() { c -H "Authorization: Bearer $(token)" "$@"; }
put_realm() { admin -o /dev/null -w '%{http_code}' -X PUT -H 'Content-Type: application/json' --data-binary "@$1" "$REALM"; }
numbers() { admin "$REALM" | grep -o -E '"(failureFactor|bruteForceStrategy|waitIncrementSeconds|maxFailureWaitSeconds)":[^,]*' | tr '\n' ' '; }

now() { date +%s%3N; }
seconds() { echo "$(($1 / 1000)).$(($1 % 1000 / 100))"; }
wait_until() { local ms=$(($1 - $(now))); [ "$ms" -le 0 ] || sleep "$(seconds "$ms")"; }

make() { # <name>: sets name and id
  name="$1-$RANDOM"; id="$(person "$name")"; [ -n "$id" ] || { echo "the person $name could not be made"; exit 1; }
  PEOPLE="$PEOPLE $id"
}
person() {
  admin -o /dev/null -X POST -H 'Content-Type: application/json' "$REALM/users" -d "{\"username\":\"$1\",
    \"email\":\"$1@feedbackhub.test\",\"emailVerified\":true,\"enabled\":true,\"firstName\":\"Lock\",\"lastName\":\"Test\",
    \"credentials\":[{\"type\":\"password\",\"value\":\"$RIGHT\",\"temporary\":false}]}"
  admin "$REALM/users?username=$1&exact=true" | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4
}
status() { admin "$REALM/attack-detection/brute-force/users/$1"; }
field() { echo "$2" | grep -o "\"$1\":[^,}]*" | cut -d: -f2; }
# What Keycloak itself says about the length of the lock: the end of the lock minus the time of the last wrong password.
lock_length() { echo $(($(field failedLoginNotBefore "$1") - $(field lastFailure "$1") / 1000)); }
# Keycloak may count a moment after it has answered.
status_at() { # <id> <count>
  local s i
  for i in 1 2 3 4 5 6 7 8 9 10; do s="$(status "$1")"; [ "$(field numFailures "$s")" = "$2" ] && break; sleep 0.5; done
  echo "$s"
}

open_form() { rm -f "$DIR/jar"; c -c "$DIR/jar" -b "$DIR/jar" -o "$DIR/page" "$FORM"; }
send() { # <name> <password>: sends the form of the page that is open. The answer is the next page.
  local action out
  action="$(grep -o -i 'action="[^"]*"' "$DIR/page" | head -1 | sed -E 's/^action="//; s/"$//; s/&amp;/\&/g')"
  out="$(c -c "$DIR/jar" -b "$DIR/jar" -o "$DIR/page" -w '%{http_code} %{redirect_url}' \
    --data-urlencode "username=$1" --data-urlencode "password=$2" "$action")"
  case "$out" in
    '302 '*code=*) echo 'signed in' ;;
    *) echo "refused, the page says \"$(grep -o 'Invalid username or password\.' "$DIR/page" | head -1)\"" ;;
  esac
}
sign_in() { open_form; send "$1@feedbackhub.test" "$2"; } # a new browser each time
# Two wrong passwords within a second lock for another reason, so there is a pause before each.
wrong() { sleep 1.5; sign_in "$1" "wrong password $2"; }

check() { # <what> <expected> <got>
  if [ "$2" = "$3" ]; then echo "ok    $1: $3"; else echo "FAIL  $1: $3. Expected: $2"; bad=1; fi
}
clean_up() {
  local id code
  if [ "$restore" = 1 ]; then
    code="$(put_realm "$DIR/before.json")"; echo "the numbers of before are set again: HTTP $code. $(numbers)"
  fi
  for id in $PEOPLE; do admin -o /dev/null -X DELETE "$REALM/users/$id"; done
  rm -rf "$DIR"
}
trap clean_up EXIT
trap 'exit 1' INT TERM

[ -n "$(token)" ] || { echo "no token for the admin API: is the stack up?"; exit 1; }
echo "Keycloak $(admin "$BASE/auth/admin/serverinfo" | grep -o '"version":"[^"]*"' | head -1 | cut -d'"' -f4), $(date -u +%Y-%m-%dT%H:%M:%SZ)"

if [ "${1:-}" = limit ]; then
  admin -o "$DIR/before.json" "$REALM"; echo "the realm before: $(numbers)"; restore=1

  echo; echo "== The limit of the realm itself, with a step above it =="
  sed -E 's/"waitIncrementSeconds":[0-9]+/"waitIncrementSeconds":1000/' "$DIR/before.json" > "$DIR/step.json"
  echo "set for this part: HTTP $(put_realm "$DIR/step.json"). $(numbers)"
  make lock-own-limit
  for k in 1 2 3 4 5; do said="$(wrong "$name" "$k")"; done
  s="$(status_at "$id" 5)"
  check 'wrong password 5, count and locked' '5 true' "$(field numFailures "$s") $(field disabled "$s")"
  check "wrong password 5, the lock in seconds by Keycloak's own times" 900 "$(lock_length "$s")"
  check 'the right password a moment later' "$REFUSED" "$(sign_in "$name" "$RIGHT")"
  [ "$bad" = 0 ] || { echo 'The first part failed. The second part is not run.'; exit 1; }

  echo; echo '== How the lock grows and where it stops, at 1/15: a step of 4 s, a limit of 60 s =='
  sed -E 's/"waitIncrementSeconds":[0-9]+/"waitIncrementSeconds":4/; s/"maxFailureWaitSeconds":[0-9]+/"maxFailureWaitSeconds":60/' "$DIR/before.json" > "$DIR/small.json"
  echo "set for this part: HTTP $(put_realm "$DIR/small.json"). $(numbers)"
  make lock-limit
  for k in $(seq 1 21); do
    said="$(wrong "$name" "$k")"; after="$(now)"; s="$(status_at "$id" "$k")"
    [ "$(field numFailures "$s")" = "$k" ] || { echo "FAIL  wrong password $k was not counted: $s"; exit 1; }
    [ "$k" -lt 5 ] && continue
    length="$(lock_length "$s")"; expected=$(((k - 4) * 4)); [ "$expected" -le 60 ] || expected=60
    check "wrong password $k, the lock in seconds by Keycloak's own times" "$expected" "$length"
    [ "$k" = 21 ] || wait_until $((after + length * 1000 + 1000))
  done
  wait_until $((after + 55000)); sent="$(now)"
  check "the right password $(seconds $((sent - after))) s after wrong password 21" "$REFUSED" "$(sign_in "$name" "$RIGHT")"
  wait_until $((after + 62000)); said="$(sign_in "$name" "$RIGHT")"
  check "the right password $(seconds $(($(now) - after))) s after wrong password 21" 'signed in' "$said"
  exit "$bad"
fi

echo "the realm: $(numbers)"

echo; echo '== A submit with an empty password box =='
make lock-empty
for k in 1 2 3 4; do said="$(wrong "$name" "$k")"; done
s="$(status_at "$id" 4)"; check 'after 4 wrong passwords, count and locked' '4 false' "$(field numFailures "$s") $(field disabled "$s")"
# One page, like a person who presses the button again and again: the name stays filled in, the password box is empty.
open_form; counts=''; answers=''
for k in 1 2 3 4 5 6 7 8; do
  answers="$answers$(send "$name@feedbackhub.test" '')
"; counts="$counts $(field numFailures "$(status "$id")")"
done
check '8 submits with an empty password, what the page said' "$REFUSED" "$(echo "$answers" | sort -u | grep .)"
sleep 2; s="$(status "$id")"
check 'the count after each of them' ' 4 4 4 4 4 4 4 4' "$counts"
check 'count and locked 2 s later' '4 false' "$(field numFailures "$s") $(field disabled "$s")"
check 'then the right password in the same page' 'signed in' "$(send "$name@feedbackhub.test" "$RIGHT")"

echo; echo '== The lock after the 5th to the 10th wrong password =='
make lock-grows
for k in 1 2 3 4; do said="$(wrong "$name" "$k")"; done
s="$(status_at "$id" 4)"; check 'after 4 wrong passwords, count and locked' '4 false' "$(field numFailures "$s") $(field disabled "$s")"
after=0; before=0
for k in 5 6 7 8 9 10; do
  earlier="$before"; sleep 1.5; before="$(now)"; said="$(sign_in "$name" "wrong password $k")"; after="$(now)"
  s="$(status_at "$id" "$k")"
  if [ "$(field numFailures "$s")" != "$k" ]; then
    echo "FAIL  wrong password $k, $(seconds $((after - earlier))) s after wrong password $((k - 1)): not counted, so that lock was not over. $s"
    exit 1
  fi
  [ "$k" = 5 ] || echo "ok    wrong password $k, $(seconds $((after - earlier))) s after wrong password $((k - 1)): counted, so that lock was over"
  [ "$k" = 5 ] && echo "      the whole answer of the admin API: $s"
  expected=$(((k - 4) * 60))
  check "wrong password $k, what the page said" "$REFUSED" "$said"
  check "wrong password $k, count and locked" "$k true" "$(field numFailures "$s") $(field disabled "$s")"
  check "wrong password $k, the lock in seconds by Keycloak's own times" "$expected" "$(lock_length "$s")"
  wait_until $((after + expected * 1000 - 5000)); sent="$(now)"; said="$(sign_in "$name" "$RIGHT")"
  check "the right password $(seconds $((sent - after))) s after wrong password $k" "$REFUSED" "$said"
  [ "$said" = 'signed in' ] && exit 1
  check 'the count after it' "$k" "$(field numFailures "$(status "$id")")"
  wait_until $((before + expected * 1000 + 2000))
done
said="$(sign_in "$name" "$RIGHT")"
check "the right password $(seconds $(($(now) - before))) s after wrong password 10" 'signed in' "$said"
s="$(status "$id")"; check 'count and locked after it' '0 false' "$(field numFailures "$s") $(field disabled "$s")"
echo; [ "$bad" = 0 ] && echo 'All as expected.' || echo 'Something is not as expected.'
exit "$bad"
