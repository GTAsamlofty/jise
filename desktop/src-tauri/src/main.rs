// Jise for the Mac menu bar: an icon by the clock that drops down the Jise panel.
// The screens are the web app (index.html, app.js, app.css); this file is the Mac part around them.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod alerts;

use std::{
    fs,
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, Ordering::Relaxed},
        Mutex,
    },
    time::{Duration, Instant},
};
use tauri::{
    image::Image,
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager, PhysicalPosition, Rect, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent,
};
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_dialog::DialogExt;

const WIDTH: f64 = 380.0;
const HEIGHT: f64 = 620.0;
const MAX_BACKUP_BYTES: u64 = 5_000_000;
const REPO: &str = "https://github.com/GTAsamlofty/jise";
const DOWNLOAD: &str = "https://github.com/GTAsamlofty/jise/releases/latest/download/Jise.dmg";

#[derive(Default)]
struct Panel {
    pinned: AtomicBool,            // stays open when you click elsewhere
    busy: AtomicBool,              // a file window is open, so losing focus is expected
    hidden_at: Mutex<Option<Instant>>, // when clicking elsewhere last hid it
}

fn panel(app: &AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window("main")
}

/* ---------- Showing and hiding ---------- */

/// Puts the panel under the menu bar icon, kept inside that screen.
fn place(w: &WebviewWindow, icon: Rect) {
    let at = icon.position.to_physical::<f64>(1.0);
    let size = icon.size.to_physical::<f64>(1.0);
    let mid = at.x + size.width / 2.0;
    let screen = w.available_monitors().ok().and_then(|all| {
        all.into_iter().find(|m| {
            let (p, s) = (m.position(), m.size());
            mid >= p.x as f64 && mid < p.x as f64 + s.width as f64 && at.y >= p.y as f64 && at.y < p.y as f64 + s.height as f64
        })
    });
    let Some(screen) = screen else { return };
    let scale = screen.scale_factor();
    let (left, wide, gap) = (screen.position().x as f64, screen.size().width as f64, 8.0 * scale);
    let width = WIDTH * scale;
    let x = (mid - width / 2.0).min(left + wide - width - gap).max(left + gap);
    let _ = w.set_position(PhysicalPosition::new(x, at.y + size.height + 4.0 * scale));
}

fn show(app: &AppHandle) {
    let Some(w) = panel(app) else { return };
    if !app.state::<Panel>().pinned.load(Relaxed) || !w.is_visible().unwrap_or(false) {
        if let Some(Ok(Some(icon))) = app.tray_by_id("jise").map(|t| t.rect()) {
            place(&w, icon);
        }
    }
    let _ = w.show();
    let _ = w.set_focus();
    tick(&w);
}

fn toggle(app: &AppHandle) {
    let Some(w) = panel(app) else { return };
    if w.is_visible().unwrap_or(false) {
        let _ = w.hide();
        return;
    }
    // Clicking the icon while the panel is open first takes focus away, which hides it. That click means "close".
    let just_hid = app.state::<Panel>().hidden_at.lock().unwrap().take().is_some_and(|t| t.elapsed() < Duration::from_millis(300));
    if !just_hid {
        show(app);
    }
}

/// Lets the page notice a new day even while it is hidden, so the overdue number stays right.
fn tick(w: &WebviewWindow) {
    let _ = w.eval("window.dispatchEvent(new Event('jise:tick'))");
}

/* ---------- The list, also kept as a file so clearing web data can't lose it ---------- */

fn list_file(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_data_dir().ok().map(|d| d.join("jise.json"))
}

#[tauri::command]
fn mirror(app: AppHandle, data: String) -> Result<(), String> {
    let file = list_file(&app).ok_or("no data folder")?;
    fs::create_dir_all(file.parent().unwrap()).map_err(|e| e.to_string())?;
    let part = file.with_extension("part");
    fs::write(&part, data).and_then(|_| fs::rename(&part, &file)).map_err(|e| e.to_string())
}

/* ---------- Things the page can ask for ---------- */

#[tauri::command]
fn set_count(app: AppHandle, late: u32) {
    let Some(tray) = app.tray_by_id("jise") else { return };
    let _ = tray.set_title((late > 0).then(|| late.to_string()));
    let _ = tray.set_tooltip(Some(if late > 0 { format!("Jise: {late} overdue") } else { "Jise".into() }));
}

