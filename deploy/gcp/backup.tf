data "google_project" "current" {
  project_id = var.project_id
}

# Daily Firestore exports land here; the lifecycle rule bounds retention.
resource "google_storage_bucket" "firestore_backups" {
  project                     = var.project_id
  name                        = "${var.project_id}-${var.name_prefix}-backup"
  location                    = var.region
  storage_class               = "STANDARD"
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  labels                      = local.common_labels

  lifecycle_rule {
    condition {
      age = var.firestore_backup_retention_days
    }
    action {
      type = "Delete"
    }
  }

  depends_on = [google_project_service.services]
}

resource "google_service_account" "firestore_backup" {
  project      = var.project_id
  account_id   = "${var.name_prefix}-backup"
  display_name = "Chordifree Firestore backup"

  depends_on = [google_project_service.services]
}

resource "google_project_iam_member" "firestore_backup_export" {
  project = var.project_id
  role    = "roles/datastore.importExportAdmin"
  member  = "serviceAccount:${google_service_account.firestore_backup.email}"
}

resource "google_storage_bucket_iam_member" "firestore_backup_writer" {
  bucket = google_storage_bucket.firestore_backups.name
  role   = "roles/storage.objectAdmin"
  member = "serviceAccount:${google_service_account.firestore_backup.email}"
}

resource "google_storage_bucket_iam_member" "firestore_backup_bucket_reader" {
  bucket = google_storage_bucket.firestore_backups.name
  role   = "roles/storage.legacyBucketReader"
  member = "serviceAccount:${google_service_account.firestore_backup.email}"
}

# Cloud Scheduler's service agent mints the OAuth token used by the HTTP target.
resource "google_service_account_iam_member" "firestore_backup_scheduler" {
  service_account_id = google_service_account.firestore_backup.name
  role               = "roles/iam.serviceAccountTokenCreator"
  member             = "serviceAccount:service-${data.google_project.current.number}@gcp-sa-cloudscheduler.iam.gserviceaccount.com"
}

# Daily export of every Firestore collection to the backup bucket.
resource "google_cloud_scheduler_job" "firestore_backup" {
  project          = var.project_id
  region           = var.region
  name             = "${var.name_prefix}-firestore-backup"
  description      = "Daily Firestore export to gs://${google_storage_bucket.firestore_backups.name}/${var.name_prefix}"
  schedule         = "0 3 * * *"
  time_zone        = "UTC"
  attempt_deadline = "600s"

  retry_config {
    retry_count          = 5
    max_retry_duration   = "1800s"
    min_backoff_duration = "5s"
    max_backoff_duration = "3600s"
    max_doublings        = 5
  }

  http_target {
    http_method = "POST"
    uri         = "https://firestore.googleapis.com/v1/projects/${var.project_id}/databases/${var.firestore_database}:exportDocuments"
    headers = {
      "Content-Type" = "application/json"
    }
    body = base64encode(jsonencode({
      outputUriPrefix = "gs://${google_storage_bucket.firestore_backups.name}/${var.name_prefix}"
    }))
    oauth_token {
      service_account_email = google_service_account.firestore_backup.email
      scope                 = "https://www.googleapis.com/auth/cloud-platform"
    }
  }

  depends_on = [
    google_project_service.services,
    google_project_iam_member.firestore_backup_export,
    google_storage_bucket_iam_member.firestore_backup_writer,
    google_storage_bucket_iam_member.firestore_backup_bucket_reader,
    google_service_account_iam_member.firestore_backup_scheduler,
  ]
}
