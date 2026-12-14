import express from "express";
import {
  updateLiveBeds,
  getAdminStats,
  admitPatient,
  dischargePatient,
} from "../controllers/adminController.js";
import { verifyToken, authorizeRoles } from "../middleware/authMiddleware.js";

const router = express.Router();

// Strictly ADMIN only — Doctors and Patients receive 403 Forbidden
router.use(verifyToken);
router.use(authorizeRoles("admin"));

router.get("/stats", getAdminStats);
router.patch("/beds", updateLiveBeds);
router.post("/admit", admitPatient);
router.patch("/discharge/:id", dischargePatient);

export default router;
