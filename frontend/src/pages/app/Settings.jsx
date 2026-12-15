import { useNavigate } from "react-router-dom";
import { ArrowLeft, Languages, Palette } from "lucide-react";
import { useTranslation } from "react-i18next";
import ThemePicker from "@/components/simple/ThemePicker";
import LanguagePicker from "@/components/simple/LanguagePicker";
import { PATHS } from "@/router/paths";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

function Settings() {
  const navigate = useNavigate();
  const { t } = useTranslation();

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-background">
      <div className="border-b border-border bg-card/80 backdrop-blur">
        <div className="max-w-5xl mx-auto px-4 md:px-8 py-4 flex items-center gap-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate(PATHS.app.dashboard)}
            className="text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft size={20} />
          </Button>
          <div>
            <h1 className="text-2xl font-semibold text-foreground tracking-tight">
              {t("settings.title")}
            </h1>
            <p className="text-sm text-muted-foreground">{t("settings.subtitle")}</p>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 md:px-8 py-8 grid gap-6">
        <Card className="border-border bg-card shadow-sm">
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

        <Card className="border-border bg-card shadow-sm">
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
      </div>
    </div>
  );
}

export default Settings;
