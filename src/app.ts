import express from "express";
import cors from "cors";
import { apiRouter } from "./routes/index.js";

export const app = express();

app.set("trust proxy", 1);

app.use(cors());
app.use(express.json());
app.use("/api", apiRouter);
