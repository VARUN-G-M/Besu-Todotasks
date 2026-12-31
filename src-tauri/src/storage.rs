use serde::{Deserialize, Serialize};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

pub const CURRENT_DATA_VERSION: u32 = 1;
pub const TASKS_FILENAME: &str = "besu-tasks.json";
pub const TASKS_BACKUP_FILENAME: &str = "besu-tasks.json.bak";
pub const TASKS_TEMP_FILENAME: &str = "besu-tasks.json.tmp";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TaskRecord {
    pub id: String,
    pub title: String,
    pub completed: bool,
    pub completed_at: Option<String>,
    pub created_at: String,
    pub due_date: Option<String>,
    pub due_time: Option<String>,
    pub duration_minutes: Option<u32>,
    pub priority: String,
    pub order: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct HabitRecord {
    pub id: String,
    pub name: String,
    pub schedule: serde_json::Value,
    pub completed_dates: Vec<String>,
    pub created_at: String,
    pub order: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct BesuData {
    #[serde(default = "default_version")]
    pub version: u32,
    #[serde(default)]
    pub tasks: Vec<TaskRecord>,
    #[serde(default)]
    pub habits: Vec<HabitRecord>,
}

fn default_version() -> u32 {
    CURRENT_DATA_VERSION
}

impl Default for BesuData {
    fn default() -> Self {
        Self {
            version: CURRENT_DATA_VERSION,
            tasks: Vec::new(),
            habits: Vec::new(),
        }
    }
}

impl BesuData {
    pub fn pending_count(&self) -> usize {
        self.tasks.iter().filter(|t| !t.completed).count()
    }
}

fn data_paths(dir: &Path) -> (PathBuf, PathBuf, PathBuf) {
    (
        dir.join(TASKS_FILENAME),
        dir.join(TASKS_BACKUP_FILENAME),
        dir.join(TASKS_TEMP_FILENAME),
    )
}

fn parse_valid_file(path: &Path) -> Option<BesuData> {
    let raw = fs::read_to_string(path).ok()?;
    let mut parsed: BesuData = serde_json::from_str(&raw).ok()?;
    if parsed.version == 0 {
        parsed.version = CURRENT_DATA_VERSION;
    }
    Some(parsed)
}

/// Loads `besu-tasks.json` from `dir`, automatically falling back to
/// `besu-tasks.json.bak` if the primary file is missing or corrupted.
pub fn load_data_from_dir(dir: &Path) -> Result<BesuData, String> {
    fs::create_dir_all(dir).map_err(|e| format!("Failed creating app data dir: {e}"))?;
    let (main_path, backup_path, _) = data_paths(dir);

    if main_path.exists() {
        if let Some(data) = parse_valid_file(&main_path) {
            return Ok(data);
        }
        // Main file is corrupted — attempt backup recovery
        if let Some(backup_data) = parse_valid_file(&backup_path) {
            let _ = save_data_to_dir(dir, &backup_data);
            return Ok(backup_data);
        }
        return Err("Both besu-tasks.json and backup are unreadable".to_string());
    }

    if backup_path.exists() {
        if let Some(backup_data) = parse_valid_file(&backup_path) {
            let _ = save_data_to_dir(dir, &backup_data);
            return Ok(backup_data);
        }
    }

    Ok(BesuData::default())
}

/// Safely saves `besu-tasks.json` via write-to-temp + flush/sync + `.bak` backup + atomic rename.
pub fn save_data_to_dir(dir: &Path, data: &BesuData) -> Result<(), String> {
    fs::create_dir_all(dir).map_err(|e| format!("Failed creating app data dir: {e}"))?;
    let (main_path, backup_path, temp_path) = data_paths(dir);

    let mut normalized = data.clone();
    normalized.version = CURRENT_DATA_VERSION;

    let serialized = serde_json::to_string_pretty(&normalized)
        .map_err(|e| format!("Failed serializing besu data: {e}"))?;

    // 1. Write to temp file and flush to disk
    {
        let mut tmp_file = fs::File::create(&temp_path)
            .map_err(|e| format!("Failed creating temp file: {e}"))?;
        tmp_file
            .write_all(serialized.as_bytes())
            .map_err(|e| format!("Failed writing temp file: {e}"))?;
        tmp_file
            .sync_all()
            .map_err(|e| format!("Failed syncing temp file: {e}"))?;
    }

    // 2. If existing main file is valid, back it up before overwriting
    if main_path.exists() && parse_valid_file(&main_path).is_some() {
        let _ = fs::copy(&main_path, &backup_path);
    }

    // 3. Replace main file atomically (with Windows remove-if-needed fallback)
    if let Err(rename_err) = fs::rename(&temp_path, &main_path) {
        if main_path.exists() {
            fs::remove_file(&main_path)
                .map_err(|e| format!("Failed replacing besu-tasks.json ({rename_err}): {e}"))?;
            fs::rename(&temp_path, &main_path)
                .map_err(|e| format!("Failed finalizing besu-tasks.json: {e}"))?;
        } else {
            return Err(format!("Failed renaming temp file: {rename_err}"));
        }
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn temp_test_dir(name: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("besu_test_{name}_{nanos}"));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn sample_task(id: &str, title: &str, completed: bool) -> TaskRecord {
        TaskRecord {
            id: id.to_string(),
            title: title.to_string(),
            completed,
            completed_at: None,
            created_at: "2026-12-31T09:00:00".to_string(),
            due_date: Some("2026-12-31".to_string()),
            due_time: None,
            duration_minutes: None,
            priority: "normal".to_string(),
            order: 0,
        }
    }

    #[test]
    fn saves_versioned_json_and_creates_backup_with_recovery() {
        let dir = temp_test_dir("recovery");

        let mut d1 = BesuData::default();
        d1.tasks.push(sample_task("t1", "First task", false));
        save_data_to_dir(&dir, &d1).unwrap();

        let (main_path, backup_path, _) = data_paths(&dir);
        assert!(main_path.exists());
        let raw = fs::read_to_string(&main_path).unwrap();
        assert!(raw.contains("\"version\": 1"));

        // Second save creates .bak containing d1
        let mut d2 = d1.clone();
        d2.tasks.push(sample_task("t2", "Second task", true));
        save_data_to_dir(&dir, &d2).unwrap();
        assert!(backup_path.exists());
        assert_eq!(d2.pending_count(), 1);

        // Corrupt main file -> load recovers from backup (d1)
        fs::write(&main_path, "{corrupted json!!!").unwrap();
        let recovered = load_data_from_dir(&dir).unwrap();
        assert_eq!(recovered.tasks.len(), 1);
        assert_eq!(recovered.tasks[0].id, "t1");

        let _ = fs::remove_dir_all(&dir);
    }
}
