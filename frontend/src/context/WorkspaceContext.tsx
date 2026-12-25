import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { BANK_DASHBOARD_DATA } from '../data/dashboardMockData';
import {
  BankDashboardDataset,
  DashboardNotification,
  LoanApplicationStatus,
} from '../types/dashboard';
import {
  CustomerListQuery,
  CustomerRecord,
  NewCustomerFormValues,
} from '../types/customer';
import {
  CustomerDocumentRecord,
  DocumentCategory,
  DocumentVerificationStatus,
  OcrFieldReviewAction,
} from '../types/document';
import {
  StoredAssessmentCase,
} from '../types/assessment';
import { useAuth } from './AuthContext';
import {
  AuthoritativeBankIdentity,
  buildAuthenticatedEmployeeProfile,
  CanonicalBankId,
  resolveAuthoritativeBankIdentity,
} from '../data/bankIdentity';
import {
  createAndPersistAssessment,
  createBankCustomer,
  createCustomerListCoordinator,
  type ApiAssessmentPublic,
  type CustomerListCoordinator,
  type LoanApprovalMlInputs,
  deleteCustomerDocument as apiDeleteCustomerDocument,
  fetchBankAssessments,
  fetchBankCustomers,
  fetchCustomerDocuments,
  formatAssessmentApiError,
  formatCustomerApiError,
  formatDocumentApiError,
  isRequestAbortedError,
  reviewCustomerDocument as apiReviewCustomerDocument,
  reviewDocumentOcrFields as apiReviewDocumentOcrFields,
  runDocumentOcr as apiRunDocumentOcr,
  updateAssessmentDecision,
  fetchDashboardSummary,
  type ApiDashboardSummary,
  uploadCustomerDocumentFile,
} from '../api';

export type BankIdentityStatus =
  | 'initializing'
  | 'unauthenticated'
  | 'invalid_bank'
  | 'resolved';

