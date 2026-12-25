# AVENOR — Explainable Credit Risk & Institutional Lending Workspace

AVENOR is a multi-institution credit underwriting, borrower document management, and explainable ML credit assessment platform built with **FastAPI**, **React + TypeScript**, **MongoDB Atlas (with GridFS)**, and **CatBoost / Explainable Boosting Machines (EBM)**.

Every operational workflow enforces strict institutional isolation across the four supported banks so officers can only access borrowers, documents, assessments, and portfolio summaries belonging to their authenticated institution.

---

## Key Capabilities

### 1. Multi-Bank Authentication & Security
* **Four Isolated Institutions:**
  * Meridian Commercial Bank (`meridian` / `MCB`)
  * Pinnacle National Bank (`pinnacle` / `PNB`)
  * Crestline Corporate Bank (`crestline` / `CCB`)
  * Harbor Trust & Credit (`harbor` / `HTC`)
* **Argon2id + JWT Session Management:** Registration (`POST /api/auth/register`), Brevo transactional email OTP verification, login (`POST /api/auth/login`), refresh-token rotation & revocation (`POST /api/auth/refresh`, `POST /api/auth/logout`), and OTP-gated password recovery.
* **Database-Level Tenant Isolation:** Queries and atomic updates are filtered through hardened `bank_id` scoping (`build_bank_scoped_query`) with client-supplied tenant overrides rejected (`extra="forbid"`).

### 2. Customer Management & Bulk Seeding
* **Bank-Scoped Borrower Directory (`avenor_db.customers`):** Paginated search, segment/risk filtering, masked statutory identifiers (`pan_masked`, `account_number_masked`), and employee-registered borrower onboarding (`POST /api/customers`).
* **Synthetic Banking Datasets (`backend/data/seed/customers/`):** Generator outputs `10,000` synthetic Indian customer profiles per bank (`40,000` total) with bulk dry-run and idempotent MongoDB seeding via `backend/scripts/seed_customer_datasets.py`.

### 3. Document Management & Automated OCR
* **MongoDB GridFS Binary Storage (`customer_documents` bucket):** Validates file extensions (`.pdf`, `.png`, `.jpg`, `.jpeg`, `.webp`), MIME types, leading magic bytes, SHA-256 deduplication, and 10 MB size limits (`POST /api/documents/upload`), supporting preview/download (`GET /api/documents/{document_id}/download`) and deletion.
* **Automated OCR & Structured Field Review:** Uses **PyMuPDF** (native digital PDF text + 200 DPI scanned-page rendering) and **RapidOCR ONNX** (`rapidocr-onnxruntime`) to extract structured KYC, income, employment, and bank statement fields (e.g., PAN, masked Aadhaar, PIN code, IFSC, masked account number, gross/net salary, balances) with line-derived confidence indicators.
* **Pre-Verification Officer Review:** Officers can edit extracted field values, mark individual fields as accepted/rejected (`PATCH /api/documents/{document_id}/ocr-review`), re-run OCR (`POST /api/documents/{document_id}/ocr`), and record document verification decisions (`PATCH /api/documents/{document_id}/review`).

### 4. Credit Assessment, Loan Policies & Portfolio Dashboard
* **Dual-Model Scoring & Affordability Checks:** Combines server-side CatBoost and EBM outputs with loan product eligibility rules (CIBIL thresholds, EMI, post-loan FOIR/DTI limits, tenure, and amount bounds) and What-If loan term/income adjustments.
* **Portfolio Summary (`GET /api/dashboard/summary`):** Computes bank-scoped customer totals, application counts, weekly/monthly trends, risk distribution, and recent assessments.

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 19, TypeScript 5.7, Vite 6, Tailwind CSS v4, React Router 7, Recharts, Lucide Icons |
| **Backend API** | Python 3.12, FastAPI, Pydantic v2, Uvicorn, PyMongo (`AsyncMongoClient` + `AsyncGridFSBucket`) |
| **Auth & Email** | `argon2-cffi`, `PyJWT`, `httpx`, Brevo Transactional Email API |
| **Document OCR** | `pymupdf`, `rapidocr-onnxruntime`, `onnxruntime`, Pillow, OpenCV |
| **ML & Explainability** | `catboost`, `interpret-core` (EBM), `scikit-learn`, `shap`, `pandas`, `numpy` |

