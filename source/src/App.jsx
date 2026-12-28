import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import ScrollToTop from './components/ScrollToTop';
import ProtectedRoute from '@/components/ProtectedRoute';
import AppLayout from '@/components/AppLayout';
import Welcome from '@/pages/Welcome';
import Login from '@/pages/Login';
import Register from '@/pages/Register';
import ForgotPassword from '@/pages/ForgotPassword';
import ResetPassword from '@/pages/ResetPassword';
import Onboarding from '@/pages/Onboarding';
import Home from '@/pages/Home';
import WeatherDetails from '@/pages/WeatherDetails';
import Explore from '@/pages/Explore';
import Plan from '@/pages/Plan';
import Trips from '@/pages/Trips';
import TripOverview from '@/pages/TripOverview';
const FlightGlobePage = lazy(() => import('@/pages/FlightGlobePage'));
const AirplaneMode = lazy(() => import('@/pages/AirplaneMode'));
import PlaceDetail from '@/pages/PlaceDetail';
import Profile from '@/pages/Profile';
import Preferences from '@/pages/Preferences';
import Saved from '@/pages/Saved';
const MapPage = lazy(() => import('@/pages/Map'));
import OnTrip from '@/pages/OnTrip';
const TravelCompanion = lazy(() => import('./pages/TravelCompanion'));
import TravelCenter from './pages/TravelCenter';
import Transport from '@/pages/Transport';
import OAuthConsent from '@/pages/OAuthConsent';
import Connect from '@/pages/Connect';
import Community from '@/pages/Community';
import FriendsPage from '@/pages/Friends';
import AccountSettings from '@/pages/AccountSettings';
import GroqChat from '@/pages/GroqChat';
import PrivacySettings from '@/pages/PrivacySettings';
import { Navigate } from 'react-router-dom';
import { I18nProvider } from '@/lib/I18nContext';
import ErrorBoundary from '@/components/ErrorBoundary';

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError, navigateToLogin } = useAuth();

  // Show loading spinner while checking app public settings or auth
  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
      </div>
    );
  }

  // Handle authentication errors
  if (authError) {
    if (authError.type === 'user_not_registered') {
      return <UserNotRegisteredError />;
    } else if (authError.type === 'auth_required') {
      // Redirect to login automatically
      navigateToLogin();
      return null;
    }
  }

  // Render the main app
  return (
    <Suspense fallback={<div className="min-h-[40vh] flex items-center justify-center" role="status">Cargando…</div>}>
    <Routes>
      <Route path="/" element={<Welcome />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      {/* MCP OAuth consent — must stay outside ProtectedRoute (the page handles
          the signed-out case itself and preserves the ctx handle). */}
      <Route path="/oauth/consent" element={<OAuthConsent />} />
      <Route element={<ProtectedRoute unauthenticatedElement={<Navigate to="/login" replace />} />}>
        <Route path="/onboarding" element={<Onboarding />} />
        <Route path="/airplane-mode" element={<AirplaneMode />} />
        <Route element={<AppLayout />}>
          <Route path="/home" element={<Home />} />
          <Route path="/weather" element={<WeatherDetails />} />
          <Route path="/explore" element={<Explore />} />
          <Route path="/plan" element={<Plan />} />
          <Route path="/trips" element={<Trips />} />
          <Route path="/travel-center" element={<TravelCenter />} />
          <Route path="/transport" element={<Transport />} />
          <Route path="/trip/:id" element={<TripOverview />} />
          <Route path="/trip/:id/flight-globe" element={<FlightGlobePage />} />
          <Route path="/place/:id" element={<PlaceDetail />} />
          <Route path="/saved" element={<Saved />} />
          <Route path="/map" element={<MapPage />} />
          <Route path="/trip/:id/on-trip" element={<OnTrip />} />
          <Route path="/trip/:id/companion" element={<TravelCompanion />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/friends" element={<FriendsPage />} />
          <Route path="/account-settings" element={<AccountSettings />} />
          <Route path="/groq-chat" element={<GroqChat />} />
          <Route path="/privacy-settings" element={<PrivacySettings />} />
          <Route path="/community" element={<Community />} />
          <Route path="/preferences" element={<Preferences />} />
          <Route path="/connect" element={<Connect />} />
        </Route>
        <Route path="/maps" element={<MapPage />} />
      </Route>
      <Route path="*" element={<PageNotFound />} />
    </Routes>
    </Suspense>
  );
};


function App() {

  return (
    <ErrorBoundary>
      <AuthProvider>
        <QueryClientProvider client={queryClientInstance}>
          <I18nProvider>
            <Router basename={import.meta.env.BASE_URL}>
              <ScrollToTop />
              <AuthenticatedApp />
            </Router>
            <Toaster />
          </I18nProvider>
        </QueryClientProvider>
      </AuthProvider>
    </ErrorBoundary>
  )
}

export default App