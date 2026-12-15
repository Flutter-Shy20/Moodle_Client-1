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
import { useUserRole } from "@/hooks";
import { isStaffRole } from "@/services/user.service";

const EV_COLORS = [
  { bg: "bg-primary/15", text: "text-primary" },
  { bg: "bg-info/15", text: "text-info" },
  { bg: "bg-success/15", text: "text-success" },
  { bg: "bg-warning/15", text: "text-warning" },
  { bg: "bg-destructive/15", text: "text-destructive" },
  { bg: "bg-secondary", text: "text-secondary-foreground" },
  { bg: "bg-accent", text: "text-accent-foreground" },
];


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
  const c = EV_COLORS[ev.color % EV_COLORS.length];
  return (
    <div
      title={ev.label}
      onClick={(e) => {
        e.stopPropagation();
        onClick && onClick(ev);
      }}
      className={`${c.bg} ${c.text} text-xs px-1.5 py-0.5 rounded-full truncate w-full mb-0.5 cursor-pointer font-medium hover:brightness-95 transition-all`}
    >
      {ev.label}
    </div>
  );
}

/** Cellule d'un jour */
function DayCell({ day, events = [], isToday, isSelected, onClick, onEventClick, moreLabel }) {
  return (
    <div
      onClick={onClick}
      className={`min-h-[84px] rounded-xl p-1.5 border transition-colors ${
        day ? "cursor-pointer hover:bg-muted/70" : "bg-transparent border-transparent"
      } ${
        isSelected ? "bg-accent border-primary/30 ring-1 ring-primary/20" : day ? "bg-background/40 border-border/60" : ""
      }`}
    >
      {day && (
        <>
          <div className="mb-1">
            {isToday ? (
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs font-bold shadow-sm">
                {day}
              </span>
            ) : (
              <span className={`text-sm font-medium ${isSelected ? "text-accent-foreground" : "text-foreground"}`}>
                {day}
              </span>
            )}
          </div>
          <div>
            {events.slice(0, 2).map((ev) => (
              <EventPill key={ev.id} ev={ev} onClick={onEventClick} />
            ))}
            {events.length > 2 && (
              <span className="text-[10px] text-muted-foreground pl-1">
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
      onClick={onClick}
      title={title}
      className="w-8 h-8 rounded-md border border-border bg-card text-muted-foreground text-sm font-semibold cursor-pointer flex items-center justify-center transition-colors hover:bg-muted hover:text-foreground flex-shrink-0"
    >
      {children}
    </button>
  );
}

/** Modal ajout d'événement */

/** Panneau détail d'un jour sélectionné */

// ─── Composant principal : Calendrier ─────────────────────────────────────────

export default function Calender({
  events: backendEvents = [],
  courses = [],
  onEventCreated,
  editEvent,
  onEditEventClose,
  onEventClick
}) {
  const { t, i18n } = useTranslation();
  const { role } = useUserRole();
  const isTeacher = isStaffRole(role);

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
        
        const colorIndex = event.color || (backendEvents.indexOf(event) % EV_COLORS.length);
        const eventItem = {
          ...event,
          id: event.id,
          label: event.name || event.title || event.label || t("timeline.untitled"),
          color: colorIndex,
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
  }, [backendEvents, filterType]);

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
  }, [year, month, totalDays, offset]);

  const isToday = (d) =>
    d === today.getDate() &&
    month === today.getMonth() &&
    year === today.getFullYear();

  const selectedKey    = selectedDay ? toKey(year, month, selectedDay) : null;
  const selectedEvents = selectedKey ? (calendarEvents[selectedKey] || []) : [];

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
      setSubmitError(err.message || t("calendar.saveError"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-card rounded-xl border border-border p-5 font-sans">

      <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
        <div>
          <h2 className="text-lg font-bold text-foreground">{t("dashboard.title")}</h2>
          <p className="text-xs text-muted-foreground">{monthNames[month]} {year}</p>
        </div>

        <div className="flex items-center gap-2">
          <Select value={filterType} onValueChange={setFilterType}>
            <SelectTrigger className="w-[185px] bg-background text-foreground border-border">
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
            className="bg-primary text-primary-foreground hover:bg-primary/90 flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            {t("calendar.newEvent")}
          </Button>
        </div>
      </div>

      <div className="flex items-center justify-between mb-4 gap-2 flex-wrap rounded-xl border border-border bg-muted/40 p-3">
        <div className="flex items-center gap-1">
          <NavBtn onClick={goToPrevYear} title={t("calendar.prevYear")}>«</NavBtn>
          <input
            type="number"
            value={year}
            onChange={handleYearInput}
            className="w-20 text-center p-1.5 rounded-lg border border-border bg-card text-sm font-semibold text-foreground outline-none focus:ring-2 focus:ring-ring/30"
          />
          <NavBtn onClick={goToNextYear} title={t("calendar.nextYear")}>»</NavBtn>
        </div>

        <div className="flex items-center gap-1 flex-1 justify-center">
          <NavBtn onClick={goToPrevMonth} title={t("calendar.prevMonth")}>‹</NavBtn>
          <select
            value={month}
            onChange={handleMonthSelect}
            className="px-2 py-1.5 rounded-lg border border-border bg-card text-sm font-medium text-foreground outline-none cursor-pointer min-w-[130px] text-center focus:ring-2 focus:ring-ring/30"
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

      <div className="grid grid-cols-7 gap-1.5 rounded-xl border border-border bg-muted/20 p-2">
        {dayNamesShort.map((d) => (
          <div key={d} className="text-center text-xs font-semibold text-muted-foreground py-2 rounded-md bg-muted/50">
            {d}
          </div>
        ))}

        {cells.map((day, idx) => {
          const key = day ? toKey(year, month, day) : null;
          return (
            <DayCell
              key={idx}
              day={day}
              events={key ? (calendarEvents[key] || []) : []}
              isToday={day ? isToday(day) : false}
              isSelected={day !== null && day === selectedDay}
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

      {/* ── Modal de création d'événement ── */}
      <Dialog open={isDialogOpen} onOpenChange={(open) => {
        setIsDialogOpen(open);
        if (!open) {
          setEditingEventId(null);
          if (onEditEventClose) onEditEventClose();
        }
      }}>
        <DialogContent className="sm:max-w-[460px] bg-popover text-foreground border border-border shadow-lg">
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

            <div className="grid grid-cols-2 gap-4">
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
