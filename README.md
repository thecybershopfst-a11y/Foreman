# Foreman

Finance, invoicing, CRM, pipeline, and inventory — in one self-contained HTML file. No backend, no server, no account. Open the file, it runs entirely in your own browser.

Live demo: [foreman-os.ca](https://foreman-os.ca/) · Follow progress: [@foreman-os.ca](https://bsky.app/profile/foreman-os.ca)

## What's in this repo

| File | What it is |
|---|---|
| `index.html` | The public sales page — foreman-os.ca points here |
| `business-os.html` | **The actual product.** This is the file customers receive and open. |
| `foreman-demo.html` | Live, pre-loaded demo of `business-os.html` — no purchase needed, nothing saved |
| `download.html` | The page linked from the delivery email. Fetches `business-os.html` and forces a real file download (a plain link to `business-os.html` doesn't trigger a download in most browsers) |
| `automation-kit/`, `automation-worker/` | Optional, opt-in unattended automation a customer can self-deploy to their own free Cloudflare + GitHub accounts (see `automation-worker/README.md`). Not required for the app to work. |

## How the app works

`business-os.html` saves everything to `localStorage` in the customer's own browser — nothing is sent to any server, because there isn't one. It detects whether it's running as a Claude.ai artifact (which provides a `window.storage` API) or standalone in a regular browser tab, and falls back to `localStorage` automatically in the standalone case.

The Marketing, Documents, and Supervisor features work by generating a ready-to-use prompt inside the app, which the customer copies into their own Claude account to get a draft, then pastes back in. There's no API key baked into the app and no backend call — each customer uses their own Claude account for the AI parts.

## How it's sold

- **Checkout:** a live Stripe Payment Link (not embedded in this repo — see your Stripe dashboard)
- **Price:** $199 CAD for new customers (raised 2026-11-22 from the $99 CAD introductory price, which ran 2026-09-22 to 2026-11-21); anyone who bought at $99 keeps that price permanently
- **Fulfillment is manual:** after a sale comes through on Stripe, send the customer an email with a link to `download.html` — that page pulls the current `business-os.html` and forces a real download
- **Demo:** `foreman-demo.html` is public and needs no purchase — linked from the sales page for anyone to try first

## Updating the product

Since `business-os.html` is the file customers actually download, any change to it goes live for new purchasers the moment you upload the new version — no build step, no redeploy. `download.html` always fetches whatever is currently on `main`, so it never needs to change when the app does.

## Legacy files — removed

`main.py`, `render.yaml`, `requirements.txt`, `scheduled_automations.py`, and the old `.github/workflows/scheduled-automations.yml` were left over from an earlier version of Foreman that ran as a hosted Python backend on Render with a database. That approach was retired in favor of the single-file, no-backend design above, and these were deleted since nothing customer-facing referenced them. `.github/workflows/foreman-automation.yml` is unrelated and current — it's the optional unattended-automation workflow described above, not part of the old backend.
