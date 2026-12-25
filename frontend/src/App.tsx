import React from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { Navbar } from './components/layout/Navbar';
import { Footer } from './components/layout/Footer';
import { LandingPage } from './pages/LandingPage';
import { EmployeeLoginPage } from './pages/auth/EmployeeLoginPage';
import { EmployeeRegisterPage } from './pages/auth/EmployeeRegisterPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { VerificationStatusPage } from './pages/auth/VerificationStatusPage';
import { EmployeeDashboardPage } from './pages/dashboard/EmployeeDashboardPage';
import { CustomerManagementPage } from './pages/dashboard/CustomerManagementPage';
import { DocumentManagementPage } from './pages/dashboard/DocumentManagementPage';
import { LoanProductsPage } from './pages/dashboard/LoanProductsPage';
import { CreditAssessmentPage } from './pages/dashboard/CreditAssessmentPage';
import { WorkspaceProvider } from './context/WorkspaceContext';
import { AuthProvider, useAuth } from './context/AuthContext';

const ProtectedEmployeeRoute: React.FC = () => {
  const location = useLocation();
  const { isAuthenticated, isActiveEmployee, isInitializing, employee } = useAuth();

  if (isInitializing) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF9F5] text-[#111C17]">
        <div className="flex items-center gap-3 rounded-xl border border-[#DFDCD2] bg-white px-5 py-3.5 shadow-card text-xs font-medium text-[#36453E]">
          <span className="size-4 animate-spin rounded-full border-2 border-[#14452F]/25 border-t-[#14452F]" />
          <span>Verifying institutional employee session...</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !employee || !isActiveEmployee) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return <Outlet />;
};

const AppRoutes: React.FC = () => {
  const location = useLocation();
  const isWorkspaceRoute = location.pathname.startsWith('/dashboard');

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F5] text-[#111C17]">
      {!isWorkspaceRoute && <Navbar />}
      <div className="flex-1">
        <Routes>
          {/* Public Website */}
          <Route path="/" element={<LandingPage />} />

          {/* Employee Authentication */}
          <Route path="/login" element={<EmployeeLoginPage />} />
          <Route path="/register" element={<EmployeeRegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/verification-status" element={<VerificationStatusPage />} />

          {/* Authenticated & Active Email-Verified Employee Workspace */}
          <Route element={<ProtectedEmployeeRoute />}>
            <Route path="/dashboard" element={<EmployeeDashboardPage />} />
            <Route path="/dashboard/customers" element={<CustomerManagementPage />} />
            <Route path="/dashboard/documents" element={<DocumentManagementPage />} />
            <Route path="/dashboard/loan-products" element={<LoanProductsPage />} />
            <Route path="/dashboard/assessments" element={<CreditAssessmentPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
      {!isWorkspaceRoute && <Footer />}
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <WorkspaceProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </WorkspaceProvider>
    </AuthProvider>
  );
};

export default App;
