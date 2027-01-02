# PosYard — Building Materials Yard POS

Modern Point of Sale (POS) application built for building material yards handling wholesale vendor purchases, retail sales, vehicle dispatch, credit tracking, GST billing, PDF invoices, and daily cash accounting.

## Tech Stack

- **Frontend (`client/`)**: React 18, Vite, Material UI (MUI v6), React Router, Axios
- **Backend (`server/`)**: Node.js, Express, JavaScript, MySQL (`mysql2`), JWT (HTTP-only cookies), `bcryptjs`, PDFKit
- **Database Migrations**: Liquibase-formatted SQL files (`server/src/db/migrations/*.sql`) with automatic startup patching (`databasechangelog`, `databasechangeloglock`, MD5 checksums)

## Folder Structure

```text
posyard/
├── client/                 # React + Vite + MUI frontend
│   └── src/
│       ├── api/            # Axios client (withCredentials for HTTP-only JWT cookie)
│       ├── components/     # Layout, sidebar, dialogs, headers, status chips
│       ├── context/        # AuthContext (incl. Super Admin tenant switcher), ToastContext
│       └── pages/          # Login, Dashboard, Sales, Products, Purchases, Vendors, Customers, Accounting
└── server/                 # Express + MySQL backend
    └── src/
        ├── config/         # Environment & MySQL pool
        ├── db/             # Liquibase-style auto-migrator & SQL migrations
        ├── middleware/     # JWT cookie auth & error handling
        ├── routes/         # REST API modules
        └── utils/          # Tenant scoping, validators, PDF invoice generator
```

## Quick Start

### 1. Install Dependencies

```bash
npm run install:all
```

### 2. Configure Backend Environment

Copy `server/.env.example` to `server/.env` and update your MySQL credentials and JWT secret:

```bash
cp server/.env.example server/.env
```

Key variables:
- `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` (defaults to `posyard`)
- `JWT_SECRET` (use a strong random secret in production)
- `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD` (default: `admin@posyard.local` / `Admin@123`)

### 3. Start Backend (Auto-creates DB & runs SQL migrations)

```bash
npm run dev:server
```

On startup the server automatically:
1. Creates the `posyard` MySQL database if it doesn't exist.
2. Runs pending Liquibase-formatted changesets from `server/src/db/migrations/*.sql` and records them in `databasechangelog` with MD5 checksums.
3. Seeds the default Super Admin account if it doesn't already exist.

You can also run migrations manually anytime:

```bash
npm run migrate
```

### 4. Start Frontend

In a second terminal:

```bash
npm run dev:client
```

Open **http://localhost:5173**. The Vite dev server proxies `/api` requests to `http://localhost:5001`.

## Multi-Tenant Account Model

- **Normal User Accounts**: Every user account acts as its own isolated tenant (`tenant_id = user.id`). Users have full access to all 6 POS modules without role-based button restrictions, and can only see/manage their own yard's data.
- **Super Admin Account**: Can view combined data across all tenants or filter/switch to any specific yard from the top-bar dropdown. Can also create new tenant user accounts via **Manage Tenants** in the sidebar.
- **Auth Security**: JWT is stored strictly in an HTTP-only cookie (`posyard_token`) and verified on every protected API route.

## Included Modules

1. **Dashboard**: Today's sales, customer credit due, vendor payable, daybook balance, low-stock alerts, recent sales & POs.
2. **Vendors**: Supplier list, supplied materials, PO total vs paid vs balance due, manual payout entry popup, and full payout/PO history ledger.
3. **Products & Stock**: Stock quantity tracking, purchase price, margin %, selling price with bi-directional auto-calculation, quick Margin update popup, and manual stock adjustment popup.
4. **Customers**: Walk-in, Registered company, and Vehicle driver types; single-time manual settlement popup; credit purchase & payment history ledger.
5. **Purchase Orders**: Multi-line wholesale purchases from vendors with transport vehicle number, driver details, transporter name, comments, and automatic atomic stock addition (plus optional cost/selling price refresh). Vendor payment is tracked separately in Vendors.
6. **Sales & Billing**: Retail billing popup with saved or walk-in customer, product picker with live stock check, flat/percent discount, GST toggle & rate (CGST/SGST split), paid vs credit auto-calculation, atomic stock deduction, and one-click printable **PDF Invoice**.
7. **Accounting / Daybook**: Day-to-day debit/credit transactions (Food & Tea, Donation, Fuel, Wages, Electricity, Rent, etc.) with date & type filters and live totals.

## Adding New Database Migrations

To evolve the schema later, create a new SQL file in `server/src/db/migrations/` (e.g. `002_add_gatepass.sql`) starting with:

```sql
-- liquibase formatted sql

-- changeset posyard:010-add-gatepass-table
-- comment: Add gatepass table linked to sales
CREATE TABLE IF NOT EXISTS gatepasses (
  ...
);
```

Never edit already-executed changesets; the migrator verifies MD5 checksums on startup.

---

## End-User Quick Manual (English & മലയാളം)

> Inside the app, click **`Help`** in the top bar anytime for the full searchable, interactive manual in **English**, **മലയാളം**, or **Both**.

