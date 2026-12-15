import { describe, expect, it } from "vitest";
import { sanitizeHtmlContent } from "../../src/utils/html.js";

describe("sanitizeHtmlContent", () => {
  it("conserve le formatage autorisé et retire scripts et gestionnaires d'événements", () => {
    const result = sanitizeHtmlContent(
      '<p onclick="alert(1)">Consigne <strong>importante</strong><script>alert("xss")</script></p>',
    );

    expect(result).toBe("<p>Consigne <strong>importante</strong></p>");
  });

  it("supprime les URL javascript tout en gardant les liens HTTPS", () => {
    const result = sanitizeHtmlContent(
      '<a href="javascript:alert(1)">dangereux</a> <a href="https://example.com">sûr</a>',
    );

    expect(result).toBe('<a>dangereux</a> <a href="https://example.com">sûr</a>');
  });

  it("retourne null pour un contenu vide", () => {
    expect(sanitizeHtmlContent("  \n ")).toBeNull();
    expect(sanitizeHtmlContent(null)).toBeNull();
  });
});