---

## Repository Structure

```text
credit-score/
├── backend/
│   ├── app/
│   │   ├── api/            # FastAPI routers (auth, customers, documents, assessments, dashboard, ml_*)
│   │   ├── core/           # Settings (.env), MongoDB DatabaseManager, Argon2/JWT/bank security, logging
│   │   ├── models/         # MongoDB document schemas & compound index definitions
│   │   ├── repositories/   # Bank-isolated PyMongo async repositories
│   │   ├── schemas/        # Strict Pydantic request/response contracts
│   │   └── services/       # Business logic, GridFS storage, Automated OCR, Brevo OTP, ML inference
│   ├── data/seed/customers/# Synthetic 4-bank CSV seed datasets & bank policies
│   ├── scripts/            # Database seeding & Atlas integration verification utilities
│   ├── tests/              # Pytest API, security, storage, OCR, and ML integration suites
│   ├── requirements.txt    # Pinned backend & ML runtime dependencies
│   ├── .env.example
│   └── start.py            # Windows helper launcher for backend .venv
├── frontend/
│   ├── src/
│   │   ├── api/            # Typed fetch client, token refresh, and domain API services
│   │   ├── components/     # Auth, customer, document OCR review, assessment, and UI primitives
│   │   ├── context/        # AuthContext & WorkspaceContext (bank-scoped reactive state)
│   │   ├── data/           # Bank identity registry & loan product policy rules
│   │   ├── pages/          # Landing, Auth, Overview, Customers, Documents, Loan Products, Assessment
│   │   └── types/          # Domain TypeScript interfaces
│   ├── .env.example
│   └── package.json
├── ml/
│   ├── datasets/           # Raw & processed datasets (large Home Credit files gitignored)
│   ├── models/             # Saved CatBoost (.cbm), EBM (.pkl), and preprocessing artifacts
│   ├── notebooks/          # Exploratory, training, explainability, and fairness notebooks (01–11)
│   ├── reports/            # Validation audits, diagnostics, SHAP/EBM, and fairness reports
│   └── src/home_credit/    # Modular Home Credit feature pipeline, Core V1, and Phase 5.3 modules
├── start-backend.ps1       # PowerShell launcher for FastAPI (:8000)
├── start-avenor.ps1        # PowerShell full-stack launcher (FastAPI :8000 + Vite :3000)
└── .gitignore              # Unified root ignore rules for frontend, backend, and ML artifacts
```

---

## Local Setup & Running

### Prerequisites
* **Python 3.12**
* **Node.js 18+** and `npm`
* **MongoDB Atlas** cluster (or compatible MongoDB URI)
* **Brevo API key** & verified sender (required for live email OTP delivery)

### 1. Backend Setup (`backend/`)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Copy `backend/.env.example` to `backend/.env` and configure the required runtime variables (never commit `.env`):

```env
AVENOR_ENV=development
HOST=127.0.0.1
PORT=8000
CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000

MONGODB_URI=<your-mongodb-connection-string>
MONGODB_DB_NAME=avenor_db

JWT_SECRET_KEY=<your-strong-random-jwt-secret>

BREVO_API_KEY=<your-brevo-api-key>
BREVO_SENDER_EMAIL=<verified-sender-email>
BREVO_SENDER_NAME=AVENOR Security
```

Start the FastAPI server (`http://127.0.0.1:8000`, Swagger docs at `/docs`):

```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

*(Alternatively, run `.\start-backend.ps1` from the repository root or `python backend\start.py`.)*

### 2. Frontend Setup (`frontend/`)

```powershell
cd frontend
npm install
```

Optionally copy `frontend/.env.example` to `frontend/.env` (`VITE_API_BASE_URL=http://127.0.0.1:8000` — or leave unset in Vite dev to use the `/api` dev proxy).

