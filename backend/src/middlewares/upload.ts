import multer from "multer";
import { HttpError } from "../utils/errors.js";

export const MAX_UPLOAD_FILE_BYTES = 100 * 1024 * 1024;
export const MAX_UPLOAD_FILES = 10;
export const MAX_COURSE_IMAGE_BYTES = 5 * 1024 * 1024;

const DOCUMENT_MIME_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/rtf",
  "application/vnd.ms-excel",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.oasis.opendocument.text",
  "application/vnd.oasis.opendocument.spreadsheet",
  "application/vnd.oasis.opendocument.presentation",
  "application/zip",
  "application/x-zip-compressed",
  "application/x-7z-compressed",
  "application/vnd.rar",
  "text/plain",
  "text/csv",
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/avif",
  "audio/mpeg",
  "audio/ogg",
  "audio/wav",
  "audio/webm",
  "video/mp4",
  "video/webm",
]);

const COURSE_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/avif",
]);

interface UploadPolicy {
  allowedMimeTypes: ReadonlySet<string>;
  maxFileBytes: number;
  maxFiles: number;
}

const createUpload = ({ allowedMimeTypes, maxFileBytes, maxFiles }: UploadPolicy) =>
  multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: maxFileBytes,
      files: maxFiles,
      fieldSize: 1024 * 1024,
      fields: 20,
      parts: maxFiles + 20,
    },
    fileFilter: (_req, file, callback) => {
      if (!allowedMimeTypes.has(file.mimetype.toLowerCase())) {
        callback(new HttpError(415, "Type de fichier non autorisé."));
        return;
      }
      callback(null, true);
    },
  });

/** Uploads de documents et fichiers d'activité Moodle. */
export const documentUpload = createUpload({
  allowedMimeTypes: DOCUMENT_MIME_TYPES,
  maxFileBytes: MAX_UPLOAD_FILE_BYTES,
  maxFiles: MAX_UPLOAD_FILES,
});

/** Image de couverture : seuls les formats raster sont acceptés. */
export const courseImageUpload = createUpload({
  allowedMimeTypes: COURSE_IMAGE_MIME_TYPES,
  maxFileBytes: MAX_COURSE_IMAGE_BYTES,
  maxFiles: 1,
});
