export {
  API_BASE_URL,
  DEFAULT_BACKEND_ORIGIN,
  DEFAULT_REQUEST_TIMEOUT_MS,
  buildApiUrl,
} from './config';
export type { QueryParamValue } from './config';

export { fetchDashboardSummary } from './dashboardService';
export type { ApiDashboardSummary } from './dashboardService';

export {
  ApiClientError,
  extractFastApiErrorMessage,
  isApiClientError,
  isRequestAbortedError,
} from './errors';
export type { ApiErrorKind, ApiErrorOptions } from './errors';

export {
  apiDelete,
  apiDownloadBlob,
  apiGet,
  apiPatch,
  apiPost,
  apiPut,
  apiRequest,
  apiUpload,
  registerDefaultHeaderProvider,
  registerUnauthorizedRefreshHandler,
} from './client';
export type {
  ApiBody,
  ApiRequestOptions,
  BinaryDownloadResult,
} from './client';

export {
  buildRegistrationPayload,
  confirmPasswordReset,
  formatLoginError,
  formatOtpError,
  formatRegistrationError,
  getCurrentEmployeeProfile,
  isEligibleActiveEmployee,
  loginEmployee,
  logoutEmployee,
  refreshAuthSession,
  registerEmployee,
  requestPasswordResetOtp,
  sendEmailOtp,
  verifyEmailOtp,
  verifyPasswordResetOtp,
} from './authService';
export type {
  ApiEmployeePublic,
  AuthTokenResponse,
  EmployeeLoginPayload,
  EmployeeRegistrationPayload,
  EmployeeRegistrationResponse,
  LivenessMetadataPayload,
  LoginErrorFeedback,
  LogoutResponse,
  OtpErrorFeedback,
  OtpSendPayload,
  OtpSendResponse,
  OtpVerifyPayload,
  OtpVerifyResponse,
  PasswordResetConfirmPayload,
  PasswordResetConfirmResponse,
  PasswordResetRequestPayload,
  PasswordResetVerifyOtpPayload,
  PasswordResetVerifyOtpResponse,
  RegistrationErrorFeedback,
  VerificationCheckStatus,
} from './authService';

export {
  buildCustomerCreatePayload,
  createBankCustomer,
  createCustomerListCoordinator,
  fetchBankCustomerById,
  fetchBankCustomers,
  formatCustomerApiError,
  mapApiCustomerToRecord,
  validateCustomerRegistrationForm,
} from './customerService';
export type {
  ApiCustomerCreatePayload,
  ApiCustomerCreateResponse,
  ApiCustomerListResponse,
  ApiCustomerPublic,
  ApiSyntheticCustomerProfile,
  CustomerListCoordinator,
  CustomerListFetchOutcome,
} from './customerService';

export {
  deleteCustomerDocument,
  downloadCustomerDocument,
  fetchBankDocuments,
  fetchCustomerDocuments,
  formatDocumentApiError,
  mapApiDocumentToRecord,
  mapApiOcrField,
  reviewCustomerDocument,
  reviewDocumentOcrFields,
  runDocumentOcr,
  uploadCustomerDocumentFile,
} from './documentService';
export type {
  ApiDocumentDeleteResponse,
  ApiDocumentListResponse,
  ApiDocumentOcrResponse,
  ApiDocumentPublic,
  ApiDocumentReviewResponse,
  ApiDocumentUploadResponse,
  ApiExtractedOcrField,
} from './documentService';

export {
  buildInitialMlDraftFromCustomer,
  createAndPersistAssessment,
  fetchBankAssessments,
  formatAssessmentApiError,
  predictLoanApproval,
  updateAssessmentDecision,
  validateAndBuildMlInputs,
} from './assessmentService';
export type {
  ApiAssessmentCreateResponse,
  ApiAssessmentListResponse,
  ApiAssessmentPublic,
  ApiLoanApprovalModelPrediction,
  ApiLoanApprovalPredictionResponse,
  AssessmentDecisionStatus,
  EducationLevel,
  LoanApprovalMlInputs,
  PartialLoanApprovalMlDraft,
  SelfEmployedFlag,
} from './assessmentService';

export {
  checkAllBackendHealth,
  getDatabaseHealth,
  getLoanApprovalHealth,
  getMlHealth,
} from './healthService';
export type {
  BackendSystemHealthSummary,
  DatabaseHealthResponse,
  DefaultModelsHealthResponse,
  ExperimentalNotice,
  HealthProbeOutcome,
  LoanApprovalHealthResponse,
} from './healthService';
