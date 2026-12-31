import { Fragment } from "react";
import { useTranslation } from "react-i18next";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Kbd } from "@/components/ui/kbd";
import { SHORTCUTS, shortcutKeys } from "@/utils/shortcuts";

/** Touches d'un raccourci, prêtes à afficher (« Ctrl » « K », ou « G » puis « C ») */
export function ShortcutKeys({ id, className }) {
  const { t } = useTranslation();
  const keys = shortcutKeys(id);
  if (!keys.length) return null;
  const then = SHORTCUTS[id]?.then;
  return (
    <span className={`inline-flex items-center gap-1 ${className ?? ""}`}>
      {keys.map((k, i) => (
        <Fragment key={`${k}-${i}`}>
          {then && i > 0 && <span className="text-[11px] opacity-70">{t("shortcuts.then")}</span>}
          <Kbd>{k}</Kbd>
        </Fragment>
      ))}
    </span>
  );
}

/**
 * Infobulle : le nom de l'action et, si elle en a un, son raccourci clavier.
 * L'enfant doit accepter une ref (bouton, lien).
 */
export default function Hint({ label, shortcut, side = "bottom", children }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side={side}>
        <span>{label}</span>
        {shortcut && <ShortcutKeys id={shortcut} className="opacity-90" />}
      </TooltipContent>
    </Tooltip>
  );
}
