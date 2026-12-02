import Directory from "../models/directoryModel.js";
import File from "../models/fileModel.js";
import { deleteS3Files } from "../config/s3.js";
import { updateDirectoriesSize } from "../controllers/filesController.js";

export const hasDeletedAncestor = async (parentDirId, userId) => {
  while (parentDirId !== null) {
    const directory = await Directory.findOne({ _id: parentDirId, userId });

    if (!directory) return true;
    if (directory.isDeleted) return true;

    parentDirId = directory.parentDirId;
  }
  return false;
};

export const deleteDirectoryPermanently = async (directoryData) => {
  const { _id: id, userId, parentDirId, size } = directoryData;

  try {
    async function getDirectoriesContent(id) {
      let [directories, files] = await Promise.all([
        Directory.find({ parentDirId: id, userId }).select("_id"),
        File.find({ parentDirId: id, userId }).select("extension"),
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

      for (let offset = 0; offset < keys.length; offset += 1000) {
        const result = await deleteS3Files(keys.slice(offset, offset + 1000));
        if (result.Errors?.length) {
          throw new Error("S3 could not delete all folder contents. Retry cleanup.");
        }
      }
    }

    await Promise.all([
      File.deleteMany({
        _id: { $in: files.map(({ _id }) => _id) },
        userId,
      }),

      Directory.deleteMany({
        _id: { $in: [...directories.map(({ _id }) => _id), id] },
        userId,
      }),
    ]);

    await updateDirectoriesSize(parentDirId, -size);
  } catch (error) {
    throw error;
  }
};

export const getBreadcrumbs = async (currentDirId, userId) => {
  const breadcrumbs = [];

  while (currentDirId !== null) {
    const currentDir = await Directory.findOne({ userId, _id: currentDirId }).select(
      "name parentDirId",
    );

    if (!currentDir) throw new Error("Directory not found!");
    breadcrumbs.push(currentDir);

    currentDirId = currentDir.parentDirId;
  }

  return breadcrumbs.reverse();
};
