# Printflare payments Worker

This Worker provides the server-authoritative payment and design-offer workflow for `/shop/home.html`.

## Behaviour

1. Customers submit custom design requests without paying.
2. The owner uploads a design preview and chooses **Approve design & make payment available**.
3. The Worker checks the order, chooses the fixed price for that product category, creates a versioned offer and makes the Pay option visible to that customer.
4. The customer can choose **Accept design & continue to Stripe** or **Decline and request another version**. Declining is allowed while checkout is still unpaid. The Worker expires an open Stripe Checkout Session before recording the decline.
5. Each newly approved preview increments the version and supersedes earlier offers. Only the latest version can create a new Checkout Session.
6. Stripe's signed webhook is the only component that marks an order paid. The browser never sends an amount to Stripe.
7. If an already-open checkout session expires, the customer can choose again. If a stale or invalid session nevertheless completes, the Worker automatically requests a refund and flags the order for review.

Amounts are stored in integer cents in `settings/printflarePricing`. The Worker maps all related clothing types to shared categories (for example, T-shirts, polo shirts, jerseys and tank tops share the Shirts & tops price; Shorts have their own price).

## Deploy

From this folder, with Wrangler authenticated to the Cloudflare account that owns the `envizion.work` zone:

```bash
npx wrangler deploy
```

The Wrangler configuration attaches the Worker to `https://payments.envizion.work`. Cloudflare must manage the `envizion.work` zone.

## Required Worker secrets

Set these from the Cloudflare dashboard (Workers & Pages → printflare-payments → Settings → Variables and Secrets) or with Wrangler:

```bash
npx wrangler secret put STRIPE_SECRET_KEY
npx wrangler secret put STRIPE_WEBHOOK_SECRET
npx wrangler secret put FIREBASE_WEB_API_KEY
npx wrangler secret put FIREBASE_SERVICE_ACCOUNT_JSON
```

- `STRIPE_SECRET_KEY`: your Stripe **test** secret key while testing; use a live key only after you are ready to accept real orders.
- `STRIPE_WEBHOOK_SECRET`: signing secret for the Stripe webhook endpoint below.
- `FIREBASE_WEB_API_KEY`: the Firebase project's existing web API key (the same public key used by the shop).
- `FIREBASE_SERVICE_ACCOUNT_JSON`: the full JSON key for a dedicated Firebase service account. Give it the minimum Firestore IAM permission needed to read and write documents (for example, the Datastore User role on the `envizionwork` project). Do not commit this JSON or paste it into the website.

The service account is used only inside this Worker to call the Firestore REST API. Google OAuth credentials and Stripe credentials never reach the browser.

## Stripe webhook

After deploying the Worker, add a webhook endpoint in Stripe:

- URL: `https://payments.envizion.work/webhooks/stripe`
- Events: `checkout.session.completed` and `checkout.session.expired`

Copy the endpoint's signing secret into `STRIPE_WEBHOOK_SECRET`. Use Stripe test mode and a test secret first.

## Price setup

Open the shop as an owner and choose **Pricing** in the owner navigation. Set a price for each category you intend to sell. Blank categories stay unavailable: the Worker refuses to approve a design if its category has no price.

- Shirts & tops: T-shirt, polo shirt, sports jersey, tank top.
- Shorts: shorts.
- Hoodies & sweatshirts.
- Jackets & coats.
- Pants & other bottoms.
- Skirts & dresses.
- Hats & beanies.
- Stickers & decals.
- Paper & promotional printing.
- Accessories & other custom items.

The price is fixed per item. Quantity is multiplied by that server-held price. Shipping is read from the owner's existing **Content and settings → Shipping cost** setting; requests mentioning pickup or collection do not add shipping.

## Firestore security

The Worker uses a service account and therefore bypasses Firestore Security Rules (IAM controls its access). Browser users should never be able to write the authoritative `printflareOffers` records. Merge the following match into your existing Firestore rules, and ensure no broader wildcard rule separately grants writes to this collection:

```javascript
match /printflareOffers/{orderId} {
  allow read, write: if false;
}
match /printflarePayments/{orderId} {
  allow read, write: if false;
}
match /stripeWebhookEvents/{eventId} {
  allow read, write: if false;
}
```

The shop still needs its existing rules for customer order reads, order submissions, messages, products and owner management. Do not replace the whole live ruleset with this fragment.

## Test checklist

1. Set a few category prices in the owner Pricing page.
2. Submit a new custom request as a customer; confirm it creates no Stripe session and no payment.
3. As owner, upload a design preview and approve it. Confirm the customer sees the current version and its price.
4. Decline the design; confirm the offer is disabled and the next version can be sent.
5. Approve a newer version. Confirm the version increments and previous checkout URLs are superseded.
6. Accept and open Stripe Checkout in test mode; close it and confirm the customer can still decline.
7. Complete a test payment. Confirm only the signed webhook marks the order paid.
8. Try changing amounts in browser Developer Tools. The Worker must still calculate the charge from the saved category price.

The existing Google Apps Script Drive bridge remains responsible for file uploads and previews. The Worker does not replace it.