interface WorkspaceContextValue {
  bankId: CanonicalBankId | '';
  bankIdentity: AuthoritativeBankIdentity | null;
  bankIdentityStatus: BankIdentityStatus;
  bankIdentityError: string | null;
  dataset: BankDashboardDataset | null;
  notifications: DashboardNotification[];
  markAllNotificationsRead: () => void;
  dashboardLoading: boolean;
  dashboardError: string | null;
  reloadDashboard: () => Promise<void>;
  customers: CustomerRecord[];
  customersTotal: number;
  customersPage: number;
  customersPageSize: number;
  customersTotalPages: number;
  customerQuery: Required<CustomerListQuery>;
  setCustomerQuery: React.Dispatch<React.SetStateAction<Required<CustomerListQuery>>>;
  updateCustomerFilters: (
    patch: Partial<Omit<Required<CustomerListQuery>, 'page'>> & { page?: number }
  ) => void;
  customersLoading: boolean;
  customersError: string | null;
  demoRecordsImported: number;
  reloadCustomers: () => Promise<void>;
  addCustomer: (values: NewCustomerFormValues) => Promise<CustomerRecord>;
  documents: CustomerDocumentRecord[];
  documentsLoading: boolean;
  documentsError: string | null;
  loadCustomerDocuments: (customerId: string) => Promise<void>;
  uploadCustomerDocument: (params: {
    customerId: string;
    category: DocumentCategory;
    documentName: string;
    file: File;
  }) => Promise<CustomerDocumentRecord>;
  updateDocumentStatus: (
    docId: string,
    status: DocumentVerificationStatus,
    reviewRemarks?: string
  ) => Promise<CustomerDocumentRecord>;
  runDocumentOcr: (docId: string) => Promise<CustomerDocumentRecord>;
  saveDocumentOcrReview: (
    docId: string,
    fields: Array<{
      fieldKey: string;
      editedValue?: string | null;
      reviewAction: OcrFieldReviewAction;
    }>
  ) => Promise<CustomerDocumentRecord>;
  deleteDocument: (docId: string) => Promise<void>;
  assessments: StoredAssessmentCase[];
  assessmentsLoading: boolean;
  assessmentsError: string | null;
  reloadAssessments: (customerId?: string) => Promise<void>;
  saveAssessmentCase: (params: {
    customerId: string;
    productId: string;
    productName: string;
    requestedAmountInr: number;
    requestedTenureMonths: number;
    mlInputs: LoanApprovalMlInputs;
    policyOverallStatus?: string;
    policyProjectedFoirPercent?: number;
    policyEstimatedEmiInr?: number;
    decisionRemarks?: string;
  }) => Promise<StoredAssessmentCase>;
  submitFinalDecision: (params: {
    caseId: string;
    decisionStatus: LoanApplicationStatus;
    remarks: string;
  }) => Promise<StoredAssessmentCase>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | undefined>(undefined);

function mapApiAssessmentToStoredCase(apiItem: ApiAssessmentPublic): StoredAssessmentCase {
  return {
    caseId: apiItem.case_id,
    customerId: apiItem.customer_id,
    customerName: apiItem.customer_name,
    bankId: apiItem.bank_id,
    productId: apiItem.product_id,
    productName: apiItem.product_name,
    requestedAmountInr: apiItem.requested_amount_inr,
    requestedTenureMonths: apiItem.requested_tenure_months,
    pipeline: apiItem.pipeline,
    isDefaultPrediction: apiItem.is_default_prediction,
    productionReady: apiItem.production_ready,
    mlInputs: apiItem.ml_inputs,
    catboostApprovalProbability: apiItem.catboost_approval_probability,
    catboostPredictedStatus: apiItem.catboost_predicted_status,
    ebmApprovalProbability: apiItem.ebm_approval_probability,
    ebmPredictedStatus: apiItem.ebm_predicted_status,
    residentialAssetsClipped: apiItem.residential_assets_clipped,
    experimentalNotice: apiItem.experimental_notice,
    policyOverallStatus: apiItem.policy_overall_status,
    policyProjectedFoirPercent: apiItem.policy_projected_foir_percent,
    policyEstimatedEmiInr: apiItem.policy_estimated_emi_inr,
    assessedByEmployeeId: apiItem.assessed_by_employee_id,
    assessedByName: apiItem.assessed_by_name,
    decisionStatus: apiItem.decision_status,
    decisionRemarks: apiItem.decision_remarks,
    decidedByEmployeeId: apiItem.decided_by_employee_id,
    decidedAt: apiItem.decided_at,
    createdAt: apiItem.created_at,
    updatedAt: apiItem.updated_at,
  };
}

const DEFAULT_CUSTOMER_QUERY: Required<CustomerListQuery> = {
  page: 1,
  pageSize: 50,
  search: '',
  riskSegment: '',
  segment: '',
  sourceType: '',
};

export const WorkspaceProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const {
    employee: authEmployee,
    isAuthenticated,
    isActiveEmployee,
    isInitializing,
  } = useAuth();

  const [readByBank, setReadByBank] = useState<Record<string, boolean>>({});
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [customersTotal, setCustomersTotal] = useState<number>(0);
  const [customersPage, setCustomersPage] = useState<number>(1);
  const [customersPageSize, setCustomersPageSize] = useState<number>(50);
  const [customersTotalPages, setCustomersTotalPages] = useState<number>(0);
  const [customerQuery, setCustomerQuery] = useState<Required<CustomerListQuery>>(
    DEFAULT_CUSTOMER_QUERY
  );
  const [customersLoading, setCustomersLoading] = useState<boolean>(false);
  const [customersError, setCustomersError] = useState<string | null>(null);
  const [demoRecordsImported, setDemoRecordsImported] = useState<number>(0);

