// src/routes/forum.routes.ts
// Forums des cours : lecture hors ligne, réponses et discussions envoyées à la prochaine synchro.
import { Router } from "express";
import * as forum from "../controllers/forum.controller.js";

const router = Router();

router.get("/",                              forum.getForums);          // ?courseId=
router.get("/discussions/:discussionId",     forum.getDiscussion);      // messages (marque comme lue)
router.get("/:forumId/discussions",          forum.getDiscussions);
router.post("/:forumId/discussions",         forum.postDiscussion);     // { subject, message }
router.post("/posts/:postId/replies",        forum.postReply);          // { message }
router.delete("/posts/:postId",              forum.deletePendingPost);  // annule un envoi en attente

export default router;
