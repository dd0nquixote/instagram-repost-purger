/*
 * Removes every repost from your own Instagram account.
 *
 * 1. Log in on a desktop browser, with Instagram set to English.
 * 2. Open https://www.instagram.com/your_activity/interactions/reposts
 * 3. Press F12, open Console, paste this whole file, press Enter.
 *
 * Reload the page to stop. Removed reposts cannot be restored in bulk.
 */
(async () => {
  const BATCH = 100;
  const PAUSE = 1200; // ms between steps; going faster makes a temporary Instagram block more likely
  const TIMEOUT = 30000;

  // The sibling pages delete comments and likes with the same buttons, so never run there.
  const onRepostsPage = () => /^\/your_activity\/interactions\/reposts\/?$/.test(location.pathname);
  if (!onRepostsPage()) {
    return console.error('Open https://www.instagram.com/your_activity/interactions/reposts first.');
  }
  if (!confirm('Remove ALL reposts from this account? This cannot be undone.')) return;

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const visible = (el) => el.getClientRects().length > 0;
  const byText = (selector, text) =>
    [...document.querySelectorAll(selector)].find((el) => visible(el) && el.textContent.trim() === text);
  const selectLink = () => byText('span', 'Select');
  const waitFor = async (get) => {
    for (const end = Date.now() + TIMEOUT; Date.now() < end; await sleep(250)) {
      const found = get();
      if (found) return found;
    }
  };
  const posts = () => [...document.querySelectorAll('[role="button"][aria-label*=", shared "]')];
  // Scrolls until nothing new appears for 3 seconds, then returns how many reposts there are.
  const loadAll = async () => {
    let count = 0;
    for (let idle = 0; idle < 5; idle++) {
      posts().at(-1)?.scrollIntoView();
      await sleep(600);
      if (posts().length > count) {
        count = posts().length;
        idle = -1;
      }
    }
    return count;
  };

  let removed = 0;
  try {
    await waitFor(() => posts().length && selectLink());
    let total = await loadAll();
    if (!total) return console.log('No reposts found: there are none, or Instagram is not in English or changed its page.');
    console.log(`Found ${total} reposts.`);

    // Instagram silently fails to remove some reposts. Alternate between the two ends of the list
    // so those cannot hide the rest, and stop once neither end makes progress.
    for (let pass = 0, stalled = 0; total && stalled < 2; pass++) {
      const select = selectLink();
      if (!select) throw new Error('No "Select" link found.');
      select.click();

      const boxes = () => [...document.querySelectorAll('[aria-label="Toggle checkbox"]')].filter(visible);
      if (!(await waitFor(() => boxes().length))) throw new Error('No checkboxes appeared.');
      await sleep(PAUSE);
      const batch = pass % 2 ? boxes().slice(-BATCH) : boxes().slice(0, BATCH);
      for (const box of batch) {
        box.click();
        await sleep(20);
      }
      // Instagram remembers ticks after Cancel, so clicking a box may have unticked it.
      if (!(await waitFor(() => byText('span', `${batch.length} selected`)))) {
        throw new Error('Some reposts were already ticked. Reload the page and run this again.');
      }
      await sleep(PAUSE);

      // Two nested elements carry this label; only the inner one reacts.
      const remove = [...document.querySelectorAll('[role="button"][aria-label="Delete"]')].filter(visible).at(-1);
      if (!remove) throw new Error('No Delete button found.');
      if (!onRepostsPage()) throw new Error('The page changed.');
      remove.click();
      const ok = await waitFor(() => byText('button', 'Delete'));
      if (!ok) throw new Error('No confirmation popup appeared.');
      await sleep(PAUSE);
      ok.click();

      await sleep(5000); // the list empties and reloads
      const left = await loadAll();
      stalled = left < total ? 0 : stalled + 1;
      removed += Math.max(0, total - left);
      total = left;
      console.log(`Removed ${removed}, ${total} left...`);
    }
    if (total) {
      console.warn(`Removed ${removed}. Instagram would not bulk-remove the last ${total}: open each one from the Reposts tab on your profile, reload it, and press its repost button.`);
    } else {
      console.log(`Finished: removed ${removed}. Reload to check.`);
    }
  } catch (error) {
    console.error(`Stopped after removing ${removed}: ${error.message}`);
  }
})();
