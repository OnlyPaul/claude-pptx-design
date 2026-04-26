#!/usr/bin/env bash
#
# doctor.sh — environment check for claude-pptx-design.
#
# Reports what's installed and what's missing. Does NOT install anything;
# prints exact install commands you can copy and run.
#
# Usage: scripts/doctor.sh

set -u

GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[0;33m'
DIM='\033[2m'
NC='\033[0m'

ok=0
miss=0

export UV_CACHE_DIR="${UV_CACHE_DIR:-$(pwd)/.uv-cache}"

check() {
  local label="$1"
  local cmd="$2"
  local install_hint="${3-}"
  if command -v "$cmd" >/dev/null 2>&1; then
    local ver
    ver=$("$cmd" --version 2>/dev/null | head -1 || echo "")
    printf "${GREEN}✓${NC} %-22s ${DIM}%s${NC}\n" "$label" "$ver"
    ok=$((ok + 1))
  else
    printf "${RED}✗${NC} %-22s ${YELLOW}missing${NC}" "$label"
    if [ -n "$install_hint" ]; then
      printf " ${DIM}— %s${NC}" "$install_hint"
    fi
    printf "\n"
    miss=$((miss + 1))
  fi
}

check_uv_module() {
  local label="$1"
  local module="$2"
  local install_hint="$3"
  if uv run python -c "import $module" >/dev/null 2>&1; then
    local ver
    ver=$(uv run python -c "import $module; print(getattr($module, '__version__', ''))" 2>/dev/null)
    printf "${GREEN}✓${NC} %-22s ${DIM}%s${NC}\n" "$label" "$ver"
    ok=$((ok + 1))
  else
    printf "${RED}✗${NC} %-22s ${YELLOW}missing${NC} ${DIM}— %s${NC}\n" "$label" "$install_hint"
    miss=$((miss + 1))
  fi
}

check_node_module() {
  local label="$1"
  local module="$2"
  local install_hint="$3"
  if node -e "import('$module').then(()=>process.exit(0)).catch(()=>process.exit(1))" 2>/dev/null; then
    printf "${GREEN}✓${NC} %-22s ${DIM}(installed)${NC}\n" "$label"
    ok=$((ok + 1))
  else
    printf "${RED}✗${NC} %-22s ${YELLOW}missing${NC} ${DIM}— %s${NC}\n" "$label" "$install_hint"
    miss=$((miss + 1))
  fi
}

check_optional() {
  local label="$1"
  local cmd="$2"
  local install_hint="${3-}"
  if command -v "$cmd" >/dev/null 2>&1; then
    local ver
    ver=$("$cmd" --version 2>/dev/null | head -1 || echo "")
    printf "${GREEN}✓${NC} %-22s ${DIM}%s${NC}\n" "$label" "$ver"
    ok=$((ok + 1))
  else
    printf "${YELLOW}!${NC} %-22s ${YELLOW}optional${NC}" "$label"
    if [ -n "$install_hint" ]; then
      printf " ${DIM}— %s${NC}" "$install_hint"
    fi
    printf "\n"
  fi
}

echo
echo "claude-pptx-design environment check"
echo "===================================="
echo
echo "Core runtimes:"
check "node"   node   "Install Node 20+: brew install node"
check "pnpm"   pnpm   "Install pnpm: https://pnpm.io/installation"
check "uv"     uv     "Install uv: curl -LsSf https://astral.sh/uv/install.sh | sh"

echo
echo "Python environment (uv):"
if [ -d ".venv" ]; then
  printf "${GREEN}✓${NC} %-22s ${DIM}.venv present${NC}\n" "project venv"
  ok=$((ok + 1))
else
  printf "${RED}✗${NC} %-22s ${YELLOW}missing${NC} ${DIM}— uv sync --locked${NC}\n" "project venv"
  miss=$((miss + 1))
fi

if uv sync --locked >/dev/null 2>&1; then
  printf "${GREEN}✓${NC} %-22s ${DIM}uv sync --locked${NC}\n" "locked sync"
  ok=$((ok + 1))
else
  printf "${RED}✗${NC} %-22s ${YELLOW}failed${NC} ${DIM}— uv sync --locked${NC}\n" "locked sync"
  miss=$((miss + 1))
fi

echo
echo "Verifier (Playwright):"
check_uv_module "playwright (python)" "playwright" "uv sync --locked && uv run playwright install chromium"

# Check Chromium browser is downloaded
if uv run python -c "import playwright" >/dev/null 2>&1; then
  if uv run python -c "from playwright.sync_api import sync_playwright; sync_playwright().__enter__().chromium.executable_path" >/dev/null 2>&1; then
    printf "${GREEN}✓${NC} %-22s ${DIM}(installed)${NC}\n" "playwright chromium"
    ok=$((ok + 1))
  else
    printf "${RED}✗${NC} %-22s ${YELLOW}missing${NC} ${DIM}— uv run playwright install chromium${NC}\n" "playwright chromium"
    miss=$((miss + 1))
  fi
fi

echo
echo "PPTX export (Node):"
# Check global or local pptxgenjs / playwright (node side)
if [ -d "node_modules/pptxgenjs" ] || { pnpm root -g >/dev/null 2>&1 && [ -d "$(pnpm root -g)/pptxgenjs" ]; }; then
  printf "${GREEN}✓${NC} %-22s ${DIM}(installed)${NC}\n" "pptxgenjs"
  ok=$((ok + 1))
else
  printf "${RED}✗${NC} %-22s ${YELLOW}missing${NC} ${DIM}— pnpm add pptxgenjs playwright${NC}\n" "pptxgenjs"
  miss=$((miss + 1))
fi
if [ -d "node_modules/playwright" ] || { pnpm root -g >/dev/null 2>&1 && [ -d "$(pnpm root -g)/playwright" ]; }; then
  printf "${GREEN}✓${NC} %-22s ${DIM}(installed)${NC}\n" "playwright (node)"
  ok=$((ok + 1))
else
  printf "${RED}✗${NC} %-22s ${YELLOW}missing${NC} ${DIM}— pnpm add playwright${NC}\n" "playwright (node)"
  miss=$((miss + 1))
fi

echo
echo "Read/edit existing .pptx files (used by vendored pptx skill):"
check_uv_module "markitdown" "markitdown" "uv sync --locked"
check_optional "soffice (LibreOffice)" soffice "brew install --cask libreoffice (for PDF conversion)"

echo
echo "Repo files:"
for f in \
  "assets/deck-stage.js" \
  "assets/template.html" \
  "assets/viewer.html" \
  "assets/style-presets.md" \
  ".claude/commands/deck.md" \
  ".claude/agents/slide-verifier.md" \
  ".claude/skills/pptx/SKILL.md" \
  ".claude/skills/frontend-design/SKILL.md"; do
  if [ -f "$f" ]; then
    printf "${GREEN}✓${NC} %s\n" "$f"
    ok=$((ok + 1))
  else
    printf "${RED}✗${NC} %s ${YELLOW}missing${NC}\n" "$f"
    miss=$((miss + 1))
  fi
done

echo
echo "===================================="
printf "%d ok, %d missing\n" "$ok" "$miss"
echo

if [ "$miss" -gt 0 ]; then
  echo "Quick install for missing dependencies (Mac):"
  echo
  echo "  # Node deps (PPTX export)"
  echo "  cd $(pwd) && pnpm install"
  echo
  echo "  # Python deps (verifier)"
  echo "  uv sync --locked"
  echo "  uv run playwright install chromium"
  echo
  echo "  # Optional: PPTX → PDF conversion"
  echo "  brew install --cask libreoffice"
  echo
  exit 1
fi

echo "All set. Run /deck inside Claude Code to start a deck."
