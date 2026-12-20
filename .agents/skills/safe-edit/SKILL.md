---
name: safe-edit
description: >-
  Use this skill whenever creating, modifying, refactoring, or deploying code in the NIMC project (nimc_project or nimc_project_next).
  Enforces role pricing protection (preserving ₦150 personalization, ₦350 IPE, ₦750 validation for brinoekanem@gmail.com),
  database schema verification (avoiding PGRST204 errors), dual-workspace synchronization (nimc_project_next to nimc_project),
  syntax validation, and safe PDF slip delivery.
---

# NIMC Safe-Edit Skill

This skill enforces safeguards, procedures, and runbooks tailored specifically for the **NIMC Identity Verification Platform** (`myninverify.com`).

---

## 1. Project Architecture Overview

The repository consists of two synchronized directories:

| Directory | Role | Key Files |
| :--- | :--- | :--- |
| `nimc_project_next` | **Active Development Workspace** (Next.js 14 frontend) | `app/`, `components/`, `schemas/`, `redux/` |
| `nimc_project` | **Cloudflare Deployment Root** (Worker & static export) | `src/index.js`, `dist/`, `wrangler.jsonc`, `scripts/sync-dist.js` |

> [!IMPORTANT]
> Cloudflare Worker serves static assets from `nimc_project/dist`. 
> Any edits made to the frontend in `nimc_project_next` **must be synchronized to `nimc_project`** and exported (`next build && node scripts/sync-dist.js`) before running `wrangler deploy`.

---

## 2. Core Safety Guardrails

### Rule 1: Admin & Role Pricing Protection
The system administrator is **`brinoekanem@gmail.com`**. Never degrade or reset the admin's pricing tier.

* **Admin Rates:**
  * **Personalization:** `₦150`
  * **IPE Clearance:** `₦350` (Special IPE: `₦500`)
  * **NIN Validation:** `₦750`
* **Agent Rates:**
  * Personalization: `₦300` | IPE: `₦600` | Validation: `₦1,000`
* **Operator Rates:**
  * Personalization: `₦1,000` | IPE: `₦1,500` | Validation: `₦1,500`

Always normalize emails with `.toLowerCase().trim()` in both frontend and backend:
```typescript
const normalizedEmail = (currentUser?.email || '').toLowerCase().trim();
const isAdmin = normalizedEmail === 'brinoekanem@gmail.com' || currentUser?.role === 'admin';
const isAgent = !isAdmin && currentUser?.role === 'agent';
```
Detailed reference: [Pricing Matrix & Roles](./references/pricing-matrix.md)

---

### Rule 2: Database Schema & Column Verification
Before adding or patching fields in Supabase (`verification_history`, `users`, etc.):
1. Check the existing columns: [Database Schema Guide](./references/database-schema.md).
2. **Never send a `nin` column to `verification_history`**: The table has no `nin` column. PostgREST will fail with `PGRST204` (HTTP 400). Always append citizen NINs to the `reply` column.
3. In `users`, ensure `brinoekanem@gmail.com` has `role = 'admin'`.

---

### Rule 3: Unlockable Portal Guardrails (`guardrails.manifest.json`)
Critical endpoints, PDF/slip renderers, and template assets are protected by **5 independently lockable sections** in `guardrails.manifest.json`:
1. `personalization_slip` — `lib/downloadSlipPdf.ts`, `lib/clientSlipGenerator.ts`, `public/slip/{p111,p2,p3}.png`, caller routing in `PersonalizationPage.tsx`, `PersonalizationSlipCards.tsx`, `LiveStatusReportModal.tsx`, and Worker `text/html; charset=UTF-8` check.
2. `verification_slips_pdf` — `VerifyResultCard.tsx`, `VerifyNinPage.tsx`, `lib/coatOfArmsBase64.ts`, `app/api/download-pdf/route.ts`, `public/slip/p1.png`, `public/img/nigeria_coat_of_arms.png`, `public/nin_template.png`, and Worker blocks `v1_slips_download`, `download_pdf_slip`.
3. `verification_status_api` — `app/api/{verify,verify-nin-signup,personalization-status,bvn-retrieval-status}/route.ts` and Worker blocks `v1_verify`, `v1_personalization_status`, `personalization_status`, `bvn_retrieval_status`, `verify_identity`.
4. `ipe_status_api` — `app/api/{ipe-status,modification-ipe-status}/route.ts`, `lib/ipeReport.ts`, and Worker blocks `v1_ipe_status`, `modification_ipe_status`, `ipe_status_helpers`, `ipe_status`.
5. `validation_status_api` — `app/api/validation-status/route.ts`, `app/api/validation/v2-status/route.ts`, `lib/{validationReport,validationServer}.ts`, `ValidationReportCards.tsx`, and Worker blocks `v1_validation_status`, `v1_validation_v2_status`, `validation_status`, `validation_v2_status`.

* **MANDATORY PRE-EDIT ATTENTION GATE:** Before editing any file, asset, or Worker `@guardrail-start:<id>` block owned by a `LOCKED` section in `guardrails.manifest.json`, **STOP and draw the user's attention** to which section is locked, why it's protected, and ask for confirmation to open it.
* **To inspect / open / re-lock a section:**
  * Check state: `npm run guardrails:status`
  * Open for updates: `npm run guardrails:open -- <section>`
  * Re-seal after verifying: `npm run guardrails:lock -- <section>`
* **HTML Slip Proxy Rule:** Do NOT force `Content-Type: application/pdf` on upstream HTML slip templates (`download_personalization_slip.php`); serve them as `text/html; charset=UTF-8` and keep background images same-origin.
* **Automated build gate:** Both `package.json` `build` scripts and `verify-syntax.js` execute `scripts/verify-guardrails.js`, which hard-fails on any locked section change (while printing a `[GUARDRAIL OPEN]` reminder for intentionally unlocked sections). Unlisted areas (Data Correction, JAMB, Delink, Admin, Monnify) stay open.

---

### Rule 4: No Unwanted Upstream Charges
* **Static Assets:** Background images (`.png`), fonts, and stylesheets are free static assets. They never incur API charges.
* **Billable APIs:** Do not invoke live verification or personalization submission endpoints (`/api/v1/verify.php`, `/api/v1/personalization.php`) during tests. Only check status endpoints or inspect schemas.

---

## 3. Safe Edit & Deployment Workflow

Follow these steps for any change:

### Step 1: Pre-Flight Edit
* Check CRLF / LF line endings when patching files.
* Ensure admin rate checks are strictly preserved.

### Step 2: Syntax & Type Verification
Run the verification helper:
```bash
node .agents/skills/safe-edit/scripts/verify-syntax.js
```
Script reference: [verify-syntax.js](./scripts/verify-syntax.js)
* Checks `src/index.js` with `node -c`.
* Checks TypeScript types in `nimc_project_next` with `tsc --noEmit`.

### Step 3: Synchronize Workspaces
After verifying changes in `nimc_project_next`, synchronize them into `nimc_project`:
```bash
node .agents/skills/safe-edit/scripts/sync-workspaces.js
```
Script reference: [sync-workspaces.js](./scripts/sync-workspaces.js)

### Step 4: Build Static Export & Deploy
In `nimc_project`:
1. Build the production export:
   ```bash
   npm.cmd run build
   ```
   *(Executes `next build && node scripts/sync-dist.js` to populate `./dist`)*
2. Deploy to Cloudflare:
   ```bash
   node --dns-result-order=ipv4first node_modules/wrangler/bin/wrangler.js deploy
   ```
3. Test the live endpoint to confirm changes.