  const customerCoordinatorRef = useRef<CustomerListCoordinator | null>(null);
  if (!customerCoordinatorRef.current) {
    customerCoordinatorRef.current = createCustomerListCoordinator(fetchBankCustomers);
  }
  const skipNextQueryEffectRef = useRef<boolean>(false);

  const [documents, setDocuments] = useState<CustomerDocumentRecord[]>([]);
  const [documentsLoading, setDocumentsLoading] = useState(false);
  const [documentsError, setDocumentsError] = useState<string | null>(null);
  const documentAbortRef = useRef<AbortController | null>(null);
  const documentReqSeqRef = useRef(0);
  const [assessments, setAssessments] = useState<StoredAssessmentCase[]>([]);
  const [assessmentsLoading, setAssessmentsLoading] = useState(false);
  const [assessmentsError, setAssessmentsError] = useState<string | null>(null);
  const assessmentAbortRef = useRef<AbortController | null>(null);
  const [dashboardSummary, setDashboardSummary] = useState<ApiDashboardSummary | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState<string | null>(null);

  // Authoritative bank identity is derived solely from the authenticated employee profile.
  const bankResolution = useMemo(
    () => resolveAuthoritativeBankIdentity(authEmployee),
    [authEmployee]
  );

  const bankIdentityStatus: BankIdentityStatus = isInitializing
    ? 'initializing'
    : bankResolution.status;

  const bankIdentity: AuthoritativeBankIdentity | null =
    bankResolution.status === 'resolved' ? bankResolution.identity : null;

  const bankId: CanonicalBankId | '' = bankIdentity?.bankId ?? '';

  const bankIdentityError: string | null =
    bankResolution.status === 'invalid_bank'
      ? bankResolution.errorMessage
      : !isInitializing && !isAuthenticated
      ? 'Authenticated bank session is unavailable. Please sign in again.'
      : null;

  const reloadDashboard = useCallback(async () => {
    if (!isAuthenticated || !isActiveEmployee || !bankId) {
      setDashboardSummary(null);
      setDashboardLoading(false);
      return;
    }
    setDashboardLoading(true);
    setDashboardError(null);
    try {
      setDashboardSummary(await fetchDashboardSummary());
    } catch (error) {
      setDashboardError(error instanceof Error ? error.message : 'Unable to load dashboard data.');
    } finally {
      setDashboardLoading(false);
    }
  }, [isAuthenticated, isActiveEmployee, bankId]);

  // Abort any in-flight customer list or document request when WorkspaceProvider unmounts.
  useEffect(() => {
    return () => {
      customerCoordinatorRef.current?.cancelPending();
      documentAbortRef.current?.abort();
      assessmentAbortRef.current?.abort();
    };
  }, []);

  // Reset bank-scoped transient state whenever the authenticated employee or bank changes.
  useEffect(() => {
    customerCoordinatorRef.current?.cancelPending();
    documentAbortRef.current?.abort();
    assessmentAbortRef.current?.abort();
    documentReqSeqRef.current += 1;
    skipNextQueryEffectRef.current = false;
    setCustomers([]);
    setCustomersTotal(0);
    setCustomersPage(1);
    setCustomersTotalPages(0);
    setCustomerQuery(DEFAULT_CUSTOMER_QUERY);
    setCustomersLoading(false);
    setCustomersError(null);
    setDemoRecordsImported(0);
    setDocuments([]);
    setDocumentsLoading(false);
    setDocumentsError(null);
    setAssessments([]);
    setAssessmentsLoading(false);
    setAssessmentsError(null);
    setDashboardSummary(null);
    setDashboardError(null);
    setReadByBank({});
  }, [authEmployee?.bank_id, authEmployee?.employee_id]);

  const updateCustomerFilters = useCallback(
    (patch: Partial<Omit<Required<CustomerListQuery>, 'page'>> & { page?: number }) => {
      setCustomerQuery((prev) => ({
        ...prev,
        ...patch,
        page: patch.page ?? 1,
      }));
    },
    []
  );

