import File from "../models/fileModel.js";
import "dotenv/config";
import { connectDB } from "../config/db.js";
import mongoose from "mongoose";
import Directory from "../models/directoryModel.js";
import { deleteDirectoryPermanently } from "./directoryService.js";
import { deleteFilePermanently } from "./fileService.js";

await connectDB();

// const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
const cutoff = new Date(Date.now() - 60 * 1000);

const timeToDeleteFile = async () => {
  try {
    const files = await File.find({
      isDeleted: true,
      deletedAt: { $lte: cutoff },
    });

    if (files.length === 0) return;

    for (const file of files) {
      await deleteFilePermanently(file);
    }
  } catch (error) {
    console.log(error);
    process.exitCode = 1;
  }
};

const timeToDeleteDirectory = async () => {
  try {
    const directories = await Directory.find({
      isDeleted: true,
      deletedAt: { $lte: cutoff },
    });

    if (directories.length === 0) return;

    for (const directory of directories) {
      await deleteDirectoryPermanently(directory);
    }
  } catch (error) {
    console.log(error);
    process.exitCode = 1;
  }
};

try {
  await timeToDeleteFile();
  await timeToDeleteDirectory();
} finally {
  await mongoose.disconnect();
}
