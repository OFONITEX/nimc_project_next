# Supabase Database Schema & Field Gotchas

This document records the exact schema columns in Supabase for the NIMC project. Refer to this before writing any queries or patch operations to prevent PostgREST `PGRST204` schema errors.

---

## 1. `verification_history` Table

| Column Name | Type | Notes |
| :--- | :--- | :--- |
| `id` | UUID | Primary Key (auto-generated) |
| `user_id` | UUID | Foreign key referencing `auth.users.id` / `public.users.id` |
| `user_email` | TEXT | Email of the user who initiated the request |
| `service_type` | TEXT | E.g. `personalization_premium`, `ipe_clearance`, `validation` |
| `query_value` | TEXT | Search key, Tracking ID, or NIN |
| `first_name` | TEXT | Citizen first name |
| `middle_name` | TEXT | Citizen middle name |
| `last_name` | TEXT | Citizen last name / surname |
| `gender` | TEXT | E.g. `Male`, `Female` |
| `date_of_birth` | TEXT | E.g. `DD-MM-YYYY` |
| `amount_charged` | NUMERIC | Fee deducted in NGN |
| `success` | BOOLEAN | `true` if operation was successful |
| `status` | TEXT | E.g. `completed`, `pending`, `processing`, `failed` |
| `reference` | TEXT | Gateway transaction / provider reference ID |
| `reply` | TEXT | **CRITICAL: Stores provider reply text and citizen NIN!** |
| `download_url` | TEXT | Proxied download link (`/api/download-pdf?url=...`) |
| `created_at` | TIMESTAMPTZ | Record creation timestamp |
| `expires_at` | TIMESTAMPTZ | Expiration timestamp (e.g. 24h retention) |
| `refunded` | BOOLEAN | Whether the transaction was refunded |
| `refunded_at` | TIMESTAMPTZ | When refund occurred |
| `refund_reason` | TEXT | Reason for refund |

> [!WARNING]
> **NO `nin` COLUMN EXISTS ON `verification_history`!**
> Attempting to update `extraFields.nin = nin` causes Supabase PostgREST error:
> `PGRST204: Could not find the 'nin' column of 'verification_history' in the schema cache`
> The entire patch fails silently! Always append the citizen's NIN to the `reply` column:
> `reply: "Personalization completed successfully. NIN: " + nin`

---

## 2. `users` Table

| Column Name | Type | Notes |
| :--- | :--- | :--- |
| `id` | UUID | User ID matching `auth.users.id` |
| `email` | TEXT | User email address |
| `full_name` | TEXT | Display name |
| `role` | TEXT | `'admin'`, `'agent'`, `'operator'`, or `'api'` |
| `is_active` | BOOLEAN | Account active status |
| `wallet_balance` | NUMERIC | Real-time prepaid balance in NGN |
| `agent_nin_price` | NUMERIC | Custom pricing override for agents |
| `agent_bvn_price` | NUMERIC | Custom pricing override for agents |
| `created_at` | TIMESTAMPTZ | Account registration date |

---

## 3. RLS (Row-Level Security) Gotchas
* Client-side queries using `SUPABASE_ANON_KEY` can only read/update rows owned by the authenticated `user_id`.
* The admin (`brinoekanem@gmail.com`) can read all rows only when the admin RLS policy is active.
* Cloudflare Worker backend operations should use `SECRET_KEY` (Supabase Service Role Key) to bypass RLS for system updates.

