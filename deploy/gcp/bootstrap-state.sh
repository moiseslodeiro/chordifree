#!/usr/bin/env bash
# Create a versioned GCS bucket for Terraform state, write backend.tf and point
# Terraform at it. deploy.sh runs this automatically when backend.tf is missing;
# it is also safe to run by hand before the first deploy.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")"

for command in gcloud terraform; do
  if ! command -v "$command" >/dev/null 2>&1; then
    echo "Missing $command. Install it and authenticate with gcloud before deploying." >&2
    exit 1
  fi
done

if [[ ! -f terraform.tfvars ]]; then
  echo "Copy terraform.tfvars.example to terraform.tfvars and fill in the values." >&2
  exit 1
fi

tfvars_value() {
  local key="$1"
  sed -nE "s/^[[:space:]]*${key}[[:space:]]*=[[:space:]]*\"([^\"]*)\".*/\\1/p" terraform.tfvars | head -n 1
}

PROJECT_ID="${PROJECT_ID:-$(tfvars_value project_id)}"
if [[ -z "$PROJECT_ID" ]]; then
  echo "Could not read project_id from terraform.tfvars. Add it or set PROJECT_ID." >&2
  exit 1
fi

REGION="${REGION:-$(tfvars_value region)}"
REGION="${REGION:-europe-west1}"

NAME_PREFIX="${NAME_PREFIX:-$(tfvars_value name_prefix)}"
NAME_PREFIX="${NAME_PREFIX:-chordifree}"

if [[ -z "${TFSTATE_BUCKET:-}" && -z "${TFSTATE_PREFIX:-}" && -f backend.tf ]]; then
  existing_bucket="$(sed -nE 's/.*bucket[[:space:]]*=[[:space:]]*"([^"]+)".*/\1/p' backend.tf | head -n 1)"
  existing_prefix="$(sed -nE 's/.*prefix[[:space:]]*=[[:space:]]*"([^"]+)".*/\1/p' backend.tf | head -n 1)"
  BUCKET="${existing_bucket:-${PROJECT_ID}-${NAME_PREFIX}-tfstate}"
  PREFIX="${existing_prefix:-${NAME_PREFIX}}"
else
  BUCKET="${TFSTATE_BUCKET:-${PROJECT_ID}-${NAME_PREFIX}-tfstate}"
  PREFIX="${TFSTATE_PREFIX:-${NAME_PREFIX}}"
fi

if ! gcloud storage buckets describe "gs://${BUCKET}" --project "$PROJECT_ID" >/dev/null 2>&1; then
  echo "Creating Terraform state bucket gs://${BUCKET} in ${REGION}"
  gcloud storage buckets create "gs://${BUCKET}" \
    --project "$PROJECT_ID" \
    --location "$REGION" \
    --uniform-bucket-level-access \
    --default-storage-class=STANDARD \
    --public-access-prevention
fi

# Object versioning keeps the previous state file so an accidental apply can be
# rolled back to the state that matched the deployed resources. Public access
# prevention is enforced on reuse too.
gcloud storage buckets update "gs://${BUCKET}" \
  --project "$PROJECT_ID" \
  --versioning \
  --public-access-prevention >/dev/null

cat > backend.tf <<EOF
terraform {
  backend "gcs" {
    bucket = "${BUCKET}"
    prefix = "${PREFIX}"
  }
}
EOF
echo "Wrote backend.tf for gs://${BUCKET}/${PREFIX}"

# Never let a stale local state overwrite an existing remote state silently.
if [[ -f terraform.tfstate ]] && gcloud storage ls "gs://${BUCKET}/${PREFIX}/default.tfstate" >/dev/null 2>&1; then
  echo "Both ./terraform.tfstate and gs://${BUCKET}/${PREFIX}/default.tfstate exist." >&2
  echo "Move the local state aside if it is stale, or remove the remote state if it is the old copy." >&2
  exit 1
fi

# Migrates a local terraform.tfstate to the bucket on the first run; with no
# local state this only initializes the remote backend.
terraform init -input=false -migrate-state -force-copy
