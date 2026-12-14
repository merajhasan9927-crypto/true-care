import express from "express";
import { verifyToken } from "../middleware/authMiddleware.js";
import {
  initSSLPayment,
  renderSandboxCheckout,
  sslSuccess,
  sslFail,
  sslCancel,
  getMyPayments,
  getMyEntitlements,
  revokeMyPass,
  clearPendingPayments,
  getAllPayments,
  adminUpdatePaymentStatus,
} from "../controllers/paymentController.js";

const router = express.Router();

// SSLCommerz public gateway & callbacks
router.get("/ssl/checkout", renderSandboxCheckout);
router.post("/ssl/success", sslSuccess);
router.get("/ssl/success", sslSuccess);
router.post("/ssl/fail", sslFail);
router.get("/ssl/fail", sslFail);
router.post("/ssl/cancel", sslCancel);
router.get("/ssl/cancel", sslCancel);

// Patient authenticated routes (static paths MUST come before /:id)
router.post("/ssl/init", verifyToken, initSSLPayment);
router.get("/my", verifyToken, getMyPayments);
router.get("/entitlements", verifyToken, getMyEntitlements);
router.delete("/pending", verifyToken, clearPendingPayments);
router.patch("/:id/revoke", verifyToken, revokeMyPass);

// Admin routes
router.get("/admin/all", verifyToken, getAllPayments);
router.patch("/admin/:id/status", verifyToken, adminUpdatePaymentStatus);

export default router;
