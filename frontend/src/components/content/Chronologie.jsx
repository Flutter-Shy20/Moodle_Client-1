import { useState, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select, SelectContent, SelectItem,
  SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Globe, BookOpen, FileText, Calendar } from "lucide-react";

const TYPE_ICONS = {
  cours: { icon: BookOpen, color: "text-success", bg: "bg-success/10" },
  site: { icon: Globe, color: "text-info", bg: "bg-info/10" },
  categorie: { icon: FileText, color: "text-primary", bg: "bg-primary/10" },
  utilisateur: { icon: Calendar, color: "text-accent-foreground", bg: "bg-accent" },
  due: { icon: FileText, color: "text-warning", bg: "bg-warning/10" },
  gradingdue: { icon: FileText, color: "text-destructive", bg: "bg-destructive/10" },
  default: { icon: Calendar, color: "text-muted-foreground", bg: "bg-muted" }
};

const TYPE_COLORS = {
  cours: "bg-success/10 text-success",
  site: "bg-info/10 text-info",
  categorie: "bg-primary/10 text-primary",
  utilisateur: "bg-muted text-muted-foreground",
  due: "bg-warning/10 text-warning",
  gradingdue: "bg-destructive/10 text-destructive",
  default: "bg-muted text-muted-foreground"
};

const TYPE_MAPPING = {
  course: "cours",
  cours: "cours",
  site: "site",
  category: "categorie",
  categorie: "categorie",
  user: "utilisateur",
  utilisateur: "utilisateur",
  group: "groupe",
  groupe: "groupe",
  due: "due",
  gradingdue: "gradingdue"
};

export function Chronologie({ events = [], onEventClick }) {
  const { t, i18n } = useTranslation();
  const [filterType, setFilterType] = useState("all");
  const [filterDate, setFilterDate] = useState("all");

  const getNormalizedType = (event) => {
    const rawType = (event.eventType || event.type || "default").toLowerCase();
    return TYPE_MAPPING[rawType] || rawType;
  };

  const typeLabel = (type) => {
    const labels = {
      cours: t("timeline.course"),
      site: t("timeline.site"),
      categorie: t("timeline.category"),
      utilisateur: t("timeline.user"),
      groupe: t("timeline.user"),
      due: t("timeline.due"),
      gradingdue: t("timeline.gradingdue"),
      default: t("timeline.eventType")
    };
    return labels[type] || labels.default;
  };

  const filteredEvents = useMemo(() => {
    let result = [...events];

    if (filterType !== "all") {
      result = result.filter((event) => getNormalizedType(event) === filterType);
    }

    const today = new Date();
    if (filterDate === "week") {
      const weekFromNow = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);
      result = result.filter((event) => {
        const eventDate = new Date(event.timeStart * 1000 || event.date);
        return eventDate >= today && eventDate <= weekFromNow;
      });
    } else if (filterDate === "month") {
      const monthFromNow = new Date(today.getFullYear(), today.getMonth() + 1, today.getDate());
      result = result.filter((event) => {
        const eventDate = new Date(event.timeStart * 1000 || event.date);
        return eventDate >= today && eventDate <= monthFromNow;
      });
    } else {
      result = result.filter((event) => {
        const eventDate = new Date(event.timeStart * 1000 || event.date);
        return eventDate >= today;
      });
    }

    return result.sort((a, b) => {
      const dateA = new Date(a.timeStart * 1000 || a.date);
      const dateB = new Date(b.timeStart * 1000 || b.date);
      return dateA - dateB;
    });
  }, [events, filterType, filterDate]);

  function getEventInfo(event) {
    const type = getNormalizedType(event);
    const typeConfig = TYPE_ICONS[type] || TYPE_ICONS.default;
    const typeColor = TYPE_COLORS[type] || TYPE_COLORS.default;
    return { typeConfig, typeColor, displayType: typeLabel(type) };
  }

  const locale = i18n.language?.startsWith("fr") ? "fr-FR" : "en-US";

  return (
    <Card className="bg-card border border-border shadow-sm py-0 gap-0 overflow-hidden">
      <CardHeader className="py-4! border-b border-border/70 bg-muted/20">
        <CardTitle className="text-lg font-bold text-foreground">
          {t("timeline.title")}
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-4 pt-4 px-4 sm:px-6">
        {/* Filtres : côte à côte sur tablette, empilés dans la colonne latérale (xl) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-4">
        <div className="space-y-2">
          <label className="text-xs font-medium text-muted-foreground">{t("timeline.deadline")}</label>
          <Select value={filterDate} onValueChange={setFilterDate}>
            <SelectTrigger aria-label={t("timeline.deadline")} className="w-full bg-background border-border text-foreground">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-popover border-border">
              <SelectItem value="all">{t("timeline.allUpcoming")}</SelectItem>
              <SelectItem value="week">{t("timeline.thisWeek")}</SelectItem>
              <SelectItem value="month">{t("timeline.thisMonth")}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <label className="text-xs font-medium text-muted-foreground">{t("timeline.eventType")}</label>
          <Select value={filterType} onValueChange={setFilterType}>
            <SelectTrigger aria-label={t("timeline.eventType")} className="w-full bg-background border-border text-foreground">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-popover border border-border shadow-sm text-foreground">
              <SelectItem value="all">{t("timeline.allTypes")}</SelectItem>
              <SelectItem value="cours">{t("timeline.course")}</SelectItem>
              <SelectItem value="site">{t("timeline.site")}</SelectItem>
              <SelectItem value="categorie">{t("timeline.category")}</SelectItem>
              <SelectItem value="utilisateur">{t("timeline.user")}</SelectItem>
              <SelectItem value="due">{t("timeline.due")}</SelectItem>
              <SelectItem value="gradingdue">{t("timeline.gradingdue")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        </div>

        <ScrollArea className="h-72 [&_[data-slot=scroll-area-viewport]>div]:block!">
          <div className="space-y-3 pr-2">
            {filteredEvents.length > 0 ? (
              filteredEvents.map((event) => {
                const { typeConfig, typeColor, displayType } = getEventInfo(event);
                const Icon = typeConfig.icon;
                const eventDate = new Date(event.timeStart * 1000 || event.date);
                const formattedDate = eventDate.toLocaleString(locale, {
                  day: "numeric",
                  month: "2-digit",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit"
                });

                return (
                  <button
                    type="button"
                    key={event.id}
                    onClick={() => onEventClick && onEventClick(event)}
                    className="w-full text-left outline-none focus-visible:ring-2 focus-visible:ring-ring flex items-start gap-3 p-3 rounded-xl hover:bg-muted/70 cursor-pointer transition-colors border border-border/60 bg-background/40 hover:border-primary/20"
                  >
                    <div className={`p-2 rounded-lg ${typeConfig.bg} shrink-0`}>
                      <Icon className={`h-4 w-4 ${typeConfig.color}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-foreground truncate">
                          {event.name || event.title || t("timeline.untitled")}
                        </span>
                        <Badge className={`text-xs shrink-0 border-0 ${typeColor}`}>
                          {displayType}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {formattedDate}
                      </p>
                      {event.courseName && (
                        <p className="text-xs text-muted-foreground truncate">{event.courseName}</p>
                      )}
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="flex items-center justify-center h-40 text-muted-foreground rounded-xl border border-dashed border-border bg-muted/20">
                <p className="text-sm">{t("timeline.none")}</p>
              </div>
            )}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
