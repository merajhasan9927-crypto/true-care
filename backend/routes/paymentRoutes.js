import express from "express";
import { verifyToken, authorizeRoles } from "../middleware/authMiddleware.js";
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

// Strictly PATIENT-only routes
router.post(
  "/ssl/init",
  verifyToken,
  authorizeRoles("patient"),
  initSSLPayment,
);
router.get("/my", verifyToken, authorizeRoles("patient"), getMyPayments);
router.get(
  "/entitlements",
  verifyToken,
  authorizeRoles("patient"),
  getMyEntitlements,
);
router.patch(
  "/:id/revoke",
  verifyToken,
  authorizeRoles("patient"),
  revokeMyPass,
);
router.delete(
  "/pending",
  verifyToken,
  authorizeRoles("patient"),
  clearPendingPayments,
);

// Strictly ADMIN-only routes
router.get("/admin/all", verifyToken, authorizeRoles("admin"), getAllPayments);
router.patch(
  "/admin/:id/status",
  verifyToken,
  authorizeRoles("admin"),
  adminUpdatePaymentStatus,
);

// Hosted Checkout & Gateway Callback Endpoints
router.get("/ssl/checkout", renderSandboxCheckout);
router.post("/ssl/success", sslSuccess);
router.get("/ssl/success", sslSuccess);
router.post("/ssl/fail", sslFail);
router.get("/ssl/fail", sslFail);
router.post("/ssl/cancel", sslCancel);
router.get("/ssl/cancel", sslCancel);

export default router;
