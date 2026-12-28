import React from 'react';
import { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { ProtectedRoute } from './components/common/ProtectedRoute';
import { DashboardLayout } from './layouts/DashboardLayout';

// Public Pages
import { Landing } from './pages/public/Landing';
import { NotFound } from './pages/public/NotFound';
import { Unauthorized } from './pages/public/Unauthorized';
import { EnrollmentForm } from './pages/public/EnrollmentForm';
import { Portfolio } from './pages/public/Portfolio';

// Auth Pages
import { Login } from './pages/auth/Login';
import { AdminLogin } from './pages/auth/AdminLogin';
import { Signup } from './pages/auth/Signup';
import { ForgotPassword } from './pages/auth/ForgotPassword';
import { ResetPassword } from './pages/auth/ResetPassword';
import { ChangePassword } from './pages/auth/ChangePassword';
import { ProfileSetup } from './pages/auth/ProfileSetup';

// Helper to automatically reload once if a new Vercel deployment replaced chunk hashes
const lazyRetry = (importFn) =>
  lazy(async () => {
    const hasReloaded = window.sessionStorage.getItem('av2_chunk_reload');
    try {
      const mod = await importFn();
      window.sessionStorage.removeItem('av2_chunk_reload');
      return mod;
    } catch (err) {
      if (!hasReloaded) {
        window.sessionStorage.setItem('av2_chunk_reload', 'true');
        window.location.reload();
        return new Promise(() => {}); // Pause while reloading
      }
      throw err;
    }
  });

// Admin / Teacher Pages
const AdminOverview = lazyRetry(() => import('./pages/admin/Overview').then(m => ({ default: m.Overview })));
const InstituteProfile = lazyRetry(() => import('./pages/admin/InstituteProfile').then(m => ({ default: m.InstituteProfile })));
const Batches = lazyRetry(() => import('./pages/admin/Batches').then(m => ({ default: m.Batches })));
const Teachers = lazyRetry(() => import('./pages/admin/Teachers').then(m => ({ default: m.Teachers })));
const Students = lazyRetry(() => import('./pages/admin/Students').then(m => ({ default: m.Students })));
const Enrollments = lazyRetry(() => import('./pages/admin/Enrollments').then(m => ({ default: m.Enrollments })));
const Tests = lazyRetry(() => import('./pages/admin/Tests').then(m => ({ default: m.Tests })));
const Announcements = lazyRetry(() => import('./pages/admin/Announcements').then(m => ({ default: m.Announcements })));
const Notifications = lazyRetry(() => import('./pages/admin/Notifications').then(m => ({ default: m.Notifications })));
const Reports = lazyRetry(() => import('./pages/admin/Reports').then(m => ({ default: m.Reports })));
const Settings = lazyRetry(() => import('./pages/admin/Settings').then(m => ({ default: m.Settings })));
const Billing = lazyRetry(() => import('./pages/admin/Billing').then(m => ({ default: m.Billing })));

// Student Portal
const StudentPortal = lazyRetry(() => import('./pages/student/StudentPortal').then(m => ({ default: m.StudentPortal })));

const ParentPortal = lazyRetry(() => import('./pages/student/StudentPortal').then(m => ({ default: m.StudentPortal })));

const SuperAdminOverview = lazyRetry(() => import('./pages/superadmin/Overview').then(m => ({ default: m.Overview })));
const SuperAdminInstitutes = lazyRetry(() => import('./pages/superadmin/Institutes').then(m => ({ default: m.Institutes })));
const TestPlayer = lazyRetry(() => import('./pages/student/TestPlayer').then(m => ({ default: m.TestPlayer })));
const DetailedReport = lazyRetry(() => import('./pages/shared/DetailedReport').then(m => ({ default: m.DetailedReport })));
const Leaderboard = lazyRetry(() => import('./pages/shared/Leaderboard').then(m => ({ default: m.Leaderboard })));

const LoadingFallback = () => (
  <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
    <div className="skeleton" style={{ width: 48, height: 48, borderRadius: '50%' }} />
  </div>
);

export function AppRouter() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/login-admin" element={<AdminLogin />} />
      <Route path="/admin-login" element={<AdminLogin />} />
      <Route path="/admin-portal" element={<AdminLogin />} />
      <Route path="/signup" element={<Signup />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/unauthorized" element={<Unauthorized />} />
      <Route path="/enroll/:slug" element={<EnrollmentForm />} />
      <Route path="/portfolio/:token" element={<Portfolio />} />
      <Route path="/change-password" element={<ProtectedRoute><ChangePassword /></ProtectedRoute>} />
      <Route path="/setup-profile" element={<ProtectedRoute allowedRoles={['student']}><ProfileSetup /></ProtectedRoute>} />

      {/* Test Player (Full screen, no sidebar) */}
      <Route path="/play-test/:test_id" element={<ProtectedRoute allowedRoles={['student']}><Suspense fallback={<LoadingFallback />}><TestPlayer /></Suspense></ProtectedRoute>} />

      {/* Detailed Evaluation Report */}
      <Route path="/report/:test_id" element={<ProtectedRoute allowedRoles={['student', 'institute_admin', 'teacher', 'parent']}><Suspense fallback={<LoadingFallback />}><DetailedReport /></Suspense></ProtectedRoute>} />
      <Route path="/leaderboard" element={<ProtectedRoute allowedRoles={['institute_admin', 'teacher']}><DashboardLayout /></ProtectedRoute>}>
        <Route index element={<Suspense fallback={<LoadingFallback />}><Leaderboard /></Suspense>} />
      </Route>

      <Route path="/admin" element={<ProtectedRoute allowedRoles={['institute_admin']}><DashboardLayout /></ProtectedRoute>}>
        <Route index element={<Suspense fallback={<LoadingFallback />}><AdminOverview /></Suspense>} />
        <Route path="institute" element={<Suspense fallback={<LoadingFallback />}><InstituteProfile /></Suspense>} />
        <Route path="batches" element={<Suspense fallback={<LoadingFallback />}><Batches /></Suspense>} />
        <Route path="teachers" element={<Suspense fallback={<LoadingFallback />}><Teachers /></Suspense>} />
        <Route path="students" element={<Suspense fallback={<LoadingFallback />}><Students /></Suspense>} />
        <Route path="enrollments" element={<Suspense fallback={<LoadingFallback />}><Enrollments /></Suspense>} />
        <Route path="tests" element={<Suspense fallback={<LoadingFallback />}><Tests /></Suspense>} />
        <Route path="announcements" element={<Suspense fallback={<LoadingFallback />}><Announcements /></Suspense>} />
        <Route path="notifications" element={<Suspense fallback={<LoadingFallback />}><Notifications /></Suspense>} />
        <Route path="reports" element={<Suspense fallback={<LoadingFallback />}><Reports /></Suspense>} />
        <Route path="billing" element={<Suspense fallback={<LoadingFallback />}><Billing /></Suspense>} />
        <Route path="settings" element={<Suspense fallback={<LoadingFallback />}><Settings /></Suspense>} />
      </Route>

      <Route path="/teacher" element={<ProtectedRoute allowedRoles={['teacher']}><DashboardLayout /></ProtectedRoute>}>
        <Route index element={<Suspense fallback={<LoadingFallback />}><AdminOverview /></Suspense>} />
        <Route path="students" element={<Suspense fallback={<LoadingFallback />}><Students /></Suspense>} />
        <Route path="tests" element={<Suspense fallback={<LoadingFallback />}><Tests /></Suspense>} />
        <Route path="announcements" element={<Suspense fallback={<LoadingFallback />}><Announcements /></Suspense>} />
        <Route path="settings" element={<Suspense fallback={<LoadingFallback />}><Settings /></Suspense>} />
      </Route>

      <Route path="/student" element={<ProtectedRoute allowedRoles={['student']}><DashboardLayout /></ProtectedRoute>}>
        <Route index element={<Suspense fallback={<LoadingFallback />}><StudentPortal /></Suspense>} />
        <Route path="settings" element={<Suspense fallback={<LoadingFallback />}><Settings /></Suspense>} />
        {['tests','profile','leaderboard','progress','announcements'].map(view=><Route key={view} path={view} element={<Suspense fallback={<LoadingFallback />}><StudentPortal /></Suspense>} />)}
      </Route>

      <Route path="/parent" element={<ProtectedRoute allowedRoles={['parent']}><DashboardLayout /></ProtectedRoute>}>
        <Route index element={<Suspense fallback={<LoadingFallback />}><ParentPortal /></Suspense>} />
        <Route path="settings" element={<Suspense fallback={<LoadingFallback />}><Settings /></Suspense>} />
        {['leaderboard','progress','announcements'].map(view=><Route key={view} path={view} element={<Suspense fallback={<LoadingFallback />}><ParentPortal /></Suspense>} />)}
      </Route>

      <Route path="/superadmin" element={<ProtectedRoute allowedRoles={['super_admin']}><DashboardLayout /></ProtectedRoute>}>
        <Route index element={<Suspense fallback={<LoadingFallback />}><SuperAdminOverview /></Suspense>} />
        <Route path="users" element={<Suspense fallback={<LoadingFallback />}><SuperAdminOverview /></Suspense>} />
        <Route path="institutes" element={<Suspense fallback={<LoadingFallback />}><SuperAdminInstitutes /></Suspense>} />
      </Route>
      <Route path="/super-admin" element={<Navigate to="/superadmin" replace />} />

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
