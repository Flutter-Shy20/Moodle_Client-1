import { useTranslation } from "react-i18next";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ShortcutKeys } from "@/components/simple/Hint";
import { SHORTCUTS, SHORTCUT_GROUPS } from "@/utils/shortcuts";

/** Fenêtre d'aide (touche « ? ») : tous les raccourcis, par groupe */
export default function ShortcutsDialog({ open, onOpenChange }) {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("shortcuts.title")}</DialogTitle>
          <DialogDescription>{t("shortcuts.subtitle")}</DialogDescription>
        </DialogHeader>
        <div className="grid max-h-[65vh] gap-x-8 gap-y-5 overflow-y-auto pr-1 sm:grid-cols-2">
          {SHORTCUT_GROUPS.map((group) => (
            <section key={group} aria-labelledby={`sc-${group}`}>
              <h3 id={`sc-${group}`} className="mb-1.5 text-sm font-semibold text-foreground">
                {t(`shortcuts.groups.${group}`)}
              </h3>
              <dl className="divide-y divide-border/70">
                {Object.entries(SHORTCUTS).filter(([, s]) => s.group === group).map(([id]) => (
                  <div key={id} className="flex items-center justify-between gap-4 py-1.5 text-sm">
                    <dt className="text-muted-foreground">{t(`shortcuts.actions.${id}`)}</dt>
                    <dd><ShortcutKeys id={id} className="text-foreground" /></dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
