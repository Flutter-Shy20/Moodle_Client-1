import { useState, useMemo, useEffect } from "react";
import { Plus, Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { createEvent, updateEvent } from "@/services/events.service";
import { errorText } from "@/utils/errors";

// Une couleur par type d'événement, les mêmes que dans la chronologie.
// `dot` : la couleur pleine, pour les points affichés sur mobile.
const EV_COLORS = {
  cours: { bg: "bg-success/10", text: "text-success", dot: "bg-success" },
  site: { bg: "bg-info/10", text: "text-info", dot: "bg-info" },
  categorie: { bg: "bg-primary/10", text: "text-primary", dot: "bg-primary" },
  utilisateur: { bg: "bg-muted", text: "text-muted-foreground", dot: "bg-muted-foreground" },
  due: { bg: "bg-warning/10", text: "text-warning", dot: "bg-warning" },
  gradingdue: { bg: "bg-destructive/10", text: "text-destructive", dot: "bg-destructive" },
  default: { bg: "bg-muted", text: "text-muted-foreground", dot: "bg-muted-foreground" },
};

const eventColors = (ev) => EV_COLORS[ev.type] ?? EV_COLORS.default;

// ─── Utilitaires ─────────────────────────────────────────────────────────────

/** Nombre de jours dans un mois */
function daysInMonth(y, m) {
  return new Date(y, m + 1, 0).getDate();
}

/**
 * Offset du premier jour du mois (Lundi = 0 … Dimanche = 6)
 */
function firstDayOffset(y, m) {
  const d = new Date(y, m, 1).getDay(); // JS: 0=dim, 1=lun…
  return d === 0 ? 6 : d - 1;
}

/** Clé unique pour un jour */
function toKey(y, m, d) {
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

// ─── Sous-composants internes ─────────────────────────────────────────────────

/** Pastille d'événement dans la cellule */
function EventPill({ ev, onClick }) {
  const c = eventColors(ev);
  return (
    <button
      type="button"
      title={ev.label}
      aria-label={ev.label}
      onClick={(e) => {
        e.stopPropagation();
        onClick && onClick(ev);
      }}
      className={`${c.bg} ${c.text} block text-left outline-none focus-visible:ring-2 focus-visible:ring-ring text-xs px-1.5 py-1 min-h-6 rounded-full truncate w-full mb-0.5 cursor-pointer font-medium hover:brightness-95 transition-all`}
    >
      {ev.label}
    </button>
  );
}

/** Cellule d'un jour */
function DayCell({ day, dayLabel, events = [], isToday, isSelected, isWeekend, onClick, onEventClick, moreLabel }) {
  // Grille réglée (lignes de 1 px) plutôt qu'une boîte par jour : plus calme, plus lisible.
  // Fonds opaques (mélange avec la carte) : la couleur des lignes ne doit pas transparaître
  const tone = !day
    ? "bg-[color-mix(in_srgb,var(--muted)_45%,var(--card))]"
    : isSelected
      ? "bg-accent"
      : isToday
        ? "bg-[color-mix(in_srgb,var(--primary)_7%,var(--card))]"
        : isWeekend
          ? "bg-[color-mix(in_srgb,var(--muted)_55%,var(--card))]"
          : "bg-card";
  return (
    <div
      onClick={onClick}
      className={`relative min-h-[48px] sm:min-h-[84px] min-w-0 p-1 sm:p-1.5 transition-colors ${tone} ${
        day ? "cursor-pointer hover:bg-muted" : ""
      } ${isSelected ? "z-[1] ring-1 ring-inset ring-primary/40" : ""}`}
    >
      {day && (
        <>
          {/* Le numéro est un vrai bouton : le jour se choisit aussi au clavier. */}
          <div className="mb-1 text-center sm:text-left">
            <button
              type="button"
              aria-label={dayLabel}
              aria-pressed={isSelected}
              aria-current={isToday ? "date" : undefined}
              onClick={(e) => { e.stopPropagation(); onClick(); }}
              className={`inline-flex items-center justify-center w-6 h-6 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                isToday
                  ? "bg-primary text-primary-foreground text-xs font-bold shadow-sm"
                  : `text-sm font-medium ${isSelected ? "text-accent-foreground" : "text-foreground"}`
              }`}
            >
              {day}
            </button>
          </div>
          {/* Mobile : un point par événement (détail sous la grille) */}
          {events.length > 0 && (
            <div className="flex sm:hidden justify-center gap-0.5" aria-hidden="true">
              {events.slice(0, 3).map((ev) => (
                <span key={ev.id} className={`w-1.5 h-1.5 rounded-full ${eventColors(ev).dot}`} />
              ))}
            </div>
          )}
          <div className="hidden sm:block">
            {events.slice(0, 2).map((ev) => (
              <EventPill key={ev.id} ev={ev} onClick={onEventClick} />
            ))}
            {events.length > 2 && (
              <span className="text-xs text-muted-foreground pl-1 whitespace-nowrap overflow-hidden block">
                {moreLabel(events.length - 2)}
              </span>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function NavBtn({ onClick, children, title }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      className="w-8 h-8 rounded-md border border-border bg-card text-muted-foreground text-sm font-semibold cursor-pointer flex items-center justify-center transition-colors hover:bg-muted hover:text-foreground flex-shrink-0"
    >
      {children}
    </button>
  );
}

// ─── Composant principal : Calendrier ─────────────────────────────────────────

export default function Calender({
  events: backendEvents = [],
  courses = [],
  onEventCreated,
  editEvent,
  onEditEventClose,
  onEventClick
}) {
  const { t } = useTranslation();

  const today = new Date();
  const monthNames = t("calendar.months", { returnObjects: true });
  const dayNamesShort = t("calendar.daysShort", { returnObjects: true });

  // État navigation
  const [year,  setYear]  = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());

  // État sélection
  const [selectedDay, setSelectedDay] = useState(null);

  // État filtrage et création d'événements
  const [filterType, setFilterType] = useState("all");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    date: "",
    time: "08:00",
    eventType: "user",
    courseId: ""
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [editingEventId, setEditingEventId] = useState(null);

  // Un événement n'est éditable que si on n'est pas en train d'éditer ou si l'événement en cours d'édition est personnel ("user")
  const isReadOnly = useMemo(() => {
    if (!editingEventId) return false;
    const event = backendEvents.find(e => e.id === editingEventId);
    if (!event) return false;
    const type = (event.eventType || event.type || "").toLowerCase();
    return type !== "user";
  }, [editingEventId, backendEvents]);

  // Effet réactif pour préremplir le formulaire en mode édition/consultation
  useEffect(() => {
    if (editEvent) {
      const rawEvent = backendEvents.find(e => e.id === editEvent.id) || editEvent;
      
      const eventDate = new Date(rawEvent.timeStart * 1000);
      const dateStr = toKey(eventDate.getFullYear(), eventDate.getMonth(), eventDate.getDate());
      const timeStr = `${String(eventDate.getHours()).padStart(2, "0")}:${String(eventDate.getMinutes()).padStart(2, "0")}`;

      const rawType = (rawEvent.eventType || rawEvent.type || "user").toLowerCase();
      let normalizedType = rawType;
      if (rawType === "cours" || rawType === "course") normalizedType = "course";
      if (rawType === "utilisateur" || rawType === "user") normalizedType = "user";

      setFormData({
        name: rawEvent.name || rawEvent.title || rawEvent.label || "",
        description: rawEvent.description || "",
        date: dateStr,
        time: timeStr,
        eventType: normalizedType === "course" ? "course" : "user",
        courseId: rawEvent.courseId ? String(rawEvent.courseId) : ""
      });
      setEditingEventId(rawEvent.id);
      setSubmitError(null);
      setIsDialogOpen(true);
    }
  }, [editEvent, backendEvents]);

  // ─── Convertir les événements du backend en format calendrier ─────────────
  const calendarEvents = useMemo(() => {
    const grouped = {};

    // Convertir les événements du backend en format calendrier
    backendEvents.forEach(event => {
      if (event.timeStart) {
        // Obtenir le type normalisé pour le filtrage
        const rawType = (event.eventType || event.type || "default").toLowerCase();
        let normalizedType = rawType;
        if (rawType === "course") normalizedType = "cours";
        if (rawType === "user") normalizedType = "utilisateur";
        if (rawType === "category") normalizedType = "categorie";
        if (rawType === "group") normalizedType = "groupe";

        if (filterType !== "all") {
          if (filterType === "course" && normalizedType !== "cours") return;
          if (filterType === "user" && normalizedType !== "utilisateur") return;
          if (filterType === "site" && normalizedType !== "site") return;
        }

        const eventDate = new Date(event.timeStart * 1000);
        const key = toKey(eventDate.getFullYear(), eventDate.getMonth(), eventDate.getDate());
        
        const eventItem = {
          ...event,
          id: event.id,
          label: event.name || event.title || event.label || t("timeline.untitled"),
          type: normalizedType,
          description: event.description
        };

        if (!grouped[key]) {
          grouped[key] = [];
        }
        grouped[key].push(eventItem);
      }
    });

    return grouped;
  }, [backendEvents, filterType, t]);

  // ── Navigation ────────────────────────────────────────────────────────────

  const goToPrevMonth = () => {
    if (month === 0) { setYear(y => y - 1); setMonth(11); }
    else setMonth(m => m - 1);
    setSelectedDay(null);
  };

  const goToNextMonth = () => {
    if (month === 11) { setYear(y => y + 1); setMonth(0); }
    else setMonth(m => m + 1);
    setSelectedDay(null);
  };

  const goToPrevYear = () => { setYear(y => y - 1); setSelectedDay(null); };
  const goToNextYear = () => { setYear(y => y + 1); setSelectedDay(null); };

  const goToToday = () => {
    setYear(today.getFullYear());
    setMonth(today.getMonth());
    setSelectedDay(today.getDate());
  };

  // ── Sélecteurs rapides ────────────────────────────────────────────────────

  const handleMonthSelect = (e) => {
    setMonth(Number(e.target.value));
    setSelectedDay(null);
  };

  const handleYearInput = (e) => {
    const v = Number(e.target.value);
    if (v > 1900 && v < 2200) { setYear(v); setSelectedDay(null); }
  };

  // ── Calcul de la grille ───────────────────────────────────────────────────

  const totalDays = daysInMonth(year, month);
  const offset    = firstDayOffset(year, month);

  const cells = useMemo(() => {
    const arr = [
      ...Array(offset).fill(null),
      ...Array.from({ length: totalDays }, (_, i) => i + 1),
    ];
    while (arr.length % 7 !== 0) arr.push(null);
    return arr;
  }, [totalDays, offset]);

  const selectedKey = selectedDay ? toKey(year, month, selectedDay) : null;
  const selectedEvents = selectedKey ? (calendarEvents[selectedKey] || []) : [];

  const isToday = (d) =>
    d === today.getDate() &&
    month === today.getMonth() &&
    year === today.getFullYear();


  const handleOpenDialog = () => {
    let initialDate = "";
    if (selectedDay) {
      initialDate = toKey(year, month, selectedDay);
    } else {
      const d = new Date();
      initialDate = toKey(d.getFullYear(), d.getMonth(), d.getDate());
    }
    setFormData({
      name: "",
      description: "",
      date: initialDate,
      time: "08:00",
      eventType: "user",
      courseId: ""
    });
    setEditingEventId(null);
    setSubmitError(null);
    setIsDialogOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim() || (formData.eventType === "course" && !formData.courseId)) {
      setSubmitError(t("calendar.required"));
      return;
    }
    if (!formData.date || !formData.time) {
      setSubmitError(t("calendar.dateRequired"));
      return;
    }

    try {
      setSubmitting(true);
      setSubmitError(null);

      const dateTimeStr = `${formData.date}T${formData.time}`;
      const localDate = new Date(dateTimeStr);
      if (Number.isNaN(localDate.getTime())) {
        throw new Error(t("calendar.dateRequired"));
      }
      const timeStart = Math.floor(localDate.getTime() / 1000);

      const payload = {
        name: formData.name.trim(),
        description: formData.description.trim() || undefined,
        timeStart,
        timeDuration: 0,
        eventType: formData.eventType,
        courseId: formData.eventType === "course" ? Number(formData.courseId) : undefined
      };

      if (editingEventId) {
        await updateEvent(editingEventId, payload);
      } else {
        await createEvent(payload);
      }

      setIsDialogOpen(false);
      setEditingEventId(null);
      if (onEditEventClose) {
        onEditEventClose();
      }
      if (onEventCreated) {
        onEventCreated();
      }
    } catch (err) {
      setSubmitError(`${t("calendar.saveError")} ${errorText(err)}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-card rounded-2xl border border-border shadow-sm p-3 sm:p-5 font-sans">

      <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-4 sm:mb-5 gap-3">
        <div>
          <h2 className="text-lg font-bold text-foreground">{t("calendar.title")}</h2>
          <p className="text-xs text-muted-foreground">{monthNames[month]} {year}</p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Select value={filterType} onValueChange={setFilterType}>
            <SelectTrigger aria-label={t("calendar.typeLabel")} className="flex-1 sm:flex-none sm:w-[185px] bg-background text-foreground border-border">
              <SelectValue placeholder={t("calendar.typeLabel")} />
            </SelectTrigger>
            <SelectContent className="bg-popover border border-border shadow-sm text-foreground">
              <SelectItem value="all">{t("timeline.allTypes")}</SelectItem>
              <SelectItem value="course">{t("calendar.course")}</SelectItem>
              <SelectItem value="user">{t("calendar.personal")}</SelectItem>
              <SelectItem value="site">{t("timeline.site")}</SelectItem>
            </SelectContent>
          </Select>

          <Button
            onClick={handleOpenDialog}
            className="shrink-0 flex items-center gap-1.5 shadow-sm"
            aria-label={t("calendar.newEvent")}
          >
            <Plus className="w-4 h-4" />
            <span className="hidden min-[420px]:inline">{t("calendar.newEvent")}</span>
          </Button>
        </div>
      </div>

      <div className="flex items-center justify-between mb-4 gap-2 flex-wrap rounded-xl border border-border bg-muted/40 p-2 sm:p-3">
        <div className="flex items-center gap-1">
          <NavBtn onClick={goToPrevYear} title={t("calendar.prevYear")}>«</NavBtn>
          <input
            type="number"
            aria-label={t("calendar.year")}
            value={year}
            onChange={handleYearInput}
            className="w-20 text-center p-1.5 rounded-lg border border-border bg-card text-sm font-semibold text-foreground outline-none focus:ring-2 focus:ring-ring/30"
          />
          <NavBtn onClick={goToNextYear} title={t("calendar.nextYear")}>»</NavBtn>
        </div>

        <div className="flex items-center gap-1 w-full sm:w-auto sm:flex-1 justify-center order-first sm:order-none">
          <NavBtn onClick={goToPrevMonth} title={t("calendar.prevMonth")}>‹</NavBtn>
          <select
            aria-label={t("calendar.month")}
            value={month}
            onChange={handleMonthSelect}
            className="flex-1 sm:flex-none px-2 py-1.5 rounded-lg border border-border bg-card text-sm font-medium text-foreground outline-none cursor-pointer sm:min-w-[130px] text-center focus:ring-2 focus:ring-ring/30"
          >
            {monthNames.map((n, i) => (
              <option key={i} value={i}>{n}</option>
            ))}
          </select>
          <NavBtn onClick={goToNextMonth} title={t("calendar.nextMonth")}>›</NavBtn>
        </div>

        <Button variant="outline" size="sm" onClick={goToToday} className="border-border bg-card">
          {t("calendar.today")}
        </Button>
      </div>

      <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl border border-border bg-border">
        {dayNamesShort.map((d, i) => (
          <div key={d} className={`text-center text-[11px] sm:text-xs font-semibold text-muted-foreground py-1.5 sm:py-2 ${i >= 5 ? "bg-muted" : "bg-[color-mix(in_srgb,var(--muted)_75%,var(--card))]"}`}>
            {d}
          </div>
        ))}

        {cells.map((day, idx) => {
          const key = day ? toKey(year, month, day) : null;
          return (
            <DayCell
              key={idx}
              day={day}
              dayLabel={day ? `${day} ${monthNames[month]} ${year}` : undefined}
              events={key ? (calendarEvents[key] || []) : []}
              isToday={day ? isToday(day) : false}
              isSelected={day !== null && day === selectedDay}
              isWeekend={idx % 7 >= 5}
              onClick={() => {
                if (!day) return;
                setSelectedDay((prev) => (prev === day ? null : day));
              }}
              onEventClick={onEventClick}
              moreLabel={(count) => t("calendar.more", { count })}
            />
          );
        })}
      </div>

      {/* ── Événements du jour sélectionné ── */}
      {selectedDay && (
        <div className="mt-4 rounded-xl border border-border bg-background/40 p-3 sm:p-4 animate-in fade-in duration-200">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-semibold text-foreground">
              {t("calendar.eventsOfDay")} · {selectedDay} {monthNames[month]}
            </h3>
            <Button size="sm" variant="outline" onClick={handleOpenDialog} className="shrink-0 gap-1">
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden min-[420px]:inline">{t("calendar.newEvent")}</span>
            </Button>
          </div>
          {selectedEvents.length > 0 ? (
            <ul className="space-y-2">
              {selectedEvents.map((ev) => {
                const c = eventColors(ev);
                return (
                  <li key={ev.id}>
                    <button
                      type="button"
                      onClick={() => onEventClick && onEventClick(ev)}
                      className={`w-full text-left rounded-lg px-3 py-2 text-sm font-medium ${c.bg} ${c.text} hover:brightness-95 transition-all`}
                    >
                      {ev.label}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">{t("calendar.noEventsDay")}</p>
          )}
        </div>
      )}

      {/* ── Modal de création d'événement ── */}
      <Dialog open={isDialogOpen} onOpenChange={(open) => {
        setIsDialogOpen(open);
        if (!open) {
          setEditingEventId(null);
          if (onEditEventClose) onEditEventClose();
        }
      }}>
        <DialogContent className="sm:max-w-[460px] max-h-[90vh] overflow-y-auto bg-popover text-foreground border border-border shadow-lg">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold text-foreground">
              {editingEventId
                ? (isReadOnly ? t("calendar.eventDetails") : t("calendar.editEvent"))
                : t("calendar.newEvent")}
            </DialogTitle>
            {isReadOnly && (
              <div className="mt-2 rounded-md bg-info/10 border border-info/20 p-2.5 text-xs font-medium text-info">
                {t("calendar.moodleReadOnly")}
              </div>
            )}
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4 py-2">
            {submitError && (
              <div className="rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-xs font-medium text-destructive">
                {submitError}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="name" className="text-sm font-medium text-foreground">
                {t("calendar.titleLabel")} <span className="text-destructive">*</span>
              </Label>
              <Input
                id="name"
                type="text"
                placeholder={t("calendar.titlePlaceholder")}
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                required
                disabled={isReadOnly}
                className="w-full bg-background text-foreground border-input"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="description" className="text-sm font-medium text-foreground">
                {t("calendar.descriptionLabel")}
              </Label>
              <Textarea
                id="description"
                placeholder={t("calendar.descriptionPlaceholder")}
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                disabled={isReadOnly}
                className="w-full bg-background text-foreground border-input min-h-[80px]"
              />
            </div>

            <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="date" className="text-sm font-medium text-foreground">
                  {t("calendar.dateLabel")} <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="date"
                  type="date"
                  value={formData.date}
                  onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                  required
                  disabled={isReadOnly}
                  className="w-full bg-background text-foreground border-input"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="time" className="text-sm font-medium text-foreground">
                  {t("calendar.timeLabel")} <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="time"
                  type="time"
                  value={formData.time}
                  onChange={(e) => setFormData({ ...formData, time: e.target.value })}
                  required
                  disabled={isReadOnly}
                  className="w-full bg-background text-foreground border-input"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="eventType" className="text-sm font-medium text-foreground">
                {t("calendar.typeLabel")} <span className="text-destructive">*</span>
              </Label>
              <Select
                value={formData.eventType}
                onValueChange={(value) => setFormData({ ...formData, eventType: value, courseId: "" })}
              >
                <SelectTrigger className="w-full bg-background text-foreground border-input" disabled={isReadOnly}>
                  <SelectValue placeholder={t("calendar.typeLabel")} />
                </SelectTrigger>
                <SelectContent className="bg-popover border border-border text-foreground">
                  <SelectItem value="user">{t("calendar.personal")}</SelectItem>
                  <SelectItem value="course">{t("calendar.course")}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {formData.eventType === "course" && (
              <div className="space-y-2">
                <Label htmlFor="courseId" className="text-sm font-medium text-foreground">
                  {t("calendar.courseLabel")} <span className="text-destructive">*</span>
                </Label>
                <Select
                  value={formData.courseId}
                  onValueChange={(value) => setFormData({ ...formData, courseId: value })}
                >
                  <SelectTrigger className="w-full bg-background text-foreground border-input" disabled={isReadOnly}>
                    <SelectValue placeholder={t("calendar.selectCoursePlaceholder")} />
                  </SelectTrigger>
                  <SelectContent className="bg-popover border border-border text-foreground">
                    {courses.map((course) => (
                      <SelectItem key={course.id} value={String(course.id)}>
                        {course.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsDialogOpen(false)}
                disabled={submitting}
                className="border-border bg-background"
              >
                {isReadOnly ? t("common.close") : t("common.cancel")}
              </Button>
              {!isReadOnly && (
                <Button type="submit" disabled={submitting} className="bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm">
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      {t("calendar.saving")}
                    </>
                  ) : (
                    editingEventId ? t("calendar.saveChanges") : t("calendar.createEvent")
                  )}
                </Button>
              )}
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
