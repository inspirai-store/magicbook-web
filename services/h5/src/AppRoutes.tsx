import { Routes, Route } from 'react-router-dom';
import WelcomePage from './pages/WelcomePage';
import GalleryPage from './pages/GalleryPage';
import ReaderPage from './pages/ReaderPage';
import FavoritesPage from './pages/FavoritesPage';
import FeedbackHistoryPage from './pages/FeedbackHistoryPage';

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<WelcomePage />} />
      <Route path="/gallery" element={<GalleryPage />} />
      <Route path="/reader/:id" element={<ReaderPage />} />
      <Route path="/favorites" element={<FavoritesPage />} />
      <Route path="/feedback-history" element={<FeedbackHistoryPage />} />
    </Routes>
  );
}

export default AppRoutes;