  const reloadCustomers = useCallback(
    async (overrideQuery?: Required<CustomerListQuery>) => {
      const coordinator = customerCoordinatorRef.current;
      if (!isAuthenticated || !isActiveEmployee || !bankId || !coordinator) {
        coordinator?.cancelPending();
        setCustomers([]);
        setCustomersTotal(0);
        setCustomersPage(1);
        setCustomersTotalPages(0);
        setCustomersLoading(false);
        setCustomersError(null);
        setDemoRecordsImported(0);
        return;
      }

      const targetQuery = overrideQuery ?? customerQuery;
      setCustomersLoading(true);
      setCustomersError(null);
      const outcome = await coordinator.fetchLatest(targetQuery);
      if (outcome.status === 'stale') {
        return;
      }
      if (outcome.status === 'ok') {
        setCustomers(outcome.result.customers);
        setCustomersTotal(outcome.result.total);
        setCustomersPage(outcome.result.page);
        setCustomersPageSize(outcome.result.pageSize);
        setCustomersTotalPages(outcome.result.totalPages);
        setDemoRecordsImported(outcome.result.demoRecordsImported);
      } else {
        setCustomersError(formatCustomerApiError(outcome.error));
      }
      setCustomersLoading(false);
    },
    [isAuthenticated, isActiveEmployee, bankId, customerQuery]
  );

  useEffect(() => {
    if (skipNextQueryEffectRef.current) {
      skipNextQueryEffectRef.current = false;
      return;
    }
    void reloadCustomers();
  }, [reloadCustomers]);

  const dataset = useMemo<BankDashboardDataset | null>(() => {
    if (!authEmployee || bankResolution.status !== 'resolved') {
      return null;
    }
    const identity = bankResolution.identity;
    const baseDataset = BANK_DASHBOARD_DATA[identity.bankId];
    const employeeProfile = buildAuthenticatedEmployeeProfile(authEmployee, identity);
    return {
      ...(baseDataset ?? {}),
      bankId: identity.bankId,
      bankName: identity.bankName,
      shortCode: identity.shortCode,
      accentLabel: identity.accentLabel,
      employee: employeeProfile,
      ...(dashboardSummary ? {
        kpis: [
          { id: 'applications', label: 'Applications', value: String(dashboardSummary.total_applications), delta: '', deltaTone: 'neutral', sublabel: 'Persisted applications', icon: 'assessments' },
          { id: 'approved', label: 'Approved', value: String(dashboardSummary.approved), delta: '', deltaTone: 'success', sublabel: 'Final decisions', icon: 'approval' },
          { id: 'pending', label: 'Pending Review', value: String(dashboardSummary.pending), delta: '', deltaTone: 'warning', sublabel: 'Awaiting officer decision', icon: 'risk' },
          { id: 'customers', label: 'Customers', value: String(dashboardSummary.total_customers), delta: '', deltaTone: 'forest', sublabel: 'Persisted customers', icon: 'docs' },
        ],
        weeklyStats: dashboardSummary.weekly_trend,
        monthlyStats: dashboardSummary.monthly_trend,
        riskDistribution: dashboardSummary.risk_distribution.map((item) => ({ ...item, color: ({ 'Low Risk': '#3B7A57', 'Moderate Risk': '#8A9B54', 'Elevated Risk': '#C58A38', 'High Risk': '#B34B43' } as Record<string, string>)[item.tier] })),
        recentLoans: dashboardSummary.recent_assessments.map((item) => ({
          caseId: item.case_id,
          customerId: item.customer_id,
          customerName: item.customer_name,
          loanProduct: item.product_name,
          requestedAmountInr: item.requested_amount_inr,
          predictedPdPercent: item.predicted_pd_percent,
          riskTier: item.risk_tier,
          policyEligible: item.policy_eligible ?? false,
          status: item.decision_status,
          updatedAt: item.updated_at,
        })),
      } : {
        kpis: [], weeklyStats: [], monthlyStats: [], riskDistribution: [], recentLoans: [], notifications: [],
      }),
    };
  }, [authEmployee, bankResolution, dashboardSummary]);

