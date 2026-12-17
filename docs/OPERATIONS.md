# Operations runbook

This is the operator checklist for the optional private online instance. Local/desktop users
do not need any of this.

## Start, stop and redeploy

```bash
cd deploy/gcp

# Rebuild images and recreate/update Cloud Run
./deploy.sh

# Stop Cloud Run only, keeping Firestore and Artifact Registry
terraform destroy \
  -target=google_cloud_run_v2_service_iam_member.server_public \
  -target=google_cloud_run_v2_service_iam_member.analyzer_invoker \
  -target=google_cloud_run_v2_service_iam_member.analyzer_worker_invoker \
  -target=google_cloud_run_v2_job_iam_member.analysis_executor \
  -target=google_service_account_iam_member.server_can_run_analysis_worker \
  -target=google_cloud_run_v2_job.analysis \
  -target=google_cloud_run_v2_service.server \
  -target=google_cloud_run_v2_service.analyzer
```

A redeploy creates a new Cloud Run URL if the services were deleted. Update the OAuth client's
authorized JavaScript origins when that happens.

## Health

```bash
URL="$(terraform output -raw service_url)"
curl -fsS "$URL/api/health"
curl -fsS "$URL/api/config"
```

`/api/health` checks the analyzer. `/api/config` reports whether the cloud library and the
YouTube extractor are enabled.

## Logs

Worker failures are logged with the job ID and error code:

```bash
gcloud logging read \
  'resource.type="cloud_run_job" AND resource.labels.job_name="chordifree-analysis" AND textPayload:"[analysis-worker]"' \
  --limit=50 --format='value(timestamp,textPayload)'
```

Other useful filters:

```bash
# Account deletions
gcloud logging read \
  'resource.type="cloud_run_revision" AND resource.labels.service_name="chordifree-server" AND textPayload:"[account]"' \
  --limit=20 --format='value(timestamp,textPayload)'

# Server errors
gcloud logging read \
  'resource.type="cloud_run_revision" AND resource.labels.service_name="chordifree-server" AND severity>=ERROR' \
  --limit=50 --format='value(timestamp,textPayload)'

# Analyzer
gcloud logging read \
  'resource.type="cloud_run_revision" AND resource.labels.service_name="chordifree-analyzer"' \
  --limit=50 --format='value(timestamp,textPayload)'
```

## Metrics, traces and alerts

Terraform creates an email channel, a log-based analysis-failure alert, a Cloud Run 5xx alert
and an uptime check for `/api/health`. Verify the email channel in **Monitoring → Alerting →
Notification channels**.

The server sends OTLP traces to `telemetry.googleapis.com` when `OTEL_ENABLED=true` (the
Terraform default). The service account needs `roles/telemetry.writer`; the stack enables the
Telemetry and Cloud Trace APIs. Open **Trace Explorer** to inspect requests to the API and
outbound calls to the analyzer/extractor.

Useful commands:

```bash
# Active alert policies
gcloud monitoring policies list --project "$(terraform output -raw project_id)" \
  --format='table(displayName,enabled)'

# Recent traces (Trace Explorer link)
echo "https://console.cloud.google.com/traces/list?project=$(terraform output -raw project_id)"
```

## Firestore backup and restore

Terraform creates a bucket (`firestore_backup_bucket` output) and a Cloud Scheduler job that
exports every Firestore collection daily at 03:00 UTC under the `<name_prefix>` prefix. The
bucket lifecycle deletes backups older than `firestore_backup_retention_days` (default 30).
Check the scheduler and the latest export:

```bash
# Run from the repository root
gcloud scheduler jobs describe "$(terraform -chdir=deploy/gcp output -raw firestore_backup_job)" \
  --location "$(terraform -chdir=deploy/gcp output -raw region)"
gcloud storage ls "gs://$(terraform -chdir=deploy/gcp output -raw firestore_backup_bucket)/$(terraform -chdir=deploy/gcp output -raw firestore_backup_prefix)" | tail
```

