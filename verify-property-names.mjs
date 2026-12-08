// Verify property names are completely visible (not cut off) on the in-game board.
import { chromium } from 'playwright';
import { io as createClient } from 'socket.io-client';

const BASE = 'http://127.0.0.1:4000';

function makeSocket() {
  return createClient(BASE, { transports: ['websocket'], forceNew: true });
}
function emit(sock, event, payload) {
  return new Promise((resolve) => sock.emit(event, payload, (res) => resolve(res)));
}

(async () => {
  const sock = makeSocket();
  await new Promise((r) => sock.on('connect', r));
  const created = await emit(sock, 'room:create', { nickname: 'Reader' });
  if (!created?.ok) process.exit(1);
  const credentials = created.data.credentials;
  const auth = {
    roomCode: credentials.roomCode,
    playerId: credentials.playerId,
    sessionToken: credentials.sessionToken,
  };
  await emit(sock, 'room:addBot', { ...auth, difficulty: 'EASY' });
  await emit(sock, 'room:setReady', { ...auth, isReady: true });
  await emit(sock, 'room:startGame', auth);
  await new Promise((r) => setTimeout(r, 1500));

  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();

  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await page.evaluate((args) => {
    const creds = JSON.parse(args.creds);
    const json = JSON.stringify(creds);
    const code = creds.roomCode.toUpperCase();
    window.localStorage.setItem(`capitalloop:session:${code}`, json);
    window.localStorage.setItem('capitalloop:lastRoom', code);
    window.localStorage.setItem('capitalloop:nickname', 'Reader');
  }, { creds: JSON.stringify(credentials) });
  await page.goto(`${BASE}/room/${credentials.roomCode}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(4500);

  // Enable board zoom (mobile only) for closer reading — click the "Zoom" button
  try {
    const zoomBtn = page.locator('button', { hasText: 'Zoom' }).first();
    if (await zoomBtn.count() > 0) {
      await zoomBtn.click();
      await page.waitForTimeout(800);
      console.log('Zoom toggle enabled');
    }
  } catch (e) {
    /* zoom btn not visible on this viewport — skip */
  }

  // Get all tile names and their rendered heights
  const tileInfo = await page.evaluate(() => {
    const tiles = Array.from(document.querySelectorAll('.board-tile'));
    return tiles.map((tile) => {
      const nameEl = tile.querySelector('.tile-name');
      const tileRect = tile.getBoundingClientRect();
      const nameRect = nameEl ? nameEl.getBoundingClientRect() : null;
      // Check if any text is clipped by -webkit-line-clamp
      const styles = nameEl ? window.getComputedStyle(nameEl) : null;
      const lineHeight = styles ? parseFloat(styles.lineHeight) : 0;
      const lineHeightCount = nameRect && lineHeight ? nameRect.height / lineHeight : 0;
      // Check overflow via scrollHeight vs clientHeight
      const isClipped = nameEl ? nameEl.scrollHeight > nameEl.clientHeight + 1 : false;
      return {
        tileId: tile.getAttribute('data-tile-id'),
        text: nameEl?.textContent?.trim() || '',
        tileH: Math.round(tileRect.height),
        tileW: Math.round(tileRect.width),
        nameH: nameRect ? Math.round(nameRect.height) : 0,
        lineCount: Math.round(lineHeightCount * 10) / 10,
        clipped: isClipped,
      };
    });
  });

  console.log(`Total tiles: ${tileInfo.length}`);
  console.log(`Tiles with names: ${tileInfo.filter((t) => t.text).length}`);
  console.log(`Tiles with clipped names: ${tileInfo.filter((t) => t.clipped).length}`);
  console.log('\nSample tiles with names:');
  tileInfo.filter((t) => t.text).slice(0, 12).forEach((t) => {
    console.log(`  Tile #${t.tileId}: "${t.text}" tileW=${t.tileW}px tileH=${t.tileH}px nameH=${t.nameH}px lines=${t.lineCount} clipped=${t.clipped}`);
  });

  await browser.close();
  sock.disconnect();
  process.exit(0);
})();
