# Anonymous Letter Download & Export Tracking Dashboard

* **Author:** Nuvuss
* **Date:** 2026-12-04

## Overview

Add anonymous usage tracking and a public `/dashboard` page to the RevoU letter generator (`Automation Surat`). Whenever a user completes a `.DOCX` download (`Unduh .DOCX`) or a Google Docs export (`Buka Google Docs`), the app records the selected letter category (`penawaran` or `loc`), the specific template/program ID, the company/institution name, and the timestamp to Supabase—without collecting user identities or tracking the export method. The public `/dashboard` page displays traffic trends (`Daily`, `Weekly`, `Monthly`, `All`), feature usage (`Surat LoC` vs. `Surat Penawaran`), top downloaded letter types, and a recent download history table with an interactive `Closed Won` bookmark checklist.

## Analysis

### Core Architectural Tensions & Resolutions
1. **Public Writes vs. Spam & Quota Exhaustion:**
   Because there is no user login, allowing the browser to `INSERT` directly into Supabase exposes the database to automated spam and inflated counts.
   * **Resolution:** Route writes through a Next.js Route Handler (`POST /api/track`) using `SUPABASE_SERVICE_ROLE_KEY` on the server. Validate `(letter_category, letter_type)` strictly against the known lists in `src/config/templates.js`, enforce same-origin checks and a lightweight per-IP rate limit in memory (without storing IP addresses in Supabase), and always generate `created_at` on the database server.
   * **Non-Blocking Fire-and-Forget:** In `src/app/page.js`, call `POST /api/track` only after `result?.ok` (`handleDownloadDocx`) or `exported?.ok` (`handleOpenGoogleDocs`) succeeds. A Supabase or network failure must never block downloads or show error toasts to the user.

2. **Template ID Collisions Across Categories:**
   `OFFERING_PROGRAMS` and `LOC_PROGRAMS` in `src/config/templates.js` share identical IDs (such as `fsdm`, `fsda`, `fsse`, `hr`, `ui_fin`, `itb_ds`).
   * **Resolution:** Every database index, aggregation query, chart grouping, and display-name lookup must use the composite key `(letter_category, letter_type)`, never `letter_type` alone.

3. **Scaling "All-Time" Trends & History Without Slow Queries:**
   Fetching all raw rows to the browser will degrade performance as usage grows.
   * **Resolution:** Compute chart series and rankings in Postgres using SQL aggregation (`date_trunc` in `Asia/Jakarta` / UTC+7 so midnight exports land on the correct Indonesian calendar day) and paginate the Download History panel at 10 rows per page. Even at hundreds of thousands of rows, the dashboard payload stays small.

4. **Next.js 16 `cacheComponents: true` Behavior:**
   `next.config.mjs` enables `cacheComponents: true`. The `/dashboard` page and analytics endpoint must explicitly opt into dynamic rendering or short-TTL revalidation so Next.js does not serve stale counts or fail build-time prerendering when Supabase environment variables are absent.

## Goals vs. Non-Goals

* **In-Scope Goals:**
  * Track successful completions of `Unduh .DOCX` and `Buka Google Docs` for both `Surat Penawaran` and `Surat LoC`.
  * Store `(id, letter_category, letter_type, company_name, is_closed_won, closed_won_at, created_at)` in a Supabase `download_events` table with RLS enabled (no user identity and no `export_method`).
  * Provide a public `/dashboard` route linked from `AppHeader.js`, matching the existing light/dark theme in `src/app/globals.css`, deployed on Vercel with Next.js Route Handlers.
  * Display `Daily`, `Weekly`, `Monthly`, and `All` traffic views (aligned to `Asia/Jakarta` timezone) using a 3-series Line/Area Chart (`Penawaran`, `LoC`, and `Closed Won` grouped by `created_at`) with a program dropdown filter and series slide-tab presets, plus a 4-card KPI strip (including average, peak, and `Closed Won` conversion rate).
  * Display `Most Used Features` (`Surat LoC` vs. `Surat Penawaran` via 100% Stacked Bar), `Top Jenis Surat` (Horizontal Bar ranking keyed on `(letter_category, letter_type)` mapped to human-readable names), and a Download History table showing 10 recent entries per page with company name, interactive `Closed Won` bookmark checklist toggle, filter (category, status, period), and search (company name or letter type).
* **Out-of-Scope Non-Goals:**
  * User authentication, login, or tracking who generated/downloaded a letter.
  * Recording export method (`DOCX` vs. `Google Docs`), letter numbers, or IP/device metadata.
  * Real-time WebSocket live streaming (manual refresh or standard page load fetch is sufficient).
  * Exporting analytics to CSV/Excel.
  * Additional Activity Heatmap panel (deferred to keep the 4-panel layout concise).

## Alternatives Weighed

* **Direct Client-Side Supabase `INSERT` (Anon Key + RLS):** Rejected as primary approach because anyone can inspect the public anon key and spam `INSERT` requests directly against Supabase REST endpoints without server-side rate limiting or origin checks. (Only viable if hosting were static-only with no Next.js server.)
* **Client-Side `localStorage` Tracking:** Rejected by author/architecture because it only tracks a single browser and cannot provide a shared dashboard across all users.
* **Fetching All Rows to Browser JS for Aggregation:** Rejected because payload size and client CPU cost grow linearly with total downloads; Postgres aggregation keeps responses constant-size.

## Key Decisions & Staging for Next Steps

* **Deployment & Server Layer:** Hosted on Vercel, enabling Next.js Route Handlers (`POST /api/track`, `PATCH /api/track/[id]`, and `GET /api/analytics`) to keep `SUPABASE_SERVICE_ROLE_KEY` off the client. Note that Vercel serverless memory is per-instance, so in-memory IP rate limiting acts as lightweight friction rather than a global distributed quota.
* **Database:** Single Supabase table `download_events` (`id`, `letter_category`, `letter_type`, `company_name`, `is_closed_won`, `closed_won_at`, `created_at`) with RLS enabled and no public write policy. `export_method` is intentionally excluded.
* **Write Path:** Client-side fire-and-forget `fetch('/api/track', { method: 'POST', keepalive: true })` with a short client-side debounce to prevent accidental double-taps, plus `PATCH /api/track/[id]` for toggling `is_closed_won`.
* **History Table:** Displays 10 rows per query/page, replacing the redundant `Tercatat` status column with the interactive `Closed Won` bookmark toggle, and adding status filtering (`Semua Status` / `Closed Won` / `Belum Won`) alongside category, period, and search (company name + program name).
