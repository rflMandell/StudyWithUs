#!/usr/bin/env bash
set -euo pipefail

RAW_BASE_URL="${1:-${BASE_URL:-http://localhost:8080}}"
BASE_URL="${RAW_BASE_URL%/}"

TIMESTAMP="$(date +%s)"
ACCESS_TOKEN=""
USER_DELETED=0
DEVICE_TOKEN=""
DEVICE_REGISTERED=0

extract_json_string() {
    local json="$1"
    local key="$2"
    printf '%s' "$json" | grep -o "\"${key}\":\"[^\"]*\"" | head -n 1 | cut -d'"' -f4 || true
}

generate_idempotency_key() {
    if command -v uuidgen >/dev/null 2>&1; then
        uuidgen | tr '[:upper:]' '[:lower:]'
    elif [[ -r /proc/sys/kernel/random/uuid ]]; then
        cat /proc/sys/kernel/random/uuid
    else
        echo "smoke-idem-${TIMESTAMP}-$$"
    fi
}

cleanup() {
    if [[ -n "${ACCESS_TOKEN}" && "${DEVICE_REGISTERED}" -eq 1 && -n "${DEVICE_TOKEN}" ]]; then
        curl -s -o /dev/null -X DELETE \
            "${BASE_URL}/api/v1/notifications/devices/${DEVICE_TOKEN}" \
            -H "Authorization: Bearer ${ACCESS_TOKEN}" || true
    fi
    if [[ -n "${ACCESS_TOKEN}" && "${USER_DELETED}" -eq 0 ]]; then
        curl -s -o /dev/null -X DELETE "${BASE_URL}/api/v1/users/me" \
            -H "Authorization: Bearer ${ACCESS_TOKEN}" || true
    fi
}
trap cleanup EXIT

echo "=================================================="
echo " StudyWithUs — Mobile & Store Readiness Smoke Test"
echo " Target: ${BASE_URL}"
echo "=================================================="

# 1. Health check
echo -n "[1/8] Checking Actuator Health (/actuator/health)... "
HEALTH_STATUS="$(curl -s -o /dev/null -w "%{http_code}" "${BASE_URL}/actuator/health")"
if [[ "${HEALTH_STATUS}" != "200" ]]; then
    echo "FAILED (HTTP ${HEALTH_STATUS})"
    exit 1
fi
echo "OK (${HEALTH_STATUS})"

# 2. Universal Links & App Links well-known endpoints
echo -n "[2/8] Checking /.well-known deep link files... "
AASA_RESP="$(curl -s -w "\n%{http_code}" "${BASE_URL}/.well-known/apple-app-site-association")"
AASA_STATUS="$(printf '%s' "${AASA_RESP}" | tail -n 1)"
AASA_BODY="$(printf '%s' "${AASA_RESP}" | sed '$d')"
if [[ "${AASA_STATUS}" != "200" ]] || ! printf '%s' "${AASA_BODY}" | grep -q '"applinks"'; then
    echo "FAILED apple-app-site-association (HTTP ${AASA_STATUS})"
    echo "Body: ${AASA_BODY}"
    exit 1
fi

ASSETLINKS_RESP="$(curl -s -w "\n%{http_code}" "${BASE_URL}/.well-known/assetlinks.json")"
ASSETLINKS_STATUS="$(printf '%s' "${ASSETLINKS_RESP}" | tail -n 1)"
ASSETLINKS_BODY="$(printf '%s' "${ASSETLINKS_RESP}" | sed '$d')"
if [[ "${ASSETLINKS_STATUS}" != "200" ]] || ! printf '%s' "${ASSETLINKS_BODY}" | grep -q '"package_name"'; then
    echo "FAILED assetlinks.json (HTTP ${ASSETLINKS_STATUS})"
    echo "Body: ${ASSETLINKS_BODY}"
    exit 1
fi
echo "OK (AASA 200, assetlinks 200)"

# 3. Register user + fetch /api/v1/users/me
USERNAME="mobile_smoke_${TIMESTAMP}"
EMAIL="mobile_smoke_${TIMESTAMP}@example.com"
echo -n "[3/8] Registering test user & fetching /api/v1/users/me... "
REGISTER_JSON="$(curl -s -X POST "${BASE_URL}/api/v1/auth/register" \
    -H "Content-Type: application/json" \
    -d "{
        \"username\": \"${USERNAME}\",
        \"name\": \"Mobile Smoke User\",
        \"email\": \"${EMAIL}\",
        \"password\": \"Password123!\",
        \"birthDate\": \"2000-01-01\",
        \"institution\": \"Universidade de SP\",
        \"course\": \"Ciencia da Computacao\",
        \"bio\": \"Mobile E2E smoke test account\"
    }")"

