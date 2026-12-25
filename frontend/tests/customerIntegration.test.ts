import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  buildCustomerCreatePayload,
  createCustomerListCoordinator,
  fetchBankCustomers,
  mapApiCustomerToRecord,
  validateCustomerRegistrationForm,
  type ApiCustomerPublic,
} from '../src/api/customerService';
import { ApiClientError, isRequestAbortedError } from '../src/api/errors';
import type { CustomerListResult, NewCustomerFormValues } from '../src/types/customer';

function makeValidForm(overrides: Partial<NewCustomerFormValues> = {}): NewCustomerFormValues {
  return {
    fullName: 'Priya Venkatesh',
    segment: 'Retail Salaried',
    age: '33',
    panNumber: 'DMKPV4829N',
    aadhaarLast4: '8820',
    accountNumber: '00291040008142',
    city: 'Bengaluru',
    phone: '+91 98450 22319',
    email: 'priya.venkatesh@example.in',
    employerOrEntity: 'Infosys Finacle Systems',
    employmentYears: '6.5',
    relationshipYears: '4',
    monthlyIncomeInr: '175000',
    existingMonthlyDebtInr: '24000',
    declaredAssetsInr: '5800000',
    liquidSavingsInr: '940000',
    bureauScore: '768',
    ...overrides,
  };
}

test('mapApiCustomerToRecord preserves all 20 synthetic_profile fields and null optional values', () => {
  const apiDoc: ApiCustomerPublic = {
    customer_id: 'HTC-CUST-00001',
    bank_id: 'harbor',
    full_name: 'Kritika Sen',
    segment: 'Retail Salaried',
    source_type: 'dataset_demo',
    source_dataset: 'harbor_customers.csv',
    source_record_id: 'HTC-CUST-00001',
    account_number_masked: null,
    pan_masked: null,
    aadhaar_last4: null,
    age: 43,
    city: 'Chennai',
    phone: '+91-9000300001',
    email: 'kritika.sen.htc00001@demo-avenor.example',
    employer_or_entity: 'Satpura Energy & Power Ltd',
    employment_years: 2.1,
    relationship_years: null,
    kyc_status: 'Pending Update',
    registered_by_employee_id: 'SYSTEM_SYNTHETIC_SEED',
    registered_at: 'Synthetic Demo',
    financials: {
      annual_income_inr: 820800,
      monthly_income_inr: 68400,
      existing_monthly_debt_inr: 0,
      declared_assets_inr: null,
      liquid_savings_inr: null,
      bank_avg_balance_inr: null,
    },
    dataset_attributes: null,
    synthetic_profile: {
      date_of_birth: '1983-05-27',
      gender: 'Female',
      state: 'Tamil Nadu',
      pincode: '600068',
      employment_type: 'salaried',
      occupation: 'Supply Chain Lead',
      additional_income_inr: 0,
      outstanding_debt_inr: 0,
      repayment_history: 'Good (Minor 1-15 DPD)',
      monthly_expenses_inr: 18100,
      total_liabilities_inr: 41300,
      loan_type: 'MSME Term Loan',
      requested_loan_amount_inr: 709500,
      loan_tenure_months: 84,
      loan_purpose: 'Manufacturing Capacity Expansion',
      foir: 0.1803,
      debt_to_income_ratio: 0.0,
      internal_risk_segment: 'Moderate Risk',
      is_demo: true,
      data_source: 'synthetic_demo',
    },
    credit_history: {
      bureau_provider: 'TransUnion CIBIL',
      bureau_score: 749,
      score_band: 'Good (700-749)',
      active_accounts: 0,
      closed_accounts: null,
      credit_utilization_percent: 40.03,
      recent_inquiries_6m: null,
      delinquencies_24m: null,
      facilities: [],
    },
    assessment_history: [],
    created_at: '2026-12-14T00:00:00Z',
    updated_at: '2026-12-14T00:00:00Z',
  };

  const mapped = mapApiCustomerToRecord(apiDoc);
  assert.equal(mapped.id, 'HTC-CUST-00001');
  assert.equal(mapped.bankId, 'harbor');
  assert.equal(mapped.financials.declaredAssetsInr, null);
  assert.equal(mapped.financials.liquidSavingsInr, null);
  assert.equal(mapped.financials.bankAvgBalanceInr, null);
  assert.ok(mapped.syntheticProfile);
  assert.equal(mapped.syntheticProfile.dateOfBirth, '1983-05-27');
  assert.equal(mapped.syntheticProfile.gender, 'Female');
  assert.equal(mapped.syntheticProfile.state, 'Tamil Nadu');
  assert.equal(mapped.syntheticProfile.pincode, '600068');
  assert.equal(mapped.syntheticProfile.employmentType, 'salaried');
  assert.equal(mapped.syntheticProfile.occupation, 'Supply Chain Lead');
  assert.equal(mapped.syntheticProfile.additionalIncomeInr, 0);
  assert.equal(mapped.syntheticProfile.outstandingDebtInr, 0);
  assert.equal(mapped.syntheticProfile.repaymentHistory, 'Good (Minor 1-15 DPD)');
  assert.equal(mapped.syntheticProfile.monthlyExpensesInr, 18100);
  assert.equal(mapped.syntheticProfile.totalLiabilitiesInr, 41300);
  assert.equal(mapped.syntheticProfile.loanType, 'MSME Term Loan');
  assert.equal(mapped.syntheticProfile.requestedLoanAmountInr, 709500);
  assert.equal(mapped.syntheticProfile.loanTenureMonths, 84);
  assert.equal(mapped.syntheticProfile.loanPurpose, 'Manufacturing Capacity Expansion');
  assert.equal(mapped.syntheticProfile.foir, 0.1803);
  assert.equal(mapped.syntheticProfile.debtToIncomeRatio, 0.0);
  assert.equal(mapped.syntheticProfile.internalRiskSegment, 'Moderate Risk');
  assert.equal(mapped.syntheticProfile.isDemo, true);
  assert.equal(mapped.syntheticProfile.dataSource, 'synthetic_demo');
});