The scheduler job retries transient failures, and a Cloud Monitoring alert emails the operator
when the job reports an error.

For an extra export before risky changes:

```bash
cd deploy/gcp
./backup-firestore.sh gs://$(terraform output -raw firestore_backup_bucket)/$(terraform output -raw firestore_backup_prefix)/$(date -u +%Y-%m-%dT%H-%M-%SZ)

# Restore from an export prefix (replace the timestamp directory printed by the export)
gcloud firestore import gs://<bucket>/<prefix>/<timestamp> \
  --project "$(terraform output -raw project_id)" \
  --database "$(terraform output -raw firestore_database)"
```

## Data deletion runbook

- User libraries live in `chordifree_users/{uid}` and the allowlist in `chordifree_access/{email}`.
  Expiring collections (`chordifree_analysis`, `chordifree_analysis_log`,
  `chordifree_analysis_jobs`, `chordifree_analysis_quota`, `chordifree_analysis_inputs`) carry a
  Firestore TTL; backups kept by the scheduled export expire with the bucket lifecycle.
- A user can delete their cloud library from the account menu; non-administrators also lose
  allowlist access. The local device copy is not touched.
- To remove an administrator or revoke access without a sign-in, delete their
  `chordifree_access/{email}` document (or remove them from `admin_emails` and re-apply) and
  delete `chordifree_users/{uid}` from the Firestore console if their library must go too.
- For a full data wipe, disable the Cloud Scheduler backup job and delete the bucket objects
  first if backups must not survive, then delete the collections or the Firestore database.
  `terraform destroy` keeps the database (`deletion_policy = "ABANDON"`); deleting the
  database explicitly requires changing that policy or using the console.

## Terraform state

The state lives in a versioned GCS bucket. `deploy/gcp/deploy.sh` runs
`bootstrap-state.sh` when `backend.tf` is missing, which creates
`gs://<project_id>-<name_prefix>-tfstate` in the stack region if needed, enables object
versioning and writes `backend.tf`. A first run with a local `terraform.tfstate` migrates it
to the bucket. Override the target with `TFSTATE_BUCKET` and `TFSTATE_PREFIX`.

To roll back to the state that matched a previous deployment, list the object versions and
push the chosen generation:

```bash
cd deploy/gcp

gcloud storage ls --all-versions "gs://<bucket>/chordifree/default.tfstate"
gcloud storage cp "gs://<bucket>/chordifree/default.tfstate#<generation>" ./default.tfstate.old
# The old state has a lower serial than the current one, so Terraform requires -force.
terraform state push -force ./default.tfstate.old
rm ./default.tfstate.old
```

Keep `terraform.tfstate`, `terraform.tfvars` and `backend.tf` out of Git. They can contain the
OAuth client ID, administrator emails and the extractor token.

## YouTube extractor

The full Raspberry Pi installation, headless boot files, Tailscale Funnel, Cloudflare named
tunnel and token rotation are documented in
[`RASPBERRY_PI_EXTRACTOR.md`](RASPBERRY_PI_EXTRACTOR.md).

On the Pi:

```bash
sudo systemctl status chordifree-extractor
sudo journalctl -u chordifree-extractor -f
curl -fsS http://127.0.0.1:8010/health
```

If it is offline, YouTube analysis fails with `EXTRACTOR_UNAVAILABLE`; audio uploads still
work. Rotate `EXTRACTOR_TOKEN` in `/etc/chordifree-extractor.env` and `terraform.tfvars`, then
restart the Pi service and re-apply Terraform.

## Analysis cache

Completed YouTube analyses are stored in Firestore in `chordifree_analysis`, keyed by
`videoId + analyzerVersion`. A repeated analysis returns the stored result without calling the
extractor, and the YouTube search results mark those videos as **Analyzed**. The document has
a 90-day `expiresAt` TTL and is removed automatically. Clicking **Reanalyze** sends
`force: true` and bypasses the cache, replacing the stored result.

