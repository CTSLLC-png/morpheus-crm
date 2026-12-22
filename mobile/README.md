# Legacy Path phone app

Expo app for iPhone and Android. It uses the same accounts, purchases and guides as legacy.morpheuscr.com: Supabase is the system of record, everything is scoped to `org_id = 'ctsllc'`, and Row Level Security decides who can read paid guides. No paid content or secret is in this folder.

| Command (run in `mobile/`) | What it does |
|---|---|
| `npm install` then `npm start` | Run it on your phone with Expo Go |
| `npm run sync-engine` | Copy screener and plan rules from `../src/legacy/ui.js`. Run after changing them on the web |
| `npm run check` | Confirm the rules match the web, run Expo's checks, bundle both platforms |
| `npx eas-cli build --profile preview -p android` | Installable test build |
| `npx eas-cli build --profile production -p all` | Store builds |

## Before the first build

1. expo.dev, LegacyPath, Settings, GitHub: set **Base directory** to `/mobile`.
2. Deploy the deletion function with JWT verification on: `supabase functions deploy lp-delete-account`.
3. `com.morpheuscr.legacypath` in `app.json` can't change once the app is in a store.

## Before store submission

- Apple Developer and Google Play Console accounts in the name of Certified Training Standards LLC.
- US storefront only.
- Reviewers need a sign-in with lifetime access.
- Data to declare: email, screener answers (financial info ranges, optional faith tradition), purchase history. Linked to the account, not used for tracking.
- Attorney review of the policy pages.

## Selling inside the app

Off (`src/config.js`). The app opens guides already bought on the website and shows no price. The comment there lists what each store requires first, including live Stripe keys.