#[tauri::command]
fn set_pinned(app: AppHandle, on: bool) {
    app.state::<Panel>().pinned.store(on, Relaxed);
}

#[tauri::command]
fn hide_panel(window: WebviewWindow) {
    let _ = window.hide();
}

#[tauri::command]
fn drag(window: WebviewWindow) {
    let _ = window.start_dragging();
}

fn open_in_browser(url: &str) {
    let opener = if cfg!(target_os = "macos") { "open" } else { "xdg-open" };
    let _ = std::process::Command::new(opener).arg(url).spawn();
}

#[tauri::command]
fn open_repo() {
    open_in_browser(REPO);
}

#[tauri::command]
fn download_update() {
    open_in_browser(DOWNLOAD);
}

#[tauri::command]
fn set_alerts(list: Vec<alerts::Alert>) {
    alerts::replace(&list);
}

#[tauri::command]
fn ask_alerts() {
    alerts::ask();
}

#[tauri::command(async)]
fn alerts_state() -> &'static str {
    alerts::state()
}

#[tauri::command]
fn test_alert() {
    alerts::test();
}

#[tauri::command]
fn quit(app: AppHandle) {
    app.exit(0);
}

#[tauri::command]
fn login_state(app: AppHandle) -> bool {
    app.autolaunch().is_enabled().unwrap_or(false)
}

#[tauri::command]
fn set_login(app: AppHandle, on: bool) -> Result<(), String> {
    let a = app.autolaunch();
    if on { a.enable() } else { a.disable() }.map_err(|e| e.to_string())
}

/// Runs a file window with the panel moved behind it and kept open.
fn with_file_window<T>(window: &WebviewWindow, f: impl FnOnce() -> T) -> T {
    let busy = &window.app_handle().state::<Panel>().inner().busy;
    busy.store(true, Relaxed);
    let _ = window.set_always_on_top(false);
    let out = f();
    let _ = window.set_always_on_top(true);
    let _ = window.set_focus();
    busy.store(false, Relaxed);
    out
}

