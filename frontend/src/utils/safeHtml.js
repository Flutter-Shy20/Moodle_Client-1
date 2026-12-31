// HTML venu de Moodle (messages de forum, consignes) nettoyé avant affichage.
// Le texte d'un forum est écrit par d'autres utilisateurs : on ne garde que la mise en forme
// (liste blanche de balises et d'attributs), jamais de script, d'événement ni de lien javascript:.
// DOMParser crée un document inerte : rien ne s'exécute pendant l'analyse.

const ALLOWED_TAGS = new Set([
  "a", "abbr", "b", "blockquote", "br", "caption", "code", "del", "div", "em", "figcaption", "figure",
  "h1", "h2", "h3", "h4", "h5", "h6", "hr", "i", "img", "ins", "kbd", "li", "mark", "ol", "p", "pre",
  "s", "small", "span", "strong", "sub", "sup", "table", "tbody", "td", "tfoot", "th", "thead", "tr", "u", "ul",
]);
/** Balises supprimées avec tout leur contenu (les autres inconnues gardent leur texte) */
const DROP_WITH_CONTENT = new Set(["script", "style", "iframe", "object", "embed", "noscript", "template", "svg", "math", "form", "textarea", "select", "button", "input", "link", "meta", "base"]);

const ALLOWED_ATTRS = {
  a: ["href", "title"],
  img: ["src", "alt", "title", "width", "height"],
  td: ["colspan", "rowspan"],
  th: ["colspan", "rowspan", "scope"],
  abbr: ["title"],
  ol: ["start"],
};

const SAFE_HREF = /^(https?:|mailto:|#)/i;
const SAFE_SRC = /^(https?:|data:image\/(png|jpe?g|gif|webp);)/i;

const cleanNode = (node, doc) => {
  for (const child of [...node.childNodes]) {
    if (child.nodeType === 3) continue; // texte
    if (child.nodeType !== 1) { child.remove(); continue; } // commentaires…
    const tag = child.tagName.toLowerCase();
    if (DROP_WITH_CONTENT.has(tag)) { child.remove(); continue; }
    if (!ALLOWED_TAGS.has(tag)) {
      // Balise inconnue : on garde son contenu, nettoyé
      cleanNode(child, doc);
      child.replaceWith(...child.childNodes);
      continue;
    }
    const allowed = ALLOWED_ATTRS[tag] ?? [];
    for (const attr of [...child.attributes]) {
      if (!allowed.includes(attr.name.toLowerCase())) child.removeAttribute(attr.name);
    }
    if (tag === "a") {
      const href = child.getAttribute("href")?.trim() ?? "";
      if (!SAFE_HREF.test(href)) child.removeAttribute("href");
      else if (!href.startsWith("#")) {
        child.setAttribute("target", "_blank");
        child.setAttribute("rel", "noopener noreferrer");
      }
    }
    if (tag === "img") {
      const src = child.getAttribute("src")?.trim() ?? "";
      if (!SAFE_SRC.test(src)) { child.remove(); continue; }
      child.setAttribute("loading", "lazy");
    }
    cleanNode(child, doc);
  }
};

/** Renvoie un HTML sûr à passer à dangerouslySetInnerHTML */
export function safeHtml(html) {
  if (!html || typeof html !== "string") return "";
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  cleanNode(doc.body, doc);
  return doc.body.innerHTML;
}
