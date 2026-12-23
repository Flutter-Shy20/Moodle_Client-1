import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Plus, User, GraduationCap, Shield, Clock, ArrowRight } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import LoginProfileDialog from "@/components/auth/LoginProfileDialog";
import CreateProfileDialog from "@/components/auth/CreateProfileDialog";
import MainLogo from "@/components/custom/MainLogo";
import ThemePicker from "@/components/simple/ThemePicker";
import LanguagePicker from "@/components/simple/LanguagePicker";

function formatLastLogin(value, t, locale) {
  if (!value) return t("profileSelection.neverConnected");

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return t("common.unknownDate");

  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays <= 0) return t("profileSelection.today");
  if (diffDays === 1) return t("profileSelection.yesterday");
  if (diffDays < 7) return t("profileSelection.daysAgo", { count: diffDays });

  return date.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
}

function roleMeta(role, t) {
  // La liste publique des profils ne donne plus le rôle (confidentialité) :
  // sans rôle connu, on n'affiche pas de badge plutôt qu'un « Étudiant » faux.
  if (!role) return null;
  if (role === "TEACHER") {
    return { label: t("profileSelection.roles.teacher"), Icon: GraduationCap };
  }
  if (role === "ADMIN") {
    return { label: t("profileSelection.roles.admin"), Icon: Shield };
  }
  return { label: t("profileSelection.roles.student"), Icon: User };
}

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
    "from-[#4FA3D1] to-[#1E78B5]",
    "from-emerald-400 to-emerald-600",
    "from-violet-400 to-violet-600",
    "from-amber-400 to-amber-600",
    "from-rose-400 to-rose-600",
    "from-cyan-400 to-cyan-600"
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return colors[Math.abs(hash) % colors.length];
}

function ProfileCard({ profile, onSelect, t, locale }) {
  const meta = roleMeta(profile.role, t);
  const colorClasses = avatarColorFrom(profile.name);

  return (
    <Card
      className="group cursor-pointer border-transparent bg-card shadow-sm transition-all duration-300 hover:-translate-y-2 hover:shadow-xl ring-1 ring-border/60 hover:ring-primary/40 overflow-hidden w-full sm:w-[260px] shrink-0"
      onClick={onSelect}
    >
      <div className="h-16 w-full bg-linear-to-b from-primary/10 to-transparent"></div>
      <CardContent className="flex min-h-[220px] flex-col items-center gap-4 px-6 pb-6 pt-0 text-center">
        <div className="relative -mt-10">
          <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full bg-card shadow-md ring-4 ring-card transition-all group-hover:ring-primary/10">
            <div className={`flex h-full w-full items-center justify-center bg-linear-to-br ${colorClasses}`}>
              <span className="text-2xl font-bold text-white">{initialsFrom(profile.name)}</span>
            </div>
          </div>
          {meta && (
            <Badge variant="secondary" className="absolute -bottom-2 left-1/2 -translate-x-1/2 gap-1 whitespace-nowrap text-[10px] font-semibold bg-card shadow-sm ring-1 ring-border">
              <meta.Icon className="h-3 w-3 text-primary" />
              {meta.label}
            </Badge>
          )}
        </div>

        <div className="mt-2 text-center w-full">
          <h3 className="truncate px-2 font-bold text-foreground transition-colors group-hover:text-primary">{profile.name}</h3>
          <p className="truncate text-xs font-medium text-muted-foreground">@{profile.username}</p>
        </div>

        <div className="mt-auto flex w-full items-center justify-center gap-1.5 rounded-lg bg-muted py-2 text-xs font-medium text-muted-foreground transition-colors group-hover:bg-accent group-hover:text-accent-foreground">
          <Clock className="h-3.5 w-3.5" />
          <span>{formatLastLogin(profile.lastLoginAt, t, locale)}</span>
        </div>
      </CardContent>
    </Card>
  );
}

