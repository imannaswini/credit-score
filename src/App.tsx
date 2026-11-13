import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { ToastContainer } from './components/common/ToastContainer';
import { Navbar } from './components/layout/Navbar';
import { Footer } from './components/layout/Footer';

// Pages
import { LandingPage } from './pages/LandingPage';
import { CommonSignInPage } from './pages/CommonSignInPage';
import { RegisterStage1Page } from './pages/RegisterStage1Page';
import { RegisterStage2Page } from './pages/RegisterStage2Page';
import { RegistrationStatusPage } from './pages/RegistrationStatusPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { AdminReviewPage } from './pages/AdminReviewPage';
import { SuperAdminPage } from './pages/SuperAdminPage';
import { EmployeeDashboardPage } from './pages/EmployeeDashboardPage';

// Layout wrapper that hides default Navbar/Footer on dashboard pages with dedicated shells
const LayoutWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const isDashboard = location.pathname === '/employee/dashboard';

  return (
    <div className="flex flex-col min-h-screen bg-[#101010] text-[#F5F5F5]">
      {!isDashboard && <Navbar />}
      <div className="flex-1">{children}</div>
      {!isDashboard && <Footer />}
      <ToastContainer />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <AppProvider>
      <BrowserRouter>
        <LayoutWrapper>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<CommonSignInPage />} />
            <Route path="/register/stage-1" element={<RegisterStage1Page />} />
            <Route path="/register/stage-2" element={<RegisterStage2Page />} />
            <Route path="/register/status" element={<RegistrationStatusPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/employee/dashboard" element={<EmployeeDashboardPage />} />
            <Route path="/admin/review" element={<AdminReviewPage />} />
            <Route path="/superadmin" element={<SuperAdminPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </LayoutWrapper>
      </BrowserRouter>
    </AppProvider>
  );
};

export default App;
