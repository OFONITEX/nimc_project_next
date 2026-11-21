---
name: admin-portal
description: Operations, deployment, administration, and troubleshooting runbook for the NIMC Identity Verification Admin Portal (admin.myninverify.com). Enforces admin privileges for brinoekanem@gmail.com, role-based tiered pricing, agent onboarding, wallet funding/auditing, log inspection, and Cloudflare Worker routing.
---

# NIMC Admin Portal Operations & Governance Skill (`admin.myninverify.com`)

This skill provides comprehensive operational guidelines, architecture references, security policies, and incident-response runbooks for operating the **NIMC Identity Management Admin Portal** (`admin.myninverify.com`).

---

## 1. System Overview & Portal Architecture

The platform operates under a dual-domain topology hosted on Cloudflare's Global Edge Network, backed by Next.js 14 Static Export and Supabase PostgreSQL.

```
                             Internet Traffic
                                    │
               ┌────────────────────┴────────────────────┐
               ▼                                         ▼
   https://myninverify.com                   https://admin.myninverify.com
   (Public Citizen & Agent Portal)           (Dedicated Admin Management)
               │                                         │
               └────────────────────┬────────────────────┘
                                    ▼
                      Cloudflare Worker (src/index.js)
                 • Host header routing & subdomain rewrite
                 • Strict Admin IP rate limiting & security
                 • Static assets delivered via Cloudflare KV/Assets
                                    │
                    ┌───────────────┴───────────────┐
                    ▼                               ▼
       Next.js 14 Single-Page App          Supabase Backend / Edge API
       • /admin route tree                 • auth.users (Admin Tokens)
       • AdminDashboardPage.tsx            • public.users (Roles & Balance)
       • UsersTable.tsx                    • public.verification_history
       • AddAgentForm.tsx                  • public.deposits & rpc/credit_wallet
```

### Key Domain Endpoints

| FQDN / Path | Purpose | Access Level |
| :--- | :--- | :--- |
| `https://admin.myninverify.com` | Dedicated administration subdomain | Super Admin Only |
| `https://myninverify.com/admin` | Alternate admin route on root domain | Super Admin Only |
| `https://myninverify.com/api/*` | Edge API for authentication, billing & lookups | Authenticated / Token |
| `https://admin.myninverify.com/api/*` | Admin-facing proxy to Edge API endpoints | Super Admin Bearer |

---

## 2. Super Administrator Governance & Security

### 2.1 The Protected Super Administrator Identity

The authoritative platform administrator is strictly defined as:
* **Email:** `brinoekanem@gmail.com`
* **Role:** `admin`
* **Authority:** Full read/write access to user roles, wallet adjustments, raw verification history, pricing overrides, and refund approvals.

### 2.2 Normalization and Authorization Rule

All administrative checks in both frontend and backend must strictly enforce case-insensitive trimmed email validation alongside role validation:

```typescript
// Standard Admin Identification Pattern
const normalizedEmail = (currentUser?.email || '').toLowerCase().trim();
const isAdmin = normalizedEmail === 'brinoekanem@gmail.com' || currentUser?.role === 'admin';

if (!isAdmin) {
  // Reject access immediately with HTTP 403 or UI Access Restricted banner
  throw new Error('Access Restricted: Administrator privileges required.');
}
```

> [!CAUTION]
> **Never modify or downgrade the role or pricing tier of `brinoekanem@gmail.com`.** 
> Automated scripts or migration tools must always check for this email and skip any reset actions.

---

## 3. Tiered Role & Pricing Matrix

The platform enforces three discrete user tiers. All calculations must adhere to the table below:

| Operation / Service | Super Admin (`brinoekanem@gmail.com`) | Registered Agent (`agent`) | Standard Operator (`operator`) |
| :--- | :---: | :---: | :---: |
| **NIN Verification** | **₦100** | ₦150 | ₦200 |
| **Personalization (Slip)** | **₦150** | ₦300 | ₦1,000 |
| **IPE Clearance** | **₦350** | ₦600 | ₦1,500 |
| **Special / Mod IPE** | **₦500** | ₦1,500 | ₦2,000 |
| **NIN Validation** | **₦750** | ₦1,000 | ₦1,500 |
| **BVN Retrieval** | **₦200** | ₦250 | ₦300 |

### Dynamic Agent Custom Overrides

In `public.users`, individual agents can receive custom rates via:
* `agent_nin_price`: Overrides default NIN verification fee for that user.
* `agent_bvn_price`: Overrides default BVN retrieval fee for that user.

---

## 4. Cloudflare Worker Subdomain Routing (`admin.myninverify.com`)

To bind and route `admin.myninverify.com` to the administration interface inside Cloudflare Workers:

### 4.1 Wrangler Route Configuration (`wrangler.jsonc`)

Ensure `admin.myninverify.com/*` is registered in `wrangler.jsonc`:

```jsonc
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "nimc",
  "main": "src/index.js",
  "compatibility_date": "2026-07-07",
  "routes": [
    {
      "pattern": "myninverify.com/*",
      "zone_name": "myninverify.com"
    },
    {
      "pattern": "www.myninverify.com/*",
      "zone_name": "myninverify.com"
    },
    {
      "pattern": "admin.myninverify.com/*",
      "zone_name": "myninverify.com"
    }
  ]
}
```

