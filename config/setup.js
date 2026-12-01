import mongoose from "mongoose";
import { connectDB } from "./db.js";

await connectDB();

const client = mongoose.connection.getClient();

try {
  const db = mongoose.connection.db;
  const command = "collMod";

  await db.command({
    [command]: "users",
    validator: {
      $jsonSchema: {
        bsonType: "object",
        required: ["_id", "name", "email", "rootDirId"],
        properties: {
          _id: {
            bsonType: "objectId",
          },
          name: {
            bsonType: "string",
            minLength: 3,
            description: "Name should be in string and at least three characters",
          },
          email: {
            bsonType: "string",
            description: "Please enter a valid email",
            pattern: "^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+.[a-zA-Z]{2,}$",
          },
          password: {
            bsonType: "string",
            minLength: 4,
          },
          rootDirId: {
            bsonType: "objectId",
          },
          picture: {
            bsonType: "string",
          },
          role: {
            enum: ["Admin", "Manager", "User"],
          },
          maxStorageInBytes: {
            bsonType: ["long", "int", "double"],
          },
          deleted: {
            bsonType: "bool",
          },
          __v: {
            bsonType: "int",
          },
          createdAt: {
            bsonType: "date",
          },
          updatedAt: {
            bsonType: "date",
          },
        },
        additionalProperties: false,
      },
    },
    validationAction: "error",
    validationLevel: "strict",
  });

  await db.command({
    [command]: "directories",
    validator: {
      $jsonSchema: {
        bsonType: "object",
        required: ["_id", "name", "size", "parentDirId", "userId", "isDeleted", "deletedAt"],
        properties: {
          _id: {
            bsonType: "objectId",
          },
          name: {
            bsonType: "string",
          },
          size: {
            bsonType: "int",
          },
          parentDirId: {
            bsonType: ["objectId", "null"],
          },
          userId: {
            bsonType: "objectId",
          },
          __v: {
            bsonType: "int",
          },
          createdAt: {
            bsonType: "date",
          },
          updatedAt: {
            bsonType: "date",
          },
          isDeleted: {
            bsonType: "bool",
          },
          deletedAt: {
            bsonType: ["date", "null"],
          },
        },
        additionalProperties: false,
      },
    },
    validationAction: "error",
    validationLevel: "strict",
  });

  await db.command({
    [command]: "files",
    validator: {
      $jsonSchema: {
        bsonType: "object",
        required: [
          "_id",
          "extension",
          "name",
          "size",
          "parentDirId",
          "userId",
          "isDeleted",
          "deletedAt",
        ],
        properties: {
          _id: {
            bsonType: "objectId",
          },
          extension: {
            bsonType: "string",
          },
          name: {
            bsonType: "string",
          },
          size: {
            bsonType: "int",
          },
          parentDirId: {
            bsonType: "objectId",
          },
          userId: {
            bsonType: "objectId",
          },
          __v: {
            bsonType: "int",
          },
          createdAt: {
            bsonType: "date",
          },
          updatedAt: {
            bsonType: "date",
          },
          isUploading: {
            bsonType: "bool",
          },
          isDeleted: {
            bsonType: "bool",
          },
          deletedAt: {
            bsonType: ["date", "null"],
          },
        },
        additionalProperties: false,
      },
    },
    validationAction: "error",
    validationLevel: "strict",
  });
} catch (err) {
  console.log("Error setting up the database", err);
} finally {
  await client.close();
}
