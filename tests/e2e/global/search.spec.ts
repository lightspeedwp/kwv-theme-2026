import { test, expect, SHOWCASE_ONLY } from '../fixtures';

/**
 * NAV-03 — Search dropdown opens and submits to a results page.
 * NAV-04 — No-results search shows the styled message; filters remain available.
 * Pack: reports/test-packs/full-site-2026-07-24.md
 *
 * Search is Advanced Woo Search (body-portal results dropdown) per project memory.
 */
test.describe('Global search @global', () => {
  // NAV-TC4 — search returns results
  test('NAV-TC4 search opens and returns matching products', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /search/i }).first().click();

    const input = page.getByRole('searchbox').or(page.getByRole('textbox', { name: /search/i })).first();
    await expect(input).toBeVisible();
    await input.fill('brandy');
    await page.keyboard.press('Enter');

    // Either the AWS dropdown or a results page shows matches.
    await expect(
      page.getByRole('link', { name: /brandy/i }).first(),
    ).toBeVisible({ timeout: 20_000 });
  });

  // SRCH-TC1 — live results dropdown (Advanced Woo Search). The dropdown is a
  // body-level portal (`.aws-search-result`), not a child of the header form.
  // A branded product's link redirects to its brand showcase with that product
  // selected (Estimate 3439); an unbranded one opens its own page.
  test('SRCH-TC1 header search shows live product results that open the product', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/shop/');
    const search = page.locator('.is-style-kwv-header-search').filter({ visible: true }).first();
    const toggle = search.getByRole('button', { name: /^search$/i });
    if (await toggle.isVisible()) await toggle.click();

    await search.getByRole('searchbox').pressSequentially('brandy', { delay: 60 });
    const results = page.locator('.aws-search-result').filter({ visible: true });
    await expect(results).toBeVisible({ timeout: 20_000 });
    const first = results.locator('a[href*="/product/"]').first();
    await expect(first).toBeVisible();

    const href = (await first.getAttribute('href'))!;
    await first.click();
    await expect(page).toHaveURL(new RegExp(`^${href.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$|/brand/[^/]+/showcase/#product-\\d+$`));
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    const showcase = /#product-(\d+)$/.exec(page.url());
    if (showcase) {
      // The showcase opens on the product that was searched for, once
      // brand-slider.js has started (before that every slide is in the list).
      await expect(page.locator('.kwv-brand-slider')).toHaveClass(/swiper-initialized/);
      const active = page.locator('.kwv-brand-slider .wc-block-product:not([inert])');
      await expect(active).toHaveClass(new RegExp(`\\bpost-${showcase[1]}\\b`));
    }
  });

  // SRCH-TC2 — showcase products are never offered in search
  test('SRCH-TC2 search never returns a showcase-only product', async ({ page, request }) => {
    const api = await (await request.get(`/wp-json/wc/store/v1/products?search=${encodeURIComponent(SHOWCASE_ONLY.productName)}`)).json();
    expect(api.map((p: { id: number }) => String(p.id))).not.toContain(SHOWCASE_ONLY.productId);

    await page.goto(`/?s=${encodeURIComponent(SHOWCASE_ONLY.productName)}&post_type=product`);
    await expect(page.locator(`a[href*="/product/${SHOWCASE_ONLY.productSlug}/"]`)).toHaveCount(0);
  });

  // NAV-TC5 — no results
  test('NAV-TC5 a no-match query shows the no-results message', async ({ page }) => {
    await page.goto('/?s=zzzqqxnotaproduct&post_type=product');
    await expect(
      page.getByText(/no results|nothing found|no products|couldn’t find|could not find/i).first(),
    ).toBeVisible({ timeout: 20_000 });
  });
});
