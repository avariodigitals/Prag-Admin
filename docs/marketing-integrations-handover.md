# Marketing Integrations rollout and agency handover

## Rollout state

The admin settings are independent for the Corporate Website and Online Shop. The production frontends keep their existing tracking path until `NEXT_PUBLIC_MARKETING_INTEGRATIONS_ENABLED=true` is set for that frontend. The new Admin settings can be prepared before that activation. Set `MARKETING_ADMIN_API_URL` on each local or staging frontend to its non-production Admin API; development deliberately has no production Admin fallback.

The public endpoint returns only validated public provider IDs, enablement, delivery modes, and the migration flag. It never returns existing custom script contents. A failed settings request returns 503 and both frontends fail closed: new direct loaders and event dispatch remain off. No stale last-known-good config is used, so a disable cannot be undone by stale settings. The public endpoint is uncached; saves also call the existing shop and corporate revalidation endpoints with `marketing-integrations`, `ecommerce-config`, and `b2b-public-content` tags. Set `MARKETING_REVALIDATE_B2C_URL` and `MARKETING_REVALIDATE_B2B_URL` (or the existing `NEXT_PUBLIC_B2C_URL` / `NEXT_PUBLIC_B2B_URL`) in Admin to the matching environment so a staging save cannot revalidate production. Missing propagation URLs cause an explicit saved-but-not-propagated error in production; an administrator can retry after correcting deployment configuration.

The existing custom-script settings remain separate and keep their existing behavior. Admin inventory checks report whether the head, body, footer, Zoho, or custom-domain script fields contain recognizable Google, Meta, TikTok, or Snapchat loaders. Review and remove any duplicate provider tag from those legacy scripts during migration; Off and Managed in GTM suppress the new website loader and direct event dispatch, but cannot disable a separately pasted legacy script or a tag already published by PRAG's GTM container.

## Consent proposal for PRAG approval

The banner labels its choices **Accept recommended** (Analytics + Marketing) and **Use basic cookies** (strictly necessary only). The preference center maps checkboxes labelled analytics/statistics/performance to Analytics, and marketing/advertising to Marketing. Initial consent is denied. Withdrawal updates the browser consent state, stops future direct dispatch, revokes supported vendor consent, and sends the new consent state to GTM.

Proposed provider categories:

| Category | Providers |
| --- | --- |
| Analytics | GA4 |
| Marketing | Meta Pixel, TikTok Pixel, Snap Pixel, Google Ads and other advertising tags in GTM |
| Container | GTM loads only after a relevant category is accepted; each tag inside it must still enforce its own category |

This mapping is a proposal only. PRAG must approve the categories and confirm the consent banner's legal configuration before production activation.

PRAG's agency must configure Consent Mode v2 defaults as denied for `analytics_storage`, `ad_storage`, `ad_user_data`, and `ad_personalization`; map the website's `prag_consent_update` event to updates for those states; and set each GTM tag's built-in or additional consent requirements. Analytics tags should require Analytics. Advertising tags should require Marketing. A tag must not fire on `gtm.js` or a custom event without its required consent. The agency should preview the container in Tag Assistant, confirm denied defaults before acceptance, confirm allowed updates after acceptance, and confirm denials after withdrawal.

Both frontend Content Security Policies now allow the script, image, connection, and frame hosts for the supported direct providers and common Google Ads, LinkedIn, Pinterest, X, Reddit, and Microsoft UET tags. The policy remains host allow-listed. If PRAG's GTM inventory includes another vendor or custom tag, add its documented HTTPS domains to the relevant CSP directives before publishing that tag; do not deploy it with a browser-console CSP violation.

## Event contract

Both sites publish the same canonical `dataLayer` events for enabled providers configured as Managed in GTM. The agency may map those events to GTM tags. Direct providers receive their corresponding platform event from the website code. Do not publish a second copy of a provider that remains Direct.

| Event | Site | Payload |
| --- | --- | --- |
| `page_view` | Both | `page_location` (origin + pathname, no query string), `page_title`; once per route for each destination |
| `generate_lead` | Both | `content_name`, optional `content_category`; emitted after successful form submission only |
| `whatsapp_click` | Both | `link_type: whatsapp`, optional `link_name` and `link_category`; distinct from a completed lead |
| `phone_click` | Corporate | `link_type: phone`; the phone URL/number is omitted |
| `view_item` | Shop | `currency`, `value`, `items[{item_id,item_name,price,quantity}]` |
| `add_to_cart` | Shop | Same item fields; emitted after cart update succeeds |
| `begin_checkout` | Shop | `currency`, `value`, `items`; emitted when checkout opens with a valid cart |
| `purchase` | Shop | `transaction_id`, `currency`, `value`, `items`; emitted only after WooCommerce confirms `set_paid` and `processing` or `completed` status |

No customer name, email, phone, address, payment data, or raw form content is added to the event payload. Purchase's stable transaction ID is the WooCommerce payment transaction ID, with the order ID as a fallback for an already paid order with no transaction ID. The browser stores a per-transaction dedupe key in local storage, covering refreshes, retries, and return visits in that browser. Direct Meta and TikTok purchase calls also use that transaction ID as the platform event ID; GA4 and Snapchat receive it as `transaction_id`. For GTM-managed tags, map the same value to the platform's dedupe field. The agency must avoid a duplicate GTM/direct purchase tag. The website does not claim cross-device or cross-browser browser-side deduplication.

