# Chordifree 0.7.1

A first-visit guide inside songs and accessibility regression checks.

## Highlights

- **First-visit song guide**: a dismissible quick-start card explains playing from the grid,
  marking A/B for practice and opening the shortcuts or chord editor. Dismissal is remembered
  locally so the guide appears only once.
- **Accessibility checks**: added end-to-end checks for the skip-to-content link and for
  keeping Home and the song view within the viewport at 200 % zoom.

## Upgrade notes

- No data migration is needed: existing songs, setlists, practice sessions, preferences and
  caches keep working.
- No new runtime dependencies.

## Web

The public build at <https://moiseslodeiro.github.io/chordifree/> remains local-only.
Online mode is available when the API and Google OAuth are configured.

## Desktop

The installers are built from the tagged commit. They bundle the local analyzer, ffmpeg and the
ONNX models; the stems plugin is not bundled, see `docs/STEMS_PLUGIN.md`.

### Windows

- Download `chordifree-0.7.1-setup.exe`.
- Verify `SHA256SUMS.txt` before running it.
- SmartScreen: **More info → Run anyway**.
- Guide: <https://github.com/moiseslodeiro/chordifree/blob/main/docs/WINDOWS_INSTALL.md>

### macOS

- Apple Silicon: `chordifree-0.7.1-arm64.dmg`
- Verify `SHA256SUMS.txt` before opening it.
- The app is ad-hoc signed, not notarized. If Gatekeeper blocks it, open **System
  Settings → Privacy & Security → Open Anyway**.
- Guide: <https://github.com/moiseslodeiro/chordifree/blob/main/docs/MACOS_INSTALL.md>

### Linux

- `chordifree-0.7.1-x86_64.AppImage` or `chordifree-0.7.1-amd64.deb`
- Verify `SHA256SUMS.txt` before installing it.
- The AppImage may need FUSE (`libfuse2` or `libfuse2t64`); the `.deb` installs with `apt`.
- Guide: <https://github.com/moiseslodeiro/chordifree/blob/main/docs/LINUX_INSTALL.md>

Code signing, notarization and automatic installation of updates are not available yet.

# Chordifree 0.7.0

Batch YouTube imports, a tighter home screen, cloud-scale server operations with Firestore
backups, upgraded build tooling and a clean lint baseline.

## Highlights

- **Batch YouTube queue**: paste several links in Home, analyze them one by one, save each result
  directly to the library, retry failed items individually, and cancel or resume the queue.
- **Home polish**: a more compact tool-first layout, a simpler how-it-works list and a localized
  product tagline in the footer.
- **Cloud operations**: the API can scale beyond one instance by preparing temporary audio on
  demand, Terraform can bootstrap a versioned GCS state bucket, and daily Firestore exports with
  lifecycle retention and a restore runbook are available.
- **Build and tooling**: upgraded to Vite 8, `@vitejs/plugin-react` 6, concurrently 10, FastAPI
  0.168 and Uvicorn 0.56, plus minor dependency updates. `setup-terraform` now runs on Node 24.
- **Code health**: all ESLint complexity warnings were removed by extracting focused helpers and
  subcomponents, with no behavior changes.

## Upgrade notes

- No data migration is needed: existing songs, setlists, analysis jobs, practice sessions and
  caches keep working.
- `server_max_instances` controls Cloud Run API scaling (default 2); set it to 1 to preserve the
  previous single-instance behavior.
- Terraform state can be bootstrapped into a versioned GCS bucket with
  `deploy/gcp/bootstrap-state.sh`; existing local state keeps working.
- No new runtime dependencies.

## Web

The public build at <https://moiseslodeiro.github.io/chordifree/> remains local-only.
Online mode is available when the API and Google OAuth are configured.

## Desktop

The installers are built from the tagged commit. They bundle the local analyzer, ffmpeg and the
ONNX models; the stems plugin is not bundled, see `docs/STEMS_PLUGIN.md`.

### Windows

- Download `chordifree-0.7.0-setup.exe`.
- Verify `SHA256SUMS.txt` before running it.
- SmartScreen: **More info → Run anyway**.
- Guide: <https://github.com/moiseslodeiro/chordifree/blob/main/docs/WINDOWS_INSTALL.md>

### macOS

- Apple Silicon: `chordifree-0.7.0-arm64.dmg`
- Verify `SHA256SUMS.txt` before opening it.
- The app is ad-hoc signed, not notarized. If Gatekeeper blocks it, open **System
  Settings → Privacy & Security → Open Anyway**.
- Guide: <https://github.com/moiseslodeiro/chordifree/blob/main/docs/MACOS_INSTALL.md>

### Linux

- `chordifree-0.7.0-x86_64.AppImage` or `chordifree-0.7.0-amd64.deb`
- Verify `SHA256SUMS.txt` before installing it.
- The AppImage may need FUSE (`libfuse2` or `libfuse2t64`); the `.deb` installs with `apt`.
- Guide: <https://github.com/moiseslodeiro/chordifree/blob/main/docs/LINUX_INSTALL.md>

