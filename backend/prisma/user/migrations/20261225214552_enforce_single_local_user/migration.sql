-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_LocalUser" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "singletonKey" INTEGER NOT NULL DEFAULT 1,
    "email" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'STUDENT',
    "clientPasswordHash" TEXT NOT NULL,
    "moodleToken" TEXT NOT NULL,
    "moodleUserId" INTEGER,
    "tokenVersion" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "server_id" INTEGER,
    "sync_status" TEXT NOT NULL DEFAULT 'SYNCED',
    "server_timemodified" INTEGER,
    "local_updated_at" DATETIME NOT NULL,
    "last_synced_at" INTEGER
);
INSERT INTO "new_LocalUser" ("clientPasswordHash", "createdAt", "email", "id", "last_synced_at", "local_updated_at", "moodleToken", "moodleUserId", "name", "role", "server_id", "server_timemodified", "sync_status", "tokenVersion", "updatedAt", "username") SELECT "clientPasswordHash", "createdAt", "email", "id", "last_synced_at", "local_updated_at", "moodleToken", "moodleUserId", "name", "role", "server_id", "server_timemodified", "sync_status", "tokenVersion", "updatedAt", "username" FROM "LocalUser";
DROP TABLE "LocalUser";
ALTER TABLE "new_LocalUser" RENAME TO "LocalUser";
CREATE UNIQUE INDEX "LocalUser_singletonKey_key" ON "LocalUser"("singletonKey");
CREATE UNIQUE INDEX "LocalUser_email_key" ON "LocalUser"("email");
CREATE UNIQUE INDEX "LocalUser_username_key" ON "LocalUser"("username");
CREATE UNIQUE INDEX "LocalUser_server_id_key" ON "LocalUser"("server_id");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
