import path from "node:path";
import File from "../models/fileModel.js";
import Directory from "../models/directoryModel.js";
import User from "../models/userModel.js";
import {
  createGetSignedUrl,
  createUploadSignedUrl,
  deleteS3File,
  getS3FileMetaData,
} from "../config/s3.js";
import { hasDeletedAncestor } from "../services/directoryService.js";

export const updateDirectoriesSize = async (parentId, deltaSize) => {
  while (parentId) {
    const dir = await Directory.findById(parentId);
    dir.size += deltaSize;
    await dir.save();
    parentId = dir.parentDirId;
  }
};

export const getFiles = async (req, res, next) => {
  const { id } = req.params;
  const user = req.user;

  try {
    const fileData = await File.findOne({ _id: id, userId: req.user._id }).lean();

    if (
      !fileData ||
      fileData.isDeleted ||
      (await hasDeletedAncestor(fileData.parentDirId, user._id))
    ) {
      return res.status(404).json({ error: "File not found or moved to trash!" });
    }

    if (req.query.action === "download") {
      const fileUrl = await createGetSignedUrl({
        key: `${id}${fileData.extension}`,
        download: true,
        filename: fileData.name,
      });
      return res.redirect(fileUrl);
    }

    const fileUrl = await createGetSignedUrl({
      key: `${id}${fileData.extension}`,
      filename: fileData.name,
    });
    return res.redirect(fileUrl);
  } catch (err) {
    console.log(err);
    next(err);
  }
};

export const renameFile = async (req, res, next) => {
  const { id } = req.params;
  const user = req.user;

  try {
    const file = await File.findOne({ _id: id, userId: req.user._id, isDeleted: false });

    if (!file || (await hasDeletedAncestor(file.parentDirId, user._id))) {
      return res.status(404).json({ error: "File not found or moved to trash!" });
    }

    file.name = req.body.newFilename;
    await file.save();

    return res.status(200).json({ message: "File Renamed" });
  } catch (err) {
    err.status = 500;
    next(err);
  }
};

export const deleteFile = async (req, res, next) => {
  const { id } = req.params;

  try {
    const file = await File.findOne({
      _id: id,
      userId: req.user._id,
    });

    if (!file) {
      return res.status(404).json({ error: "File not found!" });
    }

    file.isDeleted = true;
    file.deletedAt = Date.now();
    await file.save();

    return res.json({ message: "File moved to the trash!" });
  } catch (err) {
    next(err);
  }
};

export const uploadInitiate = async (req, res, next) => {
  const parentDirId = req.body.parentDirId || req.user.rootDirId;

  try {
    const parentDirData = await Directory.findOne({
      _id: parentDirId,
      userId: req.user._id,
    });

    // Check if parent directory exists
    if (
      !parentDirData ||
      parentDirData.isDeleted ||
      (await hasDeletedAncestor(parentDirData.parentDirId, req.user._id))
    ) {
      return res.status(404).json({ error: "Parent directory not found or moved to trash!" });
    }

    const requestedName = req.body.name;

    const filename =
      typeof requestedName === "string" && requestedName.trim() ? requestedName.trim() : "untitled";

    if (filename.length > 255) {
      return res.status(400).json({ error: "Invalid file name" });
    }

    const filesize = req.body.size;

    if (!Number.isSafeInteger(filesize) || filesize <= 0) {
      return res.status(400).json({ error: "Invalid file size" });
    }

    const user = await User.findById(req.user._id);
    const rootDir = await Directory.findById(req.user.rootDirId);

    const remainingSpace = user.maxStorageInBytes - rootDir.size;

    if (filesize > remainingSpace) {
      console.log("File is too large");
      return res.status(507).json({ error: "Not enough storage" });
    }

    const extension = path.extname(filename);

    const contentType = req.body.contentType;

    if (typeof contentType !== "string" || !contentType.trim()) {
      return res.status(400).json({ error: "Invalid file type" });
    }

    const insertedFile = await File.insertOne({
      extension,
      name: filename,
      size: filesize,
      parentDirId: parentDirData._id,
      userId: req.user._id,
      isUploading: true,
    });

    const uploadedSignedUrl = await createUploadSignedUrl({
      key: `${insertedFile.id}${insertedFile.extension}`,
      contentType,
    });

    return res.json({ uploadedSignedUrl, fileId: insertedFile.id });
  } catch (err) {
    return next(err);
  }
};

export const uploadComplete = async (req, res, next) => {
  try {
    const fileData = await File.findOne({
      _id: req.body.fileId,
      userId: req.user._id,
      isUploading: true,
    });

    if (!fileData) {
      return res.status(404).json({ error: "File not found or moved to trash!" });
    }
    const s3FileName = `${fileData.id}${fileData.extension}`;

    if (fileData.isDeleted || (await hasDeletedAncestor(fileData.parentDirId, req.user._id))) {
      await deleteS3File(s3FileName);
      await fileData.deleteOne();
      return res.status(404).json({ error: "File not found or moved to trash!" });
    }

    const fileMetaData = await getS3FileMetaData(s3FileName);

    if (fileData.size !== fileMetaData.ContentLength) {
      await deleteS3File(s3FileName);
      await fileData.deleteOne();
      return res.status(400).json({ error: "File size doesn't match" });
    }

    const completed = await File.updateOne(
      { _id: fileData._id, userId: req.user._id, isUploading: true, isDeleted: false },
      { $set: { isUploading: false } },
    );
    if (!completed.modifiedCount) {
      return res.status(409).json({ error: "Upload is no longer pending." });
    }
    await updateDirectoriesSize(fileData.parentDirId, fileData.size);
    return res.json({ message: "upload completed" });
  } catch (err) {
    next(err);
  }
};

export const cancelUpload = async (req, res, next) => {
  try {
    await File.db.transaction(async (session) => {
      const pending = await File.findOneAndDelete(
        { _id: req.params.id, userId: req.user._id, isUploading: true },
        { session },
      );
      if (pending) {
        // The PUT may have finished just before the browser cancelled.
        await deleteS3File(`${pending._id}${pending.extension}`);
      }
    });
    return res.sendStatus(204);
  } catch (error) {
    next(error);
  }
};