Code signing, notarization and automatic installation of updates are not available yet.

# Chordifree 0.6.0

Practice shortcuts, a stem mixer that remembers its settings and exports a WAV mix, direct
timeline editing, cloud-synced preferences and more reliable analyses.

## Highlights

- **Practice shortcuts**: `Space` plays or pauses (respecting the A-B loop), arrows seek five
  seconds, `Shift` + arrows move between bars, `[` and `]` mark A/B on the current bar, `R`
  repeats the bar, `L` toggles the loop, `M` toggles the metronome, `Home` returns to the start
  and `?` opens the shortcut list from the transport.
- **Resume and persistence**: the metronome, loop range and the last playback position are
  remembered per song; the position resumes on the next visit. The stem mixer remembers volume,
  mute and solo per song too.
- **Direct timeline editing**: in edit mode a proportional timeline shows every segment. Drag a
  divider or nudge it with the arrow keys; one drag is one undo step.
- **Stem mixer and export**: solo and mute any stem while the mix plays, and download the current
  mix as a stereo 16-bit WAV file rendered on the device.
- **Cloud preferences**: presentation preferences (notation, transpose, chord reduction,
  instrument, grid view, theme and language) sync with the cloud library and merge on conflicts.
- **Reanalysis and resilience**: reanalysis shows progress and can be cancelled from the song
  header; polling retries transient network or server failures before failing.
- **Accessibility details**: skip-to-content link, reduced-motion support, an analyze action in
  the empty library, and analyzer engine details tucked into a technical disclosure.

## Upgrade notes

- No data migration is needed: existing songs, setlists, analysis jobs and caches keep working.
- Cloud preferences are stored on the account library document; older clients keep working and
  simply omit the field until they update.
- No new runtime dependencies.

## Web

The public build at <https://moiseslodeiro.github.io/chordifree/> remains local-only.
Online mode is available when the API and Google OAuth are configured.

## Desktop

The installers are built from the tagged commit. They bundle the local analyzer, ffmpeg and the
ONNX models; the stems plugin is not bundled, see `docs/STEMS_PLUGIN.md`.

### Windows

- Download `chordifree-0.6.0-setup.exe`.
- Verify `SHA256SUMS.txt` before running it.
- SmartScreen: **More info → Run anyway**.
- Guide: <https://github.com/moiseslodeiro/chordifree/blob/main/docs/WINDOWS_INSTALL.md>

### macOS

- Apple Silicon: `chordifree-0.6.0-arm64.dmg`
- Verify `SHA256SUMS.txt` before opening it.
- The app is ad-hoc signed, not notarized. If Gatekeeper blocks it, open **System
  Settings → Privacy & Security → Open Anyway**.
- Guide: <https://github.com/moiseslodeiro/chordifree/blob/main/docs/MACOS_INSTALL.md>

### Linux

- `chordifree-0.6.0-x86_64.AppImage` or `chordifree-0.6.0-amd64.deb`
- Verify `SHA256SUMS.txt` before installing it.
- The AppImage may need FUSE (`libfuse2` or `libfuse2t64`); the `.deb` installs with `apt`.
- Guide: <https://github.com/moiseslodeiro/chordifree/blob/main/docs/LINUX_INSTALL.md>

Code signing, notarization and automatic installation of updates are not available yet.

# Chordifree 0.5.5

Sticky transport, a quieter and more accessible session sheet, chord reduction that keeps
chords at their real times, and stems ready out of the box in local mode.

## Highlights

- **Sticky transport**: the play/seek/position bar stays visible while scrolling a long sheet
  and now sits below the song actions menu, which no longer opens behind the timeline.
- **No jump on open**: opening a song no longer auto-scrolls to the timeline before playback;
  the initial active row is shown without moving the page.
- **Chord reduction keeps positions**: normal and maximum reduction keep every remaining chord
  at its original start and end time, so reducing passing chords no longer shifts labels to
  earlier beats; maximum reduction keeps the dominant chord and its leading chord at their
  original spans instead of rebuilding a bar.
- **Accessibility and details**: the meter selector shows a visible focus ring, section rename
  inputs have an accessible name, summaries and footer links meet a 24 px target, functional
  mono labels are larger, the theme-aware logo is a single sized image, and the unknown-error
  message gives a cause and a next step.
- **Local stems by default**: local mode uses `~/.local/share/chordifree/stems` with the bundled
  `services/stems-plugin` source, so **Stems** appears in the header and the install card on
  YouTube songs without extra environment variables. `STEMS_*` overrides still win.

## Upgrade notes

- No data migration is needed: existing songs, setlists, analysis jobs and caches keep working.
- Local web installs now default the stems installer to `~/.local/share/chordifree/stems`;
  existing plugin folders and `STEMS_PLUGIN_DIR` / `STEMS_SETUP_DIR` / `STEMS_PLUGIN_SOURCE`
  values take precedence. The first install still downloads the Demucs weights.
