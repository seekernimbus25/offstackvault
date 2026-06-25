/**
 * Open a Beehiiv publication in Chromium; print cookies after you log in.
 * Usage: node scripts/dump-beehiiv-session.cjs https://www.growthunhinged.com
 */
const { chromium } = require('playwright');

const startUrl = process.argv[2] || 'https://www.growthunhinged.com';

(async () => {
  const browser = await chromium.launch({ headless: false });
  const context = await browser.newContext();
  const page = await context.newPage();
  console.log('Open this URL and sign in as a subscriber:', startUrl);
  await page.goto(startUrl, { waitUntil: 'domcontentloaded' });
  console.log('Press Enter in this terminal after you are logged in…');
  await new Promise((resolve) => process.stdin.once('data', resolve));
  const cookies = await context.cookies();
  const token = cookies.find((c) => c.name === 'token');
  if (token) {
    console.log('\nCopy this value into the app (token cookie):\n');
    console.log(token.value);
  } else {
    console.log('\nNo token cookie found. Cookies on this origin:');
    for (const c of cookies) console.log(`  ${c.name} (${c.domain})`);
  }
  await browser.close();
  process.exit(0);
})();
