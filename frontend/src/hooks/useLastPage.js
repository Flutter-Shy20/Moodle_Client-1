import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { PATHS } from "@/router/paths";
import { getLocalUser } from "@/utils/api.utils";

const MAX_AGE_MS = 7 * 24 * 3600 * 1000;
const userKey = () => String(getLocalUser()?.id ?? "anon");
const storeKey = () => `lastPage:v1:${userKey()}`;
const offeredKey = () => `lastPageOffered:${userKey()}`;

// Rubrique de la page, pour dire où l'on reprend
const SECTIONS = [
  ["/app/course", "nav.courses"],
  ["/app/assignment", "nav.assignments"],
  ["/app/mediatheque", "nav.mediatheque"],
  ["/app/forums", "forums.title"],
  ["/app/reader", "nav.mediatheque"],
  ["/app/notes", "notes.pageTitle"],
];

export function readLastPage() {
  try {
    const v = JSON.parse(localStorage.getItem(storeKey()));
    return v && Date.now() - v.at < MAX_AGE_MS ? v : null;
  } catch {
    return null;
  }
}

/**
 * Reprise au bon endroit après une reconnexion : la dernière page ouverte est retenue
 * (par profil) ; à l'arrivée sur le tableau de bord, un message propose d'y retourner.
 */
export function useLastPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const path = location.pathname + location.search;

  // Une seule proposition par session, à l'arrivée sur le tableau de bord
  useEffect(() => {
    if (location.pathname !== PATHS.app.dashboard) return;
    try {
      if (sessionStorage.getItem(offeredKey())) return;
      sessionStorage.setItem(offeredKey(), "1");
    } catch { return; }
    const last = readLastPage();
    if (!last || last.path === PATHS.app.dashboard) return;
    const section = SECTIONS.find(([prefix]) => last.path.startsWith(prefix));
    toast(t("lastPage.title"), {
      id: "last-page",
      description: last.title || (section ? t(section[1]) : undefined),
      duration: 10000,
      action: { label: t("lastPage.action"), onClick: () => navigate(last.path) },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Retient la page affichée (son titre arrive après le chargement)
  useEffect(() => {
    const save = () => {
      const heading = document.querySelector("main h1")?.textContent?.trim();
      try {
        localStorage.setItem(storeKey(), JSON.stringify({ path, title: heading?.slice(0, 80) || null, at: Date.now() }));
      } catch { /* rien */ }
    };
    save();
    const timer = setTimeout(save, 1500);
    return () => clearTimeout(timer);
  }, [path]);
}
