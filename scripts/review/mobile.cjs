const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium' });
  const p = await b.newPage();
  p.on('pageerror', (e) => console.log(e.message));
  // ONLY=project checks just the paths that start with that text.
  const paths = [
    '',
    'register',
    'guest/dashboard',
    'sqlcraft/sandbox',
    'sqlcraft/j277/2',
    'formcraft',
    'project/novafest',
    'project/novafest/sqlcraft',
    'project/novafest/formcraft',
    'project/novafest/connections',
    'project/novafest/backend',
    'project/novafest/testing',
    'project/canteen/task/2',
  ].filter((path) => path.startsWith(process.env.ONLY || ''));
  try {
    for (const path of paths) {
      await p.goto('http://localhost:4260/#/' + path);
      await p.waitForTimeout(path ? 400 : 1300);
      for (const width of [320, 390, 768, 960, 1366]) {
        await p.setViewportSize({ width, height: 768 });
        await p.waitForTimeout(60);
        const sizes = await p.evaluate(() => [
          document.documentElement.scrollWidth,
          document.documentElement.scrollHeight,
          ...[
            ...document.querySelectorAll(
              'main.lab-content,.dash-layout main,.sql-app,.project-tool,.skill-guide,.project-lab,.form-lab',
            ),
          ].map((e) => [
            e.className,
            e.scrollWidth - e.clientWidth,
            e.clientHeight,
          ]),
        ]);
        if (sizes[0] > width || sizes.slice(2).some((s) => s[1] > 1))
          throw Error('Overflow ' + path + ' ' + width + JSON.stringify(sizes));
        if (width === 390)
          await p.screenshot({
            path: '/tmp/m-' + path.replaceAll('/', '-') + '.png',
          });
      }
    }
  } finally {
    await b.close();
  }
})();
