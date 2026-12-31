import { useEffect, useRef, useState } from "react";
import { NavLink, useNavigate, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { PATHS } from "@/router/paths";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import {
  RefreshCw, ChevronDown, User as UserIcon, LogOut, Loader2, AlertCircle, CheckCircle2, Settings,
  Menu, X, LayoutDashboard, BookOpen, ClipboardList, FolderOpen, Search, History, ScrollText, NotebookPen, Keyboard,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import MainLogo from "@/components/custom/MainLogo";
import { getLocalUser } from "@/utils/api.utils";
import { startSync, subscribeSyncProgress } from "@/services/sync.service";
import { toast } from "sonner";
import { useUserRole } from "@/hooks";
import LanguagePicker from "@/components/simple/LanguagePicker";
import ThemePicker from "@/components/simple/ThemePicker";
import SyncStatusBadge from "@/components/simple/SyncStatusBadge";
import { useAutoSync } from "@/hooks/useAutoSync";
import { SYNC_DONE_EVENT, SYNC_FAILED_EVENT, SYNC_REQUEST_EVENT } from "@/config/events";
import { avatarColorFrom, initialsFrom } from "@/utils/avatar";
import { notifyError } from "@/utils/errors";
import GlobalSearch from "@/components/search/GlobalSearch";
import Hint, { ShortcutKeys } from "@/components/simple/Hint";
import ShortcutsDialog from "@/components/shortcuts/ShortcutsDialog";
import { useGlobalShortcuts } from "@/hooks/useGlobalShortcuts";
import { useTheme } from "@/context/ThemeContext";
import { ariaShortcut } from "@/utils/shortcuts";

// Liens principaux, partagés entre la barre (desktop) et le menu mobile.
// `end` : le tableau de bord (/app) n'est actif que sur sa propre page.
const NAV_ITEMS = [
  { to: PATHS.app.dashboard,   labelKey: "nav.dashboard",   Icon: LayoutDashboard, end: true },
  { to: PATHS.app.course,      labelKey: "nav.courses",     Icon: BookOpen },
  { to: PATHS.app.assignment,  labelKey: "nav.assignments", Icon: ClipboardList },
  { to: PATHS.app.mediatheque, labelKey: "nav.mediatheque", Icon: FolderOpen },
];



export function Navbar() {
  const { t } = useTranslation();
  const { role } = useUserRole();
  const navigate = useNavigate();
  const location = useLocation();
  const { logout, isMoodleOnline, refreshUser } = useAuth();
  const user = getLocalUser() || {};
  // Synchronisation automatique : activée ici (une seule fois), état affiché par les badges
  const autoSync = useAutoSync({ onSynced: () => refreshUser?.().catch(() => {}) });
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncProgress, setSyncProgress] = useState(0);
  const [syncMessage, setSyncMessage] = useState("");
  const [syncPhase, setSyncPhase] = useState("");
  const [syncError, setSyncError] = useState(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const [helpOpen, setHelpOpen] = useState(false);
  const { setTheme } = useTheme();

  // Ferme le menu mobile à chaque changement de page.
  const [lastPath, setLastPath] = useState(location.pathname);
  if (lastPath !== location.pathname) {
    setLastPath(location.pathname);
    setMobileOpen(false);
  }

  // Ferme le menu mobile avec la touche Échap.
  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e) => { if (e.key === "Escape") setMobileOpen(false); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  const goToHome = () => navigate(PATHS.app.dashboard);
  const goToProfile = () => navigate(PATHS.app.profile);
  const goToSettings = () => navigate(PATHS.app.settings);
  const goToSync = () => navigate(PATHS.app.sync);
  const goToNotes = () => navigate(PATHS.app.notes);
  const goToActivity = () => navigate(PATHS.app.activity);
  const goToLogin = () => navigate(PATHS.auth.login);

  const roleLabel = role === "teacher" ? t("nav.teacher") : role === "admin" ? t("nav.admin") : t("nav.student");

  const handleSync = async () => {
    if (!isMoodleOnline) {
      toast.error(t("nav.offlineMode"), { description: t("nav.syncRequired") });
      return;
    }

    try {
      setIsSyncing(true);
      setSyncProgress(0);
      setSyncMessage(t("nav.status.inProgress"));
      setSyncPhase("INIT");
      setSyncError(null);

      const result = await startSync();

      if (!result?.syncId) {
        throw new Error(t("nav.noSyncId"));
      }

      const unsubscribe = subscribeSyncProgress(result.syncId, {
        onProgress: (data) => {
          if (data.phase) {
            setSyncPhase(data.phase);

            if (data.progress !== undefined) {
              setSyncProgress((prev) => {
                const diff = data.progress - prev;
                if (Math.abs(diff) > 10) return prev + diff * 0.3;
                return data.progress;
              });
            }

            if (data.phase === "INIT") {
              const statusMessages = {
                checking_server: t("nav.status.checkingServer"),
                fetching_server_time: t("nav.status.fetchingServerTime"),
                ready: t("nav.status.ready"),
              };
              setSyncMessage(statusMessages[data.status] || t("nav.phases.init"));
            } else if (data.phase === "PUSH") {
              setSyncMessage(data.message || t("nav.status.pushing", { count: data.pushed || 0 }));
            } else if (data.phase === "PULL") {
              setSyncMessage(data.message || t("nav.status.pulling", { count: data.pulled || 0 }));
            } else {
              setSyncMessage(data.message || t("nav.status.inProgress"));
            }
          }
        },
        onComplete: (result) => {
          // Le rôle a pu être recalculé par la synchro (ex : promu enseignant)
          refreshUser?.().catch(() => {});
          window.dispatchEvent(new Event(SYNC_DONE_EVENT));
          setSyncPhase("COMPLETE");
          setSyncProgress(100);
          const pushErrors = result?.errors ?? [];
          if (pushErrors.length > 0) {
            // Des modifications locales n'ont pas pu être envoyées : elles restent en attente
            // et seront retentées à la prochaine synchro
            console.warn("[SSE] Éléments non envoyés à Moodle :", pushErrors);
            setSyncMessage(t("nav.syncPartial"));
            toast.warning(t("nav.syncPartialTitle", { count: pushErrors.length }), {
              description: t("nav.syncPartialDesc", {
                error: pushErrors[0].error,
                more: pushErrors.length > 1 ? t("nav.syncPartialMore") : "",
              }),
              duration: 10000,
            });
          } else {
            setSyncMessage(t("nav.syncDone"));
            toast.success(t("nav.syncDone"), {
              description: t("nav.syncDoneDesc")
            });
          }
          setTimeout(() => {
            setIsSyncing(false);
            setSyncProgress(0);
            setSyncMessage("");
            setSyncPhase("");
          }, 2500);
          unsubscribe();
        },
        onError: (err) => {
          window.dispatchEvent(new Event(SYNC_FAILED_EVENT));
          setSyncError(err?.message || t("nav.syncUnknownError"));
          setSyncPhase("ERROR");
          setIsSyncing(false);
          notifyError(err, t("nav.syncError"));
          unsubscribe();
        }
      });
    } catch (error) {
      // 409 : une synchro (souvent automatique) tourne déjà, ce n'est pas une erreur
      if (error?.status === 409) {
        toast.info(t("nav.auto.alreadyRunning"));
        setSyncPhase("");
        setIsSyncing(false);
        return;
      }
      setSyncError(error?.message || t("nav.syncUnknownError"));
      setSyncPhase("ERROR");
      notifyError(error, t("nav.syncStartError"));
      setIsSyncing(false);
    }
  };

  const desktopLinkClass = ({ isActive }) =>
    `px-2.5 xl:px-3.5 py-2 text-sm font-medium whitespace-nowrap rounded-lg transition-colors ${
      isActive
        ? "text-accent-foreground bg-accent shadow-sm ring-1 ring-primary/25"
        : "text-muted-foreground hover:text-foreground hover:bg-muted"
    }`;

  const mobileLinkClass = ({ isActive }) =>
    `flex items-center gap-3 px-3 py-3 rounded-lg text-base font-medium transition-colors ${
      isActive
        ? "bg-accent text-accent-foreground"
        : "text-foreground hover:bg-muted"
    }`;


  // Une page (ex. « Synchronisation ») peut demander une synchro : on la lance ici,
  // pour garder une seule barre de progression.
  const handleSyncRef = useRef(handleSync);
  handleSyncRef.current = handleSync;
  useEffect(() => {
    const onRequest = () => { if (!isSyncing) handleSyncRef.current(); };
    window.addEventListener(SYNC_REQUEST_EVENT, onRequest);
    return () => window.removeEventListener(SYNC_REQUEST_EVENT, onRequest);
  }, [isSyncing]);

  // Raccourcis valables partout : Ctrl+K, synchro, thème, « ? », « G puis … »
  useGlobalShortcuts({
    onSearch: () => setSearchOpen((o) => !o),
    onSync: () => { if (!isSyncing) handleSyncRef.current(); },
    onTheme: () => setTheme(document.documentElement.classList.contains("dark") ? "light" : "dark"),
    onHelp: () => setHelpOpen(true),
  });
  return (
    <div className="flex flex-col relative z-50">
      <nav className="w-full h-16 bg-card/95 backdrop-blur border-b border-border px-4 sm:px-6 flex items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-2 lg:gap-4 xl:gap-8 min-w-0">
          {/* Bouton du menu mobile */}
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden -ml-2"
            onClick={() => setMobileOpen((open) => !open)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav"
            aria-label={mobileOpen ? t("nav.closeMenu") : t("nav.openMenu")}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>

          <button
            type="button"
            className="flex items-center transition-transform hover:scale-[1.02] active:scale-95"
            onClick={goToHome}
            aria-label={t("nav.dashboard")}
          >
            <MainLogo size={24} />
          </button>

          {/* Liens desktop */}
          <div className="hidden lg:flex items-center gap-0.5 xl:gap-1.5">
            {NAV_ITEMS.map(({ to, labelKey, end }) => (
              <NavLink key={to} to={to} end={end} className={desktopLinkClass}>
                {t(labelKey)}
              </NavLink>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {/* Recherche globale : champ factice sur grand écran, icône sinon */}
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label={t("search.open")}
            aria-keyshortcuts={ariaShortcut("search")}
            className="hidden 2xl:flex h-9 w-56 items-center gap-2 rounded-lg border border-border bg-muted/60 pl-3 pr-1.5 text-sm text-muted-foreground transition-colors hover:border-primary/40 hover:bg-muted"
          >
            <Search className="h-4 w-4" />
            <span className="flex-1 text-left">{t("search.short")}</span>
            <ShortcutKeys id="search" className="text-muted-foreground" />
          </button>
          <Hint label={t("search.open")} shortcut="search">
            <Button
              variant="ghost"
              size="icon"
              className="2xl:hidden rounded-full"
              onClick={() => setSearchOpen(true)}
              aria-label={t("search.open")}
              aria-keyshortcuts={ariaShortcut("search")}
            >
              <Search className="h-5 w-5" />
            </Button>
          </Hint>

          {/* En ligne / hors ligne : texte dès la tablette, détail complet dans le menu mobile */}
          <SyncStatusBadge className="hidden sm:inline-flex" autoSync={autoSync} />
          <Hint label={isSyncing ? t("nav.syncing") : t("nav.sync")} shortcut="sync">
          <Button
            variant={isSyncing ? "secondary" : "default"}
            className={`flex items-center gap-2 text-sm font-medium transition-all shadow-sm min-w-fit whitespace-nowrap ${
              isSyncing
                ? syncPhase === "ERROR"
                  ? "bg-destructive/10 text-destructive hover:bg-destructive/15 border border-destructive/20"
                  : "bg-secondary text-secondary-foreground hover:bg-secondary/80 border border-border"
                : "bg-primary text-primary-foreground hover:bg-primary/90"
            }`}
            onClick={handleSync}
            disabled={isSyncing}
            aria-label={isSyncing ? t("nav.syncing") : t("nav.sync")}
            aria-keyshortcuts={ariaShortcut("sync")}
          >
            <RefreshCw className={`h-4 w-4 flex-shrink-0 ${isSyncing ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline-block">
              {isSyncing ? t("nav.syncing") : t("nav.sync")}
            </span>
          </Button>
          </Hint>

          <div className="h-6 w-px bg-border hidden xl:block"></div>

          <div className="hidden lg:flex items-center gap-1">
            <ThemePicker />
            <LanguagePicker />
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" aria-label={t("nav.userMenu")} className="flex items-center gap-2 md:gap-2.5 text-sm text-foreground hover:bg-muted p-1 md:pl-3 md:pr-2 md:py-1.5 h-auto rounded-full ring-1 ring-border transition-all hover:ring-primary/30">
                <span className="font-medium hidden xl:block">{user.name || t("common.user")}</span>
                <div className={`flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-linear-to-br shadow-inner ${avatarColorFrom(user.name)}`}>
                  {user.avatar
                    ? <img src={user.avatar} alt="" className="h-full w-full object-cover" />
                    : <span className="text-xs font-bold text-white">{initialsFrom(user.name)}</span>}
                </div>
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground hidden sm:block" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 p-1 relative z-[100] bg-popover border-border shadow-xl rounded-xl">
              <DropdownMenuLabel className="font-normal px-2.5 py-2.5">
                <div className="flex flex-col space-y-1">
                  <p className="text-sm font-medium leading-none text-foreground">{user.name || t("common.user")}</p>
                  <p className="text-xs leading-none text-muted-foreground">{user.email || user.username || t("common.connected")}</p>
                  <p className="text-xs leading-none text-muted-foreground">{roleLabel}</p>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator className="bg-border" />
              <DropdownMenuItem onClick={goToProfile} className="cursor-pointer gap-2 py-2 text-foreground focus:bg-accent focus:text-accent-foreground rounded-md">
                <UserIcon className="h-4 w-4" />
                <span>{t("nav.profile")}</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={goToNotes} className="cursor-pointer gap-2 py-2 text-foreground focus:bg-accent focus:text-accent-foreground rounded-md">
                <NotebookPen className="h-4 w-4" />
                <span>{t("notes.pageTitle")}</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={goToSync} className="cursor-pointer gap-2 py-2 text-foreground focus:bg-accent focus:text-accent-foreground rounded-md">
                <History className="h-4 w-4" />
                <span>{t("syncPage.title")}</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={goToActivity} className="cursor-pointer gap-2 py-2 text-foreground focus:bg-accent focus:text-accent-foreground rounded-md">
                <ScrollText className="h-4 w-4" />
                <span>{t("activity.pageTitle")}</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={goToSettings} className="cursor-pointer gap-2 py-2 text-foreground focus:bg-accent focus:text-accent-foreground rounded-md">
                <Settings className="h-4 w-4" />
                <span>{t("settings.title")}</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setHelpOpen(true)} className="cursor-pointer gap-2 py-2 text-foreground focus:bg-accent focus:text-accent-foreground rounded-md">
                <Keyboard className="h-4 w-4" />
                <span className="flex-1">{t("shortcuts.title")}</span>
                <ShortcutKeys id="help" className="text-muted-foreground" />
              </DropdownMenuItem>
              <DropdownMenuSeparator className="bg-border" />
              <DropdownMenuItem onClick={() => { logout(); goToLogin(); }} className="cursor-pointer gap-2 py-2 text-destructive focus:bg-destructive/10 focus:text-destructive rounded-md">
                <LogOut className="h-4 w-4" />
                <span>{t("nav.logout")}</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </nav>

      {/* Menu mobile : liens principaux + thème et langue */}
      {!isMoodleOnline && !mobileOpen && (
        <div className="sm:hidden bg-warning/10 border-b border-warning/30 px-4 py-1.5 text-xs font-semibold text-warning">
          {t("nav.offlineMode")}
        </div>
      )}
      {mobileOpen && (
        <div
          id="mobile-nav"
          className="lg:hidden border-b border-border bg-card shadow-lg animate-in slide-in-from-top-2 fade-in duration-200"
        >
          <div className="flex flex-col gap-1 p-3">
            {NAV_ITEMS.map(({ to, labelKey, Icon, end }) => (
              <NavLink key={to} to={to} end={end} className={mobileLinkClass}>
                <Icon className="h-5 w-5 text-muted-foreground" />
                {t(labelKey)}
              </NavLink>
            ))}
          </div>
          <div className="border-t border-border px-4 py-3">
            <SyncStatusBadge full className="inline-flex" autoSync={autoSync} />
          </div>
          <div className="flex items-center gap-2 border-t border-border px-4 py-3">
            <ThemePicker />
            <LanguagePicker />
          </div>
        </div>
      )}

      <div
        className={`w-full transition-all duration-500 ease-in-out border-b ${
          syncPhase === "ERROR"
            ? "bg-destructive/10 border-destructive/20"
            : syncPhase === "COMPLETE"
            ? "bg-success/10 border-success/20"
            : "bg-secondary/60 border-border"
        } ${isSyncing ? "max-h-24 py-3 opacity-100 visible" : "max-h-0 py-0 opacity-0 invisible border-b-0"}`}
      >
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 sm:px-6">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              {syncPhase === "ERROR" ? (
                <AlertCircle className="h-5 w-5 text-destructive flex-shrink-0" />
              ) : syncPhase === "COMPLETE" ? (
                <CheckCircle2 className="h-5 w-5 text-success flex-shrink-0" />
              ) : (
                <Loader2 className="h-5 w-5 text-primary animate-spin flex-shrink-0" />
              )}

              {syncPhase && syncPhase !== "ERROR" && (
                <span className={`hidden sm:inline-block px-2.5 py-1 rounded-md text-xs font-semibold uppercase tracking-wide transition-all duration-300 ${
                  syncPhase === "INIT" ? "bg-info/15 text-info" :
                  syncPhase === "PUSH" ? "bg-primary/15 text-primary" :
                  syncPhase === "PULL" ? "bg-warning/15 text-warning" :
                  "bg-success/15 text-success"
                }`}>
                  {syncPhase === "INIT" ? t("nav.phases.init") :
                   syncPhase === "PUSH" ? t("nav.phases.push") :
                   syncPhase === "PULL" ? t("nav.phases.pull") :
                   t("nav.phases.done")}
                </span>
              )}

              <span className={`text-sm font-medium truncate transition-colors duration-300 ${
                syncPhase === "ERROR"
                  ? "text-destructive"
                  : syncPhase === "COMPLETE"
                  ? "text-success"
                  : "text-foreground"
              }`}>
                {syncError || syncMessage || t("nav.status.inProgress")}
              </span>
            </div>

            <span className={`text-sm font-bold tabular-nums transition-colors duration-300 flex-shrink-0 ${
              syncPhase === "ERROR" ? "text-destructive" :
              syncPhase === "COMPLETE" ? "text-success" :
              "text-primary"
            }`}>
              {syncProgress.toFixed(0)}%
            </span>
          </div>

          <div className="w-full h-2 rounded-full bg-muted overflow-hidden shadow-inner border border-border/60">
            <div
              className={`h-full rounded-full transition-all duration-200 ease-out ${
                syncPhase === "ERROR"
                  ? "bg-destructive"
                  : syncPhase === "COMPLETE"
                  ? "bg-success"
                  : "bg-primary"
              }`}
              style={{ width: `${syncProgress}%` }}
            />
          </div>
        </div>
      </div>
      <GlobalSearch open={searchOpen} onOpenChange={setSearchOpen} />
      <ShortcutsDialog open={helpOpen} onOpenChange={setHelpOpen} />
    </div>
  );
}
