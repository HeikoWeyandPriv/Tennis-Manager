//! Tauri shell around the built game (issue #191). The game is part of the program and is
//! served without a web server; the window uses WebView2, the Edge engine of Windows.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{WebviewUrl, WebviewWindowBuilder};

/// When this process was created, in milliseconds since 1970, like in the Electron shell.
#[cfg(windows)]
fn started_at() -> u64 {
    use windows_sys::Win32::Foundation::FILETIME;
    use windows_sys::Win32::System::Threading::{GetCurrentProcess, GetProcessTimes};

    // Windows counts in steps of 100 ns since 1601.
    const STEPS_PER_MILLISECOND: u64 = 10_000;
    const MILLISECONDS_FROM_1601_TO_1970: u64 = 11_644_473_600_000;

    let empty = FILETIME {
        dwLowDateTime: 0,
        dwHighDateTime: 0,
    };
    let (mut created, mut exited, mut kernel, mut user) = (empty, empty, empty, empty);
    let is_known = unsafe {
        GetProcessTimes(
            GetCurrentProcess(),
            &mut created,
            &mut exited,
            &mut kernel,
            &mut user,
        )
    };
    assert_ne!(is_known, 0, "The creation time of the process is unknown.");
    let steps = (u64::from(created.dwHighDateTime) << 32) | u64::from(created.dwLowDateTime);
    steps / STEPS_PER_MILLISECOND - MILLISECONDS_FROM_1601_TO_1970
}

/// Only so that the shell can be checked on other systems.
#[cfg(not(windows))]
fn started_at() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |time| time.as_millis() as u64)
}

/// Switches of the engine: those Tauri sets by itself, and for `check-on-windows.ps1` a log of
/// all network requests. WebView2 ignores its own environment variable next to the first ones.
fn browser_args() -> String {
    let defaults = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection";
    std::env::var("EXPERIMENT_NET_LOG").map_or(defaults.into(), |file| {
        format!("{defaults} --log-net-log=\"{file}\"")
    })
}

fn main() {
    let measuring = format!(
        "{}\nglobalThis.measure(\"Tauri\", {});",
        include_str!("../../measure.js"),
        started_at()
    );
    tauri::Builder::default()
        .setup(move |app| {
            WebviewWindowBuilder::new(app, "main", WebviewUrl::default())
                .title("Tennis Manager (Tauri)")
                .inner_size(1280.0, 900.0)
                .initialization_script(measuring)
                .additional_browser_args(&browser_args())
                .on_document_title_changed(|window, title| {
                    // A missing title only affects the measurement, not the game.
                    let _ = window.set_title(&title);
                })
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("The window could not be opened.");
}
