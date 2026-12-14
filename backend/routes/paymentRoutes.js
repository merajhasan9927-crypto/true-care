import express from "express";
import { verifyToken, authorizeRoles } from "../middleware/authMiddleware.js";
import {
  submitPayment,
  getMyPayments,
  getAllPayments,
  updatePaymentStatus,
} from "../controllers/paymentController.js";

const router = express.Router();

// Strictly PATIENT-only payment endpoints
router.post("/", verifyToken, authorizeRoles("patient"), submitPayment);
router.get("/my", verifyToken, authorizeRoles("patient"), getMyPayments);

// Strictly ADMIN-only verification endpoints
router.get("/admin/all", verifyToken, authorizeRoles("admin"), getAllPayments);
router.patch(
  "/admin/:id/status",
  verifyToken,
  authorizeRoles("admin"),
  updatePaymentStatus,
);

export default router;
