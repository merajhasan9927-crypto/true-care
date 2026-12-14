import express from "express";
import { verifyToken, authorizeRoles } from "../middleware/authMiddleware.js";
import {
  getAllUsers,
  updateUserRole,
  getAllDispatches,
  updateDispatchStatus,
  getAllHospitals,
  updateHospitalBeds,
} from "../controllers/adminController.js";

const router = express.Router();

// Strictly ADMIN only — Doctors and Patients receive 403 Forbidden
router.use(verifyToken, authorizeRoles("admin"));

router.get("/users", getAllUsers);
router.put("/users/:id/role", updateUserRole);
router.get("/dispatches", getAllDispatches);
router.put("/dispatches/:id", updateDispatchStatus);
router.get("/hospitals", getAllHospitals);
router.put("/hospitals/:id/beds", updateHospitalBeds);

export default router;
