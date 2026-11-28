import { deleteS3File } from "../config/s3.js";
import { updateDirectoriesSize } from "../controllers/filesController.js";

export const deleteFilePermanently = async (fileData) => {
  await deleteS3File(`${fileData.id}${fileData.extension}`);
  await fileData.deleteOne();

  if (!fileData.isUploading) {
    await updateDirectoriesSize(fileData.parentDirId, -fileData.size);
  }
};
