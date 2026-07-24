import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import dotenv from "dotenv";
import Razorpay from "razorpay";
import crypto from "crypto";

dotenv.config();

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Initialize Razorpay
const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID || "rzp_test_dummyKey",
  key_secret: process.env.RAZORPAY_KEY_SECRET || "dummySecret",
});

// Database Connection
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("✅ Successfully connected to MongoDB!"))
  .catch((error) =>
    console.error("❌ Error connecting to MongoDB:", error.message),
  );

// --- MONGOOSE SCHEMAS ---

// Product Schema
const productSchema = new mongoose.Schema({
  id: { type: String, required: true },
  emoji: String,
  category: String,
  nameKn: String,
  nameEn: String,
  labelEn: String,
  price: Number,
  allergen: String,
  allergenKn: String,
  desc: String,
  descKn: String,
  badge: String,
  rating: Number,
  reviewsCount: Number,
  imageUrl: String,
});
const Product = mongoose.model("Product", productSchema);

// Order Schema
const orderSchema = new mongoose.Schema({
  orderId: String,
  customerName: String,
  email: String,
  customerPhone: String,
  address: String,
  paymentMethod: String,
  paymentStatus: { type: String, default: "Pending" },
  items: Array,
  totalAmount: Number,
  status: { type: String, default: "ORDER_PLACED" },
  createdAt: { type: Date, default: Date.now },
});
const Order = mongoose.model("Order", orderSchema);

// --- API ROUTES ---

// 1. Basic Health Check
app.get("/", (req, res) => {
  res.send("Welcome to the SweetDelights Backend API!");
});

// 2. GET all products (For your React Catalog)
app.get("/api/products", async (req, res) => {
  try {
    const products = await Product.find();
    res.json(products);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// 3. POST new order (When customer checks out)
app.post("/api/orders", async (req, res) => {
  try {
    const newOrder = new Order(req.body);
    await newOrder.save();
    res.status(201).json({
      success: true,
      message: "Order saved to MongoDB!",
      order: newOrder,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// 3b. GET single order by orderId (For Order Tracking)
app.get("/api/orders/:orderId", async (req, res) => {
  try {
    const order = await Order.findOne({ orderId: req.params.orderId });
    if (!order) {
      return res.status(404).json({ success: false, message: "Order not found" });
    }
    res.json({ success: true, order });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});


// 3c. GET all orders for a specific user email
app.get("/api/orders/user/:email", async (req, res) => {
  try {
    const orders = await Order.find({ email: req.params.email }).sort({ createdAt: -1 });
    res.json({ success: true, orders });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});


// 4. GET all orders (For Admin Panel)
app.get("/api/admin/orders", async (req, res) => {
  try {
    const orders = await Order.find().sort({ createdAt: -1 });
    res.json(orders);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// 5. PATCH update order status (For Admin Panel)
app.patch("/api/admin/orders/:orderId/status", async (req, res) => {
  try {
    const { status } = req.body;
    const updatedOrder = await Order.findOneAndUpdate(
      { orderId: req.params.orderId },
      { status },
      { new: true },
    );
    res.json({ success: true, order: updatedOrder });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// --- RAZORPAY PAYMENT ROUTES ---

// 6. Create Razorpay Payment Order
app.post("/api/payment/create-order", async (req, res) => {
  try {
    const { amount } = req.body; // Amount in INR
    const options = {
      amount: Math.round(amount * 100), // Razorpay accepts amount in paise
      currency: "INR",
      receipt: `receipt_${Date.now()}`,
    };

    const razorpayOrder = await razorpay.orders.create(options);
    res.json({
      ...razorpayOrder,
      key: process.env.RAZORPAY_KEY_ID || "rzp_test_TGakiCn3THN42i",
    });
  } catch (error) {
    const errorMessage = error.error ? error.error.description : error.message;
    res.status(500).json({ message: errorMessage || "Payment order creation failed" });
  }
});

// 7. Verify Razorpay Payment Signature
app.post("/api/payment/verify", async (req, res) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } =
      req.body;

    const body = razorpay_order_id + "|" + razorpay_payment_id;
    const expectedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(body.toString())
      .digest("hex");

    if (expectedSignature === razorpay_signature) {
      res.json({ success: true, message: "Payment verified successfully!" });
    } else {
      res
        .status(400)
        .json({ success: false, message: "Invalid payment signature" });
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`🚀 Server is running beautifully on http://localhost:${PORT}`);
});
