import express from "express";
import { getMyEHR } from "../controllers/ehrController.js";
import { verifyToken } from "../middleware/authMiddleware.js";
import { requirePaidService } from "../middleware/paymentGateMiddleware.js";

const router = express.Router();

const HEALTH_RECORDS_SERVICES = [
  "Complete Health Vault & Records",
  "Complete Diagnostic Blood Panel",
];

router.use(verifyToken);

router.get(
  "/my-records",
  requirePaidService(HEALTH_RECORDS_SERVICES),
  getMyEHR,
);

export default router;
