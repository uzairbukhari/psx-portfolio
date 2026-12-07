# Android feature parity

Single source of truth for the native Android rewrite. Status values: Done, Partial, Pending.
Feature numbers and the Expo implementation come from `plans/native-android-rewrite.md` section 1.10.

| # | Feature | Expo implementation | Status |
|---|---|---|---|
| 1 | Google sign-in, token exchange | `AuthProvider.tsx`, google-signin | Done |
| 2 | Session token, 401 sign-out, queued revoke | `token-store.ts`, `session-cleanup.ts` | Done (token, profile, queued revoke retried on launch and by WorkManager once the phone is online) |
| 3 | Vault status/setup/recovery key/unlock/recover/erase | `VaultProvider.tsx`, `VaultScreens.tsx`, `lib/vault-client.ts` | Done (erase vault from the unlock screen, type ERASE to confirm) |
| 4 | Native Argon2id | `modules/sipwise-argon2` | Done |
| 5 | Biometric vault unlock | `biometric-key*.ts` | Done (Android Keystore key behind BiometricPrompt, dropped when biometrics change; opt-in on the unlock screen and in More) |
| 6 | Privacy cover + 60 s relock | `app-active.ts`, `lock-policy.ts` | Done (60 s relock, recents thumbnail off, in-app cover as soon as the app leaves the foreground) |
| 7 | Offline ciphertext cache | `file-cache.ts` | Done |
| 8 | Account load + public overlay | `usePortfolio.ts`, `lib/portfolio-view.ts` | Done (prices, announcements, face values and company names overlay the ledger on the device, never saved) |
| 9 | Revisioned save, conflict, undo | `usePortfolio.save`, Toast | Done |
| 10 | Portfolio selection (All / one), chooser sheet | `PortfolioSelection.tsx`, `PortfolioChooser.tsx` | Done (chooser in the top bar; selection is kept only while unlocked, like Expo) |
| 11 | Today hero, return breakdown | `(tabs)/index.tsx`, `data/today.ts` | Partial (headline, return breakdown on Today; net worth lives at the top of Holdings) |
| 12 | Next actions | `data/today.ts#nextActions` | Done (tap opens the company page for a dividend, refreshes prices, opens Targets or the Plan tab) |
| 13 | Month progress | `data/today.ts#monthProgress` | Done |
| 14 | First-use welcome | index.tsx | Done (add first holding or skip) |
| 15 | Market pulse + live SSE | `MarketPulse.tsx`, `useLiveMarket.ts`, `live-market.ts` | Partial: KSE-100, indices, breadth and day chart are polled every 60 s while the market is open; live SSE ticks skipped |
| 16 | Value vs money in, XIRR, KSE-100 compare | `track-record.ts`, `TrackRecordCards.tsx` | Done (in Insights: value vs money in, yearly return, KSE-100 comparison with range chips; the collapsed card on Today is not repeated) |
| 17 | Net worth card + donut | `NetWorthCard.tsx`, `lib/account-overview.ts` | Done (net worth, asset mix donut and legend at the top of Holdings; incomplete-valuation notice) |
| 18 | Holdings list, sort, sector filter, include sold | `portfolio.tsx`, `holdings-view.ts` | Done (sort, sector, sold-out; the portfolio chooser is in the top bar) |
| 19 | Per-portfolio breakdown (All) | `AccountOverview.tsx` | Done (per-portfolio breakdown in the All view; tap opens that portfolio) |
| 20a | Cash accounts (read-only) | `AssetSections` Cash tab | Done (balances from `assets.view`; add and edit on the web only) |
| 20 | Funds / plans / gold / currency (read-only) | `MutualFunds`, `SavingsPlans`, `GoldSilver`, `ForeignCurrency` | Done (foreign currency in USD, AED and SAR valued from `/api/public-data/fx`; mutual funds, savings plans, gold and silver, read-only, with public rates and fund prices) |
| 21 | Insights report sections | `Insights.tsx`, `lib/portfolio-reports.ts` | Done (summary, allocation, sectors, actual vs target, gain by company, recent buying, income and realised) |
| 22 | Company page, chart ranges | `company/[ticker].tsx`, `lib/price-history.ts` | Done (eight ranges 1D to 5Y, pinch zoom and pan, your buys and sells marked, average-cost line, key statistics, weight in stocks, dividends chart, filtered ledger, edit name and sector, change symbol) |
| 23 | Company ledger + dividends tab | same | Done (tap an editable entry to void it; correcting an entry pending) |
| 24 | Add/edit/void transaction (5 kinds) | `transaction.tsx`, `data/mutations.ts`, `entry-form.ts` | Done (add, edit, void with Undo for all five kinds) |
| 25 | New company confirmed via PSX | transaction.tsx | Done ("+ New company" in the entry form: symbol, name and sector; the symbol is confirmed on PSX and added in the same save as the entry, so one Undo removes both) |
| 26 | Date and month pickers | `DatePicker.tsx`, `MonthPicker.tsx` | Done (date picker and SIP month picker on the entry form; the month starts blank, like Expo) |
| 27 | Manual price | `quote.tsx` | Done |
| 28 | Mark dividend received | `received.tsx` | Done |
| 29 | Targets editor | `targets.tsx`, `lib/targets.ts` | Done |
| 30 | Plan month, budget, suggested buys, record | `plan.tsx`, `data/sip.ts`, `ReviewBuysSheet.tsx` | Done (month, budget, suggested buys, review and record, fee and old-quote settings; Monthly Picks has its own screen, row 31) |
| 31 | Monthly Picks on device | `PicksView.tsx`, `lib/picks-run.ts` | Done (shortlist, amount, public data gathering with scrape wait, ranking and sizing on the phone, results saved to the vault, record all via a confirm dialog; "record only this buy" opens the entry form with the ticker, whole shares and price filled in) |
| 32 | Refresh prices (queued job + poll) | `lib/import-refresh.ts` | Done (queued job with polling; server wording shown; prices reload when it settles) |
| 33 | Activity ledger, search, filters, month groups | `activity.tsx`, `activity-view.ts` | Done (filters, search, sticky month headers, tap to edit or void) |
| 34 | Inbox with filters and actions | `inbox.tsx`, `lib/notification-actions.ts` | Done (bell with unread badge; Inbox, Unread, Cleared, History; read, clear, restore, delete cleared; Mark received opens the company page) |
| 35 | Auto dividends on load | `data/auto-dividends.ts`, `lib/dividend-sync.ts` | Done (fund payouts pending with funds) |
| 36 | Push opt-in, token, test, tap routing | `push.ts`, `PushBridge.tsx` | Done (opt-in, FCM token, test notification, tap on a market update opens the Inbox; needs google-services.json and the FCM server secret) |
| 37 | Appearance setting | `ThemeProvider.tsx` | Done |
| 38 | Signed-in devices | more.tsx | Done |
| 39 | Tax status | more.tsx, `portfolio-account.ts` | Done |
| 40 | AI usage | more.tsx | Done (this month's spend and tokens when the server has a figure) |
| 41 | Encrypted backup | `backup.ts`, `lib/vault-backup.ts` | Done (encrypted backup through the share sheet; the unencrypted readable copy was removed) |
| 42 | Lock now, sign out, delete account | more.tsx, `DeleteAccountSheet.tsx` | Done (lock, sign out, delete account) |
| 43 | Manage portfolios | `portfolios.tsx` | Done (add, rename, lock or unlock, delete empty, each with Undo) |
| 45 | Zakat (Beta) | `ZakatScreen.kt`, engine `zakat.view` | Done on Android (More > Zakat: setup, estimate, payments, close year; no reminders yet; Expo app has none) |
| 44 | Usage analytics + opt-out | `analytics.ts`, `AnalyticsBridge.tsx`, `screens.ts` | Done (catalog events only, batches to /api/events, per-device switch in More, account_state once per session) |
| 45 | Haptics, reduce motion | `haptics.ts`, `motion.ts` | Partial (success haptic on every saved change; animations follow the system setting) |
| 46 | Old routes / deep links | redirects, `routes.test.ts` | Done (sipwise:// and sipwise-staging:// links; old Expo paths sip, alerts, account, reports, history keep working) |
| 47 | Admin link to web Research desk | more.tsx | Done (super admins get a Research desk link that opens the web) |
| 48 | Environment variants (dev/staging/prod) | `app.config.ts` | Done (staging and production flavours with their own application ids, app names, API URLs and link schemes) |
| 49 | Local data migration from RN | n/a | Skipped (deviation from plan section 7.2: the Android app starts from the server vault; nothing local needs carrying over because everything is in the encrypted vault) |
| 50 | Update available prompt | expo-updates OTA | Done (in-app installer from GitHub Releases; see docs/android-release.md) |

## UI design

The native app has its own "Sipwise, after dark" look (plan `plans/android-ui-redesign.md`): night hero slabs, Geist type, a floating bar with a central add button, a custom Canvas chart kit and always-dark splash, sign-in and vault screens. It does not need to match the Expo app visually; features and numbers stay the same. The web-parity pass (plan `plans/android-web-parity.md`) added the SIP Blueprint tab in place of Plan (the older per-company plan is reached from More), the Company page, and the chart kit (`TimeSeries.kt`, `ChartKit.kt`: zoom, bars with ghost plan, combo, stacked area, mix bar, habit strip, Show as table). Today shows net worth, value against money in with the web's five ranges, a SIP card, the KSE-100 pulse and each portfolio in its own colour; Portfolio adds Sectors, weight bars and, without stocks, largest holdings and money in per month. Not built: Paparazzi screenshot tests (need the Android SDK, which CI has and this sandbox does not).

## Future you what-ifs (2026-10-22)

The Future you sheet follows the web page: look-ahead 1 to 40 years, monthly amount and yearly raise steppers, "start from what I hold today", eight one-tap what-ifs plus Build your own (up to two compared with the plan, takeaway and table), and Reach a goal (year reached, monthly amount or yearly raise needed). All maths is `lib/sip-scenarios.ts` through `sip.project`. Not on the phone yet: saving the raise from the goal ("Keep it in my plan" on the web), and the `sip_whatif_used` analytics event.

## App review pass (2026-12, plan `plans/android-app-review.md`)

Navigation is Today, Portfolio, + (add sheet), SIP, Insights; Activity is behind the history icon, Insights is reachable in All. Every screen has a retry state and pull to refresh; More is grouped (Money, Security and privacy, App, Help) and has Hide amounts, a feedback link, reminders and the widget switch.

- **Add entry:** one add sheet for stock trade, dividend, mutual fund, gold or silver, foreign currency, cash account, savings plan and statement import. The stock form searches held companies and the public company list (`/api/public-data/companies`), has Today/Yesterday chips, fills the price, warns on over-selling, estimates broker fees and has a sticky Save. Non-stock assets can be added, corrected and voided (`asset.entry`, `asset.void`) and appear in Activity.
- **Import (PDF):** share a PDF to Sipwise or pick one (More > add sheet > Import). The phone extracts the text (pdfbox-android, `importer/PdfText.kt`, layout rebuilt like `lib/pdf-layout.mjs`), then engine `import.parse`/`import.plan` and op `import.apply` read it with the web's parsers (Arif Habib Client Ledger, PSX broker Client Confirmation and Statement of Account, JS Global). Unclear rows ask Import or Skip; things that need web-only help (IPO prices, splits, legacy account assignment) block the import with the reason. Checked against synthetic statements only, never a real broker PDF.
- **Reminders:** SIP day (when the plan's reminder switch is on) and zakat dates become local notifications at 9 am via WorkManager (`reminders/Reminders.kt`, engine `reminders.view`). The notification text holds no amounts. They are rescheduled after every change while the app is unlocked.
- **Shortcuts and links:** long-press shortcuts (Add, Import, SIP, Today) and `https://app.sipwise.trade/company/<SYMBOL>`, `/plan`, `/insights`, `/activity`, `/zakat` App Links (needs `assetlinks.json`, see docs/android-release.md).
- **Widget:** Glance home-screen widget. Default: KSE-100 only. Net worth and SIP status only if More > Home screen widget > Show amounts is on; the text is sealed with the Android Keystore and cleared on sign-out.
- **Insights:** Guided cards on top (SIP habit strip and streak, growth/stability/hedge, concentration, hedge share) from `lib/insights-guided.ts` through `guided.view`.
- **Tablets:** from 600 dp wide the bottom bar becomes a navigation rail and content is centred at 840 dp. No list-detail layout yet.
- **Languages:** `values-ur` is a first-draft Urdu for the everyday screens (missing strings fall back to English; needs review by a native speaker); `locales_config.xml` lists en and ur for the per-app language setting (Android 13+).

Not built from the plan: income forecast, performance engine (TWR, drawdown, risk), What changed rows, bonus-issue detection, Midnight and Paper themes, baseline profile (needs an emulator run), list-detail layouts, a TalkBack and 200% font audit on a device.
