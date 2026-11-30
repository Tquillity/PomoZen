# Manual work: release infrastructure

Things only the repository owner can do by hand. Everything in the workflows is
already wired up and switches on by itself once the secrets/variables below exist.
Until then, releases keep working exactly as before (unsigned Windows build, no COPR).

GitHub settings paths used below:
- **Secrets:** repo → Settings → Secrets and variables → Actions → *Secrets* tab → New repository secret
- **Variables:** same page → *Variables* tab → New repository variable

---

## 1. Windows code signing (Azure Artifact Signing, formerly "Trusted Signing")

Removes the SmartScreen "Windows protected your PC" warning.

**Cost:** Basic plan, about **US$9.99/month** at the time of writing (5,000 signatures/month, one certificate
profile), billed through an Azure subscription (a credit card is required). Check the
current price on the Azure pricing page before you subscribe.

**Eligibility (check first):** per Microsoft's quickstart, *individual developers*
must be located in the **USA or Canada**. *Organizations* (a registered company, also
a sole-trader business in some cases) can be in the USA, Canada, the EU, the UK,
Australia, New Zealand, Japan, South Korea, Singapore, Switzerland, Norway or Israel,
and need a verifiable legal identity. If neither fits, this service will not work for
you; use a classic OV/EV certificate instead (ask Claude to switch the workflow to a
`.pfx` certificate or a cloud HSM).

Steps:

1. **Azure subscription.** Sign in at https://portal.azure.com. Create a subscription
   (Pay-As-You-Go) if you do not have one.
2. **Register the resource provider.** Subscriptions → your subscription → Resource
   providers → search `Microsoft.CodeSigning` → Register.
3. **Create the Artifact Signing account.** Search the portal for "Artifact Signing
   Accounts" (may still be listed as "Trusted Signing Accounts") → Create.
   - Resource group: new, e.g. `pomozen-signing`
   - Account name: e.g. `pomozen` → this is **AZURE_SIGNING_ACCOUNT**
   - Region: pick one near you, e.g. *West Europe* or *East US*
   - Pricing tier: Basic
   After it is created, open the account → Overview → copy the **Account URI**, e.g.
   `https://weu.codesigning.azure.net/` → this is **AZURE_SIGNING_ENDPOINT**
   (use it without the trailing slash).
