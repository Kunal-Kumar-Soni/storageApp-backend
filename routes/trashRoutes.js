import express from "express";
import {
  emptyTrash,
  getTrashItems,
  permanentDeleteDirectory,
  permanentDeleteFile,
  restoreFromTrash,
} from "../controllers/trashController.js";

const router = express.Router();

//get from trash
router.get("/", getTrashItems);

//restore from trash
router.patch("/:type/:id/restore", restoreFromTrash);

//delete file permanently from trash
router.delete("/file/:id", permanentDeleteFile);

//delete directory permanently from trash
router.delete("/directory/:id", permanentDeleteDirectory);

//delete all from trash
router.delete("/", emptyTrash);

export default router;
