import { useState } from "react";
import { useTranslation } from "react-i18next";

const TYPE_STYLES = {
  cours: { bg: "bg-success/10", text: "text-success" },
  utilisateur: { bg: "bg-primary/10", text: "text-primary" },
  site: { bg: "bg-info/10", text: "text-info" },
  categorie: { bg: "bg-warning/10", text: "text-warning" },
};

export default function EventModal({
  mode = "add",
  defaultDate = "",
  initialData = null,
  onClose,
  onSubmit,
}) {
  const { t } = useTranslation();
  const [date, setDate] = useState(initialData?.date ?? defaultDate);
  const [label, setLabel] = useState(initialData?.label ?? "");
  const [type, setType] = useState(initialData?.type ?? "");

  // Recharge les champs quand l'événement édité ou la date par défaut change.
  const [source, setSource] = useState({ initialData, defaultDate });
  if (source.initialData !== initialData || source.defaultDate !== defaultDate) {
    setSource({ initialData, defaultDate });
    setDate(initialData?.date ?? defaultDate);
    setLabel(initialData?.label ?? "");
    setType(initialData?.type ?? "");
  }

  const isValid = label.trim() !== "" && date !== "";

  const handleSubmit = () => {
    if (!isValid) return;
    onSubmit({ date, label: label.trim(), type });
    onClose();
  };

  return (
    <div
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
    >
      <div className="bg-card rounded-xl w-full max-w-sm border border-border overflow-hidden shadow-xl">
        <div className="px-5 py-4 flex items-center justify-between border-b border-border bg-muted/30">
          <h3 className="text-sm font-semibold text-foreground">
            {mode === "add" ? t("calendar.newEvent") : t("calendar.editEvent")}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground text-lg leading-none transition-colors"
          >
            ×
          </button>
        </div>

        <div className="px-5 py-5 space-y-3">
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1.5">
              {t("calendar.dateLabel")}
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-sm text-foreground outline-none focus:ring-2 focus:ring-ring/30 transition-colors"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1.5">
              {t("calendar.titleLabel")}
            </label>
            <input
              type="text"
              placeholder={t("calendar.titlePlaceholder")}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-sm text-foreground outline-none focus:ring-2 focus:ring-ring/30 transition-colors"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1.5">
              {t("calendar.typeLabel")}
            </label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-sm text-foreground outline-none cursor-pointer focus:ring-2 focus:ring-ring/30 transition-colors"
            >
              <option value="">{t("calendar.selectCoursePlaceholder")}</option>
              <option value="cours">{t("timeline.course")}</option>
              <option value="utilisateur">{t("timeline.user")}</option>
              <option value="site">{t("timeline.site")}</option>
              <option value="categorie">{t("timeline.category")}</option>
            </select>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-border bg-background text-xs text-foreground hover:bg-muted transition-colors"
            >
              {t("common.cancel")}
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={!isValid}
              className={`px-4 py-2 rounded-lg text-xs text-primary-foreground font-medium bg-primary hover:bg-primary/90 transition-colors ${!isValid ? "opacity-50 cursor-not-allowed" : ""}`}
            >
              {mode === "add" ? t("common.create") : t("common.save")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
