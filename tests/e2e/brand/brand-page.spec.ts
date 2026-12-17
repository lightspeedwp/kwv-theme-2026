import { test, expect, waitForStoreApi, SHOWCASE_ONLY } from '../fixtures';
import type { Locator, Page } from '@playwright/test';

/**
 * BRAND — brand showcase (/brand/…/showcase/), Estimate 3439.
 *
 * Template: templates/brand-showcase.html → patterns/woo-brand-archive.php
 * Slide:    parts/brand-product-slide.html, slider: assets/js/brand-slider.js
 * Content:  KWV Enhancements → modules/brands.php (Brand Page Content fields)
 *
 * Two brands drive the run (override per environment):
 *   KWV_BRAND_SLUG        a brand WITH content (intro, socials) and 2+ products.
 *   KWV_AWARDS_PRODUCT_ID a product of KWV_BRAND_SLUG with award images (product field).
 *   KWV_EMPTY_BRAND_SLUG  a brand with NO brand content entered (any product count).
 *
 * Read-only apart from BRAND-TC7, which adds one product to a fresh guest cart.
 */
const BRAND = process.env.KWV_BRAND_SLUG ?? 'kwv-brandy';
// KWV Van Der Hum was created on dev on 4 Dec 2026 with no brand content.
const EMPTY_BRAND = process.env.KWV_EMPTY_BRAND_SLUG ?? 'kwv-van-der-hum';
// Every product tagged `showcase` (not sold online).
const SHOWCASE_ONLY_BRAND = SHOWCASE_ONLY.brand;
// A brand with a "Products shown first" list (term meta kwv_brand_product_order).
const ORDERED_BRAND = process.env.KWV_ORDERED_BRAND_SLUG ?? 'bug';
// A brand whose first product on the showcase has exactly six awards: the most
// that stay a plain row. Awards are per product (Dec 2026).
const SIX_AWARDS_BRAND = process.env.KWV_SIX_AWARDS_BRAND_SLUG ?? '1792';
// KWV 15 Year Old Brandy Gift Pack: the KWV Brandy awards were moved onto it
// on dev on 17 Dec 2026 (three images).
const AWARDS_PRODUCT = process.env.KWV_AWARDS_PRODUCT_ID ?? '183911';


const slider = (page: Page) => page.locator('.kwv-brand-slider');
const slides = (page: Page) => page.locator('.kwv-brand-slider .wc-block-product');
const thumbs = (page: Page) => page.locator('.kwv-brand-slider__thumb');

/** The slide currently shown (the only one that is not inert). */
const activeSlide = (page: Page) => page.locator('.kwv-brand-slider .wc-block-product:not([inert])');

