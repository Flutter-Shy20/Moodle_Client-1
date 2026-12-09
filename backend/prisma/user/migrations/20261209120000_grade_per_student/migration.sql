-- Notes par élève : une ligne Grade par item de notation ET par élève.
-- Les anciennes lignes (sans élève) sont supprimées : la table Grade n'est jamais
-- modifiée localement (propriétaire SERVER), elle est entièrement re-téléchargée
-- au prochain pull des notes.
DELETE FROM "Grade";

-- DropIndex
DROP INDEX "Grade_server_id_key";

-- AlterTable
ALTER TABLE "Grade" ADD COLUMN "moodleUserId" INTEGER;

-- CreateIndex
CREATE UNIQUE INDEX "Grade_server_id_moodleUserId_key" ON "Grade"("server_id", "moodleUserId");
