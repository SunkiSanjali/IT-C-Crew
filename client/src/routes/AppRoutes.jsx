import { Link, Route, Routes } from 'react-router-dom';
import { GuestOnly, RequireAuth, RequireRole } from '../auth/RouteGuards.jsx';
import AuthLayout from '../layouts/AuthLayout.jsx';
import MainLayout from '../layouts/MainLayout.jsx';
import AdminPage from '../pages/AdminPage.jsx';
import AnnouncementsPage from '../pages/AnnouncementsPage.jsx';
import AssignmentsPage from '../pages/AssignmentsPage.jsx';
import ClassmatesPage from '../pages/ClassmatesPage.jsx';
import DashboardPage from '../pages/DashboardPage.jsx';
import DiscussionsPage from '../pages/DiscussionsPage.jsx';
import EventsPage from '../pages/EventsPage.jsx';
import GalleryPage from '../pages/GalleryPage.jsx';
import LoginPage from '../pages/LoginPage.jsx';
import PlacementPage from '../pages/PlacementPage.jsx';
import PublicHomePage from '../pages/PublicHomePage.jsx';
import RegisterPage from '../pages/RegisterPage.jsx';
import StudyHubPage from '../pages/StudyHubPage.jsx';

export default function AppRoutes() {
  return (
    <Routes>
      <Route element={<GuestOnly />}>
        <Route element={<AuthLayout />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
        </Route>
      </Route>
      <Route element={<PublicHomePage />} path="/" />
      <Route element={<RequireAuth />}>
        <Route element={<MainLayout />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/announcements" element={<AnnouncementsPage />} />
          <Route path="/study-hub" element={<StudyHubPage />} />
          <Route path="/assignments" element={<AssignmentsPage />} />
          <Route path="/events" element={<EventsPage />} />
          <Route path="/gallery" element={<GalleryPage />} />
          <Route path="/discussions" element={<DiscussionsPage />} />
          <Route path="/classmates" element={<ClassmatesPage />} />
          <Route path="/placement" element={<PlacementPage />} />
          <Route
            element={<RequireRole role="admin"><AdminPage /></RequireRole>}
            path="/admin"
          />
        </Route>
      </Route>
      <Route path="*" element={<main className="not-found"><span>404 · PAGE NOT FOUND</span><h1>This page isn&apos;t in your class space.</h1><Link to="/">Return home</Link></main>} />
    </Routes>
  );
}