async function openBrand(page: Page, slug: string): Promise<void> {
  await page.goto(`/brand/${slug}/showcase/`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

/** Wait for brand-slider.js to have turned the list into a slider. */
async function waitForSlider(page: Page): Promise<void> {
  await expect(slider(page)).toHaveClass(/swiper-initialized/);
}

/**
 * Wait until the slider has finished moving. Swiper ignores a click on an
 * arrow while a loop transition is still running, so a test that clicks again
 * too soon sees the slider "stuck".
 */
async function settled(page: Page): Promise<void> {
  await expect
    .poll(() =>
      slider(page).evaluate((el) => {
        const s = (el as HTMLElement & { swiper?: { animating: boolean } }).swiper;
        return !!s && !s.animating;
      }),
    )
    .toBe(true);
}

/** Move by an arrow, then wait for the move to finish. */
async function go(page: Page, direction: 'next' | 'previous', expected: number): Promise<void> {
  await settled(page);
  await page.getByRole('button', { name: new RegExp(`^${direction} product$`, 'i') }).click();
  await expect.poll(() => activeIndex(page)).toBe(expected);
  await settled(page);
}

/**
 * The product's position in the brand's list (0-based) for the visible slide.
 * In loop mode Swiper reorders the slides in the DOM, so this reads Swiper's
 * own data-swiper-slide-index rather than the DOM position.
 */
async function activeIndex(page: Page): Promise<number> {
  return page.locator('.kwv-brand-slider .wc-block-product:not([inert])').evaluateAll((items) =>
    items.length === 1 ? Number(items[0].getAttribute('data-swiper-slide-index') ?? -1) : -1,
  );
}

async function box(locator: Locator) {
  const b = await locator.boundingBox();
  expect(b, 'element has a layout box').not.toBeNull();
  return b!;
}

test.describe('Brand page @brand', () => {
  // BRAND-TC1 — layout: banner and "Back to Home" (breadcrumbs were dropped in
  // the Nov 2026 redesign), no shop-archive chrome.
  test('BRAND-TC1 shows the banner and Back to Home link, without filters, results count or pagination', async ({ page, baseURL }) => {
    await openBrand(page, BRAND);

    const home = page.getByRole('link', { name: /back to home/i });
    await expect(home).toBeVisible();
    expect(new URL((await home.getAttribute('href'))!, baseURL).pathname).toBe('/');
    await expect(page.locator('.woocommerce-breadcrumb')).toHaveCount(0);

    await expect(page.locator('.kwv-shop-filters')).toHaveCount(0);
    await expect(page.locator('.wp-block-woocommerce-product-results-count')).toHaveCount(0);
    await expect(page.locator('.wp-block-query-pagination')).toHaveCount(0);
  });

  // BRAND-TC2 — brand content from the Brand's fields.
  test('BRAND-TC2 shows the brand introduction and social links entered on the brand', async ({ page }) => {
    await openBrand(page, BRAND);

    const intro = page.locator('.kwv-brand-intro');
    await expect(intro).toBeVisible();
    await expect(intro.locator('p').first()).not.toBeEmpty();
    // Awards are no longer brand content.
    await expect(intro.locator('.kwv-brand-awards')).toHaveCount(0);

    // Every social icon that renders has a real https link that opens in a new tab.
    const socials = page.locator('.kwv-brand-links .wp-social-link a');
    expect(await socials.count()).toBeGreaterThan(0);
    for (const link of await socials.all()) {
      await expect(link).toHaveAttribute('href', /^https:\/\//);
      await expect(link).toHaveAttribute('target', '_blank');
    }
  });

  // BRAND-TC3 — a blank field is not shown; an empty intro takes its divider with it.
  test('BRAND-TC3 a brand with no content hides the intro section, socials and website link', async ({ page }) => {
    await openBrand(page, EMPTY_BRAND);

    await expect(page.locator('.kwv-brand-intro')).toBeHidden();
    await expect(page.locator('.kwv-brand-links .wp-social-link')).toHaveCount(0);
    await expect(page.locator('.kwv-brand-links .is-style-text-link')).toHaveCount(0);
    // The editor placeholder copy never reaches the front end.
    await expect(page.getByText(/is entered on the Brand under/i)).toHaveCount(0);
  });

  // BRAND-TC4 — slider: arrows, keyboard, thumbnails, one product reachable at a time.
  test('BRAND-TC4 the slider shows one product at a time, loops endlessly, and moves by arrow, key and thumbnail', async ({ page }) => {
    await openBrand(page, BRAND);
    await waitForSlider(page);

    const count = await slides(page).count();
    test.skip(count < 2, `${BRAND} needs at least two products for the slider`);

    await expect(thumbs(page)).toHaveCount(count);
    await expect(activeSlide(page)).toHaveCount(1);
    expect(await activeIndex(page)).toBe(0);
    await expect(thumbs(page).first()).toHaveAttribute('aria-current', 'true');

    await go(page, 'next', 1);
    await go(page, 'previous', 0);

    // Endless: back from the first product goes to the last, and on again to the first.
    await go(page, 'previous', count - 1);
    await go(page, 'next', 0);

    await slider(page).scrollIntoViewIfNeeded();
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => activeIndex(page)).toBe(1);
    await settled(page);

    // Thumbnails work by pointer and by keyboard.
    const last = count - 1;
    await thumbs(page).nth(last).click();
    await expect.poll(() => activeIndex(page)).toBe(last);
    await expect(thumbs(page).nth(last)).toHaveAttribute('aria-current', 'true');

    await settled(page);
    await thumbs(page).first().focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => activeIndex(page)).toBe(0);
  });

  // BRAND-TC11 — a #product-ID link opens the slider on that product.
  test('BRAND-TC11 a #product link selects that product, and changing the hash moves the slider', async ({ page }) => {
    await openBrand(page, BRAND);
    await waitForSlider(page);
    const ids = await slides(page).evaluateAll((items) =>
      items
        .filter((i) => !i.classList.contains('swiper-slide-duplicate'))
        .map((i) => ({ index: Number(i.getAttribute('data-swiper-slide-index')), id: /\bpost-(\d+)\b/.exec(i.className)?.[1] })),
    );
    test.skip(ids.length < 3, `${BRAND} needs at least three products`);
    const target = ids.find((x) => x.index === 2)!;

    await page.goto(`/brand/${BRAND}/showcase/#product-${target.id}`);
    await waitForSlider(page);
    await expect.poll(() => activeIndex(page)).toBe(2);
    await expect(activeSlide(page)).toBeInViewport();

    const other = ids.find((x) => x.index === 1)!;
    await settled(page);
    await page.evaluate((id) => (window.location.hash = `#product-${id}`), other.id);
    await expect.poll(() => activeIndex(page)).toBe(1);
  });

  // BRAND-TC5 — slide content and order: price above Add to Cart.
  test('BRAND-TC5 each slide shows the brand and product name, price above Add to Cart, and no View product link', async ({ page }) => {
    await openBrand(page, BRAND);
    await waitForSlider(page);

    const slide = activeSlide(page);
    const brandName = (await page.getByRole('heading', { level: 1 }).textContent())?.trim() ?? '';
    await expect(slide.locator('.kwv-brand-slide__content p').first()).toHaveText(new RegExp(brandName, 'i'));
    await expect(slide.getByRole('heading', { level: 2 })).not.toBeEmpty();

    const price = slide.locator('.wc-block-components-product-price');
    await expect(price).toContainText(/R\s?\d/);

    // Removed at the client's request (Neo, 2026-11-18).
    await expect(slide.getByRole('link', { name: /view product/i })).toHaveCount(0);

    const button = slide.locator('.wc-block-components-product-button .wp-block-button__link');
    if (await button.isVisible()) {
      const priceBox = await box(price);
      const buttonBox = await box(button);
      expect(priceBox.y + priceBox.height, 'price sits above Add to Cart').toBeLessThanOrEqual(buttonBox.y + 1);
    }
  });

  // BRAND-TC6 — pasted descriptions (e.g. a fixed-width table) stay inside their slide.
  test('BRAND-TC6 no product description overflows its slide', async ({ page }) => {
    await openBrand(page, BRAND);
    await waitForSlider(page);

    const overflowing = await page.locator('.kwv-brand-slide .wc-block-product-description').evaluateAll((nodes) =>
      nodes
        .filter((n) => n.scrollWidth > n.clientWidth + 1 || n.querySelector('[style], [width]'))
        .map((n) => n.closest('.wc-block-product')?.querySelector('.wp-block-post-title')?.textContent?.trim()),
    );
    expect(overflowing, 'descriptions wider than their column or still carrying inline styles').toEqual([]);
  });

  // BRAND-TC7 — Add to Cart from a slide updates the mini-cart.
  test('BRAND-TC7 Add to Cart on a slide adds the product and updates the mini-cart count', async ({ page }) => {
    await openBrand(page, BRAND);
    await waitForSlider(page);

    // First product that can be bought here (in stock, simple product), by its
    // position in the brand's list (Swiper's loop mode reorders the DOM).
    const index = await slides(page).evaluateAll((items) => {
      const buyable = items
        .filter((i) => i.classList.contains('instock') && i.classList.contains('product-type-simple'))
        .map((i) => Number(i.getAttribute('data-swiper-slide-index')));
      return buyable.length ? Math.min(...buyable) : -1;
    });
    test.skip(index < 0, `${BRAND} has no in-stock simple product`);
    if (index > 0) {
      await thumbs(page).nth(index).click();
      await expect.poll(() => activeIndex(page)).toBe(index);
    }

    const badge = page.locator('.wc-block-mini-cart__badge').first();
    const before = Number((await badge.textContent().catch(() => '0'))?.trim() || 0);

    await activeSlide(page).getByRole('button', { name: /add to cart/i }).click();
    await waitForStoreApi(page);
    await expect.poll(async () => Number((await badge.textContent())?.trim() || 0)).toBeGreaterThan(before);
  });

  // BRAND-TC8 — only out-of-stock / non-simple products lose Add to Cart.
  test('BRAND-TC8 out-of-stock products show "Out of stock" instead of Add to Cart; in-stock products show no stock text', async ({ page }) => {
    await openBrand(page, BRAND);
    await waitForSlider(page);

    const states = await slides(page).evaluateAll((items) =>
      items.map((i) => {
        const button = i.querySelector('.wc-block-components-product-button');
        const stock = i.querySelector('.wc-block-components-product-stock-indicator');
        return {
          outOfStock: i.classList.contains('outofstock'),
          simple: i.classList.contains('product-type-simple'),
          buttonShown: !!button && getComputedStyle(button).display !== 'none',
          stockShown: !!stock && getComputedStyle(stock).display !== 'none',
          stockText: stock?.textContent?.trim() ?? '',
        };
      }),
    );

    for (const s of states) {
      if (s.outOfStock) {
        expect(s.buttonShown).toBe(false);
        expect(s.stockText).toMatch(/out of stock/i);
      } else if (s.simple) {
        expect(s.buttonShown).toBe(true);
        expect(s.stockShown).toBe(false);
      } else {
        expect(s.buttonShown).toBe(false);
      }
    }
  });
});

test.describe('Brand showcase — products not sold online @brand', () => {
  // BRAND-TC12 — showcase-tagged products: no price or cart, a note instead.
  test('BRAND-TC12 showcase products show "Product Not Available Online" with no price, Add to Cart or Continue to Shop', async ({ page }) => {
    await openBrand(page, SHOWCASE_ONLY_BRAND);
    await waitForSlider(page);

    const states = await slides(page).evaluateAll((items) =>
      items.map((i) => ({
        title: i.querySelector('.wp-block-post-title')?.textContent?.trim(),
        note: i.querySelector('.kwv-brand-slide__unavailable')?.textContent?.trim() ?? '',
        price: !!i.querySelector('.wc-block-components-product-price'),
        button: !!i.querySelector('.wc-block-components-product-button'),
        stock: !!i.querySelector('.wc-block-components-product-stock-indicator'),
      })),
    );
    expect(states.length).toBeGreaterThan(0);
    for (const s of states) {
      expect(s.note, `${s.title} note`).toMatch(/product not available online/i);
      expect(s.price, `${s.title} has no price`).toBe(false);
      expect(s.button, `${s.title} has no Add to Cart`).toBe(false);
      expect(s.stock, `${s.title} has no stock line`).toBe(false);
    }
    await expect(activeSlide(page).getByText(/product not available online/i)).toBeVisible();

    // Every product here is showcase-only, so "Continue to Shop" is dropped.
    await expect(page.locator('.kwv-continue-shopping').filter({ visible: true })).toHaveCount(0);
  });

  // BRAND-TC13 — a brand that sells online keeps "Continue to Shop".
  test('BRAND-TC13 a brand with products for sale shows Continue to Shop, linking to the shop', async ({ page, baseURL }) => {
    await openBrand(page, BRAND);
    await waitForSlider(page);
    const link = page.locator('.kwv-continue-shopping').getByRole('link', { name: /continue to shop/i });
    await expect(link).toBeVisible();
    await expect(page.locator('.kwv-continue-shopping')).not.toHaveClass(/is-unavailable/);
    expect(new URL((await link.getAttribute('href'))!, baseURL).pathname).toMatch(/^\/shop\/?$/);
  });

  // BRAND-TC14 — a showcase product's own URL still lands on its showcase.
  test('BRAND-TC14 a showcase product URL opens its brand showcase on that product', async ({ page }) => {
    await page.goto(`/product/${SHOWCASE_ONLY.productSlug}/`);
    await expect(page).toHaveURL(new RegExp(`/brand/${SHOWCASE_ONLY.brand}/showcase/#product-${SHOWCASE_ONLY.productId}$`));
    await waitForSlider(page);
    await expect(activeSlide(page)).toHaveClass(new RegExp(`\\bpost-${SHOWCASE_ONLY.productId}\\b`));
  });
});

test.describe('Brand showcase — product order and awards @brand', () => {
  // BRAND-TC15 — "Products shown first" puts the chosen products first, in order.
  test('BRAND-TC15 the products chosen under "Products shown first" lead the slider, in the order set', async ({ page, request }) => {
    const brandRes = await request.get(`/wp-json/wp/v2/product_brand?slug=${ORDERED_BRAND}&_fields=id`);
    test.skip(!brandRes.ok() || !(await brandRes.json()).length, `${ORDERED_BRAND} not found`);

    await openBrand(page, ORDERED_BRAND);
    await waitForSlider(page);
    const order = await slides(page).evaluateAll((items) =>
      items
        .filter((i) => !i.classList.contains('swiper-slide-duplicate'))
        .sort((a, b) => Number(a.getAttribute('data-swiper-slide-index')) - Number(b.getAttribute('data-swiper-slide-index')))
        .map((i) => Number(/\bpost-(\d+)\b/.exec(i.className)?.[1])),
    );
    // Set on dev by Neo (Bug: 155885, 164399, 166837, 158158). Products that are
    // no longer published are skipped, so compare the order of those present.
    const chosen: number[] = (process.env.KWV_ORDERED_BRAND_IDS ?? '155885,164399,166837,158158').split(',').map(Number);
    const present = chosen.filter((id) => order.includes(id));
    test.skip(present.length < 2, `fewer than two of ${ORDERED_BRAND}'s chosen products are published`);
    expect(order.slice(0, present.length)).toEqual(present);
  });

  // BRAND-TC18 — awards are the product's own; on desktop they sit in the
  // Brand Links column and follow the product on screen.
  test('BRAND-TC18 desktop shows the awards of the product on screen beside the brand links', async ({ page }) => {
    await page.goto(`/brand/${BRAND}/showcase/#product-${AWARDS_PRODUCT}`);
    await waitForSlider(page);
    await expect(activeSlide(page)).toHaveClass(new RegExp(`\\bpost-${AWARDS_PRODUCT}\\b`));

    const links = page.locator('.kwv-brand-links__awards .kwv-brand-awards');
    await expect(links).toBeVisible();
    // Just above the divider in the Brand Links column.
    const divider = page.locator('.kwv-brand-links .wp-block-separator');
    const l = await box(links);
    expect(l.y + l.height).toBeLessThanOrEqual((await box(divider)).y + 1);
    await expect(links).toHaveAttribute('role', 'group');
    expect(await links.locator('img').count()).toBeGreaterThan(0);
    // The slide's own copy is the mobile one.
    await expect(activeSlide(page).locator('.kwv-brand-slide__awards')).toBeHidden();
  });

  // BRAND-TC16 — awards: up to six in a row; more become a slider.
  test('BRAND-TC16 six awards stay a plain row; more than six become a slider with arrows', async ({ page }) => {
    await openBrand(page, SIX_AWARDS_BRAND);
    const awards = page.locator('.kwv-brand-awards:visible');
    test.skip((await awards.count()) === 0, `${SIX_AWARDS_BRAND} has no awards`);
    await expect(awards.locator('img')).toHaveCount(6);
    await expect(awards).not.toHaveClass(/kwv-brand-awards--slider/);
    await expect(page.getByRole('button', { name: /next awards/i })).toHaveCount(0);

    const many = process.env.KWV_MANY_AWARDS_BRAND_SLUG;
    test.skip(!many, 'No brand with more than six awards on this environment (set KWV_MANY_AWARDS_BRAND_SLUG to test the slider).');
    await openBrand(page, many!);
    const manyAwards = page.locator('.kwv-brand-awards:visible');
    await expect(manyAwards).toHaveClass(/kwv-brand-awards--slider/);
    const next = manyAwards.getByRole('button', { name: /next awards/i });
    await expect(next).toBeVisible();
    await next.click();
  });
});

test.describe('Brand page — phone @brand @responsive', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  // BRAND-TC9 — single column, image above details, no sideways scroll.
  test('BRAND-TC9 stacks the slide (image above details) without horizontal scrolling', async ({ page }) => {
    await openBrand(page, BRAND);
    await waitForSlider(page);

    const slide = activeSlide(page);
    const media = await box(slide.locator('.kwv-brand-slide__media'));
    const content = await box(slide.locator('.kwv-brand-slide__content'));
    expect(media.y + media.height).toBeLessThanOrEqual(content.y + 1);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  // BRAND-TC17 — on a phone the product's awards sit under Product Detail,
  // above the price (Neo, 2026-12-17; was under the brand introduction).
  test('BRAND-TC17 phone shows the product\'s awards under the product detail, above the price', async ({ page }) => {
    await page.goto(`/brand/${BRAND}/showcase/#product-${AWARDS_PRODUCT}`);
    await waitForSlider(page);

    const slide = activeSlide(page);
    const awards = slide.locator('.kwv-brand-slide__awards');
    await expect(awards).toBeVisible();
    expect(await awards.locator('img').count()).toBeGreaterThan(0);
    await expect(page.locator('.kwv-brand-links__awards')).toBeHidden();

    const awardsBox = await box(awards);
    const purchase = slide.locator('.kwv-brand-slide__purchase');
    if (await purchase.count()) {
      expect(awardsBox.y + awardsBox.height).toBeLessThanOrEqual((await box(purchase)).y + 1);
    }
    const details = slide.locator('.kwv-brand-slide__details');
    if (await details.isVisible()) {
      const d = await box(details);
      expect(d.y + d.height).toBeLessThanOrEqual(awardsBox.y + 1);
    }
  });
});

test.describe('Brand page — without JavaScript @brand', () => {
  test.use({ javaScriptEnabled: false });

  // BRAND-TC10 — progressive enhancement: every product is reachable as a list.
  test('BRAND-TC10 lists every product when the slider cannot start', async ({ page }) => {
    await openBrand(page, BRAND);

    const items = slides(page);
    const count = await items.count();
    expect(count).toBeGreaterThan(0);
    for (const item of await items.all()) {
      await expect(item).toBeVisible();
    }
    await expect(page.locator('.kwv-brand-slider__arrow')).toHaveCount(0);
  });
});
