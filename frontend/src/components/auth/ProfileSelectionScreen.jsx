import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Plus, User, GraduationCap, Shield, Clock } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import LoginProfileDialog from "@/components/auth/LoginProfileDialog";
import CreateProfileDialog from "@/components/auth/CreateProfileDialog";
import MainLogo from "@/components/custom/MainLogo";
import ThemePicker from "@/components/simple/ThemePicker";
import LanguagePicker from "@/components/simple/LanguagePicker";
import { avatarColorFrom, initialsFrom } from "@/utils/avatar";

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



function ProfileCard({ profile, onSelect, t, locale, index = 0 }) {
  const meta = roleMeta(profile.role, t);
  const colorClasses = avatarColorFrom(profile.name);

  return (
    <Card
      role="button"
      tabIndex={0}
      aria-label={t("profileSelection.openProfile", { name: profile.name })}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(); } }}
      onClick={onSelect}
      style={{ animationDelay: `${index * 70}ms` }}
      className="profile-card group relative w-full sm:w-[232px] shrink-0 cursor-pointer gap-0 overflow-hidden rounded-2xl border border-border bg-card py-0 shadow-sm outline-none
        animate-in fade-in slide-in-from-bottom-3 duration-500 fill-mode-backwards motion-reduce:animate-none
        transition-[transform,box-shadow,border-color] hover:-translate-y-1 hover:border-primary/60 hover:shadow-lg
        focus-visible:border-primary focus-visible:ring-[3px] focus-visible:ring-ring/30
        before:absolute before:inset-x-0 before:top-0 before:h-1 before:bg-primary before:opacity-0 before:transition-opacity hover:before:opacity-100 focus-visible:before:opacity-100"
    >
      <CardContent className="flex flex-row items-center gap-4 p-4 text-left sm:min-h-[236px] sm:flex-col sm:px-5 sm:pb-5 sm:pt-7 sm:text-center">
        <div className="relative shrink-0">
          <div className={`flex h-12 w-12 sm:h-16 sm:w-16 items-center justify-center overflow-hidden rounded-xl sm:rounded-2xl bg-linear-to-br ${colorClasses} shadow-sm`}>
            {profile.avatar
              ? <img src={profile.avatar} alt="" className="h-full w-full object-cover" />
              : <span className="text-base sm:text-xl font-bold text-white">{initialsFrom(profile.name)}</span>}
          </div>
          {meta && (
            <Badge variant="secondary" className="absolute -bottom-2 left-1/2 -translate-x-1/2 gap-1 whitespace-nowrap text-xs font-semibold bg-card shadow-sm ring-1 ring-border">
              <meta.Icon className="h-3 w-3 text-primary" />
              {meta.label}
            </Badge>
          )}
        </div>

        <div className="min-w-0 flex-1 sm:w-full sm:flex-none">
          <h3 className="truncate text-base font-semibold text-foreground sm:px-1">{profile.name}</h3>
          <p className="truncate text-sm text-muted-foreground">@{profile.username}</p>
        </div>

        <div className="flex shrink-0 items-center justify-center gap-1.5 text-xs text-muted-foreground sm:mt-auto sm:w-full sm:border-t sm:border-border sm:pt-3">
          <Clock className="h-3.5 w-3.5" />
          <span>{formatLastLogin(profile.lastLoginAt, t, locale)}</span>
        </div>
      </CardContent>
    </Card>
  );
}

function AddProfileCard({ onClick, disabled, t, index = 0 }) {
  return (
    <Card
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled}
      onKeyDown={(e) => { if (!disabled && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onClick(); } }}
      style={{ animationDelay: `${index * 70}ms` }}
      className={`group w-full sm:w-[232px] shrink-0 gap-0 rounded-2xl border-2 border-dashed border-border bg-card py-0 shadow-sm outline-none
        animate-in fade-in slide-in-from-bottom-3 duration-500 fill-mode-backwards motion-reduce:animate-none transition-[transform,border-color,background-color]
        focus-visible:border-primary focus-visible:ring-[3px] focus-visible:ring-ring/30 ${!disabled ? "cursor-pointer hover:-translate-y-1 hover:border-primary/60 hover:bg-card" : "opacity-60 cursor-not-allowed"}`}
      onClick={!disabled ? onClick : undefined}
    >
      <CardContent className="flex h-full flex-row items-center gap-4 p-4 text-left sm:min-h-[236px] sm:flex-col sm:justify-center sm:p-5 sm:text-center">
        <div className="flex h-12 w-12 sm:h-16 sm:w-16 shrink-0 items-center justify-center rounded-xl sm:rounded-2xl border border-border bg-card transition-colors group-hover:border-primary/60">
          <Plus className="h-7 w-7 text-muted-foreground transition-colors group-hover:text-primary" />
        </div>
        <div>
          <h3 className="text-base font-semibold text-foreground">{t("profileSelection.newProfile")}</h3>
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
      <header className="orange-banner banner-glow w-full pb-16 pt-8 shadow-lg md:rounded-b-[1.5rem] rounded-b-2xl">

        <div className="relative mx-auto flex max-w-6xl flex-col gap-8 px-6">
          <div className="flex flex-col items-center justify-between gap-6 sm:flex-row">
            <div className="flex items-center gap-4 rounded-2xl bg-white/15 p-3 pr-6 shadow-inner ring-1 ring-white/25">
              <div className="shrink-0 rounded-xl bg-card px-2 py-1.5 flex items-center justify-center">
                <MainLogo size={28} />
              </div>
              <div>
                <p className="whitespace-nowrap text-lg sm:text-xl font-bold tracking-tight">{t("profileSelection.who")}</p>
              </div>
            </div>

            <div className="flex w-full flex-col items-stretch gap-3 sm:w-auto sm:flex-row sm:items-center">
              <div className="flex items-center justify-center gap-2 rounded-full bg-white/15 px-2 py-1.5 ring-1 ring-white/25">
                <ThemePicker />
                <LanguagePicker />
              </div>
              <Button
                variant="secondary"
                className="group rounded-full bg-card font-semibold text-foreground hover:bg-muted hover:shadow-md"
                onClick={() => navigate("/")}
              >
                <User className="mr-2 h-4 w-4" />
                {t("common.home")}
              </Button>
            </div>
          </div>

          <div className="mt-4 text-center">
            <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
              {t("profileSelection.hello")}
            </h1>
            <p className="mx-auto mt-3 max-w-lg sm:text-base">
              {t("profileSelection.subtitle")}
            </p>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-6xl flex-1 px-5 pb-20 pt-8 sm:-mt-10 sm:px-6 sm:pt-0">
        <div className="flex flex-wrap items-stretch justify-center gap-4 sm:gap-5">
          {sortedProfiles.map((profile, i) => (
            <ProfileCard key={profile.id} profile={profile} index={i} onSelect={() => onSelectProfile(profile)} t={t} locale={locale} />
          ))}

          <AddProfileCard onClick={() => setOpenCreate(true)} disabled={!isOnline} t={t} index={sortedProfiles.length} />
        </div>

        {!isOnline && (
          <div className="mx-auto mt-12 max-w-2xl rounded-xl border border-warning/30 bg-card p-5 text-center text-sm text-foreground shadow-sm">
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
