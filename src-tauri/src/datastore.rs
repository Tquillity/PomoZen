//! Durable copies of the app's data outside the WebView profile.
//!
//! The frontend keeps `localStorage` as its fast cache and mirrors every
//! persisted store into `<app data dir>/data/<key>.json`, so a wiped or
//! replaced WebView profile (changed identifier, uninstaller) can be restored
//! on the next launch. Daily full backups go to `data/backups/`.
//!
//! Every write is atomic: the file is written next to its target, flushed and
//! then renamed over it, so a crash never leaves a half-written file behind.

use std::collections::{BTreeSet, HashMap};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};
use tauri_plugin_opener::OpenerExt;

const DATA_DIR: &str = "data";
const BACKUPS_DIR: &str = "backups";
/// Largest store value accepted (the session log cap is far below this).
const MAX_VALUE_BYTES: usize = 64 * 1024 * 1024;
const MAX_KEY_LEN: usize = 128;
const DAILY_PREFIX: &str = "pomozen-daily-";
const PRE_IMPORT_PREFIX: &str = "pomozen-pre-import-";
/// Daily backups always kept.
pub const KEEP_DAILY: usize = 14;
/// Older daily backups kept as one per week, for this many weeks.
pub const KEEP_WEEKLY: usize = 8;
/// Backups taken right before an import.
const KEEP_PRE_IMPORT: usize = 5;

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct StoredEntry {
    /// Wall clock (ms) of the write in the app; used to pick the newer copy.
    pub saved_at: u64,
    /// The raw `localStorage` value, kept byte for byte.
    pub value: String,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct BackupInfo {
    name: String,
    size: u64,
    modified_ms: u64,
}

/// Store keys are `localStorage` keys such as `pomo-tasks-storage`.
fn is_valid_key(key: &str) -> bool {
    !key.is_empty()
        && key.len() <= MAX_KEY_LEN
        && !key.starts_with('.')
        && key
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
}

fn is_digits(s: &str, len: usize) -> bool {
    s.len() == len && s.bytes().all(|b| b.is_ascii_digit())
}

/// `YYYY-MM-DD` as (year, month, day) when well formed.
fn parse_day(day: &str) -> Option<(i64, u32, u32)> {
    let mut parts = day.split('-');
    let (y, m, d) = (parts.next()?, parts.next()?, parts.next()?);
    if parts.next().is_some() || !is_digits(y, 4) || !is_digits(m, 2) || !is_digits(d, 2) {
        return None;
    }
    let (y, m, d) = (y.parse().ok()?, m.parse().ok()?, d.parse().ok()?);
    ((1..=12).contains(&m) && (1..=31).contains(&d)).then_some((y, m, d))
}

/// Day of a daily backup file name, e.g. `pomozen-daily-2026-11-30.json`.
fn daily_backup_day(name: &str) -> Option<&str> {
    let day = name.strip_prefix(DAILY_PREFIX)?.strip_suffix(".json")?;
    parse_day(day).map(|_| day)
}

fn is_pre_import_backup(name: &str) -> bool {
    name.strip_prefix(PRE_IMPORT_PREFIX)
        .and_then(|rest| rest.strip_suffix(".json"))
        .is_some_and(|stamp| {
            !stamp.is_empty() && stamp.len() <= 20 && stamp.bytes().all(|b| b.is_ascii_digit())
        })
}

fn is_backup_name(name: &str) -> bool {
    daily_backup_day(name).is_some() || is_pre_import_backup(name)
}

/// Days since 1970-01-01 (proleptic Gregorian calendar).
fn days_from_civil(y: i64, m: u32, d: u32) -> i64 {
    let y = if m <= 2 { y - 1 } else { y };
    let era = y.div_euclid(400);
    let yoe = y - era * 400;
    let m = i64::from(m);
    let doy = (153 * (if m > 2 { m - 3 } else { m + 9 }) + 2) / 5 + i64::from(d) - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + doe - 719_468
}

/// Monday-based week number (1970-01-01 was a Thursday).
fn week_index(day: &str) -> Option<i64> {
    let (y, m, d) = parse_day(day)?;
    Some((days_from_civil(y, m, d) + 3).div_euclid(7))
}

/// Which daily backups to delete: the newest `keep_daily` days stay, and of
/// the older ones the newest backup of each of the next `keep_weekly` weeks.
pub fn daily_backups_to_prune(
    days: &[String],
    keep_daily: usize,
    keep_weekly: usize,
) -> Vec<String> {
    let mut sorted: Vec<&String> = days.iter().filter(|d| parse_day(d).is_some()).collect();
    sorted.sort_unstable_by(|a, b| b.cmp(a));
    sorted.dedup();

    let mut weeks_kept = BTreeSet::new();
    let mut prune = Vec::new();
    for (i, day) in sorted.into_iter().enumerate() {
        if i < keep_daily {
            continue;
        }
        let week = week_index(day).unwrap_or(i64::MIN);
        if weeks_kept.len() < keep_weekly && weeks_kept.insert(week) {
            continue;
        }
        prune.push(day.clone());
    }
    prune
}

fn data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join(DATA_DIR);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn backups_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = data_dir(app)?.join(BACKUPS_DIR);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

/// Write `bytes` to `path` via a temporary file and a rename.
pub fn atomic_write(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    let file_name = path
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or_else(|| std::io::Error::new(std::io::ErrorKind::InvalidInput, "bad path"))?;
    let tmp = path.with_file_name(format!(".{file_name}.tmp-{}", std::process::id()));
    let result = (|| {
        let mut file = fs::File::create(&tmp)?;
        file.write_all(bytes)?;
        file.sync_all()?;
        drop(file);
        fs::rename(&tmp, path)
    })();
    if result.is_err() {
        let _ = fs::remove_file(&tmp);
    }
    result
}

fn store_path(dir: &Path, key: &str) -> PathBuf {
    dir.join(format!("{key}.json"))
}

/// Read every stored entry in `dir`. Unreadable files are skipped.
pub fn read_all_in(dir: &Path) -> HashMap<String, StoredEntry> {
    let mut entries = HashMap::new();
    let Ok(listing) = fs::read_dir(dir) else {
        return entries;
    };
    for item in listing.flatten() {
        let path = item.path();
        let Some(key) = path
            .file_name()
            .and_then(|n| n.to_str())
            .and_then(|n| n.strip_suffix(".json"))
        else {
            continue;
        };
        if !is_valid_key(key) || !path.is_file() {
            continue;
        }
        let Ok(text) = fs::read_to_string(&path) else {
            continue;
        };
        if let Ok(entry) = serde_json::from_str::<StoredEntry>(&text) {
            entries.insert(key.to_string(), entry);
        }
    }
    entries
}

pub fn write_in(dir: &Path, key: &str, value: String, saved_at: u64) -> Result<(), String> {
    if !is_valid_key(key) {
        return Err("invalid store key".into());
    }
    if value.len() > MAX_VALUE_BYTES {
        return Err("value too large".into());
    }
    let entry = StoredEntry { saved_at, value };
    let json = serde_json::to_vec(&entry).map_err(|e| e.to_string())?;
    atomic_write(&store_path(dir, key), &json).map_err(|e| e.to_string())
}

fn backup_names(dir: &Path) -> Vec<String> {
    fs::read_dir(dir)
        .map(|listing| {
            listing
                .flatten()
                .filter_map(|item| item.file_name().to_str().map(str::to_string))
                .filter(|name| is_backup_name(name))
                .collect()
        })
        .unwrap_or_default()
}

/// Apply the retention policy to the backups in `dir`.
pub fn prune_backups_in(dir: &Path) {
    let names = backup_names(dir);
    let days: Vec<String> = names
        .iter()
        .filter_map(|n| daily_backup_day(n).map(str::to_string))
        .collect();
    for day in daily_backups_to_prune(&days, KEEP_DAILY, KEEP_WEEKLY) {
        let _ = fs::remove_file(dir.join(format!("{DAILY_PREFIX}{day}.json")));
    }

    let mut pre_import: Vec<&String> = names.iter().filter(|n| is_pre_import_backup(n)).collect();
    // Same-length digit stamps sort chronologically; longer stamps are newer.
    pre_import.sort_unstable_by(|a, b| b.len().cmp(&a.len()).then_with(|| b.cmp(a)));
    for name in pre_import.into_iter().skip(KEEP_PRE_IMPORT) {
        let _ = fs::remove_file(dir.join(name));
    }
}

/// Write a backup file. Daily backups are written once per day unless
/// `overwrite` is set. Returns whether a file was written.
pub fn write_backup_in(
    dir: &Path,
    name: &str,
    contents: &str,
    overwrite: bool,
) -> Result<bool, String> {
    if !is_backup_name(name) {
        return Err("invalid backup name".into());
    }
    if contents.len() > MAX_VALUE_BYTES {
        return Err("backup too large".into());
    }
    let path = dir.join(name);
    if path.exists() && !overwrite {
        return Ok(false);
    }
    atomic_write(&path, contents.as_bytes()).map_err(|e| e.to_string())?;
    prune_backups_in(dir);
    Ok(true)
}

/// All stored store values, keyed by `localStorage` key.
#[tauri::command]
pub fn datastore_read_all(app: AppHandle) -> Result<HashMap<String, StoredEntry>, String> {
    Ok(read_all_in(&data_dir(&app)?))
}

#[tauri::command]
pub fn datastore_write(
    app: AppHandle,
    key: String,
    value: String,
    saved_at: u64,
) -> Result<(), String> {
    write_in(&data_dir(&app)?, &key, value, saved_at)
}

#[tauri::command]
pub fn datastore_remove(app: AppHandle, key: String) -> Result<(), String> {
    if !is_valid_key(&key) {
        return Err("invalid store key".into());
    }
    match fs::remove_file(store_path(&data_dir(&app)?, &key)) {
        Err(err) if err.kind() != std::io::ErrorKind::NotFound => Err(err.to_string()),
        _ => Ok(()),
    }
}

#[tauri::command]
pub fn backup_write(
    app: AppHandle,
    name: String,
    contents: String,
    overwrite: bool,
) -> Result<bool, String> {
    write_backup_in(&backups_dir(&app)?, &name, &contents, overwrite)
}

/// Backups, newest first.
#[tauri::command]
pub fn backup_list(app: AppHandle) -> Result<Vec<BackupInfo>, String> {
    let dir = backups_dir(&app)?;
    let mut list: Vec<BackupInfo> = backup_names(&dir)
        .into_iter()
        .filter_map(|name| {
            let meta = fs::metadata(dir.join(&name)).ok()?;
            let modified_ms = meta
                .modified()
                .ok()
                .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                .map_or(0, |d| u64::try_from(d.as_millis()).unwrap_or(u64::MAX));
            Some(BackupInfo {
                name,
                size: meta.len(),
                modified_ms,
            })
        })
        .collect();
    list.sort_unstable_by(|a, b| {
        b.modified_ms
            .cmp(&a.modified_ms)
            .then_with(|| b.name.cmp(&a.name))
    });
    Ok(list)
}

#[tauri::command]
pub fn backup_read(app: AppHandle, name: String) -> Result<String, String> {
    if !is_backup_name(&name) {
        return Err("invalid backup name".into());
    }
    fs::read_to_string(backups_dir(&app)?.join(name)).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn open_backups_folder(app: AppHandle) -> Result<(), String> {
    let dir = backups_dir(&app)?;
    app.opener()
        .open_path(dir.to_string_lossy(), None::<&str>)
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(name: &str) -> PathBuf {
        let dir =
            std::env::temp_dir().join(format!("pomozen-datastore-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn validates_keys() {
        assert!(is_valid_key("pomo-tasks-storage"));
        assert!(is_valid_key("pomozen-backup-before-import"));
        assert!(!is_valid_key(""));
        assert!(!is_valid_key("../evil"));
        assert!(!is_valid_key("a/b"));
        assert!(!is_valid_key(".hidden"));
        assert!(!is_valid_key(&"x".repeat(200)));
    }

    #[test]
    fn validates_backup_names() {
        assert!(is_backup_name("pomozen-daily-2026-11-30.json"));
        assert!(is_backup_name("pomozen-pre-import-1764460800000.json"));
        assert!(!is_backup_name("pomozen-daily-2026-13-30.json"));
        assert!(!is_backup_name("pomozen-daily-../x.json"));
        assert!(!is_backup_name("pomozen-pre-import-.json"));
        assert!(!is_backup_name("other.json"));
    }

    #[test]
    fn computes_week_indexes() {
        assert_eq!(days_from_civil(1970, 1, 1), 0);
        assert_eq!(days_from_civil(2000, 3, 1), 11_017);
        // 2026-11-30 is a Monday, 2026-11-29 the Sunday before.
        assert_eq!(week_index("2026-11-30"), week_index("2026-12-06"));
        assert_ne!(week_index("2026-11-29"), week_index("2026-11-30"));
    }

    #[test]
    fn keeps_14_daily_and_8_weekly() {
        // 120 consecutive days ending 2026-11-30.
        let end = days_from_civil(2026, 11, 30);
        let days: Vec<String> = (0..120)
            .map(|i| {
                let n = end - i;
                // Convert back via a simple search (test only).
                let mut y = 2026;
                while days_from_civil(y, 1, 1) > n {
                    y -= 1;
                }
                let mut m = 12;
                while days_from_civil(y, m, 1) > n {
                    m -= 1;
                }
                let d = u32::try_from(n - days_from_civil(y, m, 1) + 1).unwrap();
                format!("{y:04}-{m:02}-{d:02}")
            })
            .collect();
        let prune = daily_backups_to_prune(&days, KEEP_DAILY, KEEP_WEEKLY);
        let kept: Vec<&String> = days.iter().filter(|d| !prune.contains(d)).collect();
        assert_eq!(kept.len(), KEEP_DAILY + KEEP_WEEKLY);
        assert!(kept.contains(&&"2026-11-30".to_string()));
        assert!(kept.contains(&&"2026-11-17".to_string()));
        let weekly: BTreeSet<i64> = kept[KEEP_DAILY..]
            .iter()
            .map(|d| week_index(d).unwrap())
            .collect();
        assert_eq!(weekly.len(), KEEP_WEEKLY);
    }

    #[test]
    fn writes_atomically_and_reads_back() {
        let dir = temp_dir("rw");
        write_in(&dir, "pomo-tasks-storage", "{\"state\":{}}".into(), 42).unwrap();
        write_in(
            &dir,
            "pomo-tasks-storage",
            "{\"state\":{\"a\":1}}".into(),
            43,
        )
        .unwrap();
        assert!(write_in(&dir, "../x", String::new(), 1).is_err());
        fs::write(dir.join("broken.json"), "not json").unwrap();
        let all = read_all_in(&dir);
        assert_eq!(all.len(), 1);
        assert_eq!(all["pomo-tasks-storage"].saved_at, 43);
        assert_eq!(all["pomo-tasks-storage"].value, "{\"state\":{\"a\":1}}");
        let leftovers = fs::read_dir(&dir)
            .unwrap()
            .flatten()
            .filter(|e| e.file_name().to_string_lossy().contains(".tmp-"))
            .count();
        assert_eq!(leftovers, 0);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn daily_backup_is_written_once_and_pre_import_is_capped() {
        let dir = temp_dir("backup");
        assert!(write_backup_in(&dir, "pomozen-daily-2026-11-30.json", "{}", false).unwrap());
        assert!(
            !write_backup_in(&dir, "pomozen-daily-2026-11-30.json", "{\"x\":1}", false).unwrap()
        );
        assert_eq!(
            fs::read_to_string(dir.join("pomozen-daily-2026-11-30.json")).unwrap(),
            "{}"
        );
        for stamp in 1..=7 {
            let name = format!("pomozen-pre-import-176446080000{stamp}.json");
            write_backup_in(&dir, &name, "{}", true).unwrap();
        }
        let pre = backup_names(&dir)
            .into_iter()
            .filter(|n| is_pre_import_backup(n))
            .count();
        assert_eq!(pre, KEEP_PRE_IMPORT);
        assert!(dir.join("pomozen-pre-import-1764460800007.json").exists());
        assert!(!dir.join("pomozen-pre-import-1764460800001.json").exists());
        assert!(write_backup_in(&dir, "evil.json", "{}", true).is_err());
        let _ = fs::remove_dir_all(&dir);
    }
}