- No new runtime dependencies.

## Web

The public build at <https://moiseslodeiro.github.io/chordifree/> remains local-only.
Online mode is available when the API and Google OAuth are configured.

## Desktop

The installers are built from the tagged commit. They bundle the local analyzer, ffmpeg and the
ONNX models; the stems plugin is not bundled, see `docs/STEMS_PLUGIN.md`.

### Windows

- Download `chordifree-0.5.5-setup.exe`.
- Verify `SHA256SUMS.txt` before running it.
- SmartScreen: **More info → Run anyway**.
- Guide: <https://github.com/moiseslodeiro/chordifree/blob/main/docs/WINDOWS_INSTALL.md>

### macOS

- Apple Silicon: `chordifree-0.5.5-arm64.dmg`
- Verify `SHA256SUMS.txt` before opening it.
- The app is ad-hoc signed, not notarized. If Gatekeeper blocks it, open **System
  Settings → Privacy & Security → Open Anyway**.
- Guide: <https://github.com/moiseslodeiro/chordifree/blob/main/docs/MACOS_INSTALL.md>

### Linux

- `chordifree-0.5.5-x86_64.AppImage` or `chordifree-0.5.5-amd64.deb`
- Verify `SHA256SUMS.txt` before running it.
- The AppImage may need FUSE (`libfuse2` or `libfuse2t64`); the `.deb` installs with `apt`.
- Guide: <https://github.com/moiseslodeiro/chordifree/blob/main/docs/LINUX_INSTALL.md>

Code signing, notarization and automatic installation of updates are not available yet.

# Chordifree 0.5.4

Play controls where they belong on phones and tablets, plus a documented origin for hosted
instances and the current dependency set.

## Highlights

- **Mobile and tablet transport**: below the `lg` breakpoint the play/pause button sits at the
  right end of the same row as the timeline text and the seek bar, and below `sm` it switches to
  an icon-only button. The desktop layout is unchanged.
- **Hosted origin**: `CORS_ORIGIN` is documented as required in hosted deployments and Terraform
  passes it to Cloud Run. Writes from the instance's own public URL now pass the same-origin
  guard; foreign origins and cross-site requests keep returning `403`.
- **Dependencies**: `express-rate-limit` 8.7.5, with an IPv6-aware key so anonymous clients behind
  the same IPv6 prefix no longer share a bucket; uvicorn 0.55.0 and httpx 0.29.0 in the analyzer;
  ESLint 10.16.0 and the latest minor npm and type updates.

## Upgrade notes

- Hosted deployments must set `cors_origin` in `deploy/gcp/terraform.tfvars` to the public URL
  (Cloud Run URL or custom domain) before running `deploy/gcp/deploy.sh`. Local and desktop mode
  keep defaulting to `http://localhost:5173`.
- No data migration is needed: existing songs, analysis jobs and caches keep working.
- Vite 8, `@vitejs/plugin-react` 6 and numpy 2.5 are not part of this release; they need the
  coordinated upgrades tracked separately.

## Web

The public build at <https://moiseslodeiro.github.io/chordifree/> remains local-only.
Online mode is available when the API and Google OAuth are configured.

## Desktop

The installers are built from the tagged commit. They bundle the local analyzer, ffmpeg and the
ONNX models; the stems plugin is not bundled, see `docs/STEMS_PLUGIN.md`.

### Windows

- Download `chordifree-0.5.4-setup.exe`.
- Verify `SHA256SUMS.txt` before running it.
- SmartScreen: **More info → Run anyway**.
- Guide: <https://github.com/moiseslodeiro/chordifree/blob/main/docs/WINDOWS_INSTALL.md>

### macOS

- Apple Silicon: `chordifree-0.5.4-arm64.dmg`
- Verify `SHA256SUMS.txt` before opening it.
- The app is ad-hoc signed, not notarized. If Gatekeeper blocks it, open **System
  Settings → Privacy & Security → Open Anyway**.
- Guide: <https://github.com/moiseslodeiro/chordifree/blob/main/docs/MACOS_INSTALL.md>

### Linux

- `chordifree-0.5.4-x86_64.AppImage` or `chordifree-0.5.4-amd64.deb`
- Verify `SHA256SUMS.txt` before running it.
- The AppImage may need FUSE (`libfuse2` or `libfuse2t64`); the `.deb` installs with `apt`.
- Guide: <https://github.com/moiseslodeiro/chordifree/blob/main/docs/LINUX_INSTALL.md>

Code signing, notarization and automatic installation of updates are not available yet.

# Chordifree 0.5.3

Daily analysis quota for the hosted instance, security hardening and a cleaner analysis flow.

## Highlights

