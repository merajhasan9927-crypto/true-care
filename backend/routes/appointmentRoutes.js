import express from "express";
import { verifyToken } from "../middleware/authMiddleware.js";
import * as appointmentController from "../controllers/appointmentController.js";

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

const allowDoctorOrAdmin = (req, res, next) => {
  const role = String(req.user?.role || "").toLowerCase();
  if (role === "doctor" || role === "admin") {
    return next();
  }
  return res
    .status(403)
    .json({ message: "Access denied. Requires [doctor] privileges." });
};

const handleCreate =
  appointmentController.bookAppointment ||
  appointmentController.createAppointment ||
  appointmentController.scheduleAppointment ||
  appointmentController.addAppointment;

const handleGetMy =
  appointmentController.getMyAppointments ||
  appointmentController.getPatientAppointments ||
  appointmentController.getAppointments;

const handleGetAll =
  appointmentController.getAllAppointments ||
  appointmentController.getAppointments;

const handleUpdate =
  appointmentController.updateAppointmentStatus ||
  appointmentController.updateAppointment;

const handlePrescribe =
  appointmentController.issuePrescription ||
  appointmentController.createPrescription ||
  appointmentController.addPrescription ||
  handleUpdate;

router.use(verifyToken);

// Doctor routes (placed before /:id)
if (handleGetAll) router.get("/doctor/queue", allowDoctorOrAdmin, handleGetAll);
if (handlePrescribe) {
  router.post("/:id/prescribe", allowDoctorOrAdmin, handlePrescribe);
  router.patch("/:id/prescribe", allowDoctorOrAdmin, handlePrescribe);
  router.put("/:id/prescribe", allowDoctorOrAdmin, handlePrescribe);
}

if (handleGetMy) router.get("/my", allowPatientOrAdmin, handleGetMy);
if (handleCreate) router.post("/", allowPatientOrAdmin, handleCreate);
if (handleGetAll) router.get("/", allowPatientOrAdmin, handleGetAll);
if (handleUpdate) router.patch("/:id", allowPatientOrAdmin, handleUpdate);

export default router;