ACCESS_TOKEN="$(extract_json_string "${REGISTER_JSON}" "accessToken")"
if [[ -z "${ACCESS_TOKEN}" ]]; then
    echo "FAILED (register)"
    echo "Response: ${REGISTER_JSON}"
    exit 1
fi

PROFILE_STATUS="$(curl -s -o /dev/null -w "%{http_code}" "${BASE_URL}/api/v1/users/me" \
    -H "Authorization: Bearer ${ACCESS_TOKEN}")"
if [[ "${PROFILE_STATUS}" != "200" ]]; then
    echo "FAILED (/users/me HTTP ${PROFILE_STATUS})"
    exit 1
fi
echo "OK (${USERNAME})"

# 4. Register & unregister push device token
DEVICE_TOKEN="ExponentPushToken_smoke_${TIMESTAMP}"
echo -n "[4/8] Registering & deleting push device token... "
DEV_REG_STATUS="$(curl -s -o /dev/null -w "%{http_code}" -X POST "${BASE_URL}/api/v1/notifications/devices" \
    -H "Authorization: Bearer ${ACCESS_TOKEN}" \
    -H "Content-Type: application/json" \
    -d "{
        \"token\": \"${DEVICE_TOKEN}\",
        \"platform\": \"IOS\",
        \"appVersion\": \"1.0.0\"
    }")"
if [[ "${DEV_REG_STATUS}" != "200" && "${DEV_REG_STATUS}" != "201" && "${DEV_REG_STATUS}" != "204" ]]; then
    echo "FAILED (register device HTTP ${DEV_REG_STATUS})"
    exit 1
fi
DEVICE_REGISTERED=1

DEV_DEL_STATUS="$(curl -s -o /dev/null -w "%{http_code}" -X DELETE "${BASE_URL}/api/v1/notifications/devices/${DEVICE_TOKEN}" \
    -H "Authorization: Bearer ${ACCESS_TOKEN}")"
if [[ "${DEV_DEL_STATUS}" != "200" && "${DEV_DEL_STATUS}" != "204" ]]; then
    echo "FAILED (delete device HTTP ${DEV_DEL_STATUS})"
    exit 1
fi
DEVICE_REGISTERED=0
echo "OK (POST ${DEV_REG_STATUS}, DELETE ${DEV_DEL_STATUS})"

# 5. Create community
echo -n "[5/8] Creating public community... "
COMMUNITY_JSON="$(curl -s -X POST "${BASE_URL}/api/v1/communities" \
    -H "Authorization: Bearer ${ACCESS_TOKEN}" \
    -H "Content-Type: application/json" \
    -d "{
        \"name\": \"Mobile Smoke Community ${TIMESTAMP}\",
        \"description\": \"Mobile smoke verification community\",
        \"visibility\": \"PUBLIC\",
        \"rankingType\": \"WEEKLY\",
        \"timezone\": \"America/Sao_Paulo\"
    }")"

COMMUNITY_ID="$(extract_json_string "${COMMUNITY_JSON}" "id")"
if [[ -z "${COMMUNITY_ID}" ]]; then
    echo "FAILED"
    echo "Response: ${COMMUNITY_JSON}"
    exit 1
fi
echo "OK (ID: ${COMMUNITY_ID})"

# 6. Create check-in with Idempotency-Key twice and verify identical ID
IDEMPOTENCY_KEY="$(generate_idempotency_key)"
CHECKIN_PAYLOAD="{
    \"communityId\": \"${COMMUNITY_ID}\",
    \"caption\": \"Mobile smoke idempotent check-in\",
    \"mediaKeys\": []
}"
echo -n "[6/8] Creating idempotent check-in (2x same key)... "
CHECKIN_RESP_1="$(curl -s -w "\n%{http_code}" -X POST "${BASE_URL}/api/v1/checkins" \
    -H "Authorization: Bearer ${ACCESS_TOKEN}" \
    -H "Content-Type: application/json" \
    -H "Idempotency-Key: ${IDEMPOTENCY_KEY}" \
    -d "${CHECKIN_PAYLOAD}")"