- **Daily analysis quota**: hosted analyses now count against a per-user quota of 50 per UTC day.
  The server stores the counter in Firestore, returns `429 QUOTA_EXCEEDED` when the limit is
  reached and no longer runs an analysis for that user until the next day. Set
  `ANALYSIS_DAILY_QUOTA` to change the limit; `0` disables it. Local and desktop mode are not
  affected.
- **Security**: the stems installer pins the exact versions of Python, PyTorch, Demucs, librosa,
  numpy and soundfile instead of resolving ranges at install time. The same-origin write guard
  accepts `localhost` and `127.0.0.1` as the same dev origin when the protocol and port match,
  while foreign origins, other ports and cross-site requests stay blocked.
- **Analysis flow**: starting an analysis hides the search, upload and matches panel and leaves
  only the progress bar visible. If the analysis fails, the panel returns with the query or file
  still selected.
- **Maintainability**: complexity was reduced across `SongView`, `ChordGrid`, `StemsSetup`, the
  server configuration and the shared chord utilities. Coverage reports and a complexity ratchet
  run with the test suite.

## Upgrade notes

- Run `deploy/gcp/deploy.sh` to publish the server image with the quota and apply the Firestore
  TTL for the quota collection. No migration is needed for existing songs, jobs or cache entries.
- The quota is enforced only when `AUTH_MODE=google` and a Google Cloud project is configured.
  Local mode keeps working without Firestore.
- Existing desktop installs can keep their stems plugin; new installs use the pinned
  dependencies.

## Web

The public build at <https://moiseslodeiro.github.io/chordifree/> remains local-only.
Online mode is available when the API and Google OAuth are configured.

## Desktop

The installers are built from the tagged commit. They bundle the local analyzer, ffmpeg and the
ONNX models; the stems plugin is not bundled, see `docs/STEMS_PLUGIN.md`.

### Windows

- Download `chordifree-0.5.3-setup.exe`.
- Verify `SHA256SUMS.txt` before running it.
- SmartScreen: **More info → Run anyway**.
- Guide: <https://github.com/moiseslodeiro/chordifree/blob/main/docs/WINDOWS_INSTALL.md>

### macOS

- Apple Silicon: `chordifree-0.5.3-arm64.dmg`
- Verify `SHA256SUMS.txt` before opening it.
- The app is ad-hoc signed, not notarized. If Gatekeeper blocks it, open **System
  Settings → Privacy & Security → Open Anyway**.
- Guide: <https://github.com/moiseslodeiro/chordifree/blob/main/docs/MACOS_INSTALL.md>

### Linux

- `chordifree-0.5.3-x86_64.AppImage` or `chordifree-0.5.3-amd64.deb`
- Verify `SHA256SUMS.txt` before running it.
- The AppImage may need FUSE (`libfuse2` or `libfuse2t64`); the `.deb` installs with `apt`.
- Guide: <https://github.com/moiseslodeiro/chordifree/blob/main/docs/LINUX_INSTALL.md>

Code signing, notarization and automatic installation of updates are not available yet.

# Chordifree 0.5.2

Move hosted chord analysis out of the API process into on-demand Cloud Run Jobs.

## Highlights

- **On-demand GCP analysis**: the API stores upload chunks and job state in Firestore, starts a
  Cloud Run Job, and returns to request-based billing. The worker persists progress and results,
  invokes the private analyzer, and removes temporary upload chunks when finished. Local and
  desktop analysis continue to run in-process.
- **Cloud Run IAM and lifecycle**: Terraform creates a dedicated worker service account and Job,
  grants only the permissions needed to run the Job and call the analyzer, and configures TTL for
  temporary upload data and job records.

## Upgrade notes

- Run `deploy/gcp/deploy.sh` to build the updated server image and apply the Job, IAM and Firestore
  TTL changes. No database migration is needed for existing songs or analysis cache entries.
- Cloud Run Jobs consume CPU and memory while an analysis runs; the API no longer keeps CPU
  allocated after responding. A budget spend cap can still pause Cloud Run if the monthly limit is
  reached.
- The analysis worker uses the same server image and analyzer as before. Local and Electron
  deployments need no Cloud Run configuration.

# Chordifree 0.5.1

Install local stem separation from the app, reattach running jobs and harden the server.

## Highlights

- **In-app stems installer (desktop)**: the **Pistas** screen and the song's Audio card can
  install the optional Demucs plugin without leaving the app. It copies the bundled scripts,
  creates a virtual environment in the app data folder and installs CPU PyTorch and Demucs.
  The panel shows the current step, a percentage bar and a console with the real `pip` output;
  the install can be cancelled. The plugin is only marked as available after its imports are
  verified, so a separation can no longer start against a half-installed environment.
- **Uninstall**: the managed plugin can be removed from the song's Audio card or from the
  **Pistas** screen, with a confirmation step.
- **One separation per song**: opening a song reattaches to a job that is already running and
  hides the start button until it finishes. Concurrent requests for the same video now share a
  single job on the server.
