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

### Rule 3: PDF Slip Download vs. HTML Template Proxy
Upstream slip downloads (`download_personalization_slip.php`) are **interactive HTML documents** containing client-side `html2pdf.js`:
* **Do NOT force binary PDF headers**: Serving `Content-Type: application/pdf` with `Content-Disposition: attachment` on an HTML page causes corrupted, unopenable PDF files.
* **Serve as `text/html; charset=UTF-8`**: Let the browser open the page in a new tab (`target="_blank"`), where `html2pdf.js` compiles the authentic vector PDF into the user's Downloads folder.
* **Keep background assets same-origin**: Slip background images like `/slip/p111.png` must be accessible on `https://myninverify.com/slip/p111.png` with `Access-Control-Allow-Origin: *` to prevent `html2canvas` tainting.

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

