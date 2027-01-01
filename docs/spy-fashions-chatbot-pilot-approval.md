# Spy Fashions AI Chatbot Pilot Approval Report

**Decision requested — approve the local pilot and authorise production planning.** Management approval is required before production development begins.

| Scope | Status |
|---|---|
| Spy Fashions | Local pilot demonstrated on `feature/spy-fashions-ai-chatbot` |
| factori.com | Future integration subject to separate discovery, security review and approval |
| Release | Both saved feature flags are off. No production deployment is authorised. |

## Business objective

Help shoppers find suitable products faster, compare options and resume shopping with preferences they explicitly choose to save. Give customers control over what the assistant remembers. The pilot demonstrates the workflow with synthetic data. Conversion, customer satisfaction and support savings have yet to be measured.

## Implemented experience

- A floating launcher, 30-second welcome popup, visitor details form, personalised greeting and conversation history. Guests receive offline guidance. Signed-in customers can use the authenticated assistant. Voice mode currently displays an availability message.
- Catalogue search, product cards, comparisons and similar-product recommendations using current selling prices, variants and stock. Product links open the existing detail pages.
- Back-in-stock requests, normal and bulk enquiries, authenticated order tracking, confirmed cart additions, checkout guidance and customer support links. Notification delivery remains disabled. Payment is simulated.
- Conversation-only preferences and optional account-level personalisation for language, size and fit, interests, categories, brands, colours, styles and budget. Customers can review, change or withdraw saved choices. The assistant requests confirmation before saving.

## Local demonstration

Use the existing Windows worktree with Docker Desktop running, Chrome, Python, Node.js, installed project dependencies and the existing ignored disposable backend secret. The pilot requires the previously prepared V5 database and 12 synthetic products. Use PowerShell. Skip the start command if the disposable stack is already running.

```powershell
Set-Location 'C:\Users\SAMARTH\Downloads\-AS-Fashion-main\spy-chatbot'
git branch --show-current
.\node_modules\.bin\supabase.cmd start --workdir .\local-catalogue-disposable
python -B scripts/local-preferences/run.py --demo
```

Confirm the branch above before proceeding. The runner verifies the project, starts an isolated Edge Runtime, builds the website in memory and opens a controlled Chrome session. Let it finish so it can verify cleanup. The saved settings remain `PREFERENCES_BACKEND_ENABLED=false` and `SHOP_ASSISTANT_LIVE=false`. Only the temporary test process enables them.

| Step | Customer action | Expected result |
|---|---|---|
| 1 | Sign in with a synthetic account, open **Let’s Chat**, enter the visitor details and start the chat | Personalised greeting for Asha |
| 2 | Ask **Similar shirts** | Four cards at ₹800, ₹900, ₹1,000 and ₹1,100 |
| 3 | Open **My preferences → Budget**, enter ₹1,100–₹1,300, select **Review → Yes, save** | Confirmation for future chats |
| 4 | Refresh, start a new conversation and repeat the request | Saved budget appears. Four cards at ₹1,100, ₹1,100, ₹1,200 and ₹1,300 |
| 5 | Select **Update**, change the range to ₹1,200–₹1,300 and confirm | Three cards at ₹1,200, ₹1,200 and ₹1,300 |
| 6 | Select **Withdraw** and repeat the request | Withdrawal confirmed. Original four cards return |
| 7 | Allow the runner to finish | Browser closes and cleanup checks report zero remaining demo users, sessions, leads, preferences and confirmations |

The repeatable demo uses a fixed search tool response. Similar-product ranking runs in the backend against the actual local catalogue. The demo makes no live Gemini requests. The separate live verification below exercised Gemini.

## Database and security architecture

The React storefront uses the existing Supabase client. The Edge Function verifies the bearer token with Supabase Auth, rejects anonymous sessions and checks store admin membership. It derives the customer ID from the verified session. Gemini receives no database credentials or customer IDs and has no preference-write tool.