- **Cache actions**: cached songs and finished jobs have **Go to song** when the song is in the
  library, and **Download stems** to save every separated WAV in one go.
- **Security**: writes no longer trust an `Origin` that matches an attacker-controlled `Host`
  header (DNS rebinding). Uploads accept exactly one multipart part and no form fields, and job
  payloads from a remote stems service are validated before any file is written.

## Upgrade notes

- The Plugin screen keeps working without changes; existing caches are reused.
- The bundled desktop app does not ship the Demucs model. Install it from **Pistas**; the app
  downloads the dependencies once into its user data folder.
- See `docs/STEMS_PLUGIN.md` for the installer, cache and remote service details.

## Web

The public build at <https://moiseslodeiro.github.io/chordifree/> remains local-only.
Online mode is available when the API and Google OAuth are configured.

## Desktop

The installers are built from the tagged commit. They bundle the local analyzer, ffmpeg and the
ONNX models; the stems plugin is installed from the app, see `docs/STEMS_PLUGIN.md`.

### Windows

- Download `chordifree-0.5.1-setup.exe`.
- Verify `SHA256SUMS.txt` before running it.
- SmartScreen: **More info → Run anyway**.
- Guide: <https://github.com/moiseslodeiro/chordifree/blob/main/docs/WINDOWS_INSTALL.md>

### macOS

- Apple Silicon: `chordifree-0.5.1-arm64.dmg`
- Verify `SHA256SUMS.txt` before opening it.
- The app is ad-hoc signed, not notarized. If Gatekeeper blocks it, open **System
  Settings → Privacy & Security → Open Anyway**.
- Guide: <https://github.com/moiseslodeiro/chordifree/blob/main/docs/MACOS_INSTALL.md>

### Linux

- `chordifree-0.5.1-x86_64.AppImage` or `chordifree-0.5.1-amd64.deb`
- Verify `SHA256SUMS.txt` before running it.
- The AppImage may need FUSE (`libfuse2` or `libfuse2t64`); the `.deb` installs with `apt`.
- Guide: <https://github.com/moiseslodeiro/chordifree/blob/main/docs/LINUX_INSTALL.md>

Code signing, notarization and automatic installation of updates are not available yet.

# Chordifree 0.5.0

Karaoke, automatic sections, a multi-track MIDI export and local stem separation on desktop.

## Highlights

- **Karaoke**: a center-channel cancellation toggle in the audio card turns the original track
  into an approximate instrumental. The new karaoke button carries a microphone icon and a blue
  background when it is active.
- **Automatic sections**: the analyzer labels intro, verse, chorus and the rest of the structure,
  and the song view lets you jump between sections while practicing.
- **Multi-track MIDI**: export the chords and pad generated from the analysis together with the
  transcribed bass and drums. On desktop, the bass and drum tracks can come from the separated
  stems instead of the chord transcription.
- **Local stem separation (desktop)**: an optional plugin (Demucs) splits the song into vocals,
  drums, bass and other. The mixer plays the four tracks synchronized, each with its own volume, and
  you can listen to one stem at a time or download each WAV.
- **Stems cache and background jobs**: separations keep running when you change songs or close
  the view, can be cancelled from the song or from the profile screen, and completed results are
  cached under `$TEMP_DIR/stems-cache` (20 entries / 2 GB, oldest evicted first). The
  `#/stems` screen lists and cancels jobs, plays a cached mix or a single stem, and clears the
  cache.
- **Remote stems service**: `STEMS_SERVICE_URL` and `STEMS_SERVICE_TOKEN` let a desktop or
  private server send the audio to a machine with more CPU or a GPU instead of running the model
  locally.
- **Song layout**: the active chord diagram sits under the player, the audio, details and harmony
  cards are collapsible with a `[+]`/`[-]` marker, and auto-scroll keeps the next two rows of the
  grid visible inside its own scroll container.
- **Navigation**: **Biblioteca**, **Listas** and **Pistas** are available from the header on
  every screen; the stems link only appears when a plugin or service is available.
- **Collaboration revisions**: shared songs keep versioned collaborative edits.
- **Administration**: administrators see the analysis activity feed and can open analyzed songs
  directly from it, including on small screens.
- **Security**: the collaborative endpoints are hardened and the content security policy is
  trimmed to what the app uses.

## Online mode

Online mode remains opt-in and local/desktop use is unchanged. Analysis results are stored in
Firestore without audio. Stem separation is local or go to the service you configure; the hosted
Cloud Run instance does not separate audio and does not ship the plugin.

## Web

The public build at <https://moiseslodeiro.github.io/chordifree/> remains local-only.
Online mode is available when the API and Google OAuth are configured.

## Desktop

The installers are built from the tagged commit. They bundle the local analyzer, ffmpeg and the
ONNX models; the stems plugin is not bundled, see `docs/STEMS_PLUGIN.md`.

### Windows

