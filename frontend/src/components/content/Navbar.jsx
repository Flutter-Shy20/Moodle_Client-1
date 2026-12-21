// components/Navbar.tsx
import { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { PATHS } from "@/router/paths";
import {
  NavigationMenu,
  NavigationMenuItem,
  NavigationMenuList,
  NavigationMenuLink,
} from "@/components/ui/navigation-menu";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { RefreshCw, ChevronDown, User as UserIcon, LogOut, Loader2, AlertCircle, CheckCircle2, Settings } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import MainLogo from "@/components/custom/MainLogo";
import { getLocalUser } from "@/utils/api.utils";
import { startSync, subscribeSyncProgress } from "@/services/sync.service";
import { toast } from "sonner";
import { useUserRole } from "@/hooks";
import LanguagePicker from "@/components/simple/LanguagePicker";
import ThemePicker from "@/components/simple/ThemePicker";

import SyncStatusWidget from "@/components/simple/SyncStatusWidget";

function initialsFrom(name) {
  if (!name) return "?";
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function avatarColorFrom(name) {
  if (!name) return "from-primary/60 to-primary";
  const colors = [
    "from-sky-400 to-sky-600",
    "from-emerald-400 to-emerald-600",
    "from-violet-400 to-violet-600",
    "from-orange-400 to-orange-600",
    "from-rose-400 to-rose-600",
    "from-cyan-400 to-cyan-600"
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return colors[Math.abs(hash) % colors.length];
}

export function Navbar() {
  const { t } = useTranslation();
  const { role } = useUserRole();
  const navigate = useNavigate();
  const location = useLocation();
  const { logout, isMoodleOnline, refreshUser } = useAuth();
  const user = getLocalUser() || {};
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncProgress, setSyncProgress] = useState(0);
  const [syncMessage, setSyncMessage] = useState("");
  const [syncPhase, setSyncPhase] = useState("");
  const [syncError, setSyncError] = useState(null);

  const [lastSync, setLastSync] = useState(() => localStorage.getItem("moodle_last_sync") || null);

  const [browserOnline, setBrowserOnline] = useState(navigator.onLine);

  useEffect(() => {
    const goOnline = () => setBrowserOnline(true);
    const goOffline = () => setBrowserOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  const goToHome = () => navigate(PATHS.app.dashboard);
  const goToEvaluations = () => navigate(PATHS.app.assignment);
  const goToProfile = () => navigate(PATHS.app.profile);
  const goToSettings = () => navigate(PATHS.app.settings);
  const goToLogin = () => navigate(PATHS.auth.login);
  const goToCourse = () => navigate(PATHS.app.course);
  const goToMediatheque = () => navigate(PATHS.app.mediatheque);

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
            const now = new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
            localStorage.setItem("moodle_last_sync", now);
            setLastSync(now);

            setIsSyncing(false);
            setSyncProgress(0);
            setSyncMessage("");
            setSyncPhase("");
          }, 2500);
          unsubscribe();
        },
        onError: (err) => {
          setSyncError(err?.message || t("nav.syncUnknownError"));
          setSyncPhase("ERROR");
          setIsSyncing(false);
          toast.error(t("nav.syncError"), { description: err?.message || t("nav.syncErrorLater") });
          unsubscribe();
        }
      });
    } catch (error) {
      setSyncError(error?.message || t("nav.syncUnknownError"));
      setSyncPhase("ERROR");
      toast.error(t("nav.syncStartError"), { description: error?.message || t("nav.syncUnknownError") });
      setIsSyncing(false);
    }
  };

  const isActiveRoute = (path) => location.pathname === path;
  const navLinkClass = (active) =>
    `px-3.5 py-2 text-sm font-medium rounded-lg cursor-pointer transition-all ${
      active
        ? "text-accent-foreground bg-accent shadow-sm ring-1 ring-primary/20"
        : "text-muted-foreground hover:text-foreground hover:bg-muted"
    }`;

  return (
    <div className="flex flex-col relative z-50">
      <nav className="w-full bg-card/95 backdrop-blur border-b border-border px-6 py-3 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-8">
          <div
            className="flex items-center cursor-pointer transition-transform hover:scale-[1.02] active:scale-95"
            onClick={goToHome}
          >
            <MainLogo size={24} />
          </div>

          <NavigationMenu>
            <NavigationMenuList className="flex gap-1.5">
              <NavigationMenuItem>
                <NavigationMenuLink onClick={goToHome} className={navLinkClass(isActiveRoute(PATHS.app.dashboard))}>
                  {t("nav.dashboard")}
                </NavigationMenuLink>
              </NavigationMenuItem>
              <NavigationMenuItem>
                <NavigationMenuLink onClick={goToCourse} className={navLinkClass(isActiveRoute(PATHS.app.course))}>
                  {t("nav.courses")}
                </NavigationMenuLink>
              </NavigationMenuItem>
              <NavigationMenuItem>
                <NavigationMenuLink onClick={goToEvaluations} className={navLinkClass(isActiveRoute(PATHS.app.assignment))}>
                  {t("nav.assignments")}
                </NavigationMenuLink>
              </NavigationMenuItem>
              <NavigationMenuItem>
                <NavigationMenuLink onClick={goToMediatheque} className={navLinkClass(isActiveRoute(PATHS.app.mediatheque))}>
                  {t("nav.mediatheque")}
                </NavigationMenuLink>
              </NavigationMenuItem>
            </NavigationMenuList>
          </NavigationMenu>
        </div>

        <div className="flex items-center gap-3">
          
          <SyncStatusWidget lastSync={lastSync} />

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
            title={isSyncing ? t("nav.syncing") : t("nav.sync")}
          >
            <RefreshCw className={`h-4 w-4 flex-shrink-0 ${isSyncing ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline-block">
              {isSyncing ? t("nav.syncing") : t("nav.sync")}
            </span>
          </Button>

          <div className="h-6 w-px bg-border hidden sm:block"></div>

          <div className="hidden md:flex items-center gap-1">
            <ThemePicker />
            <LanguagePicker />
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                title={browserOnline ? "Connexion internet active" : "Aucune connexion internet"}
                className={`flex items-center gap-2.5 text-sm text-foreground hover:bg-muted px-2 pl-3 py-1.5 h-auto rounded-full transition-all ${
                  browserOnline
                    ? "ring-2 ring-emerald-500 hover:ring-emerald-400"
                    : "ring-2 ring-zinc-400/70 hover:ring-zinc-400"
                }`}
              >  
                <span className="font-medium hidden md:block">{user.name || t("common.user")}</span>
                <div className={`flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-linear-to-br shadow-inner ${avatarColorFrom(user.name)}`}>
                  <span className="text-xs font-bold text-white">{initialsFrom(user.name)}</span>
                </div>
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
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
              <div className="md:hidden px-2 py-2 flex items-center gap-2">
                <ThemePicker />
                <LanguagePicker />
              </div>
              <DropdownMenuSeparator className="md:hidden bg-border" />
              <DropdownMenuItem onClick={goToProfile} className="cursor-pointer gap-2 py-2 text-foreground focus:bg-accent focus:text-accent-foreground rounded-md">
                <UserIcon className="h-4 w-4" />
                <span>{t("nav.profile")}</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={goToSettings} className="cursor-pointer gap-2 py-2 text-foreground focus:bg-accent focus:text-accent-foreground rounded-md">
                <Settings className="h-4 w-4" />
                <span>{t("settings.title")}</span>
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

      <div
        className={`w-full transition-all duration-500 ease-in-out border-b ${
          syncPhase === "ERROR"
            ? "bg-destructive/10 border-destructive/20"
            : syncPhase === "COMPLETE"
            ? "bg-success/10 border-success/20"
            : "bg-secondary/60 border-border"
        } ${isSyncing ? "max-h-24 py-3 opacity-100 visible" : "max-h-0 py-0 opacity-0 invisible border-b-0"}`}
      >
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-6">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              {syncPhase === "ERROR" ? (
                <AlertCircle className="h-5 w-5 text-destructive flex-shrink-0" />
              ) : syncPhase === "COMPLETE" ? (
                <CheckCircle2 className="h-5 w-5 text-success flex-shrink-0" />
              ) : (
                <Loader2 className="h-5 w-5 text-primary animate-spin flex-shrink-0" />
              )}

              {syncPhase && syncPhase !== "ERROR" && (
                <span className={`px-2.5 py-1 rounded-md text-xs font-semibold uppercase tracking-wide transition-all duration-300 ${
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

              <span className={`text-sm font-medium transition-colors duration-300 ${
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
    </div>
  );
}
