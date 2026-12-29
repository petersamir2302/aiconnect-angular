import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { installWallet } from './wallet';

// A card ignores a click in its first half second, which was meant for what stood there before.
const CARD_SETTLES_MS = 600;

async function openChat(page: Page): Promise<void> {
  const open = page.getByRole('button', { name: /Ask the assistant|Waiting for your approval|اسأل المساعد/ });
  if (await open.isVisible()) {
    await open.click();
  }
}

async function ask(page: Page, question: string): Promise<void> {
  await page.locator('#question').fill(question);
  await page.locator('#question').press('Enter');
}

async function answerCard(page: Page, answer: 'Approve' | 'Decline'): Promise<void> {
  const button = page.getByRole('button', { name: answer });
  await button.waitFor();
  await page.waitForTimeout(CARD_SETTLES_MS);
  await button.click();
}

// The river still shows the day before until the page has drawn the one just picked.
async function pickDay(page: Page, index: number): Promise<void> {
  const day = page.locator('.days button').nth(index);
  await day.click();
  await expect(day).toHaveAttribute('aria-pressed', 'true');
}

const closeChat = async (page: Page) => page.keyboard.press('Escape');
const found = (page: Page) => page.locator('.sail.found');
const tickets = (page: Page) => page.locator('.ticket');

test('the assistant finds sailings on the page and books one the visitor approves', async ({ page }) => {
  await installWallet(page);
  await page.goto('/');
  await openChat(page);
  await ask(page, 'Something quiet at sunset for two');
  await expect(page.getByText('Shall I book it?')).toBeVisible();
  await expect(page.locator('.answer strong')).toHaveText('sunset sail');
  await closeChat(page);
  await expect(found(page).first()).toBeVisible();
  await openChat(page);
  await ask(page, 'Yes, book it');
  const card = page.getByRole('group', { name: 'Book this sailing?' });
  await expect(card).toContainText('2 seats');
  await expect(card).toContainText('EGP');
  await expect(tickets(page)).toHaveCount(0);
  await answerCard(page, 'Approve');
  await expect(page.getByText('Done, your seats are booked.')).toBeVisible();
  await expect(tickets(page)).toHaveCount(1);
  // The card took its focused button with it, and Escape still closes the chat that covers a phone's page.
  await closeChat(page);
  await tickets(page).getByRole('button', { name: 'Cancel booking' }).click();
  await page.getByRole('button', { name: 'Keep it' }).click();
  await page.reload();
  await expect(tickets(page)).toHaveCount(1);
  // The conversation is still there too, and goes on.
  await openChat(page);
  await expect(page.getByText('Done, your seats are booked.')).toBeVisible();
  await expect(page.getByText('Booking: done')).toHaveCount(1);
  await ask(page, 'Hello again');
  await expect(page.getByText('Ask me about a sailing.')).toBeVisible();
});

test('a declined card books nothing', async ({ page }) => {
  await installWallet(page);
  await page.goto('/');
  await openChat(page);
  await ask(page, 'A sunset for two');
  await expect(page.getByText('Shall I book it?')).toBeVisible();
  await ask(page, 'Book it');
  await answerCard(page, 'Decline');
  await expect(page.getByText('All right, nothing is booked.')).toBeVisible();
  await expect(page.getByText('Booking: you declined')).toBeVisible();
  await expect(tickets(page)).toHaveCount(0);
});