#[tauri::command(async)]
fn save_backup(window: WebviewWindow, name: String, contents: String) -> Result<bool, String> {
    let picked = with_file_window(&window, || {
        window.dialog().file().set_file_name(name).add_filter("Jise backup", &["json"]).blocking_save_file()
    });
    let Some(path) = picked else { return Ok(false) };
    let path = path.into_path().map_err(|e| e.to_string())?;
    fs::write(path, contents).map(|_| true).map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn open_backup(window: WebviewWindow) -> Result<Option<String>, String> {
    let picked = with_file_window(&window, || window.dialog().file().add_filter("Jise backup", &["json"]).blocking_pick_file());
    let Some(path) = picked else { return Ok(None) };
    let path = path.into_path().map_err(|e| e.to_string())?;
    if fs::metadata(&path).map_err(|e| e.to_string())?.len() > MAX_BACKUP_BYTES {
        return Err("too big".into());
    }
    fs::read(path).map(|b| Some(String::from_utf8_lossy(&b).into_owned())).map_err(|e| e.to_string())
}

/* ---------- Start ---------- */

/// True when macOS is running Jise from the installer disk, or from the temporary copy it makes of an app that was
/// never moved. Both paths disappear, and an app whose files are gone gets stuck.
fn on_passing_path(exe: &Path) -> bool {
    exe.starts_with("/Volumes") || exe.components().any(|c| c.as_os_str() == "AppTranslocation")
}

/// Says what to do. macOS shows the message itself, so Jise can quit at once and the disk can be ejected at any time.
fn say_move_first() {
    let _ = std::process::Command::new("/usr/bin/osascript")
        .args(["-e", "activate", "-e", "display alert \"Move Jise to Applications first\" message \"Drag Jise into your Applications folder, then open it from there.\""])
        .spawn();
}

fn main() {
    if cfg!(target_os = "macos") && std::env::current_exe().is_ok_and(|exe| on_passing_path(&exe)) {
        say_move_first();
        return;
    }
    #[allow(unused_mut)]
    let mut app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, Some(vec!["--at-login"])))
        .manage(Panel::default())
        .invoke_handler(tauri::generate_handler![
            mirror, set_count, set_pinned, hide_panel, drag, open_repo, quit, login_state, set_login, save_backup, open_backup,
            download_update, set_alerts, ask_alerts, alerts_state, test_alert
        ])
        .setup(|app| {
            alerts::start(app.handle().clone());

            let open = MenuItem::with_id(app, "open", "Open Jise", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit Jise", true, None::<&str>)?;
            TrayIconBuilder::with_id("jise")
                .icon_templated(Image::from_bytes(include_bytes!("../icons/tray.png"))?) // macOS draws it black or white to suit the menu bar
                .tooltip("Jise")
                .menu(&Menu::with_items(app, &[&open, &quit])?)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, e| match e.id().as_ref() {
                    "open" => show(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, e| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = e {
                        toggle(tray.app_handle());
                    }
                })
                .build(app)?;

            let saved = list_file(app.handle()).and_then(|f| fs::read_to_string(f).ok());
            let w = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("Jise")
                .inner_size(WIDTH, HEIGHT)
                .resizable(false)
                .maximizable(false)
                .minimizable(false)
                .decorations(false)
                .transparent(true)
                .always_on_top(true)
                .visible_on_all_workspaces(true)
                .skip_taskbar(true)
                .visible(false)
                .initialization_script(format!("window.__JISE_APP__ = {};", serde_json::json!({ "saved": saved, "version": env!("CARGO_PKG_VERSION") })))
                .build()?;
            #[cfg(target_os = "macos")]
            over_full_screen_apps(&w);

            let app = app.handle().clone();
            let at_login = std::env::args().any(|a| a == "--at-login");
            std::thread::spawn(move || {
                // The icon needs a moment to get its place in the menu bar.
                std::thread::sleep(Duration::from_millis(600));
                if !at_login {
                    let a = app.clone();
                    let _ = app.run_on_main_thread(move || show(&a));
                }
                loop {
                    std::thread::sleep(Duration::from_secs(300));
                    tick(&w);
                }
            });
            Ok(())
        })
        .on_window_event(|w, e| match e {
            WindowEvent::CloseRequested { api, .. } => {
                api.prevent_close();
                let _ = w.hide();
            }
            WindowEvent::Focused(false) => {
                let p = w.state::<Panel>();
                if !p.pinned.load(Relaxed) && !p.busy.load(Relaxed) && w.is_visible().unwrap_or(false) {
                    *p.hidden_at.lock().unwrap() = Some(Instant::now());
                    let _ = w.hide();
                }
            }
            _ => {}
        })
        .build(tauri::generate_context!())
        .expect("Jise could not start");

    // Menu bar only, no Dock icon. Set before the app starts: any later and it is briefly a normal app, which the Dock remembers.
    #[cfg(target_os = "macos")]
    app.set_activation_policy(tauri::ActivationPolicy::Accessory);

    app.run(|_app, _event| {
        // Opening Jise again from Applications shows the panel.
        #[cfg(target_os = "macos")]
        if let tauri::RunEvent::Reopen { .. } = _event {
            show(_app);
        }
    });
}

/// Also lets the panel appear while another app is full screen.
#[cfg(target_os = "macos")]
fn over_full_screen_apps(w: &WebviewWindow) {
    use objc2_app_kit::{NSWindow, NSWindowCollectionBehavior as B};
    if let Ok(ptr) = w.ns_window() {
        // SAFETY: called from setup, on the main thread, with the live window Tauri just made.
        let win = unsafe { &*(ptr as *const NSWindow) };
        win.setCollectionBehavior(win.collectionBehavior() | B::CanJoinAllSpaces | B::FullScreenAuxiliary);
    }
}

#[cfg(test)]
mod tests {
    use super::on_passing_path;
    use std::path::Path;

    #[test]
    fn only_lasting_paths_may_run() {
        for bad in ["/Volumes/Jise/Jise.app/Contents/MacOS/jise", "/private/var/folders/x/T/AppTranslocation/1-2/d/Jise.app/Contents/MacOS/jise"] {
            assert!(on_passing_path(Path::new(bad)), "{bad}");
        }
        for good in ["/Applications/Jise.app/Contents/MacOS/jise", "/Users/sam/Applications/Jise.app/Contents/MacOS/jise"] {
            assert!(!on_passing_path(Path::new(good)), "{good}");
        }
    }
}
