import "dotenv/config";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import directoryRoutes from "./routes/directoryRoutes.js";
import filesRoutes from "./routes/filesRoutes.js";
import trashRoutes from "./routes/trashRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import subscriptionRoutes from "./routes/subscriptionRoutes.js";
import webhookRoutes from "./routes/webhookRoutes.js";
import checkAuth from "./middleware/auth.js";
import { connectDB } from "./config/db.js";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";

await connectDB();

const app = express();
const PORT = process.env.PORT || 3000;

app.set("trust proxy", 1);

const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  ipv6Subnet: 56,
});

app.use(helmet());
app.use(globalLimiter);
app.use(cookieParser(process.env.SESSION_SECRET));
app.use(express.json());
app.use(
  cors({
    origin: process.env.CLIENT_URL,
    credentials: true,
  }),
);

app.get("/", (req, res) => {
  return res.json({ message: "hello from cloud storage!" });
});

app.use("/directory", checkAuth, directoryRoutes);
app.use("/file", checkAuth, filesRoutes);
app.use("/subscriptions", checkAuth, subscriptionRoutes);
app.use("/trash", checkAuth, trashRoutes);
app.use("/", userRoutes);
app.use("/auth", authRoutes);
app.use("/webhooks", webhookRoutes);

app.use((err, req, res, next) => {
  console.log(err.errorResponse.errInfo.details.schemaRulesNotSatisfied);
  return res.status(err.status || 500).json({ error: "Something went wrong!" });
});

app.listen(PORT, () => {
  console.log(`server started port at ${PORT}`);
});
