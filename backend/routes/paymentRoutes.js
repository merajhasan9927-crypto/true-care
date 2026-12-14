import express from "express";
import { verifyToken, authorizeRoles } from "../middleware/authMiddleware.js";
import {
  initSSLPayment,
  sslSuccess,
  sslFail,
  sslCancel,
  getMyPayments,
} from "../controllers/paymentController.js";

const router = express.Router();

// Strictly PATIENT-only routes
router.post(
  "/ssl/init",
  verifyToken,
  authorizeRoles("patient"),
  initSSLPayment,
);
router.get("/my", verifyToken, authorizeRoles("patient"), getMyPayments);

// Public SSLCommerz gateway redirect callbacks (POST & GET)
router.post("/ssl/success", sslSuccess);
router.get("/ssl/success", sslSuccess);
router.post("/ssl/fail", sslFail);
router.get("/ssl/fail", sslFail);
router.post("/ssl/cancel", sslCancel);
router.get("/ssl/cancel", sslCancel);

export default router;
