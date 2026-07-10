#!/usr/bin/env bash
set -Eeuo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

TIMEOUT_SECONDS="${DIAG_TIMEOUT_SECONDS:-12}"
LOG_TAIL_LINES="${DIAG_LOG_TAIL_LINES:-120}"

section() {
  printf '\n==== %s ====\n' "$1"
}

run_cmd() {
  local label="$1"
  shift
  section "$label"
  python3 - "$TIMEOUT_SECONDS" "$@" <<'PY'
import subprocess
import sys

timeout = int(sys.argv[1])
cmd = sys.argv[2:]
try:
    proc = subprocess.run(cmd, text=True, capture_output=True, timeout=timeout)
    output = (proc.stdout or "") + (proc.stderr or "")
    if output.strip():
        print(output.rstrip())
    else:
        print(f"(no output, exit {proc.returncode})")
    if proc.returncode != 0:
        print(f"[exit {proc.returncode}]")
except FileNotFoundError as exc:
    print(f"MISSING: {exc}")
except subprocess.TimeoutExpired:
    print(f"TIMEOUT after {timeout}s: {' '.join(cmd)}")
PY
}

section "Project"
pwd
printf 'Node: '
node --version 2>/dev/null || true
printf 'npm: '
npm --version 2>/dev/null || true

section "Disk space"
df -h . / /Users/student 2>/dev/null || df -h .

section "Environment (.env.local, masked)"
python3 - <<'PY'
from pathlib import Path

for filename in [".env.local", ".env.local.cloud-backup", ".env.example"]:
    path = Path(filename)
    print(f"-- {filename} --")
    if not path.exists():
        print("(missing)")
        continue
    for raw in path.read_text().splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in raw:
            print(raw)
            continue
        key, val = raw.split("=", 1)
        if not val:
            masked = ""
        elif len(val) <= 14:
            masked = "***"
        else:
            masked = f"{val[:8]}…{val[-6:]}"
        extra = ""
        if key.endswith("SUPABASE_URL"):
            extra = " local-url" if val.startswith(("http://127.0.0.1", "http://localhost")) else " remote-url"
        print(f"{key}={masked}{extra}")
PY

section "package.json scripts"
node -e "const p=require('./package.json'); console.log(JSON.stringify(p.scripts||{}, null, 2))" 2>/dev/null || true

section "Supabase project files"
if [ -f supabase/config.toml ]; then
  printf 'supabase/config.toml: present\n'
else
  printf 'supabase/config.toml: MISSING\n'
fi
find supabase -maxdepth 3 -type f | sort 2>/dev/null || true

section "Supabase migrations"
if compgen -G "supabase/migrations/*.sql" >/dev/null; then
  for file in supabase/migrations/*.sql; do
    printf '%s  %s bytes\n' "$(basename "$file")" "$(wc -c < "$file" | tr -d ' ')"
  done
else
  echo "No migration files found."
fi

run_cmd "Supabase CLI version" npx --no-install supabase --version
run_cmd "Supabase status" npx --no-install supabase status

run_cmd "Docker version" docker --version
run_cmd "Docker info" docker info
run_cmd "Docker ps" docker ps --format "table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}"
run_cmd "Docker system df" docker system df

section "Supabase/Docker relevant logs"
python3 - "$TIMEOUT_SECONDS" "$LOG_TAIL_LINES" <<'PY'
import re
import subprocess
import sys

timeout = int(sys.argv[1])
tail = sys.argv[2]
patterns = re.compile(r"(supabase|okey|kong|postgrest|realtime|auth|studio|storage|db)", re.I)
try:
    proc = subprocess.run(
        ["docker", "ps", "--format", "{{.Names}}"],
        text=True,
        capture_output=True,
        timeout=timeout,
    )
except subprocess.TimeoutExpired:
    print(f"TIMEOUT after {timeout}s: docker ps --format {{.Names}}")
    raise SystemExit(0)
except FileNotFoundError as exc:
    print(f"MISSING: {exc}")
    raise SystemExit(0)

names = [line.strip() for line in proc.stdout.splitlines() if patterns.search(line)]
if not names:
    print("(no matching running containers or docker ps returned none)")
    raise SystemExit(0)

for name in names:
    print(f"\n---- logs: {name} ----")
    try:
        logs = subprocess.run(
            ["docker", "logs", "--tail", tail, name],
            text=True,
            capture_output=True,
            timeout=timeout,
        )
        output = (logs.stdout or "") + (logs.stderr or "")
        print(output.rstrip() or "(no logs)")
    except subprocess.TimeoutExpired:
        print(f"TIMEOUT after {timeout}s: docker logs {name}")
PY

section "Local endpoint probes"
python3 - "$TIMEOUT_SECONDS" <<'PY'
from pathlib import Path
import os
import subprocess
import sys

timeout = int(sys.argv[1])
env = {}
for raw in Path(".env.local").read_text().splitlines() if Path(".env.local").exists() else []:
    if "=" in raw and not raw.strip().startswith("#"):
        k, v = raw.split("=", 1)
        env[k] = v

base = env.get("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321").rstrip("/")
urls = [
    ("Kong root", base),
    ("REST root", f"{base}/rest/v1/"),
    ("Auth health", f"{base}/auth/v1/health"),
]
for label, url in urls:
    print(f"-- {label}: {url}")
    try:
        proc = subprocess.run(
            ["curl", "-sS", "-i", "--max-time", "4", url],
            text=True,
            capture_output=True,
            timeout=timeout,
        )
        first_lines = "\n".join(((proc.stdout or "") + (proc.stderr or "")).splitlines()[:12])
        print(first_lines or f"(no output, exit {proc.returncode})")
    except FileNotFoundError:
        print("curl missing")
    except subprocess.TimeoutExpired:
        print(f"TIMEOUT after {timeout}s")
PY

section "Notes"
cat <<'EOF'
This script is read-only. It does not run db reset, docker prune, or remove volumes.
If Docker commands time out, fix Docker Desktop/resource pressure before debugging game code.
EOF