Start the Vite dev server (`http://localhost:3000`):

```powershell
npm run dev -- --port 3000
```

Or launch both backend and frontend together from the repository root:

```powershell
.\start-avenor.ps1
```

---

## API Endpoint Overview

| Domain | Endpoints |
|---|---|
| **Health** | `GET /`, `GET /api/health`, `GET /api/ml/default/health`, `GET /api/loan-approval/health` |
| **Auth & OTP** | `POST /api/auth/register`, `POST /api/auth/otp/send`, `POST /api/auth/otp/verify`, `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `GET /api/auth/me`, `POST /api/auth/forgot-password`, `POST /api/auth/forgot-password/verify-otp`, `POST /api/auth/reset-password` |
| **Dashboard** | `GET /api/dashboard/summary` |
| **Customers** | `GET /api/customers`, `POST /api/customers`, `GET /api/customers/{customer_id}` |
| **Documents & OCR** | `POST /api/documents/upload`, `GET /api/documents`, `GET /api/documents/customer/{customer_id}`, `GET /api/documents/{document_id}`, `GET /api/documents/{document_id}/download`, `POST /api/documents/{document_id}/ocr`, `PATCH /api/documents/{document_id}/ocr-review`, `PATCH /api/documents/{document_id}/review`, `DELETE /api/documents/{document_id}` |
| **Assessments & ML** | `POST /api/assessments`, `GET /api/assessments`, `GET /api/assessments/{case_id}`, `PATCH /api/assessments/{case_id}/decision`, `POST /api/loan-approval/predict`, `POST /api/ml/default/predict` |

---

## ML Pipelines & Important Modeling Disclaimers

1. **Experimental Indian Loan-Approval Benchmark (`/api/loan-approval/predict` — currently wired to Credit Assessment):**
   * Trained on `ml/datasets/raw/archit_loan.csv` (11 features, CatBoost + EBM).
   * Marked `production_ready=False` because independent validation (`ml/reports/loan_approval/INDEPENDENT_VALIDATION_AUDIT.md`) confirmed the dataset encodes a near-deterministic `cibil_score >= 550` rule rather than post-disbursement repayment/NPA risk. Bank policy affordability rules (EMI, FOIR/DTI, minimum bureau score) must always be evaluated alongside it.
2. **Legacy US Mortgage Default Benchmark (`/api/ml/default/predict`):**
   * Trained on `Loan_Default.csv` (28 retained features, CatBoost + EBM) for US mortgage benchmarking; not calibrated for Indian retail/MSME lending.
3. **Home Credit Default Risk Research Pipeline (`ml/src/home_credit/`):**
   * Leak-checked 81-feature (`Core V1`) and 140-feature (`Extended V2`) feature engineering and validation pipeline (`ml/models/home_credit/core_v1/`, `ml/reports/home_credit/`), kept isolated from production APIs while Phase 5.3 Extended V2 benchmarking and threshold calibration are finalized.

---

## Testing & Verification

### Backend Tests
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest tests\test_customers.py tests\test_document_ocr.py tests\test_document_storage.py tests\test_documents_api.py tests\test_assessments_api.py -v
```

### Home Credit ML Unit Tests
```powershell
python -m pytest ml\src\home_credit\tests -v
```

### Frontend Production Build
```powershell
cd frontend
npm run build
```

---

## Security & Git Hygiene
* Root `.gitignore` excludes all `.env` / credential files, `node_modules/`, `frontend/dist/`, `.venv/`, `__pycache__/`, `catboost_info/`, `tools/`, and oversized Kaggle Home Credit datasets (`>100 MB`).
* Customer PAN and bank account numbers are masked before storage/API serialization (`pan_masked`, `account_number_masked`), and password/OTP secrets are hashed with Argon2id.
