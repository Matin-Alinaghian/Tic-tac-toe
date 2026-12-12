import { expect, test, type Page } from '@playwright/test';

const SUFFIX = Date.now().toString(36).slice(-5);
const filled = (page: Page) => page.locator('[role="gridcell"]:not([aria-label$="empty"])');

async function signUp(page: Page, label: string) {
  // Keep the shared suffix and stay inside the 20-character username limit.
  const username = `sm_${SUFFIX}_${label}`.slice(0, 20);
  await page.goto('/signup');
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password', { exact: true }).fill('Arena!2026');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/home$/, { timeout: 20_000 });
  return username;
}

test.describe.configure({ mode: 'serial' });

async function tokenFrom(page: Page): Promise<string> {
  return page.evaluate(() => {
    const raw = localStorage.getItem('tta:auth');
    return raw ? JSON.parse(raw).state.token : '';
  });
}

async function befriend(a: Page, b: Page, bUsername: string) {
  await a.goto('/friends');
  await a.getByPlaceholder('Search by username').fill(bUsername);
  await a.getByRole('button', { name: 'Add', exact: true }).first().click();
  await expect(a.getByText(/Request sent/i).first()).toBeVisible({ timeout: 10_000 });

  await b.goto('/friends');
  await b.getByRole('button', { name: 'Accept', exact: true }).first().click();
  await expect(b.getByText(/Friend added/i).first()).toBeVisible({ timeout: 10_000 });
}

test('landing page answers and offers a way in', async ({ page }) => {
  const response = await page.goto('/');
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle(/TicTac Arena/);
  await expect(page.getByRole('link', { name: /sign in/i }).first()).toBeVisible();
});

test('sign up, then play one AI move', async ({ page }) => {
  await signUp(page, 'ai');

  await page.goto('/play/ai');
  const board = page.getByRole('grid').first();
  await expect(board).toBeVisible({ timeout: 15_000 });

  await page.getByRole('gridcell').nth(4).click();
  await expect(filled(page).first()).toBeVisible({ timeout: 10_000 });
  // The AI answers on its own turn.
  await expect.poll(() => filled(page).count(), { timeout: 15_000 }).toBe(2);
});

test('two players meet in a room and one move lands on both boards', async ({ browser }) => {
  const hostContext = await browser.newContext();
  const guestContext = await browser.newContext();
  const host = await hostContext.newPage();
  const guest = await guestContext.newPage();

  try {
    await signUp(host, 'host');
    await signUp(guest, 'guest');

    await host.goto('/online');
    await host.getByRole('button', { name: 'Create private room' }).click();
    const codeText = await host.getByText(/^[A-Z2-9]{6}$/).first().textContent();
    const code = (codeText ?? '').trim();
    expect(code).toHaveLength(6);

    await guest.goto('/online');
    await guest.getByLabel('Room code').fill(code);
    await guest.getByRole('button', { name: 'Join', exact: true }).click();

    // Both pages show a live board once the seats are full.
    await expect(host.getByRole('grid').first()).toBeVisible({ timeout: 15_000 });
    await expect(guest.getByRole('grid').first()).toBeVisible({ timeout: 15_000 });

    const hostStarts = (await host.getByText('Your move').count()) > 0;
    const mover = hostStarts ? host : guest;
    const other = hostStarts ? guest : host;

    await mover.getByRole('gridcell').nth(4).click();

    await expect.poll(() => filled(mover).count(), { timeout: 10_000 }).toBe(1);
    await expect.poll(() => filled(other).count(), { timeout: 10_000 }).toBe(1);
    await expect(other.getByText(/Move 1/)).toBeVisible({ timeout: 10_000 });
  } finally {
    await hostContext.close();
    await guestContext.close();
  }
});

test('store spends earned XP on a look', async ({ page, request }) => {
  await signUp(page, 'store');
  const token = await tokenFrom(page);
  expect(token).not.toBe('');

  // Three AI wins give 150 XP through the normal result endpoint.
  for (let win = 0; win < 3; win += 1) {
    const response = await request.post('/api/games/result', {
      headers: { Authorization: `Bearer ${token}` },
      data: {
        mode: 'ai',
        board_type: 'classic3',
        difficulty: 'easy',
        result: 'win',
        move_count: 5,
      },
    });
    expect(response.ok()).toBeTruthy();
  }

  const catalogBefore = await (
    await request.get('/api/store', { headers: { Authorization: `Bearer ${token}` } })
  ).json();

  await page.goto('/store');
  const buy = page.locator('button[title="Unlock for 120 XP"]').first();
  await expect(buy).toBeVisible({ timeout: 15_000 });
  await buy.click();

  await expect(page.getByText(/unlocked/i).first()).toBeVisible({ timeout: 10_000 });

  // The purchase lowers the spendable balance by the price and keeps total XP.
  const catalogAfter = await (
    await request.get('/api/store', { headers: { Authorization: `Bearer ${token}` } })
  ).json();
  expect(catalogAfter.xp_available).toBe(catalogBefore.xp_available - 120);
  expect(catalogAfter.xp).toBe(catalogBefore.xp);
});