test('the card names the booking it cancels, and approves nothing it cannot show', async ({ page }) => {
  await installWallet(page);
  await page.goto('/');
  await openChat(page);
  await ask(page, 'A sunset for two');
  await expect(page.getByText('Shall I book it?')).toBeVisible();
  await ask(page, 'Book it');
  await answerCard(page, 'Approve');
  await expect(page.getByText('Done, your seats are booked.')).toBeVisible();
  await ask(page, 'Book the moon');
  await expect(page.getByText('This sailing is not on the timetable')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve' })).toBeDisabled();
  await answerCard(page, 'Decline');
  await expect(page.getByText('All right, nothing is booked.')).toBeVisible();
  const ref = (await tickets(page).locator('.ref').textContent())!;
  await ask(page, 'Cancel it');
  await expect(page.getByRole('group', { name: 'Cancel this booking?' })).toContainText(ref);
  await answerCard(page, 'Approve');
  await expect(page.getByText('It is cancelled.')).toBeVisible();
  await expect(tickets(page)).toHaveCount(0);
});

test('on a phone the page stays in view above the chat, and a hidden card says so', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'The chat is beside the page on a desktop');
  await installWallet(page);
  await page.goto('/');
  await openChat(page);
  await ask(page, 'A sunset for two');
  await expect(page.getByText('Shall I book it?')).toBeVisible();
  const sheet = (await page.locator('#chat').boundingBox())!;
  const sail = (await found(page).first().boundingBox())!;
  expect(sail.y).toBeGreaterThanOrEqual(0);
  expect(sail.y + sail.height).toBeLessThanOrEqual(sheet.y);
  await ask(page, 'Book it');
  await page.getByRole('button', { name: 'Approve' }).waitFor();
  await closeChat(page);
  await page.getByRole('button', { name: 'Waiting for your approval' }).click();
  await answerCard(page, 'Approve');
  await expect(tickets(page)).toHaveCount(1);
});

test('an answer that fails after it booked goes on without booking again', async ({ page }) => {
  await installWallet(page, { failsAfterBooking: true });
  await page.goto('/');
  await openChat(page);
  await ask(page, 'A sunset for two');
  await expect(page.getByText('Shall I book it?')).toBeVisible();
  await ask(page, 'Book it');
  await answerCard(page, 'Approve');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('Done, your seats are booked.')).toBeVisible();
  await expect(page.getByText('Booking: done')).toHaveCount(1);
  await expect(tickets(page)).toHaveCount(1);
});

test('a question asked before the visitor connects goes out once they do', async ({ page }) => {
  await installWallet(page, { connected: false });
  await page.goto('/');
  await openChat(page);
  await ask(page, 'A sunset for two');
  await page.getByRole('button', { name: 'Connect your AI' }).click();
  await expect(page.getByText('Shall I book it?')).toBeVisible();
  await expect(page.locator('.asked')).toHaveCount(1);
});

test('without a wallet the page offers one, and still books by hand', async ({ page, isMobile }) => {
  await page.goto('/');
  await openChat(page);
  await ask(page, 'A sunset for two');
  // On an Android phone the wallet is an app, which the page opens itself.
  await expect(isMobile ? page.getByRole('button', { name: 'Use the TensorPass app' })
    : page.getByRole('link', { name: 'Add AI Wallet' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Sign in with OpenRouter/ })).toBeVisible();
  await closeChat(page);
  await pickDay(page, 2);
  await page.locator('.sail:not(.full)').first().click();
  await page.getByRole('button', { name: /^Book for/ }).click();
  await expect(tickets(page)).toHaveCount(1);
  await page.getByRole('button', { name: 'Cancel booking' }).click();
  await page.getByRole('button', { name: 'Yes, cancel' }).click();
  await expect(tickets(page)).toHaveCount(0);
});

test('a visitor with no AI can watch an example, which books only what they approve', async ({ page }) => {
  await page.goto('/');
  await openChat(page);
  await expect(page.getByText('It answers with your own AI account')).toBeVisible();
  await page.getByRole('button', { name: 'Watch a scripted example' }).click();
  await expect(page.getByText('A scripted example. No AI is answering.')).toBeVisible();
  await answerCard(page, 'Decline');
  await expect(page.getByText('All right, nothing is booked.')).toBeVisible();
  await expect(tickets(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'End the example' }).click();
  await page.getByRole('button', { name: 'Watch a scripted example' }).click();
  await answerCard(page, 'Approve');
  await expect(page.getByText('the booking is real on this page')).toBeVisible();
  await expect(tickets(page)).toHaveCount(1);
  // A question of their own ends the example, and asks for an AI.
  await ask(page, 'And in the morning?');
  await expect(page.getByText('Connect your AI to get the answer')).toBeVisible();
  await expect(page.getByText('A scripted example. No AI is answering.')).toHaveCount(0);
});

