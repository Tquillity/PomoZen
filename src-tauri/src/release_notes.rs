//! Release notes for the "Updated to vX" toast, fetched on demand from the
//! public GitHub release (anonymous, no user data). Done in Rust so the
//! webview's CSP can stay `connect-src 'self'`.

use std::time::Duration;

use serde::Deserialize;

const REPO: &str = "Tquillity/PomoZen";

#[derive(Deserialize)]
struct Release {
    body: Option<String>,
}

fn valid_version(version: &str) -> bool {
    !version.is_empty()
        && version.len() <= 32
        && version
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '+'))
}

/// Notes of release `v<version>`, or `None` when offline or not found.
#[tauri::command]
pub async fn fetch_release_notes(version: String) -> Result<Option<String>, String> {
    let version = version.trim().trim_start_matches('v').to_owned();
    if !valid_version(&version) {
        return Err("invalid version".into());
    }
    // reqwest is built without a default TLS provider (shared with the
    // updater plugin, which installs ring the same way).
    if rustls::crypto::CryptoProvider::get_default().is_none() {
        let _ = rustls::crypto::ring::default_provider().install_default();
    }
    let client = reqwest::Client::builder()
        .user_agent(concat!("PomoZen/", env!("CARGO_PKG_VERSION")))
        .timeout(Duration::from_secs(10))
        .build()
        .map_err(|e| e.to_string())?;
    let url = format!("https://api.github.com/repos/{REPO}/releases/tags/v{version}");
    let response = match client
        .get(url)
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
    {
        Ok(response) => response,
        // Offline: nothing to show.
        Err(_) => return Ok(None),
    };
    if !response.status().is_success() {
        return Ok(None);
    }
    let release: Release = response.json().await.map_err(|e| e.to_string())?;
    Ok(release.body.filter(|b| !b.trim().is_empty()))
}

#[cfg(test)]
mod tests {
    use super::valid_version;

    #[test]
    fn only_plain_versions_are_accepted() {
        assert!(valid_version("1.5.0"));
        assert!(valid_version("1.5.0-beta.1"));
        assert!(!valid_version("1.5.0/../../x"));
        assert!(!valid_version(""));
    }
}
