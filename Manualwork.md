# Manual work for Mikael

Everything here needs your own hands: accounts, payments, secrets or a real
computer. All the code, workflows and config are already in the repo. Each
item switches on by itself once you've done your part, and until then releases
keep working as they do today.

Paths used below:
- **Secrets:** GitHub repo → Settings → Secrets and variables → Actions → *Secrets* tab → New repository secret
- **Variables:** same page → *Variables* tab → New repository variable

## Quick checklist

- [ ] 0. Delete the empty `v1.2.0` release on GitHub (2 min)
- [ ] 1. Test 1.5.0 on Windows and Fedora (20 min, list below)
- [ ] 2. Windows code signing with Azure Artifact Signing (about $10/month, identity check takes days)
- [ ] 3. Fedora COPR repository (free, 15 min)
- [ ] 4. Flathub submission (free, a few hours plus review)
- [ ] 5. Every release: add a CHANGELOG.md section
- [ ] 6. Render headers for the website (the anti-framing headers are a security fix, the cache headers are optional)
- [ ] 7. Know the new release flow: releases stay a draft until every build passes

---

## 0. Delete the empty v1.2.0 release

The first release build failed at signing and left an empty release.

1. Open https://github.com/Tquillity/PomoZen/releases/tag/v1.2.0
2. Click the trash icon (Delete), then confirm.
3. Optional: also delete the tag. Go to https://github.com/Tquillity/PomoZen/tags, open `v1.2.0`, and delete it.

---

## 1. Test the desktop app on real machines

None of the native features could be run in a real window during development
(the build machine has no screen). Please try these and report anything odd in
the project thread, so the fix arrives as an update.

**Windows**
- [ ] The app updates itself from 1.4.0 to 1.5.0. The banner shows "What's new", and after the restart you see "Updated to v1.5.0".
- [ ] Tray menu: "Check for updates" says you're up to date.
- [ ] Closing the window hides it to the tray. The tray tooltip shows the countdown and your intention.
- [ ] Ctrl+Alt+P starts and pauses from any app, and Ctrl+Alt+O shows the window.
- [ ] The mini timer (from the tray, and from its shortcut) opens without the app freezing, stays on top and shows Flow as "12:34 · Flow".
- [ ] At the end of a session, the notification has buttons (Start break / +5 min / Skip), and they work while PomoZen is running.
- [ ] Settings → Desktop: idle auto-pause pauses after N minutes without input.
- [ ] The taskbar shows progress and a coloured mode dot.
- [ ] Data survives a wiped WebView. Quit PomoZen, delete `%LOCALAPPDATA%\online.pomozen.desktop\EBWebView`, then start the app again: your tasks and history should come back.
- [ ] `%APPDATA%\online.pomozen.desktop\data\backups` gets a daily backup file. "Restore from backup…" in Settings works.

**Fedora (GNOME)**
- [ ] Install the rpm from the release page. The tray icon needs the AppIndicator extension: `sudo dnf install gnome-shell-extension-appindicator`, then log out and back in.
- [ ] Ambient sounds play.
- [ ] Notification buttons work.
- [ ] Settings → Desktop → Do Not Disturb hides other apps' banners during focus and brings them back afterwards.
- [ ] Global shortcuts usually don't work on Wayland. Bind a GNOME custom shortcut (Settings → Keyboard → Custom Shortcuts) to the command `pomozen --toggle`.

---

## 2. Windows code signing (Azure Artifact Signing, formerly "Trusted Signing")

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

## 3. Fedora COPR (dnf repository with automatic `dnf upgrade` updates)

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

## 4. Flathub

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

## 5. Release notes (every release)

Add a `## [x.y.z] - YYYY-MM-DD` section to `CHANGELOG.md` before running the Desktop
Release workflow (rename `## [1.5.0] - Unreleased` and set the date). The workflow
fails if the section is missing. Its text becomes the GitHub release notes and the
notes shown in the app's update banner.

---

## 6. Render (website hosting)

The `X-Frame-Options` / `frame-ancestors` line below is a security fix: the
review found the live site sends neither, so another site can frame
pomozen.online (clickjacking). The cache headers only improve repeat-visit speed.

1. Render dashboard → the PomoZen static site → **Headers** → add:
   - Path `/assets/*` → `Cache-Control: public, max-age=31536000, immutable`
     (file names contain a content hash, so this is safe).
   - Path `/sw.js` → `Cache-Control: no-cache` (so service-worker updates are picked
     up quickly).
   - Path `/*` → `X-Frame-Options: SAMEORIGIN` and
     `Content-Security-Policy: frame-ancestors 'self'` (the `<meta>` CSP cannot set
     `frame-ancestors`).
2. Nothing else is needed: Render compresses (Brotli/gzip) static files automatically.

---

## 7. Release flow (since the full-app review)

The Desktop Release workflow now creates the GitHub release as a **draft**, and
a final "Publish release" job makes it public only when the Windows and Linux
builds and `latest.json` are all uploaded. Installed apps only see public
releases, so nothing reaches users until it is complete.

If a build fails, the release stays a draft. Open the workflow run, click
**Re-run failed jobs**, and the publish job runs once they pass. To give up on
that version instead, delete the draft on the Releases page.

---

## Product decisions you can reverse

I made these choices on your behalf. Say the word to change any of them.
- A Flow session at least one pomodoro long counts as 1 pomodoro.
- Overflow (counting past 00:00) is capped at 2 hours.
- A Flow session stops by itself after 4 hours of running time and logs at most 4 hours (`FLOW_CAP_MS` in `useTimeStore.ts`).
- "Clear All" tasks asks for confirmation.
- First-run onboarding only shows in the desktop app, not on the website.
- The default focus and short-break colours are darker so they meet WCAG AA contrast. Colours you customised were left alone.
- After a long sleep, the timer stops at the next mode instead of counting the time away as focus.
- The intention prompt and the reflection card are on by default.
