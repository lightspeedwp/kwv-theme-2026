import { test, expect, BRAND, SHOWCASE_ONLY, cartButton, storeCategories } from '../fixtures';

/**
 * Catalogue structure and shop archives.
 * Pack: test-packs/launch-coverage-2026-10-22.md (CAT-TC1…TC5)
 *
 * After the October 2026 restructure, brand is the `product_brand` taxonomy only:
 * there is no "Brands" product category. Category and brand data are read from
 * the public Store API at run time — the catalogue resync renumbers terms, so no
 * IDs or counts are hard-coded.
 */
test.describe('Catalogue @shop', () => {
  // CAT-TC1 — category tree + every populated category archive loads
  test('CAT-TC1 the category tree has no Brands category and every category archive loads', async ({ page, request }) => {
    // The archive crawl is serial (dev rate-limits bursts) and takes over 90s on dev.
    test.slow();
    const cats = await storeCategories(request);
    const names = cats.map((c) => c.name.toLowerCase());
    expect(names, 'brand is product_brand only — no Brands category').not.toContain('brands');
    const topLevel = cats.filter((c) => c.parent === 0).map((c) => c.slug);
    expect(topLevel).toEqual(expect.arrayContaining(['wine', 'spirits']));

    // The Shop's category filter mirrors the tree.
    await page.goto('/shop/');
    const filters = page.getByRole('dialog', { name: /product filters/i });
    await expect(filters.getByRole('checkbox', { name: 'Wine', exact: true })).toBeAttached();
    await expect(filters.getByRole('checkbox', { name: 'Spirits', exact: true })).toBeAttached();
    await expect(filters.getByRole('checkbox', { name: /^brands$/i })).toHaveCount(0);

    // Every populated category archive responds (serial — dev rate-limits bursts).
    const failures: string[] = [];
    for (const c of cats.filter((c) => c.count > 0)) {
      const res = await request.get(c.permalink);
      if (res.status() >= 400) failures.push(`${res.status()} ${c.permalink}`);
    }
    expect(failures).toEqual([]);

    // And a category archive renders its products.
    const wine = cats.find((c) => c.slug === 'wine')!;
    await page.goto(wine.permalink);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('button', { name: /add to cart/i }).first()).toBeVisible();
  });

  // CAT-TC2 — brand shops list their products
  test('CAT-TC2 brand shops list that brand’s products, and a purchasable one can be added', async ({ page, request }) => {
    const res = await request.get('/wp-json/wc/store/v1/products/brands?per_page=100');
    expect(res.ok()).toBeTruthy();
    const brands: { name: string; slug: string; count: number }[] = await res.json();
    const sample = brands.filter((b) => b.count > 0).slice(0, 5);
    expect(sample.length).toBeGreaterThan(0);

    for (const b of sample) {
      await page.goto(`/brand/${b.slug}/`);
      await expect(page.getByRole('heading', { level: 1 }), b.slug).toBeVisible();
      // Every product card links to the product; out-of-stock ones show
      // "Read more" instead of Add to cart, so don't require a buy button here.
      await expect(page.locator('.wp-block-woocommerce-product-template > li').first(), b.slug).toBeVisible();
    }

    // A brand with an in-stock simple product offers Add to cart on its shop.
    const buyable = (await (await request.get('/wp-json/wc/store/v1/products?per_page=100&stock_status=instock&type=simple')).json())
      .find((p: { brands?: { slug: string }[] }) => (p.brands ?? []).length);
    test.skip(!buyable, 'No in-stock branded simple product to check the Add to cart button with.');
    await page.goto(`/brand/${buyable.brands[0].slug}/`);
    await expect(page.getByRole('button', { name: /add to cart/i }).first()).toBeVisible();
  });

  // CAT-TC6 — every brand has a working shop and showcase page
  test('CAT-TC6 every brand with products has a brand shop and a brand showcase', async ({ request }) => {
    test.slow();
    const brands: { slug: string; count: number }[] = await (await request.get('/wp-json/wc/store/v1/products/brands?per_page=100')).json();
    const failures: string[] = [];
    for (const b of brands.filter((x) => x.count > 0)) {
      for (const path of [`/brand/${b.slug}/`, `/brand/${b.slug}/showcase/`]) {
        const r = await request.get(path, { failOnStatusCode: false });
        if (r.status() >= 400) failures.push(`${r.status()} ${path}`);
      }
    }
    expect(failures).toEqual([]);
  });

  // CAT-TC7 — showcase-only products stay out of the shop
  test('CAT-TC7 showcase-only products are not listed in the shop or brand shop and cannot be added to the cart', async ({ page, request }) => {
    const listed = await (await request.get('/wp-json/wc/store/v1/products?per_page=100&search=' + encodeURIComponent(SHOWCASE_ONLY.productName))).json();
    expect(listed.map((p: { id: number }) => String(p.id))).not.toContain(SHOWCASE_ONLY.productId);

    await page.goto(`/brand/${SHOWCASE_ONLY.brand}/`);
    await expect(page.locator(`.wp-block-woocommerce-product-template a[href*="/product/${SHOWCASE_ONLY.productSlug}/"]`)).toHaveCount(0);

    // An old add-to-cart link can't sell it.
    await page.goto(`/?add-to-cart=${SHOWCASE_ONLY.productId}`);
    await expect(cartButton(page)).toHaveAccessibleName(/:\s*0\b/);
  });

  // CAT-TC3 — filter sections fold, and empty sections don't render
  test('CAT-TC3 shop filter sections expand and collapse, and none render empty', async ({ page }) => {
    await page.goto('/shop/');
    const filters = page.getByRole('dialog', { name: /product filters/i });
    const brand = filters.getByRole('button', { name: /^brand$/i });
    await expect(brand).toHaveAttribute('aria-expanded', /true|false/);

    const before = await brand.getAttribute('aria-expanded');
    await brand.click();
    await expect(brand).toHaveAttribute('aria-expanded', before === 'true' ? 'false' : 'true');
    await brand.click();
    await expect(brand).toHaveAttribute('aria-expanded', before!);

    // WooCommerce marks filters with nothing to offer as hidden; the theme's
    // collapsible rules must not bring them back.
    await expect(page.locator('.wc-block-product-filter--hidden').filter({ visible: true })).toHaveCount(0);
  });

  // CAT-TC4 — 4-up grid at desktop, single-line Add to cart
  test('CAT-TC4 the shop grid is 4-up at 1440 and Add to cart stays on one line', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/shop/');
    const cards = page.locator('.wp-block-woocommerce-product-template > li');
    await expect(cards.nth(4)).toBeVisible();

    const tops = await Promise.all([0, 1, 2, 3, 4].map(async (i) => (await cards.nth(i).boundingBox())!.y));
    for (let i = 1; i < 4; i++) expect(Math.abs(tops[i] - tops[0]), `card ${i + 1} on row 1`).toBeLessThanOrEqual(2);
    expect(tops[4], 'card 5 starts row 2').toBeGreaterThan(tops[0] + 10);

    // Each label renders as a single line box.
    const lines = await cards
      .getByRole('button', { name: /add to cart/i })
      .evaluateAll((buttons) =>
        buttons.slice(0, 8).map((b) => {
          const range = document.createRange();
          range.selectNodeContents(b);
          // Count line boxes, treating rects whose tops are within half a line of
          // each other as one line. WebKit reports text and inline-child rects a
          // few sub-pixels apart, which exact rounding counted as two lines.
          const half = parseFloat(getComputedStyle(b).lineHeight) / 2 || 8;
          const tops = [...range.getClientRects()].filter((r) => r.width > 0).map((r) => r.top).sort((x, y) => x - y);
          return tops.filter((t, i) => i === 0 || t - tops[i - 1] > half).length;
        }),
      );
    expect(lines.every((n) => n === 1), `line counts ${lines}`).toBeTruthy();
  });

  // CAT-TC5 — shop archives keep the header on screen when scrolled. The promo
  // bar is hidden by default since a4db8d5 (KWV switches it on per promotion),
  // so it must not show unless it has been switched on.
  for (const path of ['/shop/', '/product-category/wine/', `/brand/${BRAND.slug}/`]) {
    test(`CAT-TC5 ${path} keeps the header on screen when scrolled, with the promo bar off by default`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(path);
      await expect(page.locator('.is-style-header-promo-bar').filter({ visible: true })).toHaveCount(0);

      const nav = page.getByRole('navigation', { name: 'Navigation', exact: true }).first();
      await expect(nav).toBeVisible();
      await page.mouse.wheel(0, 2000);
      // Firefox scrolls less per wheel delta than Chromium (864px for 2000), so
      // check for "well past the header" rather than an exact distance.
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(600);
      await expect(nav).toBeInViewport();
    });
  }
});
