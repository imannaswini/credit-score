import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { AppProvider } from './context/AppContext';
import { ToastContainer } from './components/common/ToastContainer';
import { Navbar } from './components/layout/Navbar';
import { Footer } from './components/layout/Footer';
import { PageTransition } from './motion/PageTransition';

// Pages
import { LandingPage } from './pages/LandingPage';
import { CommonSignInPage } from './pages/CommonSignInPage';
import { RegisterPage } from './pages/RegisterPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { EmployeeDashboardPage } from './pages/EmployeeDashboardPage';

// Animated routes component that tracks location.pathname for AnimatePresence
const AnimatedRoutes: React.FC = () => {
  const location = useLocation();

  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        <Route
          path="/"
          element={
            <PageTransition>
              <LandingPage />
            </PageTransition>
          }
        />
        <Route
          path="/login"
          element={
            <PageTransition>
              <CommonSignInPage />
            </PageTransition>
          }
        />
        <Route
          path="/register"
          element={
            <PageTransition>
              <RegisterPage />
            </PageTransition>
          }
        />
        {/* Legacy redirect aliases for smooth navigation */}
        <Route path="/register/stage-1" element={<Navigate to="/register" replace />} />
        <Route path="/register/stage-2" element={<Navigate to="/register" replace />} />
        <Route path="/register/status" element={<Navigate to="/dashboard" replace />} />
        <Route
          path="/forgot-password"
          element={
            <PageTransition>
              <ForgotPasswordPage />
            </PageTransition>
          }
        />
        <Route
          path="/dashboard"
          element={
            <PageTransition>
              <EmployeeDashboardPage />
            </PageTransition>
          }
        />
        {/* Alias /employee/dashboard to /dashboard */}
        <Route path="/employee/dashboard" element={<Navigate to="/dashboard" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AnimatePresence>
  );
};

// Layout wrapper that hides default Navbar/Footer on dashboard pages with dedicated shells
const LayoutWrapper: React.FC = () => {
  const location = useLocation();
  const isDashboard = location.pathname.startsWith('/dashboard') || location.pathname.startsWith('/employee/dashboard');

  return (
    <div className="flex flex-col min-h-screen bg-white text-[#0F1C2E] antialiased">
      {!isDashboard && <Navbar />}
      <div className="flex-1">
        <AnimatedRoutes />
      </div>
      {!isDashboard && <Footer />}
      <ToastContainer />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <AppProvider>
      <BrowserRouter>
        <LayoutWrapper />
      </BrowserRouter>
    </AppProvider>
  );
};

export default App;