- Download `chordifree-0.5.0-setup.exe`.
- Verify `SHA256SUMS.txt` before running it.
- SmartScreen: **More info → Run anyway**.
- Guide: <https://github.com/moiseslodeiro/chordifree/blob/main/docs/WINDOWS_INSTALL.md>

### macOS

- Apple Silicon: `chordifree-0.5.0-arm64.dmg`
- Verify `SHA256SUMS.txt` before opening it.
- The app is ad-hoc signed, not notarized. If Gatekeeper blocks it, open **System
  Settings → Privacy & Security → Open Anyway**.
- Guide: <https://github.com/moiseslodeiro/chordifree/blob/main/docs/MACOS_INSTALL.md>

### Linux

- `chordifree-0.5.0-x86_64.AppImage` or `chordifree-0.5.0-amd64.deb`
- Verify `SHA256SUMS.txt` before running it.
- The AppImage may need FUSE (`libfuse2` or `libfuse2t64`); the `.deb` installs with `apt`.
- Guide: <https://github.com/moiseslodeiro/chordifree/blob/main/docs/LINUX_INSTALL.md>

Code signing, notarization and automatic installation of updates are not available yet.

# Chordifree 0.4.0

Microphone practice, a persistent analysis cache and a more reliable remote extractor.

## Highlights

- **Microphone practice**: Chordifree can listen to your instrument and marks the current
  chord once it matches the timeline. The microphone toggle lives in the practice row, the
  detected chord is shown next to the target and the audio is processed in the browser, so it
  never leaves the device.
- **Persistent analysis cache**: completed YouTube analyses are stored in Firestore for 90
  days, keyed by video and analyzer version. Reopening a song, or analyzing it on another
  Cloud Run instance, reuses the stored chords instead of downloading the audio again.
- **Analyzed search results**: YouTube search marks the videos that already have a cached
  analysis and the action becomes **Open**. **Reanalyze** sends `force: true` and always
  bypasses the cache.
- **Remote extractor status**: `GET /api/health` reports the residential extractor and its
  version, and the home screen shows **YouTube extractor: Available / Unavailable / Checking**
  only when the API runs in `extractor` mode. Local and direct-YouTube modes are unchanged.
- **Remote playback fix**: the player downloads the YouTube audio with the authenticated
  request and hands `<audio>` a local blob URL, so playback works when the API requires a
  session token. The blob is released when the song closes.
- **Raspberry Pi extractor guide**: a complete headless install with Tailscale Funnel or a
  Cloudflare named tunnel, token rotation, service operations and troubleshooting, plus the
  current `yt-dlp` ARM64 and x86-64 asset names in the installer.
- **Security hardening**: HSTS, a Permissions-Policy that allows the microphone, `no-store`
  on auth and admin responses, per-route rate limits and a CSP that permits Google Identity
  Services. The gRPC and OpenTelemetry advisories were patched.
- **Dependencies**: React 19, Tailwind 4 with CSS-first configuration, the OpenTelemetry SDK
  and instrumentations at 0.301/3.1, and Node 22 in the Docker images.
- **Monitoring**: Cloud Monitoring alerts now use the correct email label.

## Online mode

Online mode remains opt-in and does not change local or desktop use. Analysis results are
stored in Firestore without audio: only chords, beats and metadata are kept. The collection
uses a 90-day TTL, so expired documents are removed automatically. See
`docs/OPERATIONS.md` and `docs/RASPBERRY_PI_EXTRACTOR.md` for the data model and the Pi
installation.

## Web

The public build at <https://moiseslodeiro.github.io/chordifree/> remains local-only.
Online mode is available when the API and Google OAuth are configured.

## Desktop

The installers are built from the tagged commit. They bundle the local analyzer, ffmpeg
and the ONNX models.

### Windows

- Download `chordifree-0.4.0-setup.exe`.
- Verify `SHA256SUMS.txt` before running it.
- SmartScreen: **More info → Run anyway**.
- Guide: <https://github.com/moiseslodeiro/chordifree/blob/main/docs/WINDOWS_INSTALL.md>

### macOS

- Apple Silicon: `chordifree-0.4.0-arm64.dmg`
- Verify `SHA256SUMS.txt` before opening it.
- The app is ad-hoc signed, not notarized. If Gatekeeper blocks it, open **System
  Settings → Privacy & Security → Open Anyway**.
- Guide: <https://github.com/moiseslodeiro/chordifree/blob/main/docs/MACOS_INSTALL.md>

### Linux

- `chordifree-0.4.0-x86_64.AppImage` or `chordifree-0.4.0-amd64.deb`
- Verify `SHA256SUMS.txt` before running it.
- The AppImage may need FUSE (`libfuse2` or `libfuse2t64`); the `.deb` installs with `apt`.
- Guide: <https://github.com/moiseslodeiro/chordifree/blob/main/docs/LINUX_INSTALL.md>

Code signing, notarization and automatic installation of updates are not available yet.

# Chordifree 0.3.1

