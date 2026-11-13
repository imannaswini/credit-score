# Avenor — Mock Behavior Audit

All behaviors listed below are **simulated** for demonstration purposes. No real external services are called.

## Authentication
- **Login**: Validates against hardcoded `INITIAL_USERS` array in `src/data/mockData.ts`. Accepts the demo passphrase `Passphrase@2026Secure!` for preset accounts. Password validation is client-side only.
- **Session persistence**: Uses `localStorage` (`avenor_user`, `avenor_registrations`, `avenor_stage1_temp`). No server-side sessions.

## Aadhaar e-KYC (Stage 1)
- **OTP generation**: No real SMS is sent. The expected demo OTPs are `123456` and `999888`.
- **Identity verification**: Always succeeds if OTP matches. No real UIDAI API is called.
- **Zero storage**: Aadhaar numbers are held in React component state only. The `aadhaarLast4` field is stored in registration records (in localStorage) for display purposes.

## Bank Employee Verification (Stage 2)
- **Email OTP**: No real email is sent. Same demo OTPs (`123456` / `999888`).
- **Domain matching**: Checks email suffix against `REGISTERED_BANKS[].domain`. No DNS or MX lookup.
- **OCR extraction**: Simulated with a 1-second delay. Always returns a high confidence score. No real OCR engine is used.
- **HRMS record matching**: Always returns "EXACT_MATCH" for valid demo data. No real HRMS system is queried.

## Bank Data
- All bank names in `REGISTERED_BANKS` are **fictional** (Meridian Commercial Bank, Pinnacle National Bank, Horizon Federal Bank, Summit Trust Bank, Crestline Commercial Bank, Vanguard Capital Bank). They do not represent real financial institutions.
- Bank domains, HRMS prefixes, and headquarters are fabricated.

## Registration Records
- `INITIAL_REGISTRATIONS` contains pre-seeded demo applications in various statuses (PENDING, APPROVED, REJECTED, RESUBMISSION_REQUIRED).
- ID card preview URLs use Unsplash placeholder images. No real employee badges are stored.

## Password Reset
- No real email is sent. Uses the same demo OTPs.
- Password is not actually persisted — the "reset" is purely UI feedback.

## Credit Risk Dashboard (Employee Dashboard)
- All assessment data, risk scores, charts, and model metrics are hardcoded mock values.
- No real ML model inference occurs.

