# PomoZen Desktop: Install Notes

Download the installer for your system from the [Releases](https://github.com/Tquillity/PomoZen/releases) page.

## Windows 10/11

1. Download `PomoZen_x.y.z_x64-setup.exe` (or the `.msi`).
2. Run it. The installer is per-user and does not need admin rights.
3. The builds are **not code-signed yet**, so Microsoft Defender SmartScreen may show
   "Windows protected your PC". Click **More info → Run anyway**. This warning goes away
   once the app is code-signed.

The app uses the WebView2 runtime that ships with Windows 10/11. If it is missing, the
installer downloads it.

## Fedora (and other RPM distros)

```bash
sudo dnf install ./PomoZen-x.y.z-1.x86_64.rpm
```

`dnf` pulls in the runtime dependencies: WebKitGTK, the GStreamer plugins used for the
soundscapes and alarm, and `libayatana-appindicator-gtk3` for the tray icon.

### Tray icon on GNOME

Stock GNOME does not show tray icons. Install the **AppIndicator and KStatusNotifierItem
Support** extension:

```bash
sudo dnf install gnome-shell-extension-appindicator
gnome-extensions enable appindicator-support@rgcjonas.gmail.com
```

Log out and back in if the icon does not appear.

### Global shortcut on Wayland

Wayland does not let apps register global hotkeys. Instead, add a GNOME custom shortcut
that runs the app with `--toggle`, which shows or hides the running window:

1. Settings → Keyboard → View and Customize Shortcuts → Custom Shortcuts → **+**
2. Name: `PomoZen`, Command: `pomozen --toggle`, Shortcut: your choice (for example
   `Super+P`).

### Blank or white window (NVIDIA)

On some NVIDIA drivers WebKitGTK renders a blank window. Start the app with the DMA-BUF
renderer turned off:

```bash
WEBKIT_DISABLE_DMABUF_RENDERER=1 pomozen
```

To make it permanent, copy PomoZen's `.desktop` file from `/usr/share/applications/` to
`~/.local/share/applications/` and change its `Exec=` line to
`Exec=env WEBKIT_DISABLE_DMABUF_RENDERER=1 pomozen`.

## AppImage (any distro)

AppImages need FUSE 2. On Fedora:

```bash
sudo dnf install fuse-libs
chmod +x PomoZen_x.y.z_amd64.AppImage
./PomoZen_x.y.z_amd64.AppImage
```

The AppImage bundles its own GStreamer media framework, so sound works without extra
packages.

## Debian / Ubuntu

```bash
sudo apt install ./PomoZen_x.y.z_amd64.deb
```
