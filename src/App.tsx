import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import Navbar from './components/Navbar';
import CustomCursor from './components/CustomCursor';
import SmoothScroll from './components/SmoothScroll';
import PageTransition from './components/PageTransition';
import LandingPage from './pages/LandingPage';
import BrowseProjects from './pages/BrowseProjects';
import UploadProject from './pages/UploadProject';
import ProjectDetail from './pages/ProjectDetail';
import SignInPage from './pages/SignInPage';
import SignUpPage from './pages/SignUpPage';
import { useUser } from '@clerk/clerk-react';

// Redirect root: if signed in -> LandingPage; else -> /sign-in
function RootGate() {
  const { isSignedIn, isLoaded } = useUser();
  if (!isLoaded) return null; // could add a spinner
  return isSignedIn ? <LandingPage /> : <Navigate to="/sign-in" replace />;
}

function ProtectedRoute({ children }: { children: JSX.Element }) {
  const { isSignedIn, isLoaded } = useUser();
  if (!isLoaded) return null;
  return isSignedIn ? children : <Navigate to="/sign-in" replace />;
}

function AnimatedRoutes() {
  const location = useLocation();
  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        <Route path="/" element={<PageTransition><RootGate /></PageTransition>} />
        <Route path="/sign-in/*" element={<PageTransition><SignInPage /></PageTransition>} />
        <Route path="/sign-up/*" element={<PageTransition><SignUpPage /></PageTransition>} />
        <Route path="/browse" element={<PageTransition><BrowseProjects /></PageTransition>} />
        <Route path="/upload" element={<ProtectedRoute><PageTransition><UploadProject /></PageTransition></ProtectedRoute>} />
        <Route path="/project/:id" element={<PageTransition><ProjectDetail /></PageTransition>} />
      </Routes>
    </AnimatePresence>
  );
}

function App() {
  return (
    <Router>
      <SmoothScroll>
        <div className="min-h-screen bg-background text-white selection:bg-purple-500/40">
          <div className="mesh-gradient" />
          <CustomCursor />
          <Navbar />
          <AnimatedRoutes />
        </div>
      </SmoothScroll>
    </Router>
  );
}

export default App;