test('the question is back in its box after the reload that starts a new wallet', async ({ page, isMobile }) => {
  test.skip(isMobile, 'A phone hands the page to an app and never reloads for an extension');
  await page.goto('/');
  await ask(page, 'A sunset for two');
  await page.getByRole('button', { name: 'I added it, reload' }).click();
  await expect(page.getByText('A sunset for two')).toHaveCount(0);
  await expect(page.locator('#question')).toHaveValue('A sunset for two');
});

test('Chrome on an iPhone hands the question over to Safari', async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL, viewport: { width: 390, height: 844 },
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/138.0.7204.53 Mobile/15E148 Safari/604.1',
  });
  const page = await context.newPage();
  await page.goto('/');
  await openChat(page);
  await ask(page, 'A sunset for two');
  await expect(page.getByRole('link', { name: 'Continue in Safari' }))
    .toHaveAttribute('href', /^x-safari-https?:.*#aiconnect-draft=A%20sunset%20for%20two$/);
  await expect(page.getByRole('link', { name: 'Open in AI Wallet' })).toBeVisible();
  await context.close();
});

test('picking a sail brings its details into view', async ({ page }) => {
  await page.goto('/');
  await pickDay(page, 2);
  const sail = page.locator('.sail:not(.full)').first();
  await sail.click();
  const card = page.locator('app-sailing-card');
  await expect(card).toBeFocused();
  await expect(card.getByRole('button', { name: /^Book for/ })).toBeInViewport({ ratio: 1 });
  // On a phone the button that opens the chat floats over the page, and leaves the whole card free.
  const floating = page.locator('button.ask');
  if (await floating.isVisible()) {
    const top = (await floating.boundingBox())!.y;
    await expect.poll(async () => { const box = (await card.boundingBox())!; return box.y + box.height; }).toBeLessThanOrEqual(top);
  }
  await card.getByRole('button', { name: 'Close' }).click();
  await expect(sail).toBeFocused();
});

test('a ninth booking is refused with the reason, which goes when another sail is picked', async ({ page }) => {
  await page.goto('/');
  const post = (data: unknown) => page.request.post('/api/mcp', { headers: { accept: 'application/json, text/event-stream' }, data });
  const call = (id: number, name: string, args: object = {}) => ({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } });
  const { result } = await (await post(call(1, 'search_sailings', { seats: 1 }))).json();
  const { sailings } = JSON.parse(result.content[0].text) as { sailings: { id: string; date: string }[] };
  // A day with two sails to pick, and eight sailings of the other days to hold before that.
  const day = sailings.find(({ date }, index) => sailings[index + 1]?.date === date)!.date;
  const others = sailings.filter(({ date }) => date !== day).slice(0, 8);
  await post(others.map(({ id }, index) => call(index, 'book_sailing', { sailing_id: id, seats: 1 })));
  await page.reload();
  await expect(tickets(page)).toHaveCount(8);
  const button = page.locator('.days button').filter({ has: page.locator('b', { hasText: new RegExp(`^${Number(day.slice(8))}$`) }) });
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  const sails = page.locator('.sail:not(.full)');
  await sails.nth(0).click();
  await page.getByRole('button', { name: /^Book for/ }).click();
  await expect(page.getByRole('alert')).toHaveText('You can hold 8 bookings at most. Cancel one first.');
  await sails.nth(1).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('the keyboard keeps its place through a booking and a cancellation', async ({ page }) => {
  await page.goto('/');
  await pickDay(page, 2);
  await page.locator('.sail:not(.full)').first().press('Enter');
  await page.getByRole('button', { name: /^Book for/ }).press('Enter');
  await expect(tickets(page)).toBeFocused();
  await expect(page.getByRole('status')).toContainText('Booked. Your reference is SH-');
  await page.getByRole('button', { name: 'Cancel booking' }).press('Enter');
  await expect(page.getByRole('button', { name: 'Keep it' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Cancel booking' })).toBeFocused();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Yes, cancel' }).press('Enter');
  await expect(page.getByRole('heading', { name: 'Your bookings' })).toBeFocused();
  await expect(page.getByRole('status')).toContainText('is cancelled');
});

test('the focus is never behind the chat on a phone', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'The chat is beside the page on a desktop');
  await page.goto('/');
  await expect(page.locator('.days')).toBeVisible();
  await openChat(page);
  await page.getByRole('button', { name: 'العربية' }).focus();
  for (let steps = 0; steps < 24; steps += 1) {
    const behind = () => page.evaluate(() => {
      const chat = document.querySelector('#chat')!;
      const focused = document.activeElement!;
      return focused !== document.body && !chat.contains(focused) && focused.getBoundingClientRect().bottom > chat.getBoundingClientRect().top;
    });
    await expect.poll(behind).toBe(false);
    await page.keyboard.press('Tab');
  }
});

