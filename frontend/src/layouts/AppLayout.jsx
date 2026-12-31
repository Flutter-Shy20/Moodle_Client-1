import { Suspense } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Navbar } from '@/components/content/Navbar';
import RouteLoading from '@/components/feedback/RouteLoading';
import useDeadlineReminders from '@/hooks/useDeadlineReminders';
import { useScrollMemory } from '@/hooks/useScrollMemory';
import { useLastPage } from '@/hooks/useLastPage';

function AppLayout() {
  const location = useLocation();
  // Rappels d'échéance (étudiants) : actifs sur toutes les pages de l'application
  useDeadlineReminders();
  // Reprise au bon endroit : position de défilement au retour, dernière page après reconnexion
  useScrollMemory();
  useLastPage();
  // Une clé par rubrique (/app/course, /app/assignment…) : fondu en changeant de rubrique,
  // mais pas en ouvrant un cours ou un devoir (la page ne repart pas de zéro).
  const section = location.pathname.split('/').slice(0, 3).join('/');

  return (
    <div className="w-full min-h-screen bg-background text-foreground">
      {/* Navbar collante : la barre de progression de synchro pousse le contenu
          au lieu de le recouvrir (avant : position fixed + pt-16). */}
      <header className="sticky top-0 z-50">
        <Navbar />
      </header>

      <main>
        {/* Le code d'une page se charge à la demande : la navbar reste affichée */}
        <Suspense fallback={<RouteLoading />}>
          <div key={section} className="page-enter">
            <Outlet />
          </div>
        </Suspense>
      </main>
    </div>
  );
}

export default AppLayout;