Private online mode, an optional YouTube extractor and a clearer song layout.

## Highlights

- **Private online mode (opt-in)**: Google sign-in, an allowlist and a per-user cloud
  library, with account deletion and a clear local-only fallback. The GitHub Pages build
  stays local-only; online mode requires a configured server and Google OAuth.
- **Cloud sync**: songs and setlists merge per user. A sync failure keeps the local library
  usable and is shown as a warning, never as a blocking modal.
- **Shared contracts**: web and server use the same Zod schemas for songs, setlists,
  authentication and cloud requests.
- **Security and operations**: per-user rate limits, session-expiry handling, privacy,
  terms, security and operations documentation, a Firestore backup script and an optional
  GCS backup backend example.
- **Raspberry Pi YouTube extractor**: an optional fallback for blocked YouTube requests,
  behind Cloudflare Tunnel or Tailscale Funnel and configured with `YOUTUBE_EXTRACTOR_URL`.
- **Monitoring**: Cloud Monitoring alerts for analysis failures and 5xx responses, an
  uptime check and optional OTLP traces.
- **YouTube errors**: bot blocks are now distinguished from missing or private videos.
- **Design refresh**: native confirmation dialogs, a keyboard-navigable action menu,
  better form semantics, mobile order of player → timeline → active chord → details →
  harmony, a contiguous sticky tools rail and a balanced home side panel.
- **Less duplication**: harmonic analysis is the single chord list in the song view.
- **Dependencies**: FastAPI, python-multipart and the GitHub Pages actions were updated.

## Online mode

Online mode is opt-in and does not change local or desktop use. When enabled, the server
verifies Google ID tokens, checks the Firestore allowlist and stores one cloud snapshot per
user. Users can delete their cloud data from the account menu. See `PRIVACY.md`,
`SECURITY.md` and `docs/OPERATIONS.md` for the data model and operational details.

## Web

The public build at <https://moiseslodeiro.github.io/chordifree/> remains local-only.
Online mode is available when the API and Google OAuth are configured.

## Desktop

The installers are built from the tagged commit. They bundle the local analyzer, ffmpeg
and the ONNX models.

### Windows

- Download `chordifree-0.3.1-setup.exe`.
- Verify `SHA256SUMS.txt` before running it.
- SmartScreen: **More info → Run anyway**.
- Guide: <https://github.com/moiseslodeiro/chordifree/blob/main/docs/WINDOWS_INSTALL.md>

### macOS

- Apple Silicon: `chordifree-0.3.1-arm64.dmg`
- Verify `SHA256SUMS.txt` before opening it.
- The app is ad-hoc signed, not notarized. If Gatekeeper blocks it, open **System
  Settings → Privacy & Security → Open Anyway**.
- Guide: <https://github.com/moiseslodeiro/chordifree/blob/main/docs/MACOS_INSTALL.md>

### Linux

- `chordifree-0.3.1-x86_64.AppImage` or `chordifree-0.3.1-amd64.deb`
- Verify `SHA256SUMS.txt` before running it.
- The AppImage may need FUSE (`libfuse2` or `libfuse2t64`); the `.deb` installs with `apt`.
- Guide: <https://github.com/moiseslodeiro/chordifree/blob/main/docs/LINUX_INSTALL.md>

Code signing, notarization and automatic installation of updates are not available yet.

# Chordifree 0.3.0

Audio transposition, one player for YouTube and uploads, and a simpler library.

## Highlights

- **Audio pitch**: transpose uploaded audio and temporary YouTube audio by ±12 semitones
  without changing the tempo. The setting is independent from chord transposition.
- **One player bar**: YouTube songs show their thumbnail and play temporary server audio;
  uploaded files hide the native controls. The main transport is the only playback bar.
- **Temporary YouTube audio cache**: kept for one hour on hosted servers and until you clear
  it on localhost/desktop. The library shows its size and has a clear button.
- **Simpler library**: folders are removed and setlists are the only grouping. Older backups
  with folders still import their songs; legacy folder assignments are ignored.
- **Save only when needed**: a saved song shows “Save changes” only after changing
  transpose, notation, accidentals, capo or details. Editor and lyric saves clear the state.
- **Add to setlist** from More actions, either to an existing setlist or a new one.
- **Mobile controls**: accidentals, instrument and capo move into “More settings”; metronome,
  BPM and count-in move into “More practice”.
- **Chord toolbar**: accidentals are Auto, ♯ and ♭ buttons; “Transponer”; simplification and
  reduction are separate chip groups; the key moved to Song Details. Two bars per row and
  the chord grid as the default song view.
- **Time signature**: the analyzer estimates 3/4 or 4/4 and Song Details lets you correct it.
- **Search and reanalysis**: search results use “Analyze”, and reanalysis shows its progress
  in a toast.
- **Max reduction**: a dominant chord that starts just before a bar line keeps its real start.
- Every song opens at the original tempo and pitch; the A–B range and metronome BPM are still
  remembered.

