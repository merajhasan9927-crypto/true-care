import Payment from "../models/Payment.js";

// Middleware that blocks unpaid patients (402 PAYMENT_REQUIRED) from using gated features
export const requirePaidService = allowedServices => {
  return async (req, res, next) => {
    try {
      if (req.user?.role === "doctor" || req.user?.role === "admin") {
        return next();
      }

      const activePayment = await Payment.findOne({
        $or: [{ patientUid: req.user.uid }, { patientEmail: req.user.email }],
        serviceTitle: { $in: allowedServices },
        status: "paid",
      });

      if (!activePayment) {
        return res.status(402).json({
          code: "PAYMENT_REQUIRED",
          message: `Access locked: Complete payment for "${allowedServices[0]}" in Payments to unlock this feature.`,
          requiredServices: allowedServices,
        });
      }

      req.paymentPass = activePayment;
      next();
    } catch (error) {
      console.error("Payment Gate Error:", error.message);
      res.status(500).json({ message: "Failed to verify payment access." });
    }
  };
};