CHECKIN_STATUS_1="$(printf '%s' "${CHECKIN_RESP_1}" | tail -n 1)"
CHECKIN_BODY_1="$(printf '%s' "${CHECKIN_RESP_1}" | sed '$d')"
CHECKIN_ID_1="$(extract_json_string "${CHECKIN_BODY_1}" "id")"

if [[ ( "${CHECKIN_STATUS_1}" != "200" && "${CHECKIN_STATUS_1}" != "201" ) || -z "${CHECKIN_ID_1}" ]]; then
    echo "FAILED (first request HTTP ${CHECKIN_STATUS_1})"
    echo "Response: ${CHECKIN_BODY_1}"
    exit 1
fi

CHECKIN_RESP_2="$(curl -s -w "\n%{http_code}" -X POST "${BASE_URL}/api/v1/checkins" \
    -H "Authorization: Bearer ${ACCESS_TOKEN}" \
    -H "Content-Type: application/json" \
    -H "Idempotency-Key: ${IDEMPOTENCY_KEY}" \
    -d "${CHECKIN_PAYLOAD}")"
CHECKIN_STATUS_2="$(printf '%s' "${CHECKIN_RESP_2}" | tail -n 1)"
CHECKIN_BODY_2="$(printf '%s' "${CHECKIN_RESP_2}" | sed '$d')"
CHECKIN_ID_2="$(extract_json_string "${CHECKIN_BODY_2}" "id")"

if [[ ( "${CHECKIN_STATUS_2}" != "200" && "${CHECKIN_STATUS_2}" != "201" ) || -z "${CHECKIN_ID_2}" ]]; then
    echo "FAILED (second request HTTP ${CHECKIN_STATUS_2})"
    echo "Response: ${CHECKIN_BODY_2}"
    exit 1
fi

if [[ "${CHECKIN_ID_1}" != "${CHECKIN_ID_2}" ]]; then
    echo "FAILED (idempotency mismatch: ${CHECKIN_ID_1} != ${CHECKIN_ID_2})"
    exit 1
fi
echo "OK (ID: ${CHECKIN_ID_1}, idempotent replay confirmed)"

# 7. Check feed, ranking, streak, and subscription endpoints
echo -n "[7/8] Checking feed, ranking, streak & subscriptions... "
FEED_STATUS="$(curl -s -o /dev/null -w "%{http_code}" "${BASE_URL}/api/v1/feed" \
    -H "Authorization: Bearer ${ACCESS_TOKEN}")"
RANKING_STATUS="$(curl -s -o /dev/null -w "%{http_code}" "${BASE_URL}/api/v1/communities/${COMMUNITY_ID}/ranking" \
    -H "Authorization: Bearer ${ACCESS_TOKEN}")"
STREAK_STATUS="$(curl -s -o /dev/null -w "%{http_code}" "${BASE_URL}/api/v1/communities/${COMMUNITY_ID}/streaks/me" \
    -H "Authorization: Bearer ${ACCESS_TOKEN}")"
SUB_STATUS="$(curl -s -o /dev/null -w "%{http_code}" "${BASE_URL}/api/v1/subscriptions" \
    -H "Authorization: Bearer ${ACCESS_TOKEN}")"

if [[ "${FEED_STATUS}" != "200" || "${RANKING_STATUS}" != "200" || "${STREAK_STATUS}" != "200" || "${SUB_STATUS}" != "200" ]]; then
    echo "FAILED (feed=${FEED_STATUS}, ranking=${RANKING_STATUS}, streak=${STREAK_STATUS}, subscriptions=${SUB_STATUS})"
    exit 1
fi
echo "OK (all 200)"

# 8. Permanent account deletion (mandatory App Store / Play Store compliance + cleanup)
echo -n "[8/8] Deleting test account (/api/v1/users/me)... "
DELETE_STATUS="$(curl -s -o /dev/null -w "%{http_code}" -X DELETE "${BASE_URL}/api/v1/users/me" \
    -H "Authorization: Bearer ${ACCESS_TOKEN}")"
if [[ "${DELETE_STATUS}" != "200" && "${DELETE_STATUS}" != "204" ]]; then
    echo "FAILED (HTTP ${DELETE_STATUS})"
    exit 1
fi
USER_DELETED=1
echo "OK (${DELETE_STATUS})"

echo "=================================================="
echo " ALL MOBILE SMOKE TESTS PASSED SUCCESSFULLY!"
echo "=================================================="