## Breaking changes

- **Folders are gone.** Setlists replace them. Existing libraries keep their songs; old
  folder assignments are ignored and cleaned up when a song is saved. JSON backups that
  contain folders continue to import their songs.
- **Speed and pitch no longer persist across openings.** Each song starts at 1× and 0
  semitones, like the original recording.
- YouTube playback now uses a temporary server copy of the audio instead of the embedded
  player, so the web app needs the API and the desktop app uses its bundled server. The
  existing legal notice about downloading YouTube audio still applies.

## Web

The web app is available at <https://moiseslodeiro.github.io/chordifree/>.

## Desktop

The installers are built from the tagged commit. They bundle the local analyzer, ffmpeg
and the ONNX models. The Windows, Linux and Apple Silicon macOS installers are attached to
this release. The Intel macOS build is not included yet.

### Windows

- Download `chordifree-0.3.0-setup.exe`.
- Verify `SHA256SUMS.txt` before running it.
- SmartScreen: **More info → Run anyway**.
- Guide: <https://github.com/moiseslodeiro/chordifree/blob/main/docs/WINDOWS_INSTALL.md>

### macOS

- Apple Silicon: `chordifree-0.3.0-arm64.dmg`
- Intel: not included in 0.3.0 yet.
- Verify `SHA256SUMS.txt` before opening it.
- The app is ad-hoc signed, not notarized. If Gatekeeper blocks it, open **System
  Settings → Privacy & Security → Open Anyway**.
- Guide: <https://github.com/moiseslodeiro/chordifree/blob/main/docs/MACOS_INSTALL.md>

### Linux

- `chordifree-0.3.0-x86_64.AppImage` or `chordifree-0.3.0-amd64.deb`
- Verify `SHA256SUMS.txt` before running it.
- The AppImage may need FUSE (`libfuse2` or `libfuse2t64`); the `.deb` installs with `apt`.
- Guide: <https://github.com/moiseslodeiro/chordifree/blob/main/docs/LINUX_INSTALL.md>

Code signing, notarization and automatic installation of updates are not available yet.

# Chordifree 0.2.0

Local-first chord practice for YouTube videos and audio files. This release brings
library organisation, lyrics lookup, visual chord positioning, score export and a
cleaner printable sheet.

## Highlights

- **Library folders**: group songs into folders, move them between folders and keep
  shared songs unfiled.
- **Lyrics from LRCLIB**: find lyrics by title and artist and review them before
  saving.
- **Chord positioning**: drag the four-direction crosshair over a lyric line, or use
  the arrow keys, and the position is saved with the song.
- **MusicXML score export**: export the chord grid as a score with instrument-aware
  clefs (piano grand staff, guitar octave-down treble, ukulele treble).
- **Printable lyrics and chords**: the print sheet now includes the lyrics with
  chords, chord diagrams for the selected instrument and the app version. The
  useless print action was removed from setlists.
- **Desktop update check**: the packaged app checks GitHub releases and reports
  available updates without blocking the interface.
- **Compact song actions and toasts**: secondary actions live in a menu and
  transient notices no longer move the layout.

## Security and reliability

- Share links and library imports were hardened.
- The local API now rejects cross-origin writes and binds to loopback by default.
- Dependencies were refreshed: Node 22.22+/24.15+, TypeScript 6, current GitHub
  Actions, FastAPI, Uvicorn and pytest. `pnpm audit --prod` reports no known
  vulnerabilities.

## Web

The web app is available at <https://moiseslodeiro.github.io/chordifree/>.

## Desktop

The installers are built manually from the tagged commit. They bundle the local
analyzer, ffmpeg and the ONNX models.

### Windows

- Download `chordifree-<version>-setup.exe`.
- Verify `SHA256SUMS.txt` before running it.
- SmartScreen: **More info → Run anyway**.
- Guide: <https://github.com/moiseslodeiro/chordifree/blob/main/docs/WINDOWS_INSTALL.md>

### macOS

- Apple Silicon: `chordifree-<version>-arm64.dmg`
- Intel: `chordifree-<version>-x64.dmg` when the Intel build is available.
- Verify `SHA256SUMS.txt` before opening it.
- The app is ad-hoc signed, not notarized. If Gatekeeper blocks it, open **System
  Settings → Privacy & Security → Open Anyway**.
- Guide: <https://github.com/moiseslodeiro/chordifree/blob/main/docs/MACOS_INSTALL.md>

### Linux

- `chordifree-<version>-x86_64.AppImage` or `chordifree-<version>-amd64.deb`
- Verify `SHA256SUMS.txt` before running it.
- The AppImage may need FUSE (`libfuse2` or `libfuse2t64`); the `.deb` installs with
  `apt`.
- Guide: <https://github.com/moiseslodeiro/chordifree/blob/main/docs/LINUX_INSTALL.md>

Code signing, notarization and automatic installation of updates are not available
yet.
