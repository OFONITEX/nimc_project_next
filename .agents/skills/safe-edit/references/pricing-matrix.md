# NIMC Project Pricing Matrix & Role Rules

This reference documents the exact pricing tiers and role rules across the platform. Never alter or degrade these rates without explicit user instructions.

---

## 1. Role-Based Service Rates (NGN)

| Service | Admin (`brinoekanem@gmail.com`) | Agent (`role: 'agent'`) | Operator (`role: 'operator'`) | API User |
| :--- | :--- | :--- | :--- | :--- |
| **Personalization (Premium)** | **₦150** | **₦300** | **₦1,000** | ₦130 |
| **Personalization (Regular)** | **₦150** | **₦300** | **₦1,000** | ₦130 |
| **NIN Validation** | **₦750** | **₦1,000** | **₦1,500** | ₦850 |
| **IPE Clearance (Standard / HIT)** | **₦350** | **₦600** | **₦1,500** | ₦500 |
| **IPE Clearance (Special / ABIS / Block)** | **₦500** | **₦1,000** | **₦1,500** | ₦1,000 |
| **NIN Standard Verification** | ₦100 | ₦130 | ₦150 | ₦130 |
| **NIN & Phone Full Data** | ₦150 | ₦200 | ₦300 | ₦180 |

---

## 2. Admin Identification Rules

The system administrator is `brinoekanem@gmail.com`.

### Frontend Guard (`.tsx` files):
Always normalize email with `.toLowerCase().trim()` before checking:
```typescript
const normalizedEmail = (currentUser?.email || '').toLowerCase().trim();
const isAdmin = normalizedEmail === 'brinoekanem@gmail.com' || currentUser?.role === 'admin';
const isAgent = !isAdmin && currentUser?.role === 'agent';
const isOperator = !isAdmin && !isAgent;
```

### Backend Guard (`src/index.js` Cloudflare Worker):
```javascript
const normalizedEmail = String(userEmail || "").toLowerCase().trim();
const isAdmin = (userRec.role === 'admin') || (normalizedEmail === 'brinoekanem@gmail.com');
const isAgent = (userRec.role === 'agent');
const isOperator = (userRec.role === 'operator');
```

---

## 3. Strict Prohibitions
1. **Never reset `brinoekanem@gmail.com` to agent or operator rates.**
2. **Never hardcode raw API tokens or balance amounts.**
3. **Never deduct wallet balance for failed lookups or validation errors.**

