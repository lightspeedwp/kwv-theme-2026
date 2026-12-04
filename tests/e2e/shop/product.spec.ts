import { test, expect, PRODUCT, SHOWCASE_BRAND, cartButton, waitForStoreApi, unbrandedProduct } from '../fixtures';

/**
 * Single product page.
 * Pack: test-packs/launch-coverage-2026-10-22.md (PDP-TC1, PDP-TC2), Estimate 3439 (PDP-TC3)
 *
 * Since the brand page work (Estimate 3439) a branded simple product has no page
 * of its own: its URL redirects to its brand showcase with that product selected
 * (theme inc/brand-page.php). Only unbranded (and non-simple) products keep the
 * single product template, so PDP-TC1/TC2 pick one from the Store API at run time.
 *
 * PDP-TC1 — adding the product updates the cart count. Payflex is no longer shown
 *   on the product page (client decision, 2026-11): it lives at checkout as a
 *   payment method, which TC-009 in checkout/payment.spec.ts verifies.
 * PDP-TC2 — "Shop the range" (a related-products Product Collection) must not be
 *   empty: WebToffee Custom Related Products once emptied it on every product.
 * PDP-TC3 — a branded product's URL opens its brand showcase on that product.
 */
test.describe('Single product @shop', () => {
  test.describe('unbranded product page', () => {
    let product: Awaited<ReturnType<typeof unbrandedProduct>> = null;

    test.beforeEach(async ({ page, request }) => {
      product = await unbrandedProduct(request);
      test.skip(!product, 'No unbranded, purchasable simple product on this environment: every product page redirects to a showcase.');
      await page.goto(new URL(product!.permalink).pathname);
      await expect(page, 'an unbranded product keeps its own page').toHaveURL(new RegExp(`/product/${product!.slug}/?$`));
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    });

    // PDP-TC1 — add to cart (Payflex moved to checkout: see TC-009)
    test('PDP-TC1 adds the product to the cart', async ({ page }) => {
      await page.locator('form.cart, .wp-block-add-to-cart-form, .wp-block-woocommerce-add-to-cart-with-options')
        .getByRole('button', { name: /add to cart/i })
        .first()
        .click();
      await waitForStoreApi(page);
      await expect(cartButton(page)).toHaveAccessibleName(/:\s*[1-9]/, { timeout: 20_000 });
    });

    // PDP-TC2 — related products
    test('PDP-TC2 "Shop the range" lists related products', async ({ page }) => {
      const related = page.locator('[data-collection="woocommerce/product-collection/related"]');
      await expect(related).toBeVisible();
      const items = related.getByRole('listitem');
      await expect(items.first()).toBeVisible();
      // Related means other products, never the one being viewed.
      await expect(items.locator(`a[href$="/product/${product!.slug}/"]`)).toHaveCount(0);
    });
  });

  // PDP-TC3 — branded product → brand showcase, product selected
  test('PDP-TC3 a branded product URL opens its brand showcase with that product shown', async ({ page }) => {
    await page.goto(`/product/${PRODUCT.slug}/`);
    await expect(page).toHaveURL(new RegExp(`/brand/${SHOWCASE_BRAND.slug}/showcase/#product-${PRODUCT.id}$`));
    await expect(page.locator('.kwv-brand-slider')).toHaveClass(/swiper-initialized/);

    const active = page.locator('.kwv-brand-slider .wc-block-product:not([inert])');
    await expect(active).toHaveCount(1);
    await expect(active).toHaveClass(new RegExp(`\\bpost-${PRODUCT.id}\\b`));
    await expect(active.getByRole('heading', { level: 2 })).toHaveText(new RegExp(PRODUCT.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'));
    await expect(active).toBeInViewport();
  });

  // PDP-TC4 — Add to Cart still works on the old product URL (forms post to it)
  test('PDP-TC4 the product URL with ?add-to-cart adds the product instead of redirecting', async ({ page }) => {
    await page.goto(`/product/${PRODUCT.slug}/?add-to-cart=${PRODUCT.id}`);
    await expect(cartButton(page)).toHaveAccessibleName(/:\s*[1-9]/, { timeout: 20_000 });
  });
});
