import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { SYNC_DONE_EVENT } from "@/config/events";
import { startAutoSync, triggerAutoSync, getAutoSyncStatus } from "@/services/autoSync.service";

const POLL_MS = 10_000;

/**
 * Active la synchronisation automatique tant que l'utilisateur est connecté, la déclenche aux
 * bons moments (retour de Moodle, retour du réseau, retour sur l'onglet) et renvoie son état.
 * À monter UNE seule fois (Navbar) ; l'état est passé aux composants d'affichage.
 *
 * @param {{ onSynced?: () => void }} [options] onSynced : appelé après chaque synchro automatique réussie
 */
export function useAutoSync({ onSynced } = {}) {
  const { isAuthenticated, isMoodleOnline } = useAuth();
  const [status, setStatus] = useState(null);
  const wasMoodleOnline = useRef(isMoodleOnline);
  const lastSuccess = useRef(null);
  const onSyncedRef = useRef(onSynced);

  // Toujours appeler la dernière version du callback (mise à jour hors du rendu)
  useEffect(() => {
    onSyncedRef.current = onSynced;
  }, [onSynced]);

  // Activation + suivi de l'état (le suivi sert aussi de battement)
  useEffect(() => {
    if (!isAuthenticated) {
      lastSuccess.current = null;
      return undefined;
    }
    let cancelled = false;

    const refresh = async () => {
      try {
        const s = await getAutoSyncStatus();
        if (cancelled) return;
        setStatus({ ...s, connectionError: false });
        // Une synchro automatique vient de se terminer : les pages rechargent leurs données
        if (s?.lastSuccessAt && lastSuccess.current !== null && s.lastSuccessAt !== lastSuccess.current) {
          window.dispatchEvent(new Event(SYNC_DONE_EVENT));
          onSyncedRef.current?.();
        }
        lastSuccess.current = s?.lastSuccessAt ?? lastSuccess.current ?? 0;
        } catch {
          if (!cancelled) {
            setStatus((current) => ({ ...current, active: current?.active ?? true, connectionError: true }));
          }
      }
    };

    startAutoSync().then(refresh).catch(() => {
        if (!cancelled) {
          setStatus((current) => ({ ...current, active: current?.active ?? true, connectionError: true }));
        }
    });
    const timer = setInterval(refresh, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [isAuthenticated]);

  // Moodle redevient joignable : synchro complète
  useEffect(() => {
    if (isAuthenticated && isMoodleOnline && !wasMoodleOnline.current) {
      triggerAutoSync("online").catch(() => {});
    }
    wasMoodleOnline.current = isMoodleOnline;
  }, [isAuthenticated, isMoodleOnline]);

  // Réseau du navigateur revenu / retour sur l'onglet
  useEffect(() => {
    if (!isAuthenticated) return undefined;
    const onOnline = () => triggerAutoSync("online").catch(() => {});
    const onVisible = () => {
      if (document.visibilityState === "visible") triggerAutoSync("focus").catch(() => {});
    };
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [isAuthenticated]);

  // Déconnecté : aucun état à afficher
  return isAuthenticated ? status : null;
}
