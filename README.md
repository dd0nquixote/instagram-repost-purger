# Purge Reposts for Instagram

Removes every repost from your own Instagram account. It works in Chrome, Brave, Edge and other Chromium browsers on a computer.

Instagram's own bulk delete can say "You deleted 100 reposts" and still leave some of them up. This extension bulk deletes first, then opens each leftover post and un-reposts it.

**Removing reposts is permanent.** Save anything you want to keep first.

## Install

1. On this page, click **Code > Download ZIP**, then unzip it.
2. Open `chrome://extensions` (`brave://extensions` in Brave, `edge://extensions` in Edge).
3. Turn on **Developer mode**.
4. Click **Load unpacked** and pick the `extension` folder.

## Use

1. Log in to Instagram in that browser, with the language set to **English**.
2. Click the extension's icon. It opens your reposts page.
3. Click **Remove all reposts** and confirm.
4. Keep the tab open and in front until it says it is done. Press **Stop** at any time to end it.

Expect roughly 20 seconds per 100 reposts, plus a few seconds for each one Instagram leaves behind.

## Good to know

- **Risk:** Instagram may not allow automated actions and could temporarily limit your account. The extension pauses between steps and stops after five failures in a row, but that does not rule out a limit. Use it at your own risk.
- **Privacy:** it never asks for your password and sends nothing anywhere. It only runs on instagram.com, and its progress is kept in that one tab.
- **It can break:** it depends on Instagram's current page layout. If the layout changes, it is built to stop rather than press the wrong button.
- Not affiliated with Instagram or Meta.

## Without installing anything

Open <https://www.instagram.com/your_activity/interactions/reposts>, press F12, open **Console**, paste in all of [`purge.js`](purge.js) and press Enter. This does the bulk delete only and tells you how many reposts are left.

Only paste code into the console that you have read or trust.

## Tests

Both tests use fake pages, so no real account is touched.

- Extension: run `node test-extension.mjs` and open the addresses listed at the top of that file.
- `purge.js`: follow the note at the top of `test.html`.
