import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import SkeletonLoader from './components/SkeletonLoader';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';

const Home = lazy(() => import('./pages/Home'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const ExamEngine = lazy(() => import('./pages/ExamEngine'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));
const NotFound = lazy(() => import('./pages/NotFound'));

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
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

            {/* CBT Examination Engine */}
            <Route path="/exam" element={<ExamEngine />} />
            <Route path="/dashboard/practice" element={<ExamEngine />} />

            {/* Student Dashboard */}
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/dashboard/*" element={<Dashboard />} />

            {/* Private Admin Console */}
            <Route path="/admin" element={<AdminDashboard />} />

            {/* Fallback 404 Route */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}