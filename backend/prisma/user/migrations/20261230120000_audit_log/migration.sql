-- Journal d'activité : qui a fait quoi sur ce profil, quand, depuis quel appareil.
-- Jamais le contenu saisi (mot de passe, texte d'un devoir…) : seulement l'action et l'élément visé.
-- CreateTable
CREATE TABLE "AuditLog" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "action" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SUCCESS',
    "source" TEXT NOT NULL DEFAULT 'user',
    "entityType" TEXT,
    "entityId" INTEGER,
    "detail" TEXT,
    "ip" TEXT,
    "device" TEXT
);

-- CreateIndex
CREATE INDEX "AuditLog_at_idx" ON "AuditLog"("at");

-- CreateIndex
CREATE INDEX "AuditLog_category_at_idx" ON "AuditLog"("category", "at");