test('a friend invite opens the host room', async ({ browser }) => {
  const hostContext = await browser.newContext();
  const guestContext = await browser.newContext();
  const host = await hostContext.newPage();
  const guest = await guestContext.newPage();

  try {
    await signUp(host, 'invitehost');
    const guestName = await signUp(guest, 'invitefriend');
    await befriend(host, guest, guestName);

    await host.goto('/online');
    await host.getByRole('button', { name: 'Create private room' }).click();
    const code = (await host.getByText(/^[A-Z2-9]{6}$/).first().textContent())?.trim() ?? '';
    expect(code).toHaveLength(6);

    await host.getByRole('button', { name: 'Invite', exact: true }).first().click();
    await expect(host.getByText(/Invite sent/i).first()).toBeVisible({ timeout: 10_000 });

    await guest.goto('/notifications');
    await guest.getByRole('button', { name: 'Join', exact: true }).first().click();

    await expect(guest).toHaveURL(new RegExp(`/online\\?room=${code}`), { timeout: 15_000 });
    await expect(guest.getByRole('grid').first()).toBeVisible({ timeout: 15_000 });
    await expect(host.getByRole('grid').first()).toBeVisible({ timeout: 15_000 });
  } finally {
    await hostContext.close();
    await guestContext.close();
  }
});

test('a two-player cup runs from lobby to champion', async ({ browser }) => {
  const hostContext = await browser.newContext();
  const guestContext = await browser.newContext();
  const host = await hostContext.newPage();
  const guest = await guestContext.newPage();

  try {
    await signUp(host, 'cup1');
    await signUp(guest, 'cup2');

    await host.goto('/tournament');
    await host.getByRole('tab', { name: '2 players' }).click();
    await host.getByRole('button', { name: 'Create cup' }).click();

    const codeText = await host.getByText(/^[A-Z2-9]{6}$/).first().textContent();
    const code = (codeText ?? '').trim();
    expect(code).toHaveLength(6);

    // The invite link fills the last seat and the bracket opens.
    await guest.goto(`/tournament?code=${code}`);
    // A full cup leaves the lobby and shows the bracket with a Ready button.
    await expect(host.getByRole('button', { name: 'I am ready' })).toBeVisible({ timeout: 15_000 });
    await expect(guest.getByRole('button', { name: 'I am ready' })).toBeVisible({ timeout: 15_000 });

    // Both seats press Ready; the server opens the cup room.
    await host.getByRole('button', { name: 'I am ready' }).click();
    await expect(host.getByText(/You are ready/i)).toBeVisible({ timeout: 15_000 });
    await guest.getByRole('button', { name: 'I am ready' }).click();

    const play = host.getByRole('link', { name: /Play now/i });
    await expect(play).toBeVisible({ timeout: 15_000 });
    await expect(guest.getByRole('link', { name: /Play now/i })).toBeVisible({ timeout: 15_000 });

    await play.click();
    await guest.getByRole('link', { name: /Play now/i }).click();
    await expect(host).toHaveURL(/\/online\?room=/, { timeout: 15_000 });
    await expect(guest).toHaveURL(/\/online\?room=/, { timeout: 15_000 });
    await expect(host.getByRole('grid').first()).toBeVisible({ timeout: 15_000 });
    await expect(guest.getByRole('grid').first()).toBeVisible({ timeout: 15_000 });

    // X opens and takes the top row; O answers in the middle row.
    const hostStarts = (await host.getByText('Your move').count()) > 0;
    const xPage = hostStarts ? host : guest;
    const oPage = hostStarts ? guest : host;

    let filledCount = 0;
    const moves: Array<[Page, number]> = [
      [xPage, 0],
      [oPage, 3],
      [xPage, 1],
      [oPage, 4],
      [xPage, 2],
    ];
    for (const [page, index] of moves) {
      await expect(page.getByText('Your move')).toBeVisible({ timeout: 15_000 });
      await page.getByRole('gridcell').nth(index).click();
      filledCount += 1;
      await expect.poll(() => filled(host).count(), { timeout: 15_000 }).toBe(filledCount);
      await expect.poll(() => filled(guest).count(), { timeout: 15_000 }).toBe(filledCount);
    }

    // The winner goes back to the bracket and sees the cup result.
    await expect(xPage.getByRole('dialog', { name: 'Victory' })).toBeVisible({ timeout: 15_000 });
    await expect(oPage.getByRole('dialog', { name: 'Defeat' })).toBeVisible({ timeout: 15_000 });

    await xPage.getByRole('button', { name: /Back to home/i }).click();
    await expect(xPage).toHaveURL(/\/tournament\?code=/, { timeout: 15_000 });
    await expect(xPage.getByText(/Cup champion/i)).toBeVisible({ timeout: 20_000 });
  } finally {
    await hostContext.close();
    await guestContext.close();
  }
});
