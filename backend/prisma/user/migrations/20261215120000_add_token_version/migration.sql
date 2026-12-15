-- Révocation des JWT (étape 6 sécurité) : compteur de version des sessions.
-- Les profils existants reçoivent 0 ; leurs anciens JWT (sans version) seront refusés,
-- l'utilisateur se reconnecte une fois.
-- AlterTable
ALTER TABLE "LocalUser" ADD COLUMN "tokenVersion" INTEGER NOT NULL DEFAULT 0;
