import { deleteS3Files } from "../config/s3.js";
import Directory from "../models/directoryModel.js";
import File from "../models/fileModel.js";
import { deleteDirectoryPermanently, hasDeletedAncestor } from "../services/directoryService.js";
import { updateDirectoriesSize } from "./filesController.js";
import { deleteFilePermanently } from "../services/fileService.js";

export const getTrashItems = async (req, res, next) => {
  try {
    const user = req.user;

    const [directories, files] = await Promise.all([
      Directory.find({ userId: user._id, isDeleted: true }),
      File.find({ userId: user._id, isDeleted: true }),
    ]);

    const filterDirectories = [];

    for (const directory of directories) {
      if (!(await hasDeletedAncestor(directory.parentDirId, user._id))) {
        filterDirectories.push(directory);
      }
    }

    const filterFiles = [];

    for (const file of files) {
      if (!(await hasDeletedAncestor(file.parentDirId, user._id))) {
        filterFiles.push(file);
      }
    }

    return res.json({ directories: filterDirectories, files: filterFiles });
  } catch (error) {
    next(error);
  }
};

export const restoreFromTrash = async (req, res, next) => {
  try {
    const user = req.user;
    const { type, id } = req.params;

    if (type !== "directory" && type !== "file") {
      return res.status(400).json({ error: "File type is not matching!" });
    }

    const Model = type === "file" ? File : Directory;

    const item = await Model.findOne({ userId: user._id, _id: id, isDeleted: true });

    if (!item) {
      return res.status(404).json({ error: "Item not found!" });
    }

    if (await hasDeletedAncestor(item.parentDirId, user._id)) {
      return res.status(409).json({ error: "Restore the parent directory first!" });
    }

    item.isDeleted = false;
    item.deletedAt = null;
    await item.save();

    return res.json({ message: "Item restored!!" });
  } catch (error) {
    next(error);
  }
};

export const permanentDeleteFile = async (req, res, next) => {
  const { id } = req.params;
  const user = req.user;

  try {
    const file = await File.findOne({
      _id: id,
      userId: user._id,
      isDeleted: true,
    });

    if (!file) {
      return res.status(404).json({ error: "File not found!" });
    }

    if (await hasDeletedAncestor(file.parentDirId, user._id)) {
      return res.status(409).json({ error: "Restore the parent directory first!" });
    }

    await deleteFilePermanently(file);

    return res.status(200).json({ message: "File Deleted Successfully" });
  } catch (err) {
    next(err);
  }
};

export const permanentDeleteDirectory = async (req, res, next) => {
  const { id } = req.params;
  const user = req.user;

  if (user.rootDirId.equals(id)) {
    return res.status(403).json({
      error: "Root directory cannot be deleted!",
    });
  }

  try {
    const directoryData = await Directory.findOne({
      _id: id,
      userId: req.user._id,
      isDeleted: true,
    }).lean();

    if (!directoryData) {
      return res.status(404).json({ error: "Directory not found!" });
    }

    if (await hasDeletedAncestor(directoryData.parentDirId, user._id)) {
      return res.status(409).json({ error: "Restore the parent directory first!" });
    }

    async function getDirectoriesContent(id) {
      let [directories, files] = await Promise.all([
        Directory.find({ parentDirId: id, userId: user._id }).select("_id"),
        File.find({ parentDirId: id, userId: user._id }).select("extension"),
      ]);

      for (const { _id } of directories) {
        const { directories: childDirectories, files: childFiles } =
          await getDirectoriesContent(_id);
        directories = [...directories, ...childDirectories];
        files = [...files, ...childFiles];
      }

      return { directories, files };
    }

    const { directories, files } = await getDirectoriesContent(id);

    if (files.length > 0) {
      const keys = files.map(({ _id, extension }) => ({
        Key: `${_id}${extension}`,
      }));

      await deleteS3Files(keys);
    }

    await Promise.all([
      File.deleteMany({ _id: { $in: files.map(({ _id }) => _id) }, userId: user._id }),
      Directory.deleteMany({
        _id: { $in: [...directories.map(({ _id }) => _id), id] },
        userId: user._id,
      }),
    ]);

    await updateDirectoriesSize(directoryData.parentDirId, -directoryData.size);

    return res.json({ message: "Files deleted successfully" });
  } catch (err) {
    next(err);
  }
};

export const emptyTrash = async (req, res, next) => {
  try {
    const user = req.user;

    const [directories, files] = await Promise.all([
      Directory.find({ userId: user._id, isDeleted: true }),
      File.find({ userId: user._id, isDeleted: true }),
    ]);

    const filteredDirectories = [];
    const filteredFiles = [];

    for (const directory of directories) {
      if (user.rootDirId.equals(directory._id)) {
        continue;
      }

      if (!(await hasDeletedAncestor(directory.parentDirId, user._id))) {
        filteredDirectories.push(directory);
      }
    }

    for (const file of files) {
      if (!(await hasDeletedAncestor(file.parentDirId, user._id))) {
        filteredFiles.push(file);
      }
    }

    for (const directory of filteredDirectories) {
      await deleteDirectoryPermanently(directory);
    }

    for (const file of filteredFiles) {
      await deleteFilePermanently(file);
    }

    return res.status(200).json({
      message: "Trash emptied successfully!",
    });
  } catch (error) {
    next(error);
  }
};
