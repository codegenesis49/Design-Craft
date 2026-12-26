// A tab that was open during an update still runs the old pages, but reads the
// new lessons. Moving between lessons in such a tab loads the new version.
const WAIT = 5 * 60_000;
let checked = 0;

export async function keepFresh() {
  const now = performance.now();
  if (now - checked < WAIT) return;
  checked = now;
  const mine = document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/"]')?.getAttribute('src');
  if (!mine) return;
  try {
    const page = await fetch(location.pathname, { cache: 'no-store' });
    const html = page.ok ? await page.text() : '';
    if (html.includes('/assets/index-') && !html.includes(mine)) location.reload();
  } catch {
    // Offline: carry on with what is here.
  }
}
