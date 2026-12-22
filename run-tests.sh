#!/bin/bash

# =============================================================================
#  MyFinance App — Test Runner
#  Usage:
#    ./run-tests.sh           # run all tests (unit + server + playwright)
#    ./run-tests.sh unit      # unit tests only
#    ./run-tests.sh server    # server integration tests only
#    ./run-tests.sh pw        # Playwright tests headless
#    ./run-tests.sh pw:headed # Playwright tests with visible browser
#    ./run-tests.sh pw:ui     # Playwright interactive UI mode
#    ./run-tests.sh coverage  # unit + server tests with coverage
# =============================================================================

set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
CLIENT_DIR="$PROJECT_DIR/client"
SERVER_DIR="$PROJECT_DIR/server"

DEV_SERVER_PID=""
EXIT_CODE=0

# ── Colours ──────────────────────────────────────────────────────────────────
BOLD="\033[1m"
GREEN="\033[0;32m"
RED="\033[0;31m"
YELLOW="\033[0;33m"
CYAN="\033[0;36m"
RESET="\033[0m"

# ── Helpers ───────────────────────────────────────────────────────────────────
log()    { echo -e "${BOLD}${CYAN}$1${RESET}"; }
ok()     { echo -e "${GREEN}✔ $1${RESET}"; }
fail()   { echo -e "${RED}✘ $1${RESET}"; }
warn()   { echo -e "${YELLOW}⚠ $1${RESET}"; }
divider(){ echo -e "${CYAN}──────────────────────────────────────────────${RESET}"; }

# ── Cleanup: stop dev server if we started it ─────────────────────────────────
cleanup() {
  if [ -n "$DEV_SERVER_PID" ]; then
    warn "Stopping dev server (PID: $DEV_SERVER_PID)..."
    kill "$DEV_SERVER_PID" 2>/dev/null || true
    wait "$DEV_SERVER_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT

# ── Start dev server and wait until ready ────────────────────────────────────
start_dev_server() {
  log "Starting dev server..."

  # Kill anything already on ports used by dev server (Vite tries 5173-5175, server uses 3001)
  local pids
  pids=$(lsof -ti tcp:3001 -ti tcp:5173 -ti tcp:5174 -ti tcp:5175 2>/dev/null || true)
  if [ -n "$pids" ]; then
    warn "Ports in use — stopping existing processes..."
    echo "$pids" | xargs kill -9 2>/dev/null || true
    sleep 3
  fi

  npm run dev --prefix "$PROJECT_DIR" > /tmp/olai-dev.log 2>&1 &
  DEV_SERVER_PID=$!

  log "Waiting for client (http://localhost:5173)..."
  local retries=30
  until curl -s --noproxy '*' http://localhost:5173 > /dev/null 2>&1; do
    retries=$((retries - 1))
    if [ "$retries" -le 0 ]; then
      fail "Client dev server did not start within 60 seconds."
      echo "--- Dev server log ---"
      cat /tmp/olai-dev.log
      exit 1
    fi
    sleep 2
  done
  ok "Client is up (http://localhost:5173)."

  log "Waiting for API server (http://localhost:3001)..."
  retries=20
  until curl -s --noproxy '*' http://localhost:3001/api/auth/status > /dev/null 2>&1; do
    retries=$((retries - 1))
    if [ "$retries" -le 0 ]; then
      fail "API server did not start within 40 seconds."
      echo "--- Dev server log ---"
      cat /tmp/olai-dev.log
      exit 1
    fi
    sleep 2
  done
  ok "API server is up (http://localhost:3001)."
}

# ── Test runners ──────────────────────────────────────────────────────────────
run_unit() {
  divider
  log "[1/3] Unit Tests (Vitest)"
  divider
  if cd "$CLIENT_DIR" && npm run test; then
    ok "Unit tests passed"
  else
    fail "Unit tests FAILED"
    EXIT_CODE=1
  fi
  cd "$PROJECT_DIR"
}

run_unit_coverage() {
  divider
  log "[Unit] Tests with Coverage (Vitest)"
  divider
  if cd "$CLIENT_DIR" && npm run test:coverage; then
    ok "Unit tests with coverage passed"
  else
    fail "Unit tests with coverage FAILED"
    EXIT_CODE=1
  fi
  cd "$PROJECT_DIR"
}

run_server() {
  divider
  log "[2/3] Server Integration Tests (Jest)"
  divider
  if cd "$SERVER_DIR" && npm test; then
    ok "Server tests passed"
  else
    fail "Server tests FAILED"
    EXIT_CODE=1
  fi
  cd "$PROJECT_DIR"
}

run_server_coverage() {
  divider
  log "[Server] Tests with Coverage (Jest)"
  divider
  if cd "$SERVER_DIR" && npm run test:coverage; then
    ok "Server tests with coverage passed"
  else
    fail "Server tests with coverage FAILED"
    EXIT_CODE=1
  fi
  cd "$PROJECT_DIR"
}

run_pw() {
  divider
  log "[3/3] E2E Tests — Playwright (headless)"
  divider
  start_dev_server
  if cd "$PROJECT_DIR" && npm run test:pw; then
    ok "Playwright tests passed"
  else
    fail "Playwright tests FAILED"
    EXIT_CODE=1
  fi
}

run_pw_headed() {
  divider
  log "[3/3] E2E Tests — Playwright (headed)"
  divider
  start_dev_server
  if cd "$PROJECT_DIR" && npm run test:pw:headed; then
    ok "Playwright tests passed"
  else
    fail "Playwright tests FAILED"
    EXIT_CODE=1
  fi
}

run_pw_ui() {
  divider
  log "[3/3] E2E Tests — Playwright (interactive UI)"
  divider
  start_dev_server
  npm run test:pw:ui
}

# ── Summary banner ────────────────────────────────────────────────────────────
print_result() {
  divider
  if [ "$EXIT_CODE" -eq 0 ]; then
    echo -e "${BOLD}${GREEN}  ALL TESTS PASSED${RESET}"
  else
    echo -e "${BOLD}${RED}  SOME TESTS FAILED${RESET}"
  fi
  divider
}

# ── Entry point ───────────────────────────────────────────────────────────────
MODE="${1:-all}"

echo ""
echo -e "${BOLD}  MyFinance App — Test Runner${RESET}"
echo -e "  Mode: ${YELLOW}${MODE}${RESET}"
divider

case "$MODE" in
  unit)
    run_unit
    ;;
  server)
    run_server
    ;;
  pw)
    run_pw
    ;;
  pw:headed)
    run_pw_headed
    ;;
  pw:ui)
    run_pw_ui
    ;;
  coverage)
    run_unit_coverage
    run_server_coverage
    ;;
  all)
    run_unit
    run_server
    run_pw
    ;;
  *)
    echo "Unknown mode: $MODE"
    echo ""
    echo "Usage: ./run-tests.sh [unit|server|pw|pw:headed|pw:ui|coverage|all]"
    exit 1
    ;;
esac

print_result
exit "$EXIT_CODE"
