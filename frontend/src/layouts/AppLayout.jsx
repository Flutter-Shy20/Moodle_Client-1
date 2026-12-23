import { Outlet } from 'react-router-dom';
import { Navbar } from '@/components/content/Navbar';

function AppLayout() {
  return (
    <div className="w-full min-h-screen bg-background text-foreground">
      {/* Navbar collante : la barre de progression de synchro pousse le contenu
          au lieu de le recouvrir (avant : position fixed + pt-16). */}
      <header className="sticky top-0 z-50">
        <Navbar />
      </header>

      <main>
        <Outlet />
      </main>
    </div>
  );
}

export default AppLayout;