test('registration validation enforces phone, tenure, and optional asset constraints and preserves nulls', () => {
  assert.deepEqual(validateCustomerRegistrationForm(makeValidForm()), {});

  const nullOptPayload = buildCustomerCreatePayload(
    makeValidForm({ phone: '   ', declaredAssetsInr: '', liquidSavingsInr: '' })
  );
  assert.equal(nullOptPayload.phone, null);
  assert.equal(nullOptPayload.declared_assets_inr, null);
  assert.equal(nullOptPayload.liquid_savings_inr, null);
  assert.equal(nullOptPayload.relationship_years, 4);

  assert.deepEqual(
    validateCustomerRegistrationForm(
      makeValidForm({ phone: '', declaredAssetsInr: '', liquidSavingsInr: '' })
    ),
    {}
  );

  const badErrors = validateCustomerRegistrationForm(
    makeValidForm({
      phone: '12345',
      employmentYears: '-1',
      relationshipYears: '',
      declaredAssetsInr: '-500',
      liquidSavingsInr: 'abc',
      bureauScore: '745.5',
    })
  );
  assert.ok(badErrors.phone);
  assert.ok(badErrors.employmentYears);
  assert.ok(badErrors.relationshipYears);
  assert.ok(badErrors.declaredAssetsInr);
  assert.ok(badErrors.liquidSavingsInr);
  assert.ok(badErrors.bureauScore);
});

