/*
 * Step 1, "bulk":   delete reposts 100 at a time on the activity page.
 * Step 2, "list":   Instagram silently keeps some of them, so collect those from the profile.
 * Step 3, "single": open each leftover post and press its repost button.
 * Step 4, "check":  count what is still on the profile.
 *
 * Progress lives in sessionStorage because steps 2-4 load new pages. It stays in this tab only.
 */
(() => {
  const KEY = 'purge-reposts';
  const LIST_PATH = '/your_activity/interactions/reposts';
  const BATCH = 100;
  const PAUSE = 1200; // ms between steps; going faster makes a temporary Instagram block more likely
  const TIMEOUT = 20000;
  // Only the drawing inside the repost icon shows whether a post is reposted (measured December 2026).
  // Anything else is left alone, because pressing the button on a post that is not reposted would repost it.
  const REPOSTED_ICON = 567;
  const NOT_REPOSTED_ICON = 544;

  const load = () => JSON.parse(sessionStorage.getItem(KEY));
  const save = (state) => sessionStorage.setItem(KEY, JSON.stringify(state));
  const clear = () => sessionStorage.removeItem(KEY);
  const path = () => location.pathname.replace(/\/$/, '');

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const waitFor = async (get, timeout = TIMEOUT) => {
    for (const end = Date.now() + timeout; Date.now() < end; await sleep(150)) {
      const found = get();
      if (found) return found;
    }
  };
  const visible = (el) => el.getClientRects().length > 0;
  const byText = (selector, text) =>
    [...document.querySelectorAll(selector)].find((el) => visible(el) && el.textContent.trim() === text);

  // --- On-page panel -------------------------------------------------------

  const panel = document.createElement('div');
  panel.style.cssText =
    'position:fixed;top:16px;right:16px;z-index:2147483647;width:270px;padding:14px;border-radius:12px;' +
    'background:#fff;color:#111;font:14px/1.4 system-ui,sans-serif;box-shadow:0 4px 24px rgba(0,0,0,.45)';
  const status = document.createElement('div');
  status.setAttribute('role', 'status');
  const button = document.createElement('button');
  button.style.cssText =
    'margin-top:10px;width:100%;padding:9px;border:0;border-radius:8px;background:#c62828;color:#fff;font:600 14px system-ui,sans-serif;cursor:pointer';
  panel.append(status, button);

  const show = (message, label, onClick) => {
    status.textContent = message;
    button.textContent = label;
    button.onclick = onClick;
    if (!panel.isConnected) document.body.append(panel);
  };
  const progress = (message) =>
    show(`${message} Keep this tab open and in front.`, 'Stop', () => {
      clear();
      location.reload(); // ends whatever is running on this page
    });
  const finish = (message) => {
    clear();
    show(message, 'Close', () => panel.remove());
  };

  // --- Step 1: bulk delete -------------------------------------------------

  const activityPosts = () => [...document.querySelectorAll('[role="button"][aria-label*=", shared "]')];
  const loadAllActivity = async () => {
    let count = 0;
    for (let idle = 0; idle < 5; idle++) {
      activityPosts().at(-1)?.scrollIntoView();
      await sleep(600);
      if (activityPosts().length > count) {
        count = activityPosts().length;
        idle = -1;
      }
    }
    return count;
  };

  const deleteBatch = async (fromEnd) => {
    const select = byText('span', 'Select');
    if (!select) throw new Error('No "Select" link found.');
    select.click();
    const boxes = () => [...document.querySelectorAll('[aria-label="Toggle checkbox"]')].filter(visible);
    if (!(await waitFor(() => boxes().length))) throw new Error('No checkboxes appeared.');
    await sleep(PAUSE);

    const batch = fromEnd ? boxes().slice(-BATCH) : boxes().slice(0, BATCH);
    for (const box of batch) {
      box.click();
      await sleep(20);
    }
    // Instagram remembers ticks after Cancel, so clicking a box may have unticked it.
    if (!(await waitFor(() => byText('span', `${batch.length} selected`)))) {
      throw new Error('Some reposts were already ticked. Reload the page and start again.');
    }
    await sleep(PAUSE);

    // Two nested elements carry this label; only the inner one reacts.
    const remove = [...document.querySelectorAll('[role="button"][aria-label="Delete"]')].filter(visible).at(-1);
    if (!remove) throw new Error('No Delete button found.');
    // The sibling pages delete comments and likes with the same buttons.
    if (path() !== LIST_PATH) throw new Error('The page changed.');
    remove.click();
    const ok = await waitFor(() => byText('button', 'Delete'));
    if (!ok) throw new Error('No confirmation popup appeared.');
    await sleep(PAUSE);
    ok.click();
    await sleep(5000); // the list empties and reloads
  };

  const bulk = async (state) => {
    progress('Counting your reposts...');
    await waitFor(() => (activityPosts().length && byText('span', 'Select')) || byText('span', 'No reposts'));
    const total = await loadAllActivity();
    if (!total) return finish('No reposts found. If you do have some, set Instagram to English and try again.');

    // Work from both ends in turn so reposts that will not go cannot hide the rest.
    let left = total;
    for (let pass = 0, stalled = 0; left && stalled < 2; pass++) {
      progress(`Removed ${total - left} of ${total}...`);
      await deleteBatch(pass % 2 === 1);
      const now = await loadAllActivity();
      stalled = now < left ? 0 : stalled + 1;
      left = now;
    }
    if (!left) return finish(`Done. Removed ${total} reposts.`);

    const profile = document.querySelector('a[href] img[alt$="\'s profile picture"]')?.closest('a').getAttribute('href');
    if (!/^\/[\w.]+\/$/.test(profile ?? '')) {
      throw new Error(`Removed ${total - left}, but could not find your profile to remove the last ${left}.`);
    }
    save({ ...state, step: 'list', profile, total });
    location.assign(`${profile}reposts/`);
  };

  // --- Steps 2 and 4: read the Reposts tab on the profile ------------------

  const profileReposts = async ({ profile }) => {
    const codes = new Set();
    const collect = () => {
      for (const link of document.querySelectorAll('main a[href*="/p/"], main a[href*="/reel/"]')) {
        const href = link.getAttribute('href');
        // With no reposts left, Instagram may show your own posts here instead.
        if (!href.startsWith(profile)) codes.add(href.split('/').filter(Boolean).pop());
      }
      return codes.size;
    };
    await waitFor(collect, 10000);
    for (let idle = 0; idle < 5; idle++) {
      const before = codes.size;
      window.scrollTo(0, document.body.scrollHeight);
      await sleep(700);
      if (collect() > before) idle = -1;
    }
    return [...codes].filter((code) => /^[\w-]+$/.test(code));
  };

  const list = async (state) => {
    progress('Finding the reposts Instagram did not remove...');
    const queue = await profileReposts(state);
    if (!queue.length) throw new Error('Some reposts are left, but the Reposts tab on your profile did not show them.');
    save({ ...state, step: 'single', queue, leftovers: queue.length, failed: 0 });
    location.assign(`/p/${queue[0]}/`);
  };

  const check = async (state) => {
    progress('Checking your profile...');
    const left = (await profileReposts(state)).length;
    finish(left
      ? `Removed ${Math.max(0, state.total - left)} of ${state.total} reposts. ${left} would not go; try again later.`
      : `Done. Removed ${state.total} reposts, and none are showing on your profile.`);
  };

  // --- Step 3: un-repost one leftover, then load the next --------------------

  const single = async (state) => {
    const { queue, leftovers } = state;
    progress(`Removing leftover ${leftovers - queue.length + 1} of ${leftovers}...`);
    const icon = (size) => {
      const icons = document.querySelectorAll('svg[aria-label="Repost"][height="24"]');
      return icons.length === 1 && icons[0].innerHTML.length === size && icons[0];
    };
    const reposted = await waitFor(() => icon(REPOSTED_ICON), 8000);
    reposted?.closest('button, [role="button"]')?.click();
    const removed = reposted && (await waitFor(() => icon(NOT_REPOSTED_ICON), 5000));
    await sleep(PAUSE); // lets the request finish before leaving the page

    const failed = removed ? 0 : state.failed + 1;
    if (failed === 5) {
      throw new Error('Five posts in a row failed. Instagram may be limiting you, or its page changed. Try again tomorrow.');
    }
    const rest = queue.slice(1);
    if (!load()) return; // Stop was pressed
    save({ ...state, queue: rest, failed, step: rest.length ? 'single' : 'check' });
    location.assign(rest.length ? `/p/${rest[0]}/` : `${state.profile}reposts/`);
  };

  // --- Start or resume -------------------------------------------------------

  const run = async (state) => {
    const steps = {
      bulk: [bulk, LIST_PATH],
      list: [list, `${state.profile}reposts`],
      single: [single, `/p/${state.queue?.[0]}`],
      check: [check, `${state.profile}reposts`],
    };
    const [step, expectedPath] = steps[state.step];
    try {
      if (path() !== expectedPath) throw new Error('Instagram opened a different page. It may want you to log in or confirm something.');
      await step(state);
    } catch (error) {
      finish(`Stopped: ${error.message}`);
    }
  };

  const state = load();
  if (state && state.step !== 'bulk') {
    run(state);
  } else if (path() === LIST_PATH) {
    clear();
    show('Remove every repost from the account you are logged in to.', 'Remove all reposts', () => {
      if (!confirm('Permanently remove ALL reposts from this account? This cannot be undone.')) return;
      const fresh = { step: 'bulk' };
      save(fresh);
      run(fresh);
    });
  }
})();
