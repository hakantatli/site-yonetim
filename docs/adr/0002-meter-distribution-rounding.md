# ADR 0002: Integer Rounding and Common Area Balance in Meter Distribution

- **Date:** 2026-09-14
- **Status:** Accepted

---

## 1. Context

For centrally billed utilities (water, electricity, natural gas), dividing the total bill amount by total consumption often yields a unit price with many decimal places (for example, `9,000 TRY / 3,000 m³ = 3.0000 TRY`, or fractional unit rates).

Multiplying individual apartment submeter consumption by that unit price produces fractional balances such as `147.38 TRY`. Residents tend to round bank transfers, leaving small unpaid remainders like `0.38 TRY` open in the database.

---

## 2. Decision

1. Individual apartment consumption charges are rounded to the nearest whole integer:
   $$\text{Apartment Charge} = \text{round}(\text{Apartment Consumption} \times \text{Unit Price})$$
2. The sum of all apartment charges and the common area cost must match the main utility bill to the exact cent. Therefore, any positive or negative rounding difference is absorbed into the **Common Area Share** paid by building management:
   $$\text{Common Area Amount} = \text{Bill Amount} - \sum \text{Apartment Charges}$$

---

## 3. Consequences

### Advantages
- Residents always receive clean, whole-number charges (for example, `147 TRY`).
- Lingering "partial payment / open debt" remnants caused by rounded bank transfers are eliminated.
- Reconciliation between the main utility bill and total billed amounts remains exact (100% match, zero drift).

### Trade-offs
- The rounding difference (typically a few lira) shifts to the common area bill; because management covers common area expenses from the shared budget, it does not introduce unfairness among individual residents.
