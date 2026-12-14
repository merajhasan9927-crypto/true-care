import express from "express";
import { verifyToken, authorizeRoles } from "../middleware/authMiddleware.js";
import {
  createAppointment,
  getMyAppointments,
  getDoctorAppointments,
  completeConsultation,
} from "../controllers/appointmentController.js";

const router = express.Router();

// Patient-only routes
router.post("/", verifyToken, authorizeRoles("patient"), createAppointment);
router.get("/my", verifyToken, authorizeRoles("patient"), getMyAppointments);

// Doctor-only routes
router.get(
  "/doctor/queue",
  verifyToken,
  authorizeRoles("doctor"),
  getDoctorAppointments,
);
router.put(
  "/:id/prescribe",
  verifyToken,
  authorizeRoles("doctor"),
  completeConsultation,
);

export default router;
