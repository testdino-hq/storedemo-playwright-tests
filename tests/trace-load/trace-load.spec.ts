import { test, expect } from '../../src/fixtures/test';
import type { AllProductsPage, ProductDetailPage } from '../../src/pages';
import { PRODUCTS, formatPrice } from '../../src/data/products';
import { loginViaUi } from '../../src/utils/helpers';

const ROUNDS = Number(process.env.TRACE_LOAD_ROUNDS ?? 3);

async function viewProduct(products: AllProductsPage, pdp: ProductDetailPage, name: string, keyword: string) {
  await products.goto();
  await products.search(keyword);
  await products.hoverCard(name);
  await products.openProduct(name);
  await expect(pdp.name).toHaveText(name);
  await pdp.descriptionTab.click();
  await expect(pdp.descriptionContent).toBeVisible();
  await pdp.additionalInfoTab.click();
  await expect(pdp.featuresTitle).toBeVisible();
  await pdp.openReviews();
  await pdp.youMayAlsoLike.scrollIntoViewIfNeeded();
}

async function browseCatalog(products: AllProductsPage, pdp: ProductDetailPage) {
  for (let round = 0; round < ROUNDS; round++) {
    for (const p of PRODUCTS) await viewProduct(products, pdp, p.name, p.keyword);
  }
}

async function addWholeCatalog(products: AllProductsPage, pdp: ProductDetailPage, doubledProduct?: string) {
  for (const p of PRODUCTS) {
    await viewProduct(products, pdp, p.name, p.keyword);
    if (p.name === doubledProduct) await pdp.setQuantity(2);
    await pdp.addToCart.click();
  }
}

test.describe('Full catalog journeys @trace-load', () => {
  test.describe.configure({ retries: 0 });
  test.skip(!process.env.TRACE_LOAD, 'Fails on purpose to produce large traces: run with TRACE_LOAD=1');

  test.beforeEach(async ({ context }) => {
    test.setTimeout(10 * 60 * 1000);
    await context.unrouteAll();
  });

  test('promo code can be applied after browsing the catalog', async ({ page, products, pdp, header, drawer }) => {
    await browseCatalog(products, pdp);
    await addWholeCatalog(products, pdp);
    await header.openCart();
    await drawer.waitForLoaded();
    await page.getByTestId('cart-promo-code-input').fill('SAVE10');
  });

  test('cart total matches the whole catalog', async ({ products, pdp, header, drawer }) => {
    await browseCatalog(products, pdp);
    await addWholeCatalog(products, pdp, PRODUCTS[4].name);
    await browseCatalog(products, pdp);
    await header.openCart();
    await drawer.waitForLoaded();
    await expect(drawer.total).toHaveText(formatPrice(PRODUCTS.reduce((sum, p) => sum + p.priceValue, 0)));
  });

  test('customer can log in after browsing the catalog', async ({ page, products, pdp }) => {
    await browseCatalog(products, pdp);
    await page.route('**/api/login', (route) =>
      route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"session store unavailable"}' })
    );
    await loginViaUi(page, { email: process.env.DEMO_USER_EMAIL!, password: process.env.DEMO_USER_PASSWORD! });
  });

  test('cart survives a reload after browsing the catalog', async ({ page, products, pdp, header }) => {
    await browseCatalog(products, pdp);
    await addWholeCatalog(products, pdp);
    await page.reload();
    await header.expectCartCount(PRODUCTS.length);
  });

  test('all products link works after reviewing the cart', async ({ products, pdp, header, drawer }) => {
    await browseCatalog(products, pdp);
    await addWholeCatalog(products, pdp);
    await header.openCart();
    await drawer.waitForLoaded();
    await header.menuProducts.click();
    await expect(products.title).toBeVisible();
  });
});
