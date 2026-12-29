//! Deadline alerts. macOS holds the list and shows each one at its time, even when Jise is closed.
//! The page works out what to say and when (see "Deadline alerts" in app.js).

#[derive(serde::Deserialize)]
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub struct Alert {
    pub id: String,
    pub title: String,
    pub body: String,
    pub year: isize,
    pub month: isize,
    pub day: isize,
    pub hour: isize,
}

#[cfg(target_os = "macos")]
pub use mac::*;

#[cfg(target_os = "macos")]
mod mac {
    use super::Alert;
    use block2::{DynBlock, RcBlock};
    use objc2::{define_class, msg_send, rc::Retained, runtime::{Bool, NSObject, NSObjectProtocol, ProtocolObject}, AllocAnyThread};
    use objc2_foundation::{NSBundle, NSDateComponents, NSError, NSString};
    use objc2_user_notifications::*;
    use std::{ptr::NonNull, sync::{mpsc, OnceLock}, time::Duration};
    use tauri::AppHandle;

    static APP: OnceLock<AppHandle> = OnceLock::new();

    /// macOS only gives alerts to a real app bundle; asking from a bare program crashes it.
    fn center() -> Option<Retained<UNUserNotificationCenter>> {
        NSBundle::mainBundle().bundleIdentifier().map(|_| UNUserNotificationCenter::currentNotificationCenter())
    }

    define_class!(
        // SAFETY: NSObject has no subclassing requirements, and this adds no Drop or state.
        #[unsafe(super(NSObject))]
        #[name = "JiseAlertDelegate"]
        struct Delegate;

        unsafe impl NSObjectProtocol for Delegate {}

        unsafe impl UNUserNotificationCenterDelegate for Delegate {
            /// Show alerts even while the Jise panel is open.
            #[unsafe(method(userNotificationCenter:willPresentNotification:withCompletionHandler:))]
            fn will_present(&self, _: &UNUserNotificationCenter, _: &UNNotification, done: &DynBlock<dyn Fn(UNNotificationPresentationOptions)>) {
                done.call((UNNotificationPresentationOptions::Banner | UNNotificationPresentationOptions::List | UNNotificationPresentationOptions::Sound,));
            }

            /// Clicking an alert opens the panel.
            #[unsafe(method(userNotificationCenter:didReceiveNotificationResponse:withCompletionHandler:))]
            fn did_receive(&self, _: &UNUserNotificationCenter, _: &UNNotificationResponse, done: &DynBlock<dyn Fn()>) {
                if let Some(app) = APP.get() {
                    let a = app.clone();
                    let _ = app.run_on_main_thread(move || crate::show(&a));
                }
                done.call(());
            }
        }
    );

    pub fn start(app: AppHandle) {
        let _ = APP.set(app);
        let Some(center) = center() else { return };
        let delegate: Retained<Delegate> = unsafe { msg_send![Delegate::alloc(), init] };
        center.setDelegate(Some(ProtocolObject::from_ref(&*delegate)));
        std::mem::forget(delegate); // the center doesn't keep it, and it is needed for as long as Jise runs
    }

    /// Asks permission. macOS shows its question once and remembers the answer.
    pub fn ask() {
        let Some(center) = center() else { return };
        let done = RcBlock::new(|_: Bool, e: *mut NSError| {
            if let Some(e) = unsafe { e.as_ref() } {
                eprintln!("alerts: {}", e.localizedDescription());
            }
        });
        center.requestAuthorizationWithOptions_completionHandler(UNAuthorizationOptions::Alert | UNAuthorizationOptions::Sound, &done);
    }

    /// "on", "off" (turned off in System Settings) or "ask" (not answered yet).
    pub fn state() -> &'static str {
        let Some(center) = center() else { return "off" };
        let (tx, rx) = mpsc::channel();
        let done = RcBlock::new(move |s: NonNull<UNNotificationSettings>| {
            let _ = tx.send(unsafe { s.as_ref() }.authorizationStatus());
        });
        center.getNotificationSettingsWithCompletionHandler(&done);
        match rx.recv_timeout(Duration::from_secs(3)) {
            Ok(UNAuthorizationStatus::NotDetermined) => "ask",
            Ok(UNAuthorizationStatus::Denied) | Err(_) => "off",
            Ok(_) => "on",
        }
    }

    fn add(center: &UNUserNotificationCenter, id: &str, title: &str, body: &str, trigger: Option<&UNNotificationTrigger>) {
        let content = UNMutableNotificationContent::new();
        content.setTitle(&NSString::from_str(title));
        content.setBody(&NSString::from_str(body));
        content.setSound(Some(&UNNotificationSound::defaultSound()));
        let request = UNNotificationRequest::requestWithIdentifier_content_trigger(&NSString::from_str(id), &content, trigger);
        center.addNotificationRequest_withCompletionHandler(&request, None);
    }

    /// Replaces everything waiting to be shown.
    pub fn replace(list: &[Alert]) {
        let Some(center) = center() else { return };
        center.removeAllPendingNotificationRequests();
        for a in list {
            let at = NSDateComponents::new();
            at.setYear(a.year);
            at.setMonth(a.month);
            at.setDay(a.day);
            at.setHour(a.hour);
            at.setMinute(0);
            let trigger = UNCalendarNotificationTrigger::triggerWithDateMatchingComponents_repeats(&at, false);
            add(&center, &a.id, &a.title, &a.body, Some(&trigger));
        }
    }

    pub fn test() {
        if let Some(center) = center() {
            add(&center, "test", "Alerts are working", "Jise will tell you before something is due.", None);
        }
    }
}

#[cfg(not(target_os = "macos"))]
mod other {
    pub fn start(_: tauri::AppHandle) {}
    pub fn ask() {}
    pub fn state() -> &'static str { "off" }
    pub fn replace(_: &[super::Alert]) {}
    pub fn test() {}
}
#[cfg(not(target_os = "macos"))]
pub use other::*;
