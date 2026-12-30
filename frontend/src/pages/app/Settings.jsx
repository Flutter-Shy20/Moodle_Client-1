import { useEffect, useState } from "react";
import CalendarExportDialog from "@/components/calendar/CalendarExportDialog";
import { BellRing, HardDrive, Languages, Palette, CalendarPlus, ScrollText } from "lucide-react";
import { Link } from "react-router-dom";
import { PATHS } from "@/router/paths";
import StoragePanel from "@/components/storage/StoragePanel";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { useUserRole } from "@/hooks";
import {
  loadReminderSettings, saveReminderSettings, systemNotificationState,
} from "@/utils/reminders";
import { useTranslation } from "react-i18next";
import ThemePicker from "@/components/simple/ThemePicker";
import LanguagePicker from "@/components/simple/LanguagePicker";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import PageHeader from "@/components/layout/PageHeader";


function RemindersCard() {
  const { t } = useTranslation();
  const [settings, setSettings] = useState(loadReminderSettings);
  const [permission, setPermission] = useState(systemNotificationState);

  // L'autorisation peut changer dans les réglages du navigateur
  useEffect(() => {
    const onFocus = () => setPermission(systemNotificationState());
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);

  const update = (next) => {
    setSettings(next);
    saveReminderSettings(next);
  };

  const askPermission = async () => {
    try {
      const result = await window.Notification.requestPermission();
      setPermission(result);
      if (result === "granted") toast.success(t("reminders.settings.allowed"));
    } catch {
      setPermission(systemNotificationState());
    }
  };

  const sendTest = () => {
    const title = t("reminders.title", { name: t("reminders.settings.testName") });
    const body = t("reminders.due", { when: t("reminders.inHours", { count: 2 }) });
    if (permission === "granted") {
      try {
        new window.Notification(title, { body, icon: "/favicon.png", tag: "reminder-test" });
        return;
      } catch {
        // on retombe sur le rappel dans l'application
      }
    }
    toast.warning(title, { description: body });
  };

  const row = "py-4 flex items-center justify-between gap-4";
  const disabled = !settings.enabled;

  return (
    <Card className="border-border bg-card shadow-lg rounded-2xl">
      <CardHeader className="border-b border-border/70 bg-muted/30">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-warning/10 text-warning flex items-center justify-center">
            <BellRing className="h-5 w-5" />
          </div>
          <div>
            <CardTitle className="text-foreground">{t("reminders.settings.title")}</CardTitle>
            <CardDescription>{t("reminders.settings.desc")}</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="py-1 divide-y divide-border/70">
        <div className={row}>
          <label htmlFor="reminders-enabled" className="cursor-pointer">
            <p className="text-sm font-medium text-foreground">{t("reminders.settings.enabled")}</p>
            <p className="text-sm text-muted-foreground">{t("reminders.settings.enabledDesc")}</p>
          </label>
          <Switch
            id="reminders-enabled"
            checked={settings.enabled}
            onCheckedChange={(enabled) => update({ ...settings, enabled })}
          />
        </div>

        {["day", "hours"].map((key) => (
          <div key={key} className={`${row} ${disabled ? "opacity-50" : ""}`}>
            <label htmlFor={`reminders-${key}`} className="cursor-pointer pl-0 sm:pl-4">
              <p className="text-sm font-medium text-foreground">{t(`reminders.settings.lead_${key}`)}</p>
            </label>
            <Switch
              id={`reminders-${key}`}
              checked={settings.leads[key]}
              disabled={disabled}
              onCheckedChange={(on) => update({ ...settings, leads: { ...settings.leads, [key]: on } })}
            />
          </div>
        ))}

        <div className={`${row} flex-col items-start sm:flex-row sm:items-center ${disabled ? "opacity-50" : ""}`}>
          <div>
            <p className="text-sm font-medium text-foreground">{t("reminders.settings.system")}</p>
            <p className="text-sm text-muted-foreground">{t(`reminders.settings.permission_${permission}`)}</p>
          </div>
          <div className="flex gap-2 shrink-0">
            {permission === "default" && (
              <Button size="sm" onClick={askPermission} disabled={disabled}>
                {t("reminders.settings.allow")}
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={sendTest} disabled={disabled}>
              {t("reminders.settings.test")}
            </Button>
          </div>
        </div>

        <div className={`${row} flex-col items-start sm:flex-row sm:items-center`}>
          <div>
            <p className="text-sm font-medium text-foreground">{t("calendarExport.settingsTitle")}</p>
            <p className="text-sm text-muted-foreground">{t("calendarExport.settingsHint")}</p>
          </div>
          <CalendarExportDialog
            trigger={(open) => (
              <Button size="sm" variant="outline" onClick={open} className="shrink-0 gap-1.5">
                <CalendarPlus className="h-4 w-4" /> {t("calendarExport.button")}
              </Button>
            )}
          />
        </div>
      </CardContent>
    </Card>
  );
}

function Settings() {
  const { t } = useTranslation();
  const { isStudent } = useUserRole();

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-background">
      <PageHeader variant="banner" title={t("settings.title")} subtitle={t("settings.subtitle")} />

      <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 -mt-12 pb-8 grid gap-4 sm:gap-6">
        <Card className="border-border bg-card shadow-lg rounded-2xl">
          <CardHeader className="border-b border-border/70 bg-muted/30">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                <Palette className="h-5 w-5" />
              </div>
              <div>
                <CardTitle className="text-foreground">{t("settings.appearance")}</CardTitle>
                <CardDescription>{t("settings.appearanceDesc")}</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="py-5 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-foreground">{t("settings.theme")}</p>
              <p className="text-sm text-muted-foreground">{t("theme.options.system")} / {t("theme.options.light")} / {t("theme.options.dark")}</p>
            </div>
            <ThemePicker />
          </CardContent>
        </Card>

        <Card className="border-border bg-card shadow-lg rounded-2xl">
          <CardHeader className="border-b border-border/70 bg-muted/30">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-info/10 text-info flex items-center justify-center">
                <Languages className="h-5 w-5" />
              </div>
              <div>
                <CardTitle className="text-foreground">{t("settings.language")}</CardTitle>
                <CardDescription>{t("settings.languageDesc")}</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="py-5 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-foreground">{t("settings.interfaceLanguage")}</p>
              <p className="text-sm text-muted-foreground">Français / English</p>
            </div>
            <LanguagePicker />
          </CardContent>
        </Card>

        {/* Les rappels portent sur les devoirs à rendre : seulement pour les étudiants */}
        {isStudent && <RemindersCard />}

        <Card className="border-border bg-card shadow-lg rounded-2xl">
          <CardHeader className="border-b border-border/70 bg-muted/30">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-success/10 text-success flex items-center justify-center">
                <HardDrive className="h-5 w-5" />
              </div>
              <div>
                <CardTitle className="text-foreground">{t("storage.title")}</CardTitle>
                <CardDescription>{t("storage.desc")}</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="py-5">
            <StoragePanel />
          </CardContent>
        </Card>

        <Card className="border-border bg-card shadow-lg rounded-2xl">
          <CardContent className="py-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 shrink-0 rounded-lg bg-muted text-muted-foreground flex items-center justify-center">
                <ScrollText className="h-5 w-5" />
              </div>
              <div>
                <p className="font-semibold text-foreground">{t("activity.pageTitle")}</p>
                <p className="text-sm text-muted-foreground">{t("activity.settingsDesc")}</p>
              </div>
            </div>
            <Button asChild variant="outline" size="sm" className="self-start sm:self-auto">
              <Link to={PATHS.app.activity}>{t("activity.open")}</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default Settings;