  useEffect(() => { void reloadDashboard(); }, [reloadDashboard]);

  const notifications = useMemo(
    () =>
      (dataset?.notifications ?? []).map((n) => ({
        ...n,
        unread: bankId && readByBank[bankId] ? false : n.unread,
      })),
    [dataset?.notifications, readByBank, bankId]
  );

  const markAllNotificationsRead = () => {
    if (!bankId) return;
    setReadByBank((prev) => ({ ...prev, [bankId]: true }));
  };

  const bankDocuments = useMemo(
    () => (bankId ? documents.filter((d) => d.bankId === bankId) : []),
    [documents, bankId]
  );

  const bankAssessments = useMemo(
    () => (bankId ? assessments.filter((a) => a.bankId === bankId) : []),
    [assessments, bankId]
  );

  const reloadAssessments = useCallback(
    async (customerId?: string) => {
      assessmentAbortRef.current?.abort();
      if (!isAuthenticated || !isActiveEmployee || !bankId) {
        setAssessments([]);
        setAssessmentsLoading(false);
        setAssessmentsError(null);
        return;
      }

      const controller = new AbortController();
      assessmentAbortRef.current = controller;
      setAssessmentsLoading(true);
      setAssessmentsError(null);

      try {
        const res = await fetchBankAssessments({
          customerId,
          page: 1,
          pageSize: 100,
          signal: controller.signal,
        });
        setAssessments(res.assessments.map(mapApiAssessmentToStoredCase));
      } catch (err) {
        if (isRequestAbortedError(err)) {
          return;
        }
        setAssessmentsError(formatAssessmentApiError(err));
      } finally {
        setAssessmentsLoading(false);
      }
    },
    [isAuthenticated, isActiveEmployee, bankId]
  );

  useEffect(() => {
    void reloadAssessments();
  }, [reloadAssessments]);

  const addCustomer = async (
    values: NewCustomerFormValues
  ): Promise<CustomerRecord> => {
    const result = await createBankCustomer(values);
    const resetQuery: Required<CustomerListQuery> = {
      ...DEFAULT_CUSTOMER_QUERY,
      pageSize: customerQuery.pageSize,
    };
    const queryChanged =
      customerQuery.page !== resetQuery.page ||
      customerQuery.search !== resetQuery.search ||
      customerQuery.riskSegment !== resetQuery.riskSegment ||
      customerQuery.segment !== resetQuery.segment ||
      customerQuery.sourceType !== resetQuery.sourceType;
    if (queryChanged) {
      skipNextQueryEffectRef.current = true;
      setCustomerQuery(resetQuery);
    }
    await reloadCustomers(resetQuery);
    await reloadDashboard();
    return result.customer;
  };

  const loadCustomerDocuments = useCallback(
    async (targetCustomerId: string) => {
      const cleanedId = targetCustomerId.trim();
      documentAbortRef.current?.abort();

      if (!isAuthenticated || !isActiveEmployee || !bankId || !cleanedId) {
        setDocuments([]);
        setDocumentsLoading(false);
        setDocumentsError(null);
        return;
      }

      const controller = new AbortController();
      documentAbortRef.current = controller;
      const reqSeq = ++documentReqSeqRef.current;

      setDocumentsLoading(true);
      setDocumentsError(null);

      try {
        const result = await fetchCustomerDocuments(cleanedId, {
          page: 1,
          pageSize: 100,
          signal: controller.signal,
        });
        if (reqSeq !== documentReqSeqRef.current) {
          return;
        }
        setDocuments(result.documents);
      } catch (err) {
        if (isRequestAbortedError(err) || reqSeq !== documentReqSeqRef.current) {
          return;
        }
        setDocuments([]);
        setDocumentsError(formatDocumentApiError(err));
      } finally {
        if (reqSeq === documentReqSeqRef.current) {
          setDocumentsLoading(false);
        }
      }
    },
    [isAuthenticated, isActiveEmployee, bankId]
  );