### Daily Yard Workflow (English)
1. **Morning**: Open **Cash Drawer** in the top bar and confirm your opening cash in hand (pre-filled from yesterday's closing cash).
2. **Stock In (Purchase Orders)**: Record incoming supplier loads with vehicle/driver info — yard stock increases automatically.
3. **Billing (Sales)**: Select Yard (for Head Office), Customer, Products (live yard stock shown), optional Transport Vehicle & Cost, Discount, info-only GST bill flag, and **Paid Now / Partial / Full Credit**. Print the PDF invoice in one click.
4. **Payments & Settlements**:
   - **Vendors**: Click **Pay** (supports **Write-off / Discount**).
   - **Customers**: Click **Settle** for credit collections.
   - **Transport Vehicles**: Click **Pay** for full or partial vehicle charges.
5. **Accounting & Expenses**: Track Food, Diesel, Wages, Donations, `Other` custom expenses, Cash ↔ Bank transfers, Cash Drawer log, and full double-entry **Audit Journal (Dr / Cr)**. *(Credit sales are Revenue + Customer Dues, NOT a loss!)*
6. **Reports**: Use the **Reports** menu to generate printable PDFs with date ranges, yard scope, and related entity filters.
7. **Evening**: Open **Cash Drawer → Close Day**, review today's totals, count your physical cash, save, and optionally **Print Cash PDF**.
8. **Tip**: Tables default to **Today** — click **`All`** beside the date filters anytime to view lifetime records and balances.

### ദൈനംദിന യാർഡ് പ്രവർത്തനങ്ങൾ (മലയാളം)
1. **രാവിലെ**: മുകളിലെ ബാറിലെ **`Cash Drawer`** തുറന്ന് പെട്ടിയിലുള്ള പ്രാരംഭ ക്യാഷ് സ്ഥിരീകരിക്കുക (ഇന്നലത്തെ ക്ലോസിംഗ് ക്യാഷ് ഓട്ടോമാറ്റിക്കായി കാണിക്കും).
2. **ലോഡ് വരുമ്പോൾ (Purchase Orders)**: സപ്ലയർ, വണ്ടി നമ്പർ, ഡ്രൈവർ വിവരങ്ങൾ എന്നിവ ചേർത്ത് PO സേവ് ചെയ്യുക — യാർഡിലെ സ്റ്റോക്ക് തനിയെ കൂടും.
3. **ബില്ലിംഗ് (Sales)**: Yard (Head Office ആണെങ്കിൽ), Customer, ഉൽപ്പന്നങ്ങൾ (ബാക്കി സ്റ്റോക്ക് താഴെ കാണാം), ആവശ്യമെങ്കിൽ Transport Vehicle & Cost, ഡിസ്കൗണ്ട്, GST bill വിവര സ്വിച്ച്, **Paid Now / Partial / Full Credit** എന്നിവ തിരഞ്ഞെടുത്ത് സേവ് ചെയ്യുക. ഉടൻ PDF പ്രിന്റ് എടുക്കാം.
4. **പേയ്‌മെന്റുകൾ**:
   - **Vendors**: **`Pay`** അമർത്തി സപ്ലയർ പേയ്‌മെന്റും ഇളവുകളും (**Write-off / Discount**) ചേർക്കുക.
   - **Customers**: കടം തിരിച്ചുകിട്ടുമ്പോൾ **`Settle`** ഉപയോഗിക്കുക.
   - **Transport Vehicles**: വണ്ടി കൂലി കൊടുക്കാൻ **`Pay`** ഉപയോഗിക്കുക.
5. **ചെലവുകളും അക്കൗണ്ടിംഗും (Accounting)**: ഭക്ഷണം, ഡീസൽ, കൂലി, സംഭാവന, `Other` ചെലവുകൾ, Cash ↔ Bank മാറ്റങ്ങൾ, ക്യാഷ് ഡ്രോയർ ലോഗ്, കൂടാതെ ഓഡിറ്റിനുള്ള **Audit Journal (Dr / Cr)** എന്നിവയെല്ലാം ഇവിടെ ലഭ്യമാണ്. *(ക്രെഡിറ്റ് സെയിൽ ഒരു നഷ്ടമല്ല — അത് വരുമാനവും Customer Dues-ഉം ആണ്!)*
6. **റിപ്പോർട്ടുകൾ (Reports)**: തീയതി, യാർഡ്, Vendor/Customer/Product/Vehicle ഫിൽട്ടറുകൾ നൽകി എല്ലാം PDF ആയി പ്രിന്റ് എടുക്കാം.
7. **വൈകുന്നേരം**: **`Cash Drawer → Close Day`** തുറന്ന് അന്നത്തെ സംഗ്രഹം നോക്കി, എണ്ണിയ യഥാർത്ഥ ക്യാഷ് നൽകി സേവ് ചെയ്യുക. വേണമെങ്കിൽ **Print Cash PDF** എടുക്കാം.
8. **സൂചന**: ടേബിളുകൾ തുടക്കത്തിൽ **Today** വിവരങ്ങളാണ് കാണിക്കുന്നത് — പഴയ എല്ലാ ബില്ലുകളും ബാക്കിയും കാണാൻ തീയതിക്ക് അടുത്തുള്ള **`All`** ബട്ടൺ അമർത്തുക.