### 4.2 Subdomain Host Routing in Worker (`src/index.js`)

In `nimc_project/src/index.js`, handle incoming requests for `admin.myninverify.com`:

```javascript
// Detect subdomain request
const host = (request.headers.get("host") || "").toLowerCase();
const isAdminSubdomain = host.startsWith("admin.");

if (isAdminSubdomain) {
  // If requesting root path of admin subdomain, serve the admin page
  if (url.pathname === "/" || url.pathname === "") {
    url.pathname = "/admin";
    return env.ASSETS.fetch(new Request(url.toString(), request));
  }
}
```

---

## 5. Admin Portal Operational Capabilities

### 5.1 Agent Management & Onboarding

Located in `components/modules/admin/AddAgentForm.tsx`:
1. **Search & Select User:** Enters user email to locate existing registration in `public.users`.
2. **Assign Role:** Promotes to `agent` or demotes to `operator`.
3. **Set Custom Rates:** Optionally configures `agent_nin_price` and `agent_bvn_price`.
4. **Instant Sync:** Emits invalidation tag `AdminUsers` to immediately update all tables.

### 5.2 Financial Auditing & Manual Wallet Adjustments

1. **Credit Wallet via Stored Procedure:**
   ```sql
   SELECT credit_wallet(
     p_user_id := '<TARGET_USER_UUID>',
     p_amount := 5000.00,
     p_payment_ref := 'ADMIN_CREDIT_MANUAL_<TIMESTAMP>',
     p_user_email := 'agent@example.com'
   );
   ```
2. **Audit Deposits Table:**
   Always inspect `public.deposits` for `payment_channel`, `payment_reference`, `amount`, and `status`.

### 5.3 24-Hour and Historical Verification Inspection

Located in `components/modules/admin/AdminHistoryTable.tsx`:
* **Real-time lookup feed:** Inspects citizen lookups, timestamps, fees charged, and status.
* **Reprint Slips:** Super admin can re-trigger slip compilation or inspect `reply` payloads.
* **Free 24h Re-download Enforcement:** Guarantees users are not double-debited for re-downloading within 24 hours.

---

## 6. Compliance & Data Protection (NDPA 2023)

1. **Non-Retention of Raw NINs:**
   * Never create a standalone `nin` column on `verification_history`.
   * Raw 11-digit NINs must never be logged in plain text in server logs.
   * Citizen NIN numbers are embedded only in encrypted payloads or transaction `reply` columns.
2. **PII Masking:**
   * In non-admin UI views, middle 4 digits of NIN are masked (`1234****901`).
   * Phone numbers are masked (`080****5678`).

---

## 7. Dual-Workspace Synchronization Runbook

All changes developed in `nimc_project_next` must be synchronized to `nimc_project` prior to deployment:

```bash
# 1. Verify syntax and TypeScript types
node .agents/skills/safe-edit/scripts/verify-syntax.js

# 2. Synchronize frontend assets to deployment root
node .agents/skills/safe-edit/scripts/sync-workspaces.js

# 3. Test locally
npm.cmd run dev

# 4. Compile production export and deploy to Cloudflare
cd ../nimc_project
npm.cmd run build
node --dns-result-order=ipv4first node_modules/wrangler/bin/wrangler.js deploy
```

---

## 8. Incident Response & Troubleshooting Runbook

### Issue A: "Unauthorized access. Valid user login token is required." (HTTP 401)
* **Symptom:** Admin actions or verification attempts return 401.
* **Root Cause:** Expired Supabase session token or browser opened in incognito/logged out state.
* **Remedy:**
  1. Verify active session with `supabase.auth.getSession()`.
  2. For automated backend routes, verify `getDevAdminToken()` generates a valid magiclink OTP session token for `brinoekanem@gmail.com`.
  3. Ensure `Authorization: Bearer <TOKEN>` header is attached in RTK Query `baseApi.ts`.

### Issue B: "Cannot find module './9276.js'" (HTTP 500)
* **Symptom:** Next.js throws chunk resolution error during development.
* **Root Cause:** `npm run build` was run while `npm run dev` was running, or `.next` cache corrupted.
* **Remedy:**
  ```powershell
  # Stop running node processes
  taskkill /F /IM node.exe
  # Wipe stale build caches
  Remove-Item -Recurse -Force .next, out
  # Restart dev server cleanly
  npm run dev
  ```

### Issue C: PostgREST PGRST204 Column Error
* **Symptom:** PostgREST reports `Could not find the 'xyz' column of 'users' in the schema cache`.
* **Root Cause:** Querying columns that only exist in `auth.users.user_metadata` or missing migrations.
* **Remedy:**
  Store virtual account and metadata inside Supabase Auth `user_metadata` via `supabase.auth.admin.updateUserById(userId, { user_metadata: { ... } })`, which never fails schema validation.

---

## 9. Quick Admin CLI Utilities

```powershell
# Check current role and wallet of Super Admin
node -e "
const { createClient } = require('@supabase/supabase-js');
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
sb.from('users').select('id, email, role, wallet_balance').eq('email', 'brinoekanem@gmail.com').then(r => console.log(r.data));
"

# Manually verify Cloudflare Worker route resolution
curl -I -H "Host: admin.myninverify.com" https://myninverify.com/
```

