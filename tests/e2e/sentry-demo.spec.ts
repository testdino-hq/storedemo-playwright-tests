import { test, expect } from '../../src/fixtures/test';
import { PRODUCTS } from '../../src/data/products';
import { ADDRESSES } from '../../src/data/addresses';
import { seedCart, placeApiOrder } from '../../src/utils/helpers';

// Each test walks into one bug planted on demo-website's sentry-demo branch, so a run against that build
// shows every one as an app error in TestDino. Against any other build these tests pass.
const US = ADDRESSES.find((a) => a.country === 'United States')!;
const FRANCE = ADDRESSES.find((a) => a.country === 'France')!;
const UK = ADDRESSES.find((a) => a.country === 'United Kingdom')!;

const toApiAddress = (a: typeof US) => ({
  firstname: a.firstName, email: a.email, street: a.street, city: a.city, state: a.state, zipCode: a.zipCode, country: a.country,
});

test.describe('Sentry demo @sentry-demo', () => {
  // Bug 1 (backend): the gateway table has no entry for Punjab, so placing the order answers 500.
  test('net banking with Punjab places the order', async ({ freshUser }) => {
    await freshUser.api.addAddress(freshUser.id, toApiAddress(US));
    await seedCart(freshUser.page, [{ product: PRODUCTS[0] }]);
    const checkout = freshUser.pages.checkout;
    await checkout.goto();
    await checkout.waitForAddressLoaded();
    await checkout.selectPayment('netbanking');
    await checkout.otherBanksButton.click();
    await checkout.bank('Punjab').click();
    await checkout.placeOrderAndWait();
  });

  // Bug 2 (frontend): a one-word reviewer name has no last name, so the product page crashes.
  test('a review with a single name shows on the product page', async ({ pdp }) => {
    await pdp.gotoSlug(PRODUCTS[1].slug);
    await pdp.submitReview({ name: 'Priya', email: 'priya@example.com', title: 'Love it', review: 'Fits well and arrived on time.', rating: 5 });
    await expect(pdp.reviewNames.first()).toContainText('Priya');
  });

  // Bug 3 (backend): the refund table has no entry for a bank name, so cancelling a net banking order answers 500.
  test('a net banking order can be cancelled', async ({ freshUser }) => {
    await freshUser.api.addAddress(freshUser.id, toApiAddress(US));
    await placeApiOrder(freshUser.api, freshUser.user.email, [{ idx: 0, qty: 1 }], 'HDFC');
    const account = freshUser.pages.account;
    await account.goto();
    await account.waitForLoaded();
    await account.openOrders();
    await account.orderCancelButtons.first().click();
    await account.cancelDialogConfirm.click();
    await account.expectToast('Order cancelled successfully');
  });

  // Bug 4 (frontend): the delivery table has no entry for France, so checkout crashes while rendering.
  test('checkout to a French address shows the delivery address', async ({ freshUser }) => {
    await freshUser.api.addAddress(freshUser.id, toApiAddress(FRANCE));
    await seedCart(freshUser.page, [{ product: PRODUCTS[0] }]);
    const checkout = freshUser.pages.checkout;
    await checkout.goto();
    await checkout.waitForAddressLoaded();
    await expect(checkout.addressStreet).toHaveText(FRANCE.street);
  });

  // The hard ones: the browser gets a generic message or a 200, never the cause; only Sentry has the stack.

  // Bug 5 (backend): the delivery estimate has no zone for a UK postcode; the API answers "Could not load order".
  test('order details load for a UK delivery address', async ({ freshUser }) => {
    await freshUser.api.addAddress(freshUser.id, toApiAddress(UK));
    const id = await placeApiOrder(freshUser.api, freshUser.user.email, [{ idx: 0, qty: 1 }]);
    const order = freshUser.pages.orderDetail;
    await order.gotoOrder(id);
    await expect(order.orderId).toContainText(id.slice(-6), { timeout: 8_000 });
  });

  // Bug 6 (backend): cancel answers 200, then the background card refund throws and the order is never removed.
  test('a cancelled card order leaves the order list', async ({ freshUser }) => {
    await freshUser.api.addAddress(freshUser.id, toApiAddress(US));
    await placeApiOrder(freshUser.api, freshUser.user.email, [{ idx: 0, qty: 1 }], 'credit');
    const account = freshUser.pages.account;
    await account.goto();
    await account.waitForLoaded();
    await account.openOrders();
    await account.orderCancelButtons.first().click();
    await account.cancelDialogConfirm.click();
    await account.expectToast('Order cancelled successfully');
    await freshUser.page.reload();
    await account.waitForLoaded();
    await account.openOrders();
    await expect(account.noOrdersTitle).toBeVisible({ timeout: 8_000 });
  });

  // Bug 7 (backend): the SMS route lookup rejects the number, so the API keeps the old one and still answers 200.
  test('a new phone number is saved', async ({ freshUser }) => {
    const account = freshUser.pages.account;
    await account.goto();
    await account.waitForLoaded();
    await account.contactInput.fill('5551234567');
    await account.updateButton.click();
    await account.expectToast('Profile updated successfully');
    await freshUser.page.reload();
    await account.waitForLoaded();
    await expect(account.profilePhone).toHaveText('5551234567');
  });

  // Bug 8 (frontend): the region formatter has no state table for Germany, so the address book looks empty.
  test('a German address is listed in the address book', async ({ freshUser }) => {
    await freshUser.api.addAddress(freshUser.id, { ...toApiAddress(US), street: 'Unter den Linden 77', city: 'Berlin', state: 'BE', zipCode: '10117', country: 'Germany' });
    const account = freshUser.pages.account;
    await account.goto();
    await account.waitForLoaded();
    await account.openAddresses();
    await expect(account.addressCards.first()).toContainText('Unter den Linden 77');
  });
});