  const uploadCustomerDocument: WorkspaceContextValue['uploadCustomerDocument'] = async ({
    customerId,
    category,
    documentName,
    file,
  }) => {
    const result = await uploadCustomerDocumentFile({
      customerId,
      category,
      documentName,
      file,
    });
    setDocuments((prev) => [
      result.document,
      ...prev.filter((d) => d.id !== result.document.id),
    ]);
    return result.document;
  };

  const updateDocumentStatus: WorkspaceContextValue['updateDocumentStatus'] = async (
    docId,
    status,
    reviewRemarks
  ) => {
    const result = await apiReviewCustomerDocument(docId, {
      verificationStatus: status,
      reviewRemarks,
    });
    setDocuments((prev) =>
      prev.map((doc) => (doc.id === docId ? result.document : doc))
    );
    return result.document;
  };

  const deleteDocument: WorkspaceContextValue['deleteDocument'] = async (docId) => {
    await apiDeleteCustomerDocument(docId);
    setDocuments((prev) => prev.filter((doc) => doc.id !== docId));
  };

  const runDocumentOcr: WorkspaceContextValue['runDocumentOcr'] = async (docId) => {
    const result = await apiRunDocumentOcr(docId);
    setDocuments((prev) =>
      prev.map((doc) => (doc.id === docId ? result.document : doc))
    );
    return result.document;
  };

  const saveDocumentOcrReview: WorkspaceContextValue['saveDocumentOcrReview'] = async (
    docId,
    fields
  ) => {
    const result = await apiReviewDocumentOcrFields(docId, fields);
    setDocuments((prev) =>
      prev.map((doc) => (doc.id === docId ? result.document : doc))
    );
    return result.document;
  };

  const saveAssessmentCase: WorkspaceContextValue['saveAssessmentCase'] = async (
    params
  ) => {
    const res = await createAndPersistAssessment(params);
    const mapped = mapApiAssessmentToStoredCase(res.assessment);
    setAssessments((prev) => [
      mapped,
      ...prev.filter((item) => item.caseId !== mapped.caseId),
    ]);
    await reloadDashboard();
    return mapped;
  };

  const submitFinalDecision: WorkspaceContextValue['submitFinalDecision'] = async ({
    caseId,
    decisionStatus,
    remarks,
  }) => {
    const res = await updateAssessmentDecision(caseId, {
      decisionStatus,
      decisionRemarks: remarks,
    });
    const mapped = mapApiAssessmentToStoredCase(res.assessment);
    setAssessments((prev) =>
      prev.map((item) => (item.caseId === mapped.caseId ? mapped : item))
    );
    await reloadDashboard();
    return mapped;
  };

  return (
    <WorkspaceContext.Provider
      value={{
        bankId,
        bankIdentity,
        bankIdentityStatus,
        bankIdentityError,
        dataset,
        dashboardLoading,
        dashboardError,
        reloadDashboard,
        notifications,
        markAllNotificationsRead,
        customers,
        customersTotal,
        customersPage,
        customersPageSize,
        customersTotalPages,
        customerQuery,
        setCustomerQuery,
        updateCustomerFilters,
        customersLoading,
        customersError,
        demoRecordsImported,
        reloadCustomers,
        addCustomer,
        documents: bankDocuments,
        documentsLoading,
        documentsError,
        loadCustomerDocuments,
        uploadCustomerDocument,
        updateDocumentStatus,
        runDocumentOcr,
        saveDocumentOcrReview,
        deleteDocument,
        assessments: bankAssessments,
        assessmentsLoading,
        assessmentsError,
        reloadAssessments,
        saveAssessmentCase,
        submitFinalDecision,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
};

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace must be used within a WorkspaceProvider');
  }
  return ctx;
}
