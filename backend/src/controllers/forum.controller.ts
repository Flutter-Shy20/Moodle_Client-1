// src/controllers/forum.controller.ts
import type { RequestHandler } from "express";
import { getAuthContext } from "../middlewares/authenticate.js";
import { HttpError } from "../utils/errors.js";
import * as forumService from "../services/forum.service.js";

const idParam = (value: unknown, what: string): number => {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n <= 0) throw new HttpError(400, `Identifiant ${what} invalide.`);
  return n;
};

// GET /api/v1/forums?courseId=
export const getForums: RequestHandler = async (req, res) => {
  const { prisma } = getAuthContext(req);
  res.json({ forums: await forumService.listForums(prisma, idParam(req.query.courseId, "de cours")) });
};

// GET /api/v1/forums/:forumId/discussions
export const getDiscussions: RequestHandler = async (req, res) => {
  const { prisma } = getAuthContext(req);
  res.json(await forumService.listDiscussions(prisma, idParam(req.params.forumId, "de forum")));
};

// POST /api/v1/forums/:forumId/discussions { subject, message }
export const postDiscussion: RequestHandler = async (req, res) => {
  const { prisma } = getAuthContext(req);
  res.status(201).json({ discussion: await forumService.createDiscussion(prisma, idParam(req.params.forumId, "de forum"), req.body ?? {}) });
};

// GET /api/v1/forums/discussions/:discussionId
export const getDiscussion: RequestHandler = async (req, res) => {
  const { prisma } = getAuthContext(req);
  res.json(await forumService.getDiscussion(prisma, idParam(req.params.discussionId, "de discussion")));
};

// POST /api/v1/forums/posts/:postId/replies { message }
export const postReply: RequestHandler = async (req, res) => {
  const { prisma } = getAuthContext(req);
  res.status(201).json({ post: await forumService.replyToPost(prisma, idParam(req.params.postId, "de message"), req.body ?? {}) });
};

// DELETE /api/v1/forums/posts/:postId (message pas encore envoyé)
export const deletePendingPost: RequestHandler = async (req, res) => {
  const { prisma } = getAuthContext(req);
  res.json(await forumService.cancelPendingPost(prisma, idParam(req.params.postId, "de message")));
};
