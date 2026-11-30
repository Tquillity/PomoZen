# Fedora COPR package for PomoZen.
#
# COPR builds from a source RPM, not from a prebuilt binary RPM. This spec
# repackages the Linux build that the Desktop Release workflow publishes on
# each GitHub release (pomozen-<version>-linux-x86_64.tar.gz: the release
# binary plus its .desktop file and icons, taken from the Tauri .deb build).
# The release workflow sets Version, builds the SRPM and submits it with
# `copr-cli build` (see .github/workflows/desktop-release.yml, job "copr").
#
# The package name matches the RPM attached to GitHub releases ("PomoZen"),
# so a manually installed release RPM upgrades cleanly from COPR.

# Prebuilt, already stripped release binary: no debuginfo to extract.
%global debug_package %{nil}
%global __strip /bin/true

Name:           PomoZen
Version:        1.4.0
Release:        1%{?dist}
Summary:        Privacy-first Pomodoro timer with ambient soundscapes

License:        MIT
URL:            https://pomozen.online
Source0:        https://github.com/Tquillity/PomoZen/releases/download/v%{version}/pomozen-%{version}-linux-x86_64.tar.gz

ExclusiveArch:  x86_64

BuildRequires:  desktop-file-utils

Requires:       webkit2gtk4.1
Requires:       gtk3
Requires:       gstreamer1-plugins-base
Requires:       gstreamer1-plugins-good
Requires:       libayatana-appindicator-gtk3
Requires:       hicolor-icon-theme

Provides:       pomozen = %{version}-%{release}

%description
PomoZen is a privacy-first, offline Pomodoro timer with task tracking,
statistics and ambient soundscapes. It lives in the system tray, keeps
working when the window is closed, and stores all data on your computer.

%prep
%autosetup -n pomozen-%{version}-linux-x86_64

%build
# Nothing to build: the tarball holds the release binary.

%install
install -Dpm 0755 usr/bin/pomozen %{buildroot}%{_bindir}/pomozen
mkdir -p %{buildroot}%{_datadir} %{buildroot}%{_prefix}/lib
cp -a usr/share/applications usr/share/icons %{buildroot}%{_datadir}/
find %{buildroot}%{_datadir} -type f -exec chmod 0644 {} +
# GStreamer plugin Tauri ships so WebKitGTK can play the app's bundled sounds.
# The binary looks for it under /usr/lib/PomoZen (same path as Tauri's own RPM).
if [ -d usr/lib/PomoZen ]; then
  cp -a usr/lib/PomoZen %{buildroot}%{_prefix}/lib/
fi

%check
desktop-file-validate %{buildroot}%{_datadir}/applications/*.desktop

%files
%license LICENSE
%{_bindir}/pomozen
%{_datadir}/applications/*.desktop
%{_datadir}/icons/hicolor/*/apps/pomozen.png
%{_prefix}/lib/PomoZen/

%changelog
* Mon Nov 30 2026 Tquillity <Tquillity@users.noreply.github.com> - 1.4.0-1
- Repackage the GitHub release build for COPR