test('fetchBankCustomers sends server pagination and filter query parameters', async () => {
  const capturedUrls: string[] = [];
  const originalFetch = globalThis.fetch;
  const originalWindow = (globalThis as Record<string, unknown>).window;
  (globalThis as Record<string, unknown>).window = globalThis;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    capturedUrls.push(String(input));
    return new Response(
      JSON.stringify({
        bank_id: 'harbor',
        total: 10000,
        page: 2,
        page_size: 50,
        total_pages: 200,
        demo_records_imported: 0,
        customers: [],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  try {
    const result = await fetchBankCustomers({
      page: 2,
      pageSize: 50,
      search: 'Chennai',
      riskSegment: 'Elevated Risk',
      segment: 'MSME / Corporate',
      sourceType: 'dataset_demo',
    });

    assert.equal(result.bankId, 'harbor');
    assert.equal(result.total, 10000);
    assert.equal(result.page, 2);
    assert.equal(result.pageSize, 50);
    assert.equal(result.totalPages, 200);
    assert.equal(capturedUrls.length, 1);

    const parsed = new URL(capturedUrls[0], 'http://localhost');
    assert.equal(parsed.pathname, '/api/customers');
    assert.equal(parsed.searchParams.get('page'), '2');
    assert.equal(parsed.searchParams.get('page_size'), '50');
    assert.equal(parsed.searchParams.get('search'), 'Chennai');
    assert.equal(parsed.searchParams.get('risk_segment'), 'Elevated Risk');
    assert.equal(parsed.searchParams.get('segment'), 'MSME / Corporate');
    assert.equal(parsed.searchParams.get('source_type'), 'dataset_demo');
  } finally {
    globalThis.fetch = originalFetch;
    if (originalWindow === undefined) {
      delete (globalThis as Record<string, unknown>).window;
    } else {
      (globalThis as Record<string, unknown>).window = originalWindow;
    }
  }
});

function makeEmptyListResult(page: number, marker: string): CustomerListResult {
  return {
    bankId: 'harbor',
    total: 1,
    page,
    pageSize: 50,
    totalPages: 1,
    demoRecordsImported: 0,
    customers: [
      {
        id: marker,
        bankId: 'harbor',
        fullName: marker,
        segment: 'Retail Salaried',
        accountNumberMasked: null,
        panMasked: null,
        aadhaarLast4: null,
        age: 30,
        city: 'Chennai',
        phone: null,
        email: null,
        employerOrEntity: null,
        employmentYears: null,
        relationshipYears: null,
        kycStatus: 'Pending Update',
        registeredByEmployeeId: 'HTC-2134',
        registeredAt: 'Today',
        financials: {
          monthlyIncomeInr: 50000,
          existingMonthlyDebtInr: 0,
          declaredAssetsInr: null,
          liquidSavingsInr: null,
          bankAvgBalanceInr: null,
        },
        creditHistory: {
          bureauProvider: 'TransUnion CIBIL',
          bureauScore: 740,
          scoreBand: 'Good (700-749)',
          activeAccounts: null,
          closedAccounts: null,
          creditUtilizationPercent: null,
          recentInquiries6m: null,
          delinquencies24m: null,
          facilities: [],
        },
        assessmentHistory: [],
      },
    ],
  };
}

test('coordinator aborts superseded rapid search requests and ignores out-of-order stale responses', async () => {
  const abortedQueries: string[] = [];
  let resolveFirst!: (val: CustomerListResult) => void;
  let resolveSecond!: (val: CustomerListResult) => void;

  const coordinator = createCustomerListCoordinator((query, signal) => {
    signal?.addEventListener('abort', () => {
      abortedQueries.push(query.search ?? '');
    });
    return new Promise<CustomerListResult>((resolve) => {
      if (query.search === 'slow_old') {
        resolveFirst = resolve;
      } else {
        resolveSecond = resolve;
      }
    });
  });

  const p1 = coordinator.fetchLatest({ page: 1, search: 'slow_old' });
  const p2 = coordinator.fetchLatest({ page: 1, search: 'fast_new' });

  // First request must have been aborted when second started
  assert.deepEqual(abortedQueries, ['slow_old']);

  // Second resolves first, first resolves later (out of order)
  resolveSecond(makeEmptyListResult(1, 'NEW_RESULT'));
  resolveFirst(makeEmptyListResult(1, 'OLD_RESULT'));

  const [out1, out2] = await Promise.all([p1, p2]);
  assert.equal(out1.status, 'stale');
  assert.equal(out2.status, 'ok');
  assert.equal(out2.result.customers[0].id, 'NEW_RESULT');
});

test('coordinator drops out-of-order rapid page changes so older page cannot overwrite newer page', async () => {
  const resolvers = new Map<number, (val: CustomerListResult) => void>();

  const coordinator = createCustomerListCoordinator((query) => {
    return new Promise<CustomerListResult>((resolve) => {
      resolvers.set(query.page ?? 1, resolve);
    });
  });

  const p1 = coordinator.fetchLatest({ page: 1, pageSize: 50 });
  const p2 = coordinator.fetchLatest({ page: 2, pageSize: 50 });
  const p3 = coordinator.fetchLatest({ page: 3, pageSize: 50 });

  // Resolve in reverse order: page 3 first, then 2, then 1
  resolvers.get(3)!(makeEmptyListResult(3, 'PAGE_3'));
  resolvers.get(2)!(makeEmptyListResult(2, 'PAGE_2'));
  resolvers.get(1)!(makeEmptyListResult(1, 'PAGE_1'));

  const [o1, o2, o3] = await Promise.all([p1, p2, p3]);
  assert.equal(o1.status, 'stale');
  assert.equal(o2.status, 'stale');
  assert.equal(o3.status, 'ok');
  assert.equal(o3.result.page, 3);
  assert.equal(o3.result.customers[0].id, 'PAGE_3');
});

test('cancelled and aborted requests return stale without surfacing errors, while real errors surface', async () => {
  assert.equal(
    isRequestAbortedError(
      new ApiClientError({ kind: 'aborted', endpoint: '/api/customers', message: 'cancelled' })
    ),
    true
  );

  let rejectOld!: (err: unknown) => void;
  const coordinator = createCustomerListCoordinator((query, signal) => {
    return new Promise<CustomerListResult>((resolve, reject) => {
      if (query.search === 'cancelled') {
        rejectOld = reject;
        signal?.addEventListener('abort', () => {
          reject(new ApiClientError({ kind: 'aborted', endpoint: '/api/customers', message: 'aborted' }));
        });
      } else if (query.search === 'server_fail') {
        reject(new ApiClientError({ kind: 'http', status: 500, endpoint: '/api/customers', message: 'DB failure' }));
      } else {
        resolve(makeEmptyListResult(1, 'OK'));
      }
    });
  });

  const pCancelled = coordinator.fetchLatest({ page: 1, search: 'cancelled' });
  coordinator.cancelPending();
  rejectOld(new DOMException('Aborted', 'AbortError'));
  const outCancelled = await pCancelled;
  assert.equal(outCancelled.status, 'stale');
  assert.equal(coordinator.hasInFlightRequest(), false);

  const outError = await coordinator.fetchLatest({ page: 1, search: 'server_fail' });
  assert.equal(outError.status, 'error');
});

test('ui keeps search mounted during loading, isolates debounce from parent renders, resets filters after add, and drops legacy banner', () => {
  const root = process.cwd();
  const pageSrc = fs.readFileSync(
    path.join(root, 'src', 'pages', 'dashboard', 'CustomerManagementPage.tsx'),
    'utf8'
  );
  const tableSrc = fs.readFileSync(
    path.join(root, 'src', 'components', 'customers', 'CustomerDirectoryTable.tsx'),
    'utf8'
  );
  const ctxSrc = fs.readFileSync(
    path.join(root, 'src', 'context', 'WorkspaceContext.tsx'),
    'utf8'
  );
  const clientSrc = fs.readFileSync(
    path.join(root, 'src', 'api', 'client.ts'),
    'utf8'
  );

  // Focus preserved: table no longer conditionally unmounted when customersLoading && customers.length === 0
  assert.equal(pageSrc.includes('customersLoading && customers.length === 0'), false);
  // Obsolete archit_loan.csv banner removed
  assert.equal(pageSrc.includes('archit_loan.csv'), false);
  assert.equal(pageSrc.includes('demoRecordsImported'), false);
  // Stabilized callbacks on CustomerManagementPage
  assert.equal(pageSrc.includes('useCallback('), true);

  // Debounce effect depends only on [searchInput, search], using onSearchChangeRef
  assert.equal(tableSrc.includes('onSearchChangeRef'), true);
  assert.equal(tableSrc.includes('[searchInput, search]'), true);
  assert.equal(tableSrc.includes('Updating...'), true);

  // Post-registration resets query to default (page 1, empty search/filters) & refreshes from API
  assert.equal(ctxSrc.includes('createCustomerListCoordinator'), true);
  assert.equal(ctxSrc.includes('cancelPending()'), true);
  assert.equal(ctxSrc.includes('const resetQuery: Required<CustomerListQuery>'), true);
  assert.equal(ctxSrc.includes('await reloadCustomers(resetQuery)'), true);

  // client.ts maps caller signal cancellations to kind: 'aborted'
  assert.equal(clientSrc.includes("kind: 'aborted'"), true);
});
