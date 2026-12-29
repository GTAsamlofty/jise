# Jise

**Keep every promise you owe a client.**

The name comes from the Yoruba word *jíṣẹ́*: to deliver what you were sent to deliver.

![Jise in its three themes: Editorial dark, Native Mac and Light frost](docs/themes.png)

Four numbers on top: what is overdue, due now, coming and delivered. Tap one to see only those.
Below, one list of your projects, most urgent first. Tap a project to mark something delivered,
set a date you promised, add a note or add another step.

**Try it:** https://gtasamlofty.github.io/jise/

## Who it is for

Pick what you deliver the first time you open it. Each choice comes with a few sample projects
(clear them with one tap) and sensible due dates you can change in Settings.

| You make | It tracks | Usually due after the date |
| --- | --- | --- |
| **Films** (wedding and event videographers) | Highlight, reels, full film | 2 to 3 weeks, 1 to 2 weeks, 6 to 8 weeks |
| **Photos** (photographers) | Sneak peek, gallery, album | 2 to 3 days, 2 to 4 weeks, 8 to 12 weeks |
| **Content** (creators, editors) | Draft, final cut, posted | 2 to 4 days, 5 to 7 days, 7 to 10 days |
| **Anything else** | Your own steps | A date you pick for each one |

Any project can add, rename or remove steps, so the choices are a starting point, not a rule.

How the status works: before the usual due time it is **Coming**, inside it it is **Due now**,
after it (or after a date you promised) and not delivered it is **Overdue**.

## Put it on your computer or phone

The easiest way: press **Install** in the tip at the bottom of Jise (or **Install app** in the "…" menu). It opens the install window, or shows the steps for your browser.

- **Safari:** open the page, then choose **File > Add to Dock**.
- **Chrome or Edge:** open the page, then click the install icon in the address bar (or use **Install app** in the "…" menu).

Installed, Jise is just the panel: a small window in the top-right corner of your screen, with nothing
around it. Drag it by the top bar. Resize or move it and it opens the same way next time. To get the
small size back, choose **Compact window** in the "…" menu. It works without internet.
On a phone, use **Share > Add to Home Screen** (iPhone) or **Install app** (Android).

## Float on top

In Chrome and Edge on a computer, press the pin button at the top of Jise (or **Float on top** in the
"…" menu). Jise moves into a small window that stays above your other windows, so you can see your list
while you work in other apps. It floats while the Jise window or tab it came from stays open (you can
minimise that one). Close the floating window, or press **Bring it back**, and Jise returns to its window.

Safari, Firefox and phones can't do this, so the button doesn't show there.

## Mac app

**[Download Jise for Mac](https://github.com/GTAsamlofty/jise/releases/latest/download/Jise.dmg)** (free, macOS 12.3 or later)

It lives in the menu bar, by the clock, with no browser needed. Click the J to drop the list down, click away to hide it. The number
beside it is how many things are overdue. It tells you the day before something is due and when it becomes overdue, and shows a
message when there is a newer version.

1. Open the download and drag Jise into Applications.
2. Open Jise. Your Mac blocks it the first time, because Jise isn't registered with Apple. Click **Done**.
3. Open **System Settings > Privacy & Security**, scroll down and click **Open Anyway**.
4. Click the **J** by the clock.

The Mac app keeps its own list on your Mac. To bring your list from the website, use **Export backup** there and **Import it** here.

The code is in `desktop/`: it wraps the same screens with [Tauri](https://tauri.app).
To build it on a Mac with Node and Rust installed: `cd desktop && npm ci && npx tauri build`.

## Your data stays with you

Your projects stay on this device. Email is optional.

Your projects, dates and notes are saved in your browser, on your device only. There is no account,
no server for your data and no analytics.

The website can only ever send one thing: the optional sign-up. When you first open it, you can leave your
email to hear about new tools, or skip. If you type your email and press **Keep me posted**, two things
are sent: the email you typed and which starting type you picked (films, photos, content or anything).
They go to a Google Form owned by the author. If you skip, nothing is sent. To be removed, reply to any
email or open an issue on the repository. Nothing else is ever sent.

The Mac app also asks GitHub once a day for the number of its latest version. That request says nothing about you or your list.
Alerts are made on your Mac and never leave it.

Because your projects never leave your device, clearing your browser data also clears your list. **Back it up now and then:**
open "…" > **Settings** > **Export backup** to save a small file. **Import backup** puts it back,
on the same device or a new one. Jise reminds you when it has been a while, and asks your browser not to
clear the list on its own.

**Installing from Safari?** On iPhone, iPad and Mac, the installed app keeps its own list, separate from Safari.
Export a backup in Safari first, then choose **Import it** on the installed app's first screen.

## Run it yourself

No build step. Serve the folder with any static server, for example:

```
python3 -m http.server 8000
```

Then open http://localhost:8000. To publish, push the folder to a GitHub repository and turn on GitHub Pages.

To show the "View on GitHub" link in the app, set `REPO_URL` at the top of `app.js`.

Files: `index.html`, `app.css`, `app.js`, `manifest.webmanifest`, `sw.js` (offline cache), `icons/`.
When you change a file, bump `CACHE` in `sw.js` (for example `jise-v9`) so installed copies pick it up.

## Licence

MIT. See [LICENSE](LICENSE).

## Credits

Created by Sam Lofty. He built Jise for his own film delivery workflow and is sharing it for anyone else who owes people things on a deadline.

Source: https://github.com/GTAsamlofty/jise
