import sanitizeHtml from "sanitize-html";

const MOODLE_HTML_POLICY: sanitizeHtml.IOptions = {
  allowedTags: [
    "a", "b", "blockquote", "br", "caption", "code", "dd", "del", "div", "dl", "dt",
    "em", "figcaption", "figure", "h1", "h2", "h3", "h4", "h5", "h6", "hr", "i",
    "img", "li", "ol", "p", "pre", "s", "small", "span", "strong", "sub", "sup",
    "table", "tbody", "td", "th", "thead", "tr", "u", "ul",
  ],
  allowedAttributes: {
    a: ["href", "title"],
    img: ["src", "alt", "title", "width", "height"],
    td: ["colspan", "rowspan"],
    th: ["colspan", "rowspan"],
  },
  allowedSchemes: ["http", "https", "mailto"],
  allowedSchemesByTag: { img: ["http", "https"] },
  allowProtocolRelative: false,
};

/**
 * Nettoie le HTML reçu de Moodle ou envoyé par le client avant de le stocker.
 * Le formatage courant reste disponible, tandis que les scripts, styles,
 * gestionnaires d'événements et protocoles dangereux sont supprimés.
 */
export const sanitizeHtmlContent = (value: string | null | undefined): string | null => {
  if (!value?.trim()) return null;
  return sanitizeHtml(value, MOODLE_HTML_POLICY).trim() || null;
};