4. **Give yourself access.** In the account → Access control (IAM) → Add role
   assignment → **Artifact Signing Identity Verifier** (was "Trusted Signing Identity
   Verifier") → assign to your own user.
5. **Identity validation.** In the account → Identity validations → New → *Public*
   (individual or organization). Fill in your legal name and address exactly as on
   your ID, then complete the verification (Microsoft uses an ID + selfie check via a
   partner for individuals). This takes from a few hours to several business days.
   Wait for status **Completed**.
6. **Certificate profile.** In the account → Certificate profiles → Create → *Public
   Trust* → select the completed identity validation → name it e.g. `pomozen-public`
   → this is **AZURE_CERT_PROFILE**.
7. **App registration (the identity GitHub Actions signs as).**
   - Portal → Microsoft Entra ID → App registrations → New registration → name
     `pomozen-github-signing` → Register.
   - Copy **Application (client) ID** → **AZURE_CLIENT_ID**.
   - Copy **Directory (tenant) ID** → **AZURE_TENANT_ID**.
   - Certificates & secrets → New client secret → expiry 24 months → copy the
     **Value** (not the ID) → **AZURE_CLIENT_SECRET**. Put a reminder in your calendar
     to rotate it before it expires.
8. **Let the app sign.** Back in the Artifact Signing account → Access control (IAM)
   → Add role assignment → **Artifact Signing Certificate Profile Signer** (was
   "Trusted Signing Certificate Profile Signer") → Members: *User, group, or service
   principal* → select `pomozen-github-signing`. (You can scope this to the
   certificate profile instead of the whole account.)
9. **Add to GitHub.**

   | Kind     | Name                     | Value                                         |
   |----------|--------------------------|-----------------------------------------------|
   | Secret   | `AZURE_TENANT_ID`        | Directory (tenant) ID                         |
   | Secret   | `AZURE_CLIENT_ID`        | Application (client) ID                       |
   | Secret   | `AZURE_CLIENT_SECRET`    | Client secret **value**                       |
   | Variable | `AZURE_SIGNING_ENDPOINT` | e.g. `https://weu.codesigning.azure.net`      |
   | Variable | `AZURE_SIGNING_ACCOUNT`  | e.g. `pomozen`                                |
   | Variable | `AZURE_CERT_PROFILE`     | e.g. `pomozen-public`                         |

10. **Check it.** Run the Desktop Release workflow. In the Windows job, the step
    "Configure Windows code signing" should print the overlay (not "UNSIGNED"), and
    "Verify Windows signatures" should report `Valid` for the `.exe` and `.msi`.

Note: SmartScreen reputation still builds up over the first downloads, but signed
installers show your verified name and the warning disappears much sooner.

---

## 2. Fedora COPR (dnf repository with automatic `dnf upgrade` updates)

**Cost:** free.

1. Create a Fedora Account at https://accounts.fedoraproject.org (free) and sign the
   contributor agreement if prompted.
2. Log in at https://copr.fedorainfracloud.org.
3. **New Project:**
   - Project name: `pomozen`
   - Chroots: tick `fedora-41-x86_64`, `fedora-42-x86_64`, `fedora-43-x86_64` (and
     `fedora-rawhide-x86_64` if you like). Only x86_64: the package repackages the
     x86_64 release build.
   - Description / Instructions: "Privacy-first Pomodoro timer. `sudo dnf copr enable
     <your-fas-user>/pomozen && sudo dnf install PomoZen`"
   - Leave "Enable internet access during builds" **off** (not needed).
   - Create.
4. **API token:** https://copr.fedorainfracloud.org/api/ → copy the whole config block
   it shows (starts with `[copr-cli]`, contains `login`, `username`, `token`,
   `copr_url`). The token expires after about 180 days; renew it there and update the
   secret.
5. **Add to GitHub:**
   - Secret `COPR_CONFIG` = the whole block from step 4.
   - Variable `COPR_PROJECT` = `pomozen` (only needed if you named the project
     differently; `<user>/<project>` also works).
6. If your Fedora username is not `tquillity`, update the `dnf copr enable` line in
   `docs/desktop.md`.
7. The next Desktop Release uploads `pomozen-<version>-linux-x86_64.tar.gz` to the
   release and the "Publish to Fedora COPR" job submits the build. Watch it at
   https://copr.fedorainfracloud.org/coprs/<your-user>/pomozen/builds/.

---

## 3. Flathub

**Cost:** free. Review usually takes from a few days to a few weeks.

Flathub requires open-source apps to be built from source, offline. The manifest in
`packaging/flatpak/online.pomozen.desktop.yml` does that; it needs three generated
files that go in the Flathub repo (not in this repo).

Before submitting:

1. **Screenshots:** take two screenshots of the desktop app (timer with tasks; stats)
   at about 1280×800 and commit them as
   `packaging/flatpak/screenshots/timer.png` and `.../stats.png` on `main` (the
   metainfo file points to those raw GitHub URLs).
2. **Install the tools** (on Fedora): `sudo dnf install flatpak-builder` and
   `flatpak install flathub org.flatpak.Builder org.gnome.Sdk//51 org.gnome.Platform//51
   org.freedesktop.Sdk.Extension.rust-stable org.freedesktop.Sdk.Extension.node22`
   (use the branches that match the GNOME 51 runtime; if Flathub has a newer GNOME
   runtime by the time you submit, bump `runtime-version` – Flathub requires the
   latest).
3. **Generate the dependency lists** for the release tag:
   `packaging/flatpak/generate-sources.sh v1.5.0`
   (creates `package-lock.json`, `node-sources.json`, `cargo-sources.json` in
   `packaging/flatpak/`). Update `tag:` and `commit:` in the manifest to that release.
4. **Test build locally:**
   ```bash
   cd packaging/flatpak
   flatpak run org.flatpak.Builder --force-clean --user --install --install-deps-from=flathub build-dir online.pomozen.desktop.yml
   flatpak run online.pomozen.desktop
   flatpak run --command=flatpak-builder-lint org.flatpak.Builder manifest online.pomozen.desktop.yml
   flatpak run --command=flatpak-builder-lint org.flatpak.Builder repo repo
   ```
   Check: the window opens, sounds play, the tray icon shows, notifications appear.
   If sounds are silent, see the "Open point" comment at the top of the manifest
   (the GStreamer asset plugin Tauri ships in the .deb/.rpm); ask Claude to add a
   module that builds it.
5. **Domain verification:** Flathub verifies `online.pomozen.*` IDs through
   `https://pomozen.online/.well-known/org.flathub.VerifiedApps.txt`. After the app is
   accepted, Flathub's developer portal gives you a token; put it in
   `public/.well-known/org.flathub.VerifiedApps.txt` and deploy the website.

Submit:

6. Fork https://github.com/flathub/flathub on GitHub. **Uncheck "Copy the master
   branch only"** when forking.
7. Clone your fork, then `git checkout new-pr` and create a branch from it:
   `git checkout -b online.pomozen.desktop`.
8. Copy into the root of that branch: `online.pomozen.desktop.yml`,
   `online.pomozen.desktop.desktop`, `online.pomozen.desktop.metainfo.xml`,
   `package-lock.json`, `node-sources.json`, `cargo-sources.json`.
9. Commit, push, and open a pull request **against the `new-pr` branch** of
   flathub/flathub, titled "Add online.pomozen.desktop". Reply to reviewer comments;
   a test build starts when a reviewer comments `bot, build`.
10. After merge you get a repo `flathub/online.pomozen.desktop`. For each new release:
    regenerate the three files, update `tag`/`commit`, add a `<release>` entry to the
    metainfo, and open a PR there.

Known limits inside Flatpak (fine for a first submission, worth knowing):
- "Start at login" (autostart) writes to `~/.config/autostart`, which the sandbox
  blocks; it would need the Background portal.
- The in-app updater should stay quiet in Flatpak (Flathub delivers updates). If it
  shows errors there, ask Claude to disable the update check when the `FLATPAK_ID`
  environment variable is set.

---

## 4. Release notes (every release)

Add a `## [x.y.z] - YYYY-MM-DD` section to `CHANGELOG.md` before running the Desktop
Release workflow (rename `## [1.5.0] - Unreleased` and set the date). The workflow
fails if the section is missing. Its text becomes the GitHub release notes and the
notes shown in the app's update banner.

---

## 5. Render (website hosting)

Optional, improves repeat-visit speed (Lighthouse already passes without it):

1. Render dashboard → the PomoZen static site → **Headers** → add:
   - Path `/assets/*` → `Cache-Control: public, max-age=31536000, immutable`
     (file names contain a content hash, so this is safe).
   - Path `/sw.js` → `Cache-Control: no-cache` (so service-worker updates are picked
     up quickly).
   - Path `/*` → `X-Frame-Options: SAMEORIGIN` and
     `Content-Security-Policy: frame-ancestors 'self'` (the `<meta>` CSP cannot set
     `frame-ancestors`).
2. Nothing else is needed: Render compresses (Brotli/gzip) static files automatically.