function AddProfileCard({ onClick, disabled, t }) {
  return (
    <Card
      className={`group border-dashed border-2 bg-muted/50 shadow-none transition-all duration-300 w-full sm:w-[260px] shrink-0 ${!disabled ? "cursor-pointer hover:-translate-y-2 hover:border-primary/40 hover:bg-card hover:shadow-xl" : "opacity-60 grayscale cursor-not-allowed"}`}
      onClick={!disabled ? onClick : undefined}
    >
      <CardContent className="flex h-full min-h-[260px] flex-col items-center justify-center gap-4 p-6 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-card shadow-sm ring-1 ring-border transition-transform group-hover:scale-110 group-hover:shadow-md group-hover:ring-primary/20">
          <Plus className="h-8 w-8 text-muted-foreground transition-colors group-hover:text-primary" />
        </div>
        <div>
          <h3 className="font-bold text-foreground transition-colors group-hover:text-primary">{t("profileSelection.newProfile")}</h3>
          <p className="mt-1 text-xs font-medium text-muted-foreground">
            {disabled ? t("profileSelection.internetRequired") : t("profileSelection.connectMoodle")}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

export default function ProfileSelectionScreen() {
  const { profiles, isOnline, refreshProfiles } = useAuth();
  const [selectedProfile, setSelectedProfile] = useState(null);
  const [openLogin, setOpenLogin] = useState(false);
  const [openCreate, setOpenCreate] = useState(false);
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const locale = i18n.language?.startsWith("fr") ? "fr-FR" : "en-US";

  const sortedProfiles = useMemo(
    () => [...profiles].sort((a, b) => new Date(b.lastLoginAt || 0) - new Date(a.lastLoginAt || 0)),
    [profiles]
  );

  const onSelectProfile = (profile) => {
    setSelectedProfile(profile);
    setOpenLogin(true);
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="relative w-full overflow-hidden bg-primary/95 pb-16 pt-8 text-primary-foreground shadow-lg md:rounded-b-[3rem] rounded-b-[2rem]">
        <div className="absolute -left-10 -top-10 h-64 w-64 rounded-full bg-white/5 blur-3xl"></div>
        <div className="absolute right-0 top-10 h-80 w-80 rounded-full bg-white/10 blur-3xl"></div>

        <div className="relative mx-auto flex max-w-6xl flex-col gap-8 px-6">
          <div className="flex flex-col items-center justify-between gap-6 sm:flex-row">
            <div className="flex items-center gap-4 rounded-2xl bg-white/10 p-3 pr-6 text-primary-foreground shadow-inner backdrop-blur-md ring-1 ring-white/20">
              <div className="rounded-xl bg-card p-1.5 flex items-center justify-center">
                <MainLogo size={28} />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight">{t("profileSelection.who")}</h1>
                <p className="text-xs text-primary-foreground/80 font-medium">{t("profileSelection.subtitle")}</p>
              </div>
            </div>

            <div className="flex w-full flex-col items-stretch gap-3 sm:w-auto sm:flex-row sm:items-center">
              <div className="flex items-center gap-2 rounded-full bg-white/10 px-2 py-1.5 ring-1 ring-white/20 backdrop-blur-md">
                <ThemePicker />
                <LanguagePicker />
              </div>
              <Button
                variant="secondary"
                className="group rounded-full bg-card font-semibold text-primary hover:bg-muted hover:shadow-md"
                onClick={() => navigate("/")}
              >
                <User className="mr-2 h-4 w-4" />
                {t("common.home")}
                <ArrowRight className="ml-2 h-4 w-4 opacity-70 transition-transform group-hover:translate-x-1" />
              </Button>
            </div>
          </div>

          <div className="mt-4 text-center">
            <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl text-primary-foreground">
              {t("profileSelection.hello")}
            </h2>
            <p className="mx-auto mt-3 max-w-lg text-primary-foreground/90 sm:text-base">
              {t("profileSelection.subtitle")}
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-6 pb-20 pt-10 sm:-mt-10 sm:pt-0 relative z-10">
        <div className="flex flex-wrap items-stretch justify-center gap-5">
          {sortedProfiles.map((profile) => (
            <ProfileCard key={profile.id} profile={profile} onSelect={() => onSelectProfile(profile)} t={t} locale={locale} />
          ))}

          <AddProfileCard onClick={() => setOpenCreate(true)} disabled={!isOnline} t={t} />
        </div>

        {!isOnline && (
          <div className="mx-auto mt-12 max-w-2xl rounded-xl border border-warning/30 bg-warning/10 p-5 text-center text-sm font-medium text-foreground shadow-sm">
            {t("profileSelection.offlineDesc")}
          </div>
        )}
      </main>

      {selectedProfile && (
        <LoginProfileDialog
          profile={selectedProfile}
          open={openLogin}
          onOpenChange={setOpenLogin}
          onSuccess={() => {
            setOpenLogin(false);
            setSelectedProfile(null);
          }}
        />
      )}

      <CreateProfileDialog
        open={openCreate}
        onOpenChange={setOpenCreate}
        onSuccess={() => {
          setOpenCreate(false);
          refreshProfiles();
        }}
      />
    </div>
  );
}