test('Arabic turns the page around and keeps the conversation working', async ({ page }) => {
  await installWallet(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'العربية' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  for (const seats of await page.locator('.sail .left').allTextContents()) {
    expect(seats.trim()).toMatch(/^(مكتملة|مقعد واحد متاح|مقعدان متاحان|([3-9]|10) مقاعد متاحة)$/);
  }
  await openChat(page);
  // The placeholder starts on the right, and a question in English still reads from the left.
  const question = page.locator('#question');
  await expect(question).toHaveCSS('direction', 'rtl');
  await question.fill('A sunset for two');
  await expect(question).toHaveCSS('direction', 'ltr');
  await question.fill('');
  await ask(page, 'رحلة وقت الغروب لشخصين');
  await expect(page.getByText('هل أحجزها؟')).toBeVisible();
  await ask(page, 'احجزها');
  await expect(page.getByRole('group', { name: 'هل نحجز هذه الرحلة؟' })).toContainText('مقعدان');
});

test('a timetable that does not load can be asked for again', async ({ page }) => {
  await page.route('**/api/mcp', (route) => route.abort());
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('could not be loaded');
  await page.unroute('**/api/mcp');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.locator('.days')).toBeVisible();
});

test('the page keeps to its security policy, and no other site can frame it', async ({ page }) => {
  await page.addInitScript(() => {
    const refused: string[] = [];
    Object.assign(window, { refused });
    document.addEventListener('securitypolicyviolation', ({ violatedDirective, blockedURI }) => refused.push(`${violatedDirective} ${blockedURI}`));
  });
  await installWallet(page);
  const response = await page.goto('/');
  expect(response!.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
  await openChat(page);
  await ask(page, 'A sunset for two');
  await expect(page.getByText('Shall I book it?')).toBeVisible();
  // Zod, which the MCP client brings, tries whether it may compile code, and does without when it may not.
  const refused = await page.evaluate(() => (window as unknown as { refused: string[] }).refused);
  expect(refused.filter((one) => one !== 'script-src eval')).toEqual([]);
});

test('nothing scrolls sideways, and every control shows the hand', async ({ page }) => {
  await page.goto('/');
  for (const language of ['en', 'ar']) {
    await expect(page.locator('html')).toHaveAttribute('lang', language);
    await expect(page.locator('.days')).toBeVisible();
    for (const day of await page.locator('.days button').all()) {
      await day.click();
      const sideways = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(sideways).toBeLessThanOrEqual(0);
    }
    // Read in one step, since the page may still be drawing the day just picked.
    const cursors = await page.evaluate(() => [...document.querySelectorAll('button:not(:disabled), a[href]')]
      .filter((control) => control.checkVisibility()).map((control) => getComputedStyle(control).cursor));
    expect(new Set(cursors)).toEqual(new Set(['pointer']));
    await page.getByRole('button', { name: /العربية|English/ }).click();
  }
});
