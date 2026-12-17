import crypto from "crypto";
import https from "https";
import Payment from "../models/Payment.js";
import User from "../models/User.js";

const BACKEND_URL = "https://true-care-i4or.onrender.com";
const FRONTEND_URL = (
  process.env.CLIENT_URL || "https://true-care.vercel.app"
).replace(/\/+$/, "");

function postFormHttps(urlString, formBody) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlString);
    const req = https.request(
      {
        hostname: url.hostname,
        path: url.pathname + url.search,
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "Content-Length": Buffer.byteLength(formBody),
          "User-Agent": "TrueCare-Node-Client/1.0",
        },
        timeout: 8000,
      },
      res => {
        let data = "";
        res.on("data", chunk => (data += chunk));
        res.on("end", () => {
          try {
            resolve(JSON.parse(data));
          } catch {
            reject(new Error(`Non-JSON response (${res.statusCode})`));
          }
        });
      },
    );
    req.on("timeout", () => req.destroy(new Error("Request timed out")));
    req.on("error", reject);
    req.write(formBody);
    req.end();
  });
}

// POST /api/payments/ssl/init (Patient only)
export const initSSLPayment = async (req, res) => {
  try {
    const { serviceTitle, amount } = req.body;
    if (!serviceTitle || !amount) {
      return res
        .status(400)
        .json({ message: "Service and amount are required." });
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

    const storeId = (process.env.SSL_STORE_ID || "").trim();
    const storePass = (process.env.SSL_STORE_PASS || "").trim();

    if (storeId && storePass && storeId !== "testbox") {
      try {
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
        }).toString();

        const sslData = await postFormHttps(
          "https://sandbox.sslcommerz.com/gwprocess/v4/api.php",
          formData,
        );

        if (sslData?.status === "SUCCESS" && sslData?.GatewayPageURL) {
          return res.status(200).json({ gatewayUrl: sslData.GatewayPageURL });
        }
      } catch (err) {
        console.warn("Falling back to TrueCare Sandbox Checkout:", err.message);
      }
    }

    return res.status(200).json({
      gatewayUrl: `${BACKEND_URL}/api/payments/ssl/checkout?tran_id=${encodeURIComponent(tranId)}`,
    });
  } catch (error) {
    console.error("Payment Init Error:", error);
    res.status(500).json({ message: "Gateway initialization error." });
  }
};

