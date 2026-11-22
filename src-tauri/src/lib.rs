use std::sync::Mutex;
use tauri::State;

pub struct DualSenseBridge {
    pub is_ready: Mutex<bool>,
}

#[tauri::command]
fn trigger_dualsense_haptic(
    _bridge: State<DualSenseBridge>,
    _strong: u8,
    _weak: u8,
    _r2_resistance: u8,
    _l2_resistance: u8,
) -> Result<(), String> {
    // Native HID bridge hook for Windows DualSense adaptive triggers & haptic actuators
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let bridge = DualSenseBridge {
        is_ready: Mutex::new(true),
    };

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(bridge)
        .invoke_handler(tauri::generate_handler![trigger_dualsense_haptic])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