The cache stores only chords, beats and analysis metadata; it never stores audio.

## Analysis activity

Every completed analysis is recorded in `chordifree_analysis_log` with the account that
started it (`uid`, email and nickname), the source, the YouTube title or uploaded filename,
the duration, the chord count and the analyzer version. Administrators see the newest 100
entries in **Administration → Recent analyses**. Entries expire after 90 days and are
deleted when the account is deleted. Cache hits are not logged again because no new analysis
ran.

## Collaborative songs

In online mode, **More actions → Collaborate** shares a song and copies a link. The instances
keep:

- `chordifree_shared/{shareId}`: owner, original song ID, current revision and timestamps.
- `chordifree_shared/{shareId}/revisions/{revisionId}`: one song snapshot per save with the
  author UID, nickname and date. The latest 100 revisions are kept.
- `chordifree_profiles/{uid}`: the nickname shown on revisions. Without it, the server falls
  back to the Google name.

Every signed-in account on the allowlist with the link can open the shared song and publish
a version. A save sends the revision it was based on; if someone saved first, the API answers
`409 CONFLICT` and the client reloads the history instead of overwriting. Loading an older
version publishes it as a new revision, so the history is never rewritten. No audio is
stored.

Deleting an account removes the shares it owns, its nickname and its library; versions it
published in shares owned by other users remain there with its nickname.

Abuse limits: share identifiers are 128-bit random hex, reads are limited to 120 per minute
per account, writes to 40, each account owns at most 200 shares and one snapshot cannot
exceed 256 KB. The cloud library sync and the account-deletion route have their own rate
limits, and the analysis activity feed is administrator-only.

## Stems plugin (desktop)

The desktop build can run an optional local separation plugin from
`STEMS_PLUGIN_DIR`, or use a remote service configured with `STEMS_SERVICE_URL`.
It is disabled by default, the server never downloads or updates it, and the
hosted Cloud Run instance reports `available: false` unless a service is
configured. The desktop build installs the plugin from `#/stems`: it creates a
virtualenv in the app data folder and downloads CPU PyTorch, Demucs and the
model on first use. The installer is local-only; the hosted instance never
exposes it. When the plugin declares `transcribe`, the API also serves the
notes at `/api/stems/jobs/:id/notes/:stem` and the song view offers a MIDI built
from the separated bass and drums.

Completed separations are cached under `$TEMP_DIR/stems-cache` (20 entries /
2 GB, oldest evicted first) and jobs keep running in the background when the
user changes songs. Users can cancel jobs, audition a cached mix or a single
stem and clear the cache from `#/stems` (**Pistas** in the header). The manifest, security model, API,
cache and mixer are documented in [`STEMS_PLUGIN.md`](STEMS_PLUGIN.md).

## Access and OAuth

- Add/remove accounts in `#/admin`. Administrators come from `ADMIN_EMAILS`.
- Removing an account blocks future sign-ins but does not delete its library.
- Users can delete their own cloud library from the account menu.
- Keep the OAuth authorized JavaScript origins in sync with the Cloud Run/custom-domain URL.
- If the OAuth consent screen is in Testing, add every allowed account as a test user.

## Cost and budget

- Check **Billing → Budgets & alerts** and the Cloud Run metrics.
- The API uses request-based billing; analysis workers run as on-demand Cloud Run Jobs.
- Job CPU and memory still count toward the Cloud Run free tier while analyses are running.
- Artifact Registry keeps the last three images. Lower `keep_count` in `main.tf` if needed.
- Use a Cloud Run spend cap if you want Cloud Run to pause after a monthly cost threshold.

## Incident checklist

1. Check `/api/health` and `/api/config`.
2. Check the API, analyzer and Cloud Run Job worker logs with the filters above.
3. If only YouTube fails, inspect the extractor or use audio upload.
4. If authentication fails, verify the OAuth origin, client ID and allowlist.
5. If Firestore fails, check quotas, IAM and the database name.
6. Before destructive changes, export Firestore and back up the Terraform state.
