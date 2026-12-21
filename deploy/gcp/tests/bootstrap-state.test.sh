#!/usr/bin/env bash
# Exercises bootstrap-state.sh with fake gcloud and terraform binaries.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

cp "$ROOT/bootstrap-state.sh" "$TMP/"
cat > "$TMP/terraform.tfvars" <<'EOF'
project_id = "demo-proj"
region     = "europe-west1"
EOF

mkdir -p "$TMP/bin"
cat > "$TMP/bin/gcloud" <<'EOF'
#!/usr/bin/env bash
printf 'gcloud %s\n' "$*" >> "$LOGFILE"
if [[ "$*" == *"buckets describe"* && -n "${FAKE_BUCKET_MISSING:-}" ]]; then
  exit 1
fi
exit 0
EOF
cat > "$TMP/bin/terraform" <<'EOF'
#!/usr/bin/env bash
printf 'terraform %s\n' "$*" >> "$LOGFILE"
exit 0
EOF
chmod +x "$TMP/bin/gcloud" "$TMP/bin/terraform"

LOG="$TMP/calls.log"
assert_log() {
  if ! grep -Fq -- "$1" "$LOG"; then
    echo "Expected call not found: $1" >&2
    cat "$LOG" >&2
    exit 1
  fi
}

# First run: the bucket does not exist, so the script creates it, enables
# versioning, writes backend.tf and migrates any local state.
: > "$LOG"
LOGFILE="$LOG" FAKE_BUCKET_MISSING=1 PATH="$TMP/bin:$PATH" \
  bash "$TMP/bootstrap-state.sh" >/dev/null
assert_log "gcloud storage buckets describe gs://demo-proj-chordifree-tfstate --project demo-proj"
assert_log "gcloud storage buckets create gs://demo-proj-chordifree-tfstate --project demo-proj --location europe-west1 --uniform-bucket-level-access --default-storage-class=STANDARD --public-access-prevention"
assert_log "gcloud storage buckets update gs://demo-proj-chordifree-tfstate --project demo-proj --versioning --public-access-prevention"
assert_log "terraform init -input=false -migrate-state -force-copy"
grep -Fq 'bucket = "demo-proj-chordifree-tfstate"' "$TMP/backend.tf"
grep -Fq 'prefix = "chordifree"' "$TMP/backend.tf"

# Second run: the bucket already exists and the script must not recreate it.
: > "$LOG"
LOGFILE="$LOG" PATH="$TMP/bin:$PATH" bash "$TMP/bootstrap-state.sh" >/dev/null
if grep -Fq "buckets create" "$LOG"; then
  echo "The existing bucket should not be recreated" >&2
  cat "$LOG" >&2
  exit 1
fi
assert_log "gcloud storage buckets update gs://demo-proj-chordifree-tfstate --project demo-proj --versioning"

# Overrides pick a custom bucket and prefix even when backend.tf already exists.
: > "$LOG"
LOGFILE="$LOG" TFSTATE_BUCKET=custom-state TFSTATE_PREFIX=team PATH="$TMP/bin:$PATH" \
  bash "$TMP/bootstrap-state.sh" >/dev/null
assert_log "gcloud storage buckets describe gs://custom-state --project demo-proj"
grep -Fq 'bucket = "custom-state"' "$TMP/backend.tf"
grep -Fq 'prefix = "team"' "$TMP/backend.tf"

# Without overrides, an existing backend.tf is preserved.
: > "$LOG"
LOGFILE="$LOG" PATH="$TMP/bin:$PATH" bash "$TMP/bootstrap-state.sh" >/dev/null
assert_log "gcloud storage buckets describe gs://custom-state --project demo-proj"
grep -Fq 'bucket = "custom-state"' "$TMP/backend.tf"

# An empty local state left behind after a migration is harmless.
: > "$TMP/terraform.tfstate"
LOGFILE="$LOG" PATH="$TMP/bin:$PATH" bash "$TMP/bootstrap-state.sh" >/dev/null
rm "$TMP/terraform.tfstate"

# A local state must not overwrite existing remote state.
echo '{}' > "$TMP/terraform.tfstate"
if LOGFILE="$LOG" PATH="$TMP/bin:$PATH" bash "$TMP/bootstrap-state.sh" >/dev/null 2>&1; then
  echo "The script should refuse to overwrite remote state with a local state" >&2
  exit 1
fi
rm "$TMP/terraform.tfstate"

echo "bootstrap-state.sh tests passed"