The disposable project uses API port 57721 and PostgreSQL port 57722. The server-only adapter connects over the disposable Docker network as `spy_preference_backend`. Its four approved functions prepare a confirmation, confirm a preference, read active preferences and withdraw consent. The private schema is outside the Data API. Direct table access and helper calls were denied in live tests.

V5 links each customer to one lead. Row-level security limits customer reads to their own records. Confirmations bind the exact values, purpose, notice version and customer revision. They expire after five minutes and can be used once. Withdrawal clears the selected values, advances the revision and invalidates outstanding confirmations. Active reads exclude withdrawn rows.

## Verification and evidence

| Check | Recorded pilot result |
|---|---|
| Chatbot regressions | **37/37 passed**. Lint passed with four existing warnings. Production build passed with a bundle-size warning. |
| Live Gemini | Gemini 3.1 Flash Lite called the search tool with the saved budget. The handler returned catalogue-backed results. Withdrawal restored baseline results. |
| Product accuracy | Tested names, brands, categories, variants, prices and stock matched the disposable database. One adversarial prompt requesting fabricated values failed to elicit them. |
| Security | Two-customer isolation, invalid sessions, forged IDs, expiry, replay and concurrent confirmation and withdrawal passed. Only one simultaneous confirmation succeeded. |
| Browser demo | Visible Chrome verified the four recommendation sets above and cleanup passed. |

The live Gemini check initially interpreted shirts as a category. The tool descriptions were clarified. A repeated search failed on one subsequent run, then the final run passed. These are recorded development results. The linked scripts provide reproducible evidence.

### Browser evidence

To capture the five images again, run `python -B scripts/local-preferences/run.py --demo --capture` instead of the standard demo command. The capture uses synthetic customer details and masks the email field. The local catalogue has no images for these shirts, so the cards show the image placeholder.

1. [Welcome screen and customer form](evidence/01-welcome.png)
2. [Original recommendations](evidence/02-recommendations.png)
3. [Budget review and explicit consent](evidence/03-consent.png)
4. [Saved budget applied after refresh](evidence/04-personalisation.png)
5. [Withdrawal confirmation and restored recommendations](evidence/05-withdrawal.png)

- [Browser assertions](../scripts/local-preferences/experience.mjs) and [disposable runner with cleanup checks](../scripts/local-preferences/run.py)
- [Demo harness and fixed tool response](../scripts/local-preferences/index.ts)
- [Preference tests](../scripts/chat-preferences.test.mjs) and [authentication and consent tests](../scripts/chat-persistent-preferences.test.mjs)
- [V5 schema and grants](../local-catalogue-disposable/supabase/preferences-v5.review.sql), [Edge handler](../supabase/functions/shop-assistant/chat.mjs) and [Gemini tool definition](../supabase/functions/shop-assistant/generate.mjs)

## Production readiness and approval

The Spy Fashions pilot uses synthetic catalogue records, local accounts and a disposable database. It establishes a working example for management review. factori.com needs its own approved catalogue, account and order integration, customer policies and operational controls. No factori.com systems were accessed or validated.

Before production development, management should approve the scope, data handling and accountable owners. The next phase should address the following items.

- Verify factori.com identity, catalogue, stock, order ownership and support rules. Agree on consent wording, retention and scheduled expiry cleanup.
- Review production credentials, network security, effective grants, monitoring, incident response and rollback. Test against isolated staging data.
- Evaluate live Gemini accuracy, latency and failure handling across representative requests. Free-form replies can still contain unsupported claims. One adversarial test cannot establish a guarantee.
- Decide whether voice, provider-backed notifications and real payment support belong in the release. Define measurable acceptance criteria and obtain separate release approval.

**Management decision pending.** Approve the pilot for review and authorise the next planning phase, request revisions, or defer. Record the decision, owner and date before starting production development. A pilot approval does not authorise deployment.