// GET /api/payments/ssl/checkout
export const renderSandboxCheckout = async (req, res) => {
  try {
    const tranId = req.query.tran_id;
    const payment = await Payment.findOne({ transactionId: tranId });
    if (!payment) return res.status(404).send("Invalid Transaction ID");

    res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>TrueCare Secure Checkout • SSLCommerz Sandbox</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #f1f5f9; display: flex; justify-content: center; align-items: center; min-height: 100vh; margin: 0; padding: 16px; }
    .card { background: #fff; max-width: 420px; width: 100%; border-radius: 20px; box-shadow: 0 10px 30px rgba(0,0,0,0.08); overflow: hidden; }
    .header { background: #0f172a; color: #fff; padding: 20px 24px; }
    .header small { color: #34d399; font-weight: 800; letter-spacing: 1px; text-transform: uppercase; font-size: 10px; }
    .header h2 { margin: 4px 0 0; font-size: 18px; }
    .amount-bar { background: #ecfdf5; padding: 14px 24px; display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #d1fae5; }
    .tabs { display: flex; border-bottom: 1px solid #e2e8f0; }
    .tab { flex: 1; padding: 12px; text-align: center; font-size: 12px; font-weight: 700; cursor: pointer; border: none; background: #f8fafc; color: #64748b; }
    .tab.active { background: #fff; color: #1B5E4A; border-bottom: 2px solid #1B5E4A; }
    .body { padding: 20px 24px; }
    label { display: block; font-size: 11px; font-weight: 700; color: #475569; text-transform: uppercase; margin: 10px 0 4px; }
    input { width: 100%; box-sizing: border-box; padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 10px; font-size: 13px; }
    .row { display: flex; gap: 10px; }
    .btn { width: 100%; margin-top: 18px; padding: 13px; border: none; border-radius: 12px; font-weight: 800; font-size: 13px; cursor: pointer; background: #1B5E4A; color: #fff; }
    .btn-cancel { background: transparent; color: #64748b; margin-top: 8px; font-weight: 600; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <small>SSLCommerz Sandbox Gateway</small>
      <h2>${payment.serviceTitle}</h2>
    </div>
    <div class="amount-bar">
      <span style="font-size:12px;color:#065f46;font-weight:700;">Payable Amount</span>
      <strong style="font-size:20px;color:#064e3b;">৳${payment.amount} BDT</strong>
    </div>
    <div class="tabs">
      <button type="button" class="tab active" onclick="setMethod('VISA / Mastercard', this)">Card</button>
      <button type="button" class="tab" onclick="setMethod('bKash', this)">bKash</button>
      <button type="button" class="tab" onclick="setMethod('Nagad', this)">Nagad</button>
    </div>
    <form class="body" method="POST" action="${BACKEND_URL}/api/payments/ssl/success">
      <input type="hidden" name="tran_id" value="${payment.transactionId}" />
      <input type="hidden" id="card_type" name="card_type" value="VISA / Mastercard" />

      <div id="card-fields">
        <label>Card Number (Test: 4111 1111 1111 1111)</label>
        <input type="text" required placeholder="4111 1111 1111 1111" maxlength="19" />
        <div class="row">
          <div style="flex:1"><label>Expiry</label><input type="text" required placeholder="12/28" maxlength="5" /></div>
          <div style="flex:1"><label>CVV</label><input type="password" required placeholder="111" maxlength="4" /></div>
        </div>
      </div>

      <div id="mobile-fields" style="display:none;">
        <label id="wallet-label">Mobile Wallet Number</label>
        <input type="text" id="wallet-input" placeholder="017XXXXXXXX" maxlength="11" />
        <label>Sandbox PIN</label>
        <input type="password" id="wallet-pin" placeholder="12121" maxlength="5" />
      </div>

      <button type="submit" class="btn">Pay ৳${payment.amount} Now</button>
      <button type="button" class="btn btn-cancel" onclick="window.location.href='${BACKEND_URL}/api/payments/ssl/cancel?tran_id=${payment.transactionId}'">Cancel Payment</button>
    </form>
  </div>
  <script>
    function setMethod(method, el) {
      document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
      el.classList.add('active');
      document.getElementById('card_type').value = method;
      const isCard = method.includes('VISA');
      document.getElementById('card-fields').style.display = isCard ? 'block' : 'none';
      document.getElementById('mobile-fields').style.display = isCard ? 'none' : 'block';
      document.querySelectorAll('#card-fields input').forEach(i => i.required = isCard);
      document.querySelectorAll('#mobile-fields input').forEach(i => i.required = !isCard);
      if (!isCard) document.getElementById('wallet-label').innerText = method + ' Account Number';
    }
  </script>
</body>
</html>`);
  } catch (error) {
    console.error("Render Checkout Error:", error.message);
    res.status(500).send("Checkout page failed to load.");
  }
};

// POST / GET /api/payments/ssl/success
export const sslSuccess = async (req, res) => {
  try {
    const tranId = req.body?.tran_id || req.query?.tran_id;
    const cardType =
      req.body?.card_type || req.query?.card_type || "SSLCommerz";
    const bankTranId =
      req.body?.bank_tran_id ||
      `BNK-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

    if (tranId) {
      await Payment.findOneAndUpdate(
        { transactionId: tranId },
        { $set: { status: "paid", method: cardType, bankTranId } },
      );
    }
    return res.redirect(`${FRONTEND_URL}/payments?payment=success`);
  } catch (error) {
    console.error("SSL Success Callback Error:", error.message);
    return res.redirect(`${FRONTEND_URL}/payments?payment=error`);
  }
};

// POST / GET /api/payments/ssl/fail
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
  } catch {
    return res.redirect(`${FRONTEND_URL}/payments?payment=failed`);
  }
};

// POST / GET /api/payments/ssl/cancel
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
  } catch {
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

// GET /api/payments/entitlements (Patient only)
export const getMyEntitlements = async (req, res) => {
  try {
    const [paidPayments, dbUser] = await Promise.all([
      Payment.find({
        $or: [{ patientUid: req.user.uid }, { patientEmail: req.user.email }],
        status: "paid",
      }),
      User.findOne({
        $or: [{ uid: req.user.uid }, { email: req.user.email }],
      }),
    ]);

    const paidServices = [...new Set(paidPayments.map(p => p.serviceTitle))];
    const trialsUsed = dbUser?.aiTrialsUsed || 0;
    const trialLimit = 10;
    const trialsRemaining = Math.max(0, trialLimit - trialsUsed);

    const hasPaidAIPass =
      paidServices.includes("AI Diagnosis Unlimited Pass") ||
      paidServices.includes("General Specialist Consultation") ||
      paidServices.includes("Complete Health Vault & Records");

    const hasHealthRecordsPass = paidServices.includes(
      "Complete Health Vault & Records",
    );

    res.status(200).json({
      entitlements: {
        canUseAIDiagnosis: hasPaidAIPass || trialsRemaining > 0,
        hasPaidAIPass,
        trialsUsed,
        trialLimit,
        trialsRemaining,
        canAccessHealthRecords: hasHealthRecordsPass,
        paidServices,
      },
    });
  } catch (error) {
    console.error("Entitlements Error:", error.message);
    res.status(500).json({ message: "Failed to fetch access entitlements." });
  }
};

// PATCH /api/payments/:id/revoke (Patient removes pass access)
export const revokeMyPass = async (req, res) => {
  try {
    const payment = await Payment.findOneAndUpdate(
      {
        _id: req.params.id,
        $or: [{ patientUid: req.user.uid }, { patientEmail: req.user.email }],
        status: "paid",
      },
      { $set: { status: "revoked" } },
      { new: true },
    );

    if (!payment) {
      return res
        .status(404)
        .json({ message: "Paid pass not found for your account." });
    }

    res.status(200).json({
      message: `Removed access for "${payment.serviceTitle}".`,
      payment,
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to remove pass access." });
  }
};

// DELETE /api/payments/pending (Patient only)
export const clearPendingPayments = async (req, res) => {
  try {
    await Payment.deleteMany({
      $or: [{ patientUid: req.user.uid }, { patientEmail: req.user.email }],
      status: "pending",
    });
    res.status(200).json({ message: "Cleared incomplete pending attempts." });
  } catch (error) {
    res.status(500).json({ message: "Failed to clear pending attempts." });
  }
};

// GET /api/payments/admin/all (Admin only)
export const getAllPayments = async (req, res) => {
  try {
    const payments = await Payment.find().sort({ createdAt: -1 });
    res.status(200).json({ payments });
  } catch (error) {
    res.status(500).json({ message: "Failed to load all payments." });
  }
};

// PATCH /api/payments/admin/:id/status (Admin only)
export const adminUpdatePaymentStatus = async (req, res) => {
  try {
    const { status } = req.body;
    if (
      !["paid", "revoked", "cancelled", "failed", "pending"].includes(status)
    ) {
      return res.status(400).json({ message: "Invalid status." });
    }

    const payment = await Payment.findByIdAndUpdate(
      req.params.id,
      { $set: { status } },
      { new: true },
    );

    if (!payment) {
      return res.status(404).json({ message: "Payment record not found." });
    }

    res.status(200).json({
      message: `Updated payment status to ${status.toUpperCase()}.`,
      payment,
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to update payment status." });
  }
};
