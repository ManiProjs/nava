//! Nava desktop shell. The UI is the shared React Native Web bundle; Rust provides:
//! - OS keychain storage for credentials (`secret_*` commands)
//! - HTTP via `tauri-plugin-http` so Navidrome servers without browser CORS headers work.

use keyring::Entry;
use serde::Serialize;
use std::path::Path;
use tauri::Manager;

/// Keychain items are filed under the app identifier, so a test build never touches the real login.
fn entry(app: &tauri::AppHandle, key: &str) -> Result<Entry, String> {
    Entry::new(&app.config().identifier, key).map_err(|e| e.to_string())
}

#[tauri::command]
fn secret_get(app: tauri::AppHandle, key: String) -> Result<Option<String>, String> {
    match entry(&app, &key)?.get_password() {
        Ok(v) => Ok(Some(v)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
fn secret_set(app: tauri::AppHandle, key: String, value: String) -> Result<(), String> {
    entry(&app, &key)?.set_password(&value).map_err(|e| e.to_string())
}

#[tauri::command]
fn secret_delete(app: tauri::AppHandle, key: String) -> Result<(), String> {
    match entry(&app, &key)?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

#[derive(Serialize)]
struct AudioFile {
    name: String,
    path: String,
    size: u64,
    modified: u64,
}

const AUDIO_EXT: &[&str] = &["mp3", "flac", "ogg", "oga", "opus", "m4a", "m4b", "aac", "wav", "wma", "aiff", "aif", "mp2"];

fn walk(dir: &Path, out: &mut Vec<AudioFile>) -> std::io::Result<()> {
    for entry in std::fs::read_dir(dir)? {
        let entry = entry?;
        let path = entry.path();
        let meta = match entry.metadata() { Ok(m) => m, Err(_) => continue };
        if meta.is_dir() {
            let _ = walk(&path, out); // unreadable sub-folders are skipped, not fatal
        } else if path.extension().and_then(|e| e.to_str()).map(|e| AUDIO_EXT.contains(&e.to_lowercase().as_str())).unwrap_or(false) {
            let modified = meta.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_millis() as u64).unwrap_or(0);
            out.push(AudioFile { name: entry.file_name().to_string_lossy().into_owned(), path: path.to_string_lossy().into_owned(), size: meta.len(), modified });
        }
    }
    Ok(())
}

/// Recursively list audio files; also grants the asset protocol read access to that folder (and only that folder).
#[tauri::command]
fn list_audio_files(app: tauri::AppHandle, dir: String) -> Result<Vec<AudioFile>, String> {
    let p = Path::new(&dir);
    if !p.is_dir() {
        return Err(format!("Folder not found: {dir}"));
    }
    app.asset_protocol_scope().allow_directory(p, true).map_err(|e| e.to_string())?;
    let mut out = Vec::new();
    walk(p, &mut out).map_err(|e| e.to_string())?;
    Ok(out)
}

/// Re-grant read access to a previously chosen folder (scope is not persisted across launches).
#[tauri::command]
fn allow_folder(app: tauri::AppHandle, dir: String) -> Result<(), String> {
    let p = Path::new(&dir);
    if !p.is_dir() {
        return Err(format!("Folder not found: {dir}"));
    }
    app.asset_protocol_scope().allow_directory(p, true).map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![secret_get, secret_set, secret_delete, list_audio_files, allow_folder])
        .run(tauri::generate_context!())
        .expect("error while running Nava");
}
