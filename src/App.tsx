import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import SkeletonLoader from './components/SkeletonLoader';
import RequireAuth from './components/RequireAuth';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { captureReferralCodeFromUrl } from './services/referralService';

const Home = lazy(() => import('./pages/Home'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const ExamEngine = lazy(() => import('./pages/ExamEngine'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));
const NotFound = lazy(() => import('./pages/NotFound'));
const PrivacyPolicyPage = lazy(() =>
  import('./pages/LegalPages').then((m) => ({ default: m.PrivacyPolicyPage }))
);
const TermsOfServicePage = lazy(() =>
  import('./pages/LegalPages').then((m) => ({ default: m.TermsOfServicePage }))
);
const RefundPolicyPage = lazy(() =>
  import('./pages/LegalPages').then((m) => ({ default: m.RefundPolicyPage }))
);

function ReferralCaptureEffect() {
  const location = useLocation();

  useEffect(() => {
    captureReferralCodeFromUrl(location.search);
  }, [location.search]);

  return null;
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <ReferralCaptureEffect />
          <Suspense
            fallback={
              <div className="min-h-screen liquid-canvas flex items-center justify-center px-4">
                <SkeletonLoader
                  type="card"
                  count={4}
                  message="Loading NaijaPass CBT workspace..."
                />
              </div>
            }
          >
            <Routes>
              {/* Public Homepage */}
              <Route path="/" element={<Home />} />

              {/* CBT Examination Engine (Strict Auth Gate) */}
              <Route
                path="/exam"
                element={
                  <RequireAuth>
                    <ExamEngine />
                  </RequireAuth>
                }
              />
              <Route
                path="/dashboard/practice"
                element={
                  <RequireAuth>
                    <ExamEngine />
                  </RequireAuth>
                }
              />

              {/* Student Dashboard (Strict Auth Gate) */}
              <Route
                path="/dashboard"
                element={
                  <RequireAuth>
                    <Dashboard />
                  </RequireAuth>
                }
              />
              <Route
                path="/dashboard/*"
                element={
                  <RequireAuth>
                    <Dashboard />
                  </RequireAuth>
                }
              />

              {/* Private Admin Console */}
              <Route path="/admin" element={<AdminDashboard />} />

              {/* Paystack-Compliant Legal & Policy Pages */}
              <Route path="/privacy" element={<PrivacyPolicyPage />} />
              <Route path="/terms" element={<TermsOfServicePage />} />
              <Route path="/refund-policy" element={<RefundPolicyPage />} />

              {/* Fallback 404 Route */}
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}