-- LocalFile: accès aux fichiers par entité parente
CREATE INDEX "LocalFile_fileResourceId_idx"
ON "LocalFile"("fileResourceId");

CREATE INDEX "LocalFile_folderResourceId_idx"
ON "LocalFile"("folderResourceId");

CREATE INDEX "LocalFile_assignmentId_idx"
ON "LocalFile"("assignmentId");

CREATE INDEX "LocalFile_submissionId_idx"
ON "LocalFile"("submissionId");


-- Grade: récupération des notes par cours et étudiant
CREATE INDEX "Grade_courseId_moodleUserId_idx"
ON "Grade"("courseId", "moodleUserId");


-- Section: sections triées par cours
CREATE INDEX "Section_courseId_sectionIndex_idx"
ON "Section"("courseId", "sectionIndex");


-- Module: accès par cours, section et état de synchronisation
CREATE INDEX "Module_courseId_idx"
ON "Module"("courseId");

CREATE INDEX "Module_sectionId_sortOrder_idx"
ON "Module"("sectionId", "sortOrder");

CREATE INDEX "Module_sync_status_idx"
ON "Module"("sync_status");


-- Ressources: accès par module
CREATE INDEX "FileResource_moduleId_idx"
ON "FileResource"("moduleId");

CREATE INDEX "FolderResource_moduleId_idx"
ON "FolderResource"("moduleId");

CREATE INDEX "ExternalUrl_moduleId_idx"
ON "ExternalUrl"("moduleId");


-- Assignment: accès par cours, échéance et module
CREATE INDEX "Assignment_courseId_dueDate_idx"
ON "Assignment"("courseId", "dueDate");

CREATE INDEX "Assignment_moduleId_idx"
ON "Assignment"("moduleId");


-- AssignmentSubmission: accès par devoir/étudiant et synchronisation
CREATE INDEX "AssignmentSubmission_assignmentId_moodleUserId_idx"
ON "AssignmentSubmission"("assignmentId", "moodleUserId");

CREATE INDEX "AssignmentSubmission_sync_status_state_idx"
ON "AssignmentSubmission"("sync_status", "state");


-- CalendarEvent: événements d'un cours triés par date
CREATE INDEX "CalendarEvent_courseId_timeStart_idx"
ON "CalendarEvent"("courseId", "timeStart");