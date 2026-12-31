-- Forums des cours : lus hors ligne, réponses et nouvelles discussions écrites hors ligne
-- (PENDING_PUSH) puis envoyées à Moodle à la synchro suivante.
-- CreateTable
CREATE TABLE "Forum" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "moduleId" INTEGER NOT NULL,
    "courseId" INTEGER NOT NULL,
    "server_id" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "intro" TEXT,
    "canCreateDiscussions" BOOLEAN NOT NULL DEFAULT false,
    "last_synced_at" INTEGER,
    CONSTRAINT "Forum_moduleId_fkey" FOREIGN KEY ("moduleId") REFERENCES "Module" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Forum_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ForumDiscussion" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "forumId" INTEGER NOT NULL,
    "server_id" INTEGER,
    "firstPostServerId" INTEGER,
    "name" TEXT NOT NULL,
    "authorName" TEXT,
    "authorMoodleUserId" INTEGER,
    "createdAt" INTEGER NOT NULL,
    "timeModified" INTEGER NOT NULL,
    "pinned" BOOLEAN NOT NULL DEFAULT false,
    "numReplies" INTEGER NOT NULL DEFAULT 0,
    "postsSyncedAt" INTEGER,
    "lastReadAt" INTEGER,
    "sync_status" TEXT NOT NULL DEFAULT 'SYNCED',
    "lastError" TEXT,
    "local_updated_at" DATETIME NOT NULL,
    CONSTRAINT "ForumDiscussion_forumId_fkey" FOREIGN KEY ("forumId") REFERENCES "Forum" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ForumPost" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "discussionId" INTEGER NOT NULL,
    "server_id" INTEGER,
    "parentServerId" INTEGER,
    "parentId" INTEGER,
    "subject" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "authorName" TEXT,
    "authorMoodleUserId" INTEGER,
    "createdAt" INTEGER NOT NULL,
    "sync_status" TEXT NOT NULL DEFAULT 'SYNCED',
    "lastError" TEXT,
    "local_updated_at" DATETIME NOT NULL,
    CONSTRAINT "ForumPost_discussionId_fkey" FOREIGN KEY ("discussionId") REFERENCES "ForumDiscussion" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "Forum_moduleId_key" ON "Forum"("moduleId");

-- CreateIndex
CREATE UNIQUE INDEX "Forum_server_id_key" ON "Forum"("server_id");

-- CreateIndex
CREATE INDEX "Forum_courseId_idx" ON "Forum"("courseId");

-- CreateIndex
CREATE UNIQUE INDEX "ForumDiscussion_server_id_key" ON "ForumDiscussion"("server_id");

-- CreateIndex
CREATE INDEX "ForumDiscussion_forumId_timeModified_idx" ON "ForumDiscussion"("forumId", "timeModified");

-- CreateIndex
CREATE INDEX "ForumDiscussion_sync_status_idx" ON "ForumDiscussion"("sync_status");

-- CreateIndex
CREATE UNIQUE INDEX "ForumPost_server_id_key" ON "ForumPost"("server_id");

-- CreateIndex
CREATE INDEX "ForumPost_discussionId_createdAt_idx" ON "ForumPost"("discussionId", "createdAt");

-- CreateIndex
CREATE INDEX "ForumPost_sync_status_idx" ON "ForumPost"("sync_status");

