import express from "express";
import { verifyToken } from "../middleware/authMiddleware.js";
import {
  bookAppointment,
  getMyAppointments,
  getAllAppointments,
  updateAppointmentStatus,
} from "../controllers/appointmentController.js";

const router = express.Router();

const allowPatientOrAdmin = (req, res, next) => {
  const role = String(req.user?.role || "").toLowerCase();
  if (role === "patient" || role === "admin") {
    return next();
  }
  return res
    .status(403)
    .json({ message: "Access denied. Requires [patient] privileges." });
};

router.use(verifyToken);

router.get("/my", allowPatientOrAdmin, getMyAppointments);
router.post("/", allowPatientOrAdmin, bookAppointment);
router.get("/", allowPatientOrAdmin, getAllAppointments);
router.patch("/:id", allowPatientOrAdmin, updateAppointmentStatus);

export default router;
