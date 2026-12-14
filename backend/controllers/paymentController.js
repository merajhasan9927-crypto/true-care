import crypto from "crypto";
import Payment from "../models/Payment.js";

const BACKEND_URL = "https://true-care-i4or.onrender.com";
const FRONTEND_URL = "https://verdant-daifuku-d04903.netlify.app";

// POST /api/payments/ssl/init (Patient only)
export const initSSLPayment = async (req, res) => {
  try {
    const { serviceTitle, amount } = req.body;

    if (!serviceTitle || !amount) {
      return res
        .status(400)
        .json({ message: "Service and amount are required." });
    }

    const storeId = (process.env.SSL_STORE_ID || "").trim();
    const storePass = (process.env.SSL_STORE_PASS || "").trim();

    if (!storeId || !storePass) {
      return res.status(500).json({
        message:
          "SSLCommerz Sandbox credentials (SSL_STORE_ID / SSL_STORE_PASS) are not configured on Render.",
      });
    }

    const tranId = `TC-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

    await Payment.create({
      patientUid: req.user.uid,
      patientEmail: req.user.email,
      patientName: req.user.name || req.user.email.split("@")[0],
      serviceTitle: serviceTitle.trim(),
      amount: Number(amount),
      currency: "BDT",
      method: "SSLCommerz",
      transactionId: tranId,
      status: "pending",
    });

    const formData = new URLSearchParams({
      store_id: storeId,
      store_passwd: storePass,
      total_amount: String(Number(amount)),
      currency: "BDT",
      tran_id: tranId,
      success_url: `${BACKEND_URL}/api/payments/ssl/success`,
      fail_url: `${BACKEND_URL}/api/payments/ssl/fail`,
      cancel_url: `${BACKEND_URL}/api/payments/ssl/cancel`,
      ipn_url: `${BACKEND_URL}/api/payments/ssl/success`,
      shipping_method: "NO",
      product_name: serviceTitle.trim(),
      product_category: "Healthcare",
      product_profile: "non-physical-goods",
      cus_name: req.user.name || "TrueCare Patient",
      cus_email: req.user.email,
      cus_add1: "Dhaka",
      cus_city: "Dhaka",
      cus_postcode: "1200",
      cus_country: "Bangladesh",
      cus_phone: "01700000000",
    });

    const sslRes = await fetch(
      "https://sandbox.sslcommerz.com/gwprocess/v4/api.php",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: formData.toString(),
      },
    );

    const sslData = await sslRes.json();

    if (sslData?.status === "SUCCESS" && sslData?.GatewayPageURL) {
      return res.status(200).json({ gatewayUrl: sslData.GatewayPageURL });
    }

    return res.status(400).json({
      message:
        sslData?.failedreason || "Failed to initialize SSLCommerz gateway.",
    });
  } catch (error) {
    console.error("SSLCommerz Init Error:", error.message);
    res.status(500).json({ message: "Gateway initialization error." });
  }
};

// POST /api/payments/ssl/success (SSLCommerz Callback)
export const sslSuccess = async (req, res) => {
  try {
    const tranId = req.body?.tran_id || req.query?.tran_id;
    const cardType = req.body?.card_type || "SSLCommerz";
    const bankTranId = req.body?.bank_tran_id || "";

    if (tranId) {
      await Payment.findOneAndUpdate(
        { transactionId: tranId },
        {
          $set: {
            status: "paid",
            method: cardType,
            bankTranId,
          },
        },
      );
    }

    return res.redirect(`${FRONTEND_URL}/payments?payment=success`);
  } catch (error) {
    console.error("SSL Success Callback Error:", error.message);
    return res.redirect(`${FRONTEND_URL}/payments?payment=error`);
  }
};

// POST /api/payments/ssl/fail (SSLCommerz Callback)
export const sslFail = async (req, res) => {
  try {
    const tranId = req.body?.tran_id || req.query?.tran_id;
    if (tranId) {
      await Payment.findOneAndUpdate(
        { transactionId: tranId },
        { $set: { status: "failed" } },
      );
    }
    return res.redirect(`${FRONTEND_URL}/payments?payment=failed`);
  } catch (error) {
    return res.redirect(`${FRONTEND_URL}/payments?payment=failed`);
  }
};

// POST /api/payments/ssl/cancel (SSLCommerz Callback)
export const sslCancel = async (req, res) => {
  try {
    const tranId = req.body?.tran_id || req.query?.tran_id;
    if (tranId) {
      await Payment.findOneAndUpdate(
        { transactionId: tranId },
        { $set: { status: "cancelled" } },
      );
    }
    return res.redirect(`${FRONTEND_URL}/payments?payment=cancelled`);
  } catch (error) {
    return res.redirect(`${FRONTEND_URL}/payments?payment=cancelled`);
  }
};

// GET /api/payments/my (Patient only)
export const getMyPayments = async (req, res) => {
  try {
    const payments = await Payment.find({
      $or: [{ patientUid: req.user.uid }, { patientEmail: req.user.email }],
    }).sort({ createdAt: -1 });

    res.status(200).json({ payments });
  } catch (error) {
    console.error("Get My Payments Error:", error.message);
    res.status(500).json({ message: "Failed to load payment history." });
  }
};
