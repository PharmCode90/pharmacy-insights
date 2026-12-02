# PioneerRx saved reports

Put the `.rpx` files here so every pharmacy pulls the exact layouts the app parses.

<!-- REPORTS TABLE: edit names here. docs/build_guide.py reads this table to build the setup PDF.
     Use [CODE] where the store code goes. Status: draft | final -->
Status: final

| Saved report (.rpx) | Email attachment name | Schedule | Arrives | Feeds |
|---|---|---|---|---|
| Rx Analytics.rpx | [CODE] Rx Analytics.xlsx | Daily (incl. Sunday), last 7 days | Evening, after close | Rx transactions, payer tiers, growth, batch planner |
| Retail Analytics.rpx | [CODE] Retail Analytics.xlsx | Daily, Mon-Sat, month to date | Evening, after close | OTC sales, P&L |

## Loading and scheduling in PioneerRx

**1. Import the report designs (once)**
1. **System → Report Design**.
2. Bottom bar → **Import** → `Rx Analytics.rpx` → **Save**.
3. Repeat for `Retail Analytics.rpx` → **Save**.

**2. Rx Analytics — saved search + schedule**
1. **Rx** tab → **Search** (binoculars).
2. Date range **last 7 days** → **Search**.
3. **Save Search**, title **Rx Analytics**.
4. Link the **Rx Analytics** report to run with the search.
5. Add a **scheduled report**: daily, Excel (.xlsx), emailed to your Resend receiving address,
   file name or subject includes your store code (e.g. `DT Rx Analytics`).

**3. Retail Analytics — same steps under the Sales tab**
1. **Sales** tab → **Search** (binoculars).
2. Date range **month to date** → **Save Search**, title **Retail Analytics**.
3. Link the **Retail Analytics** report; schedule daily the same way.

Repeat 2 and 3 for each store with its own store code (`VITE_STORE_CODES`).

**Rename for your store:** the emailed file takes the report/schedule name, and the app identifies the store
from the code in it. Put your store code in front — `DT Rx Analytics`, `DT Retail Analytics`. Keep "Rx" or
"Retail" in the name and don't edit the report's columns. No code → the file is logged as skipped.

**Where to send it:** directly to the Resend receiving address, or to a mailbox (personal or a dedicated
reports address) that auto-forwards to it. Don't use Incoming Documents — the data can't be extracted from there.

**Why these ranges:** Rx re-sends 7 days daily so precheck cost corrections overwrite earlier rows.
Retail must be month to date — the app replaces each store's OTC rows for the month on every send.

## Rx Analytics columns the parser reads (0-based, row 5 onward)
| Col | Field | Col | Field |
|---|---|---|---|
| A (0) | Date filled | O (14) | Drug name |
| B (1) | Rx # | R (17) | NDC |
| D (3) | Compound (Yes/No) | U (20) | Qty |
| E (4) | Internal patient ID *(optional — used only for patient counts)* | V (21) | Days supply |
| F (5) | Generic (Yes/No) | X (23) | Net profit |
| J (9) | Payer name | Z (25) | Acquisition cost |
| K (10) | Payer type | AB (27) | Total paid |
| M (12) | BIN | AC (28) | Prescriber |

Change the layout? Update `C` in `parseRxWorkbook()` (`src/lib/parsers.ts`) and the test in `src/lib/email.test.ts`.

## OTC columns (header names, any order)
Item name · Department · Total Quantity · Total Paid · Total Preferred Cost · (optional) Total Gross Profit.
