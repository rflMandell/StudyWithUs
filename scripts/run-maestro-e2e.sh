#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
MAESTRO_DIR="${REPO_ROOT}/mobile/.maestro"

PLATFORM="${1:-}"
shift || true
TAGS="${1:-}"

usage() {
    echo "Usage: $(basename "$0") <ios|android> [comma-separated-tags]"
    echo ""
    echo "Environment variables:"
    echo "  MAESTRO_USERNAME    Account email/username for E2E login (required)"
    echo "  MAESTRO_PASSWORD    Account password for E2E login (required)"
    echo "  MAESTRO_REPORT_DIR  Directory for JUnit XML output (default: mobile/.maestro/reports)"
    echo "  MAESTRO_DEVICE      Optional device/simulator UDID or emulator name"
    echo ""
    echo "Examples:"
    echo "  MAESTRO_USERNAME=user@test.com MAESTRO_PASSWORD=secret ./scripts/run-maestro-e2e.sh ios"
    echo "  MAESTRO_USERNAME=user@test.com MAESTRO_PASSWORD=secret ./scripts/run-maestro-e2e.sh android smoke,auth"
}

if [[ "${PLATFORM}" != "ios" && "${PLATFORM}" != "android" ]]; then
    usage
    exit 1
fi

if ! command -v maestro >/dev/null 2>&1; then
    echo "ERROR: 'maestro' CLI is not installed or not in PATH."
    echo ""
    echo "Install Maestro CLI with one of:"
    echo "  curl -fsSL \"https://get.maestro.mobile.dev\" | bash"
    echo "  brew install mobile-dev-inc/tap/maestro"
    echo ""
    echo "Docs: https://maestro.mobile.dev/getting-started/installing-maestro"
    exit 1
fi

if [[ -z "${MAESTRO_USERNAME:-}" || -z "${MAESTRO_PASSWORD:-}" ]]; then
    echo "ERROR: MAESTRO_USERNAME and MAESTRO_PASSWORD environment variables are required."
    exit 1
fi

REPORT_DIR="${MAESTRO_REPORT_DIR:-${MAESTRO_DIR}/reports}"
mkdir -p "${REPORT_DIR}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
JUNIT_FILE="${REPORT_DIR}/maestro-${PLATFORM}-${TIMESTAMP}.xml"

CMD=(
    maestro test
    --format junit
    --output "${JUNIT_FILE}"
    -e "MAESTRO_USERNAME=${MAESTRO_USERNAME}"
    -e "MAESTRO_PASSWORD=${MAESTRO_PASSWORD}"
)

if [[ -n "${MAESTRO_DEVICE:-}" ]]; then
    CMD+=(--device "${MAESTRO_DEVICE}")
fi

if [[ -n "${TAGS}" ]]; then
    CMD+=(--include-tags "${TAGS}")
fi

CMD+=("${MAESTRO_DIR}")

echo "=================================================="
echo " StudyWithUs — Maestro E2E Runner"
echo " Platform: ${PLATFORM}"
echo " Tags:     ${TAGS:-all}"
echo " Report:   ${JUNIT_FILE}"
echo "=================================================="

"${CMD[@]}"

echo "=================================================="
echo " Maestro E2E suite completed."
echo " JUnit report: ${JUNIT_FILE}"
echo "=================================================="
