import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import http from "http";
import { Server } from "socket.io";
import connectDB from "./config/db.js";

import authRoutes from "./routes/authRoutes.js";
import aiRoutes from "./routes/aiRoutes.js";
import appointmentRoutes from "./routes/appointmentRoutes.js";
import ehrRoutes from "./routes/ehrRoutes.js";
import dispatchRoutes from "./routes/dispatchRoutes.js";
import mapsRoutes from "./routes/mapsRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import paymentRoutes from "./routes/paymentRoutes.js";

dotenv.config();

const app = express();
const server = http.createServer(app);

// CORS configuration
const allowedOrigins = [
  "http://localhost:5173",
  "https://verdant-daifuku-d04903.netlify.app",
];

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (like SSLCommerz server callbacks, curl, Postman)
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, true);
    },
    credentials: true,
  }),
);

// Body parsers (express.urlencoded is required for SSLCommerz POST callbacks)
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Socket.IO setup for live ER bed & ambulance updates
const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    credentials: true,
  },
});

app.set("io", io);

io.on("connection", socket => {
  console.log("Client connected via Socket.IO:", socket.id);
  socket.on("disconnect", () => {
    console.log("Client disconnected:", socket.id);
  });
});

// Connect to MongoDB
connectDB();

// Health check route
app.get("/", (req, res) => {
  res.status(200).json({
    status: "OK",
    service: "TrueCare Healthcare API",
  });
});

// API Routes
app.use("/api/auth", authRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/appointments", appointmentRoutes);
app.use("/api/ehr", ehrRoutes);
app.use("/api/dispatch", dispatchRoutes);
app.use("/api/maps", mapsRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/payments", paymentRoutes);

// Global error handler
app.use((err, req, res, next) => {
  console.error("Unhandled Server Error:", err.message);
  res.status(500).json({
    message: err.message || "Internal Server Error",
  });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`TrueCare Server running on port ${PORT}`);
});