If Paystack verifies successfully but WooCommerce fails to persist the paid state, the verify endpoint returns a pending result and emits no purchase. The order-received page re-reads WooCommerce and emits purchase only after a later authoritative read confirms payment. Reconciliation and recovery require a staging payment sandbox and test WooCommerce order.

TikTok's updated standard event names are used: `Lead` and `Purchase` (not the retired `SubmitForm` and `CompletePayment` names). Meta's standard events are `Lead`, `Contact`, `ViewContent`, `AddToCart`, `InitiateCheckout`, and `Purchase`. Snapchat uses `PAGE_VIEW`, `SIGN_UP`, `CONTACT`, `VIEW_CONTENT`, `ADD_CART`, `START_CHECKOUT`, and `PURCHASE`.

## Shop reporting cutover

Shop WhatsApp clicks now emit `whatsapp_click`, not `generate_lead`/Meta `Lead`. If PRAG's current Meta campaigns count WhatsApp clicks as Lead conversions, the agency must change those campaign conversion definitions and reporting before production activation. Form success remains `generate_lead`.

## Agency setup and ownership

Administrators and people with Blog module access can invite an agency contact or another individual from Marketing Agency Access. The invitation email uses PRAG's existing mail transport and branded HTML template with subject **Your PRAG portal invitation**. Its acceptance button stays on the PRAG portal domain; password setup is handled by the portal and its server-side one-time-token endpoint. Deploy the updated Prag Core plugin and portal before resending any previously sent invite. The invitation grants only the Marketing Integrations module and manage access to the existing corporate/shop head, body, and footer custom-script fields. The invitee's module scope is explicitly restricted even if the subscriber role has other role-level grants. It grants no blog, user, product, order, or general site-settings access. Invites expire within at most 90 days, can be extended/reactivated or revoked, and every change is audited. The custom-script editor exposes the existing fields only; those scripts can execute arbitrary page code, so invite only approved contacts.

PRAG grants its agency access to PRAG's own Google, Meta, TikTok, Snapchat, and other platform accounts. The agency manages tags published in PRAG's GTM container. Avario owns the website connection, settings propagation, and website event behavior. Account-based OAuth connections are a later phase: they require PRAG-owned app registrations, approved scopes, redirect URIs, and secure token storage before they can replace ID fields. The current first phase uses validated public IDs and the agency-managed GTM path.

For each site, configure only one delivery path per provider:

- **Direct:** website loads the provider ID saved in Marketing Integrations; do not publish that provider again in GTM.
- **Managed in GTM:** website emits consent-qualified canonical events; configure the tag in PRAG's GTM container.
- **Off:** website direct loading and dispatch stop. The agency must also disable the corresponding tag in the published GTM container and remove any duplicate loader from legacy custom scripts.

Google Analytics and GTM may both be enabled when GA4 is Direct and the container manages other tags. Inspect the published container and remove any duplicate GA4 tag before enabling both.

## Checks and production gates

Admin, corporate, and shop production builds pass. Focused ESLint checks for the changed consent/tracking code and agency access code pass. Full repository lint still reports pre-existing errors in unrelated files; the new agency UI lint findings were corrected. `git diff --check` passes on all three repositories.

No production activation was performed. No live GTM container preview, Meta/TikTok/Snapchat event receipt, WordPress agency invite email, staging form submission, or staged paid order was exercised in this workspace. Those checks require the corresponding PRAG account access, test IDs, mail service, and staging environment. Paystack is inactive and was not activated or used. Its paid-order failure/recovery path should be validated in staging once PRAG enables a test account, before enabling purchase reporting.

Before setting the production feature flag, PRAG or its agency must provide/confirm:

1. The live GTM container ID and an inventory of its published GA4, Meta, Google Ads, TikTok, Snapchat, and other tags, triggers, consent settings, and conversion mappings.
2. The observed Meta Pixel `244250522703133` against each site's deployed settings and live Meta account. Repository legacy settings alone do not prove the currently deployed Pixel.
3. PRAG's approved consent categories and the production consent banner configuration.
4. Authorized TikTok and Snapchat test IDs for loader and event receipt checks.
5. A review of the custom-script inventory and any existing Meta campaign that treats WhatsApp clicks as Lead conversions.
6. For purchase reporting, a staging Paystack sandbox and WooCommerce test order for the failed order-update and successful reconciliation paths, when PRAG is ready to activate its Paystack account.

**Requires PRAG/agency account access:** the live GTM tag/trigger/consent inventory and Tag Assistant preview; confirmation of Meta Pixel `244250522703133` against the deployed settings and live Meta account; approval of consent categories; authorized platform test IDs and vendor event receipt checks. **Requires deployment access:** non-production Admin API/revalidation URLs, portal email configuration, and the staging payment sandbox. PRAG grants the agency access to its own vendor accounts and manages the published container; Avario owns the website connection and event behavior.

Validate direct delivery with the browser network panel and each platform's test/debug tools. Validate Managed in GTM with Tag Assistant preview and the agency's platform event tools. Confirm the canonical event appears once and that each enabled tag fires once under the approved consent state. Do not use a real order or payment for validation.
