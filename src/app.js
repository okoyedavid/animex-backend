import "../src/config/dotenv.js";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import mongoSanitize from "express-mongo-sanitize";
import helmet from "helmet";
import morgan from "morgan";
import { env } from "./config/env.js";

import { errorHandler } from "./middleware/error.middleware.js";
import { notFound } from "./middleware/not-found.middleware.js";
import { healthRouter } from "./routes/health.routes.js";
import { authRouter } from "./routes/auth.routes.js";
import { globalLimiter } from "./middleware/rate-limit.middleware.js";
import { requestContext } from "./middleware/request-context.middleware.js";

const app = express();

app.set("trust proxy", 1);
app.use(requestContext);

app.use(
  cors({
    origin: env.clientUrl || "http://localhost:3000",
    credentials: true,
  }),
);
app.use(helmet());
app.use(globalLimiter);
app.use(morgan("dev"));
app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({ extended: true, limit: "10kb" }));
app.use(cookieParser());
app.use(mongoSanitize());

app.get("/", (_req, res) => {
  res.json({
    message: "Backend API is running.",
  });
});

app.use("/api/health", healthRouter);
app.use("/api/auth", authRouter);

app.use(notFound);
app.use(errorHandler);
export { app };
