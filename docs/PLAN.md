# Jise: the plan for version 1

**Problem:** people who deliver work to clients lose track of the dates they promised.
**For:** Sam first, then other videographers, photographers, editors and anyone who owes a client something.

## Decisions

| Question | Decision |
| --- | --- |
| Where does it live? | The Mac menu bar, no browser needed |
| Same list on the phone? | No, Mac only for now |
| The website version? | Keep it, and add a Mac download button |
| Free or paid? | Free |
| Apple's yearly developer fee? | Not yet. The download page explains the one-time "Open Anyway" step |
| Updates? | Jise shows "Update available" with a download button |
| Alerts? | Mac notifications the day before, on the day, and when overdue |
| Where is the data? | On the person's own device, no account |

## How alerts work

- One the day before a step is due, one on the day, and one when it becomes overdue. They arrive at 9 in the morning.
- "Due" means the promised date, or the end of the usual range if no date was promised.
- Nothing for delivered steps, samples, or steps without a date. The same alert never comes twice.
- macOS holds the alerts, so they arrive even if Jise is closed. If the Mac was asleep at 9, they come when it wakes.
- If more than three would arrive together, they become one, which names the first three projects.
- They can be turned off in Settings.

## Still to build

1. Alerts.
2. The update message. It asks GitHub for the latest version number and sends nothing about the person or their list.
   The README's privacy section must say so.
3. A permanent download on GitHub Releases, and the download button and first-open steps on the website.

## Done means

- [ ] Installs on Sam's Mac, and Start at login survives a restart
- [ ] Sam's real projects are in it, and a backup exports and imports
- [ ] Opens over a full-screen app, and the pin keeps it open
- [ ] Alerts arrive on the right days
- [ ] An older version notices a newer one
- [ ] A test email sign-up reaches the Google Form
- [ ] Used for a week of real work
- [ ] One friend installs it without help

## Not in version 1

Phone sync, accounts, payments, automatic updates, a Windows app.
