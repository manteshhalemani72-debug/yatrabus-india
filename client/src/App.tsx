import React from 'react';
import { MotionConfig } from 'framer-motion';
import { Toaster } from 'react-hot-toast';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AuthPage } from './pages/AuthPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { HomePage } from './pages/HomePage';
import { MyBookingsPage } from './pages/MyBookingsPage';
import { ProfilePage } from './pages/ProfilePage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { SearchResultsPage } from './pages/SearchResultsPage';
import { SeatSelectionPage } from './pages/SeatSelectionPage';
import { TicketPage } from './pages/TicketPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminFleetPage } from './pages/admin/AdminFleetPage';
import { AdminSettingsPage } from './pages/admin/AdminSettingsPage';
import { AdminVerifyQrPage } from './pages/admin/AdminVerifyQrPage';

const AdminRoute: React.FC<{ children: React.ReactElement }> = ({ children }) => {
  const { user } = useAuth();
  if (!user) return <Navigate to="/auth" replace />;
  if (user.role !== 'ADMIN') return <Navigate to="/" replace />;
  return children;
};

const AppRoutes: React.FC = () => {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 animated-sky text-white">
        <Loader2 className="h-9 w-9 animate-spin" />
        <p className="font-bold text-sm tracking-wide">Loading YatraBus India...</p>
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/auth" element={user ? <Navigate to="/" replace /> : <AuthPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/" element={user ? <HomePage /> : <Navigate to="/auth" replace />} />
      <Route path="/search" element={user ? <SearchResultsPage /> : <Navigate to="/auth" replace />} />
      <Route path="/book/:scheduleId" element={user ? <SeatSelectionPage /> : <Navigate to="/auth" replace />} />
      <Route path="/checkout/:bookingId" element={user ? <CheckoutPage /> : <Navigate to="/auth" replace />} />
      <Route path="/ticket/:bookingId" element={user ? <TicketPage /> : <Navigate to="/auth" replace />} />
      <Route path="/bookings" element={user ? <MyBookingsPage /> : <Navigate to="/auth" replace />} />
      <Route path="/profile" element={user ? <ProfilePage /> : <Navigate to="/auth" replace />} />

      {/* Admin Console (RBAC protected) */}
      <Route path="/admin" element={<AdminRoute><AdminDashboardPage /></AdminRoute>} />
      <Route path="/admin/fleet" element={<AdminRoute><AdminFleetPage /></AdminRoute>} />
      <Route path="/admin/verify" element={<AdminRoute><AdminVerifyQrPage /></AdminRoute>} />
      <Route path="/admin/settings" element={<AdminRoute><AdminSettingsPage /></AdminRoute>} />

      <Route path="*" element={<Navigate to={user ? '/' : '/auth'} replace />} />
    </Routes>
  );
};

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
          <Toaster
            position="bottom-right"
            toastOptions={{
              duration: 3500,
              style: {
                borderRadius: '14px',
                fontWeight: 600,
                fontSize: '14px',
              },
            }}
          />
        </BrowserRouter>
      </AuthProvider>
    </MotionConfig>
  );
}

export default App;
