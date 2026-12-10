import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import pg from "pg";
import { randomUUID } from "crypto";

dotenv.config();

const { Pool } = pg;
const app = express();
const PORT = process.env.PORT || 3000;

// DATABASE CONFIGURATION
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL manquant dans Render Environment");
  process.exit(1);
}

console.log("DATABASE_URL détectée : true");

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

// SECURITY
app.use(helmet());

app.use(cors({
  origin: process.env.FRONTEND_URL || "*"
}));

app.use(express.json());
app.use(express.static("public"));

// RATE LIMIT
app.use("/api/", rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: "draft-7",
  legacyHeaders: false
}));


let exam = {
  open: false,
  title: "ZF FREE FIRE EXAM",
  duration: 30,
  totalQuestions: 30,
  maxScore: 300
};

function adminOnly(req, res, next) {
  const key = req.headers["x-admin-key"];

  if (!process.env.ADMIN_KEY ||
      key !== process.env.ADMIN_KEY) {
    return res.status(401).json({
      success: false,
      message: "Accès administrateur refusé."
    });
  }

  next();
}

// CREATE DATABASE TABLES
async function initializeDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS players (
      id UUID PRIMARY KEY,
      name VARCHAR(60) NOT NULL,
      nickname VARCHAR(40) NOT NULL,
      uid VARCHAR(20) UNIQUE NOT NULL,
      status VARCHAR(20) DEFAULT 'INSCRIT',
      score INTEGER,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS payments (
      id UUID PRIMARY KEY,
      name VARCHAR(60) NOT NULL,
      nickname VARCHAR(40) NOT NULL,
      uid VARCHAR(20) NOT NULL,
      reference VARCHAR(100) UNIQUE NOT NULL,
      amount INTEGER NOT NULL,
      status VARCHAR(20) DEFAULT 'PENDING',
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  console.log("PostgreSQL connected and tables ready.");
}

// SERVER STATUS
app.get("/", (req, res) => {
  res.json({
    app: "ZF FREE FIRE EXAM",
    status: "online",
    database: "PostgreSQL"
  });
});

// DATABASE HEALTH
app.get("/api/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ success: true, database: "connected" });
  } catch {
    res.status(503).json({
      success: false,
      database: "disconnected"
    });
  }
});

// EXAM INFORMATION
app.get("/api/exam", (req, res) => {
  res.json({ success: true, exam });
});

// SUBMIT PAYMENT REQUEST
// Payment is for exam service access only.
app.post("/api/payment/request", async (req, res) => {
  try {
    const { name, nickname, uid, reference } = req.body;

    if (!name || !nickname || !uid || !reference) {
      return res.status(400).json({
        success: false,
        message: "Tous les champs sont obligatoires."
      });
    }

    const cleanName = String(name).trim();
    const cleanNick = String(nickname).trim();
    const cleanUID = String(uid).trim();
    const cleanReference = String(reference).trim();

    if (
      cleanName.length > 60 ||
      cleanNick.length > 40 ||
      !/^\d{5,20}$/.test(cleanUID) ||
      cleanReference.length < 4 ||
      cleanReference.length > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "Informations invalides."
      });
    }

    const existingPlayer = await pool.query(
      "SELECT id FROM players WHERE uid = $1",
      [cleanUID]
    );

    if (existingPlayer.rows.length) {
      return res.status(409).json({
        success: false,
        message: "Cet UID est déjà inscrit."
      });
    }

    const existingPayment = await pool.query(
      "SELECT id FROM payments WHERE reference = $1",
      [cleanReference]
    );

    if (existingPayment.rows.length) {
      return res.status(409).json({
        success: false,
        message: "Cette référence a déjà été utilisée."
      });
    }

    const id = randomUUID();

    await pool.query(
      `INSERT INTO payments
       (id, name, nickname, uid, reference, amount, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'PENDING')`,
      [
        id,
        cleanName,
        cleanNick,
        cleanUID,
        cleanReference,
        250
      ]
    );

    res.status(201).json({
      success: true,
      message: "Demande reçue. En attente de vérification.",
      payment: {
        id,
        status: "PENDING"
      }
    });

  } catch (error) {
    console.error("Payment request error:", error);
    res.status(500).json({
      success: false,
      message: "Erreur serveur."
    });
  }
});

// ADMIN: VIEW PAYMENT REQUESTS
app.get("/api/admin/payments", adminOnly, async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT * FROM payments ORDER BY created_at DESC"
    );

    res.json({
      success: true,
      total: result.rowCount,
      payments: result.rows
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: "Erreur serveur."
    });
  }
});

// ADMIN: APPROVE OR REJECT PAYMENT
app.post("/api/admin/payments/:id", adminOnly, async (req, res) => {
  const { status } = req.body;

  if (!["APPROVED", "REJECTED"].includes(status)) {
    return res.status(400).json({
      success: false,
      message: "Statut invalide."
    });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const result = await client.query(
      "SELECT * FROM payments WHERE id = $1 FOR UPDATE",
      [req.params.id]
    );

    if (!result.rowCount) {
      await client.query("ROLLBACK");
      return res.status(404).json({
        success: false,
        message: "Demande introuvable."
      });
    }

    const payment = result.rows[0];

    if (payment.status !== "PENDING") {
      await client.query("ROLLBACK");
      return res.status(409).json({
        success: false,
        message: "Cette demande a déjà été traitée."
      });
    }

    if (status === "APPROVED") {
      await client.query(
        `INSERT INTO players
         (id, name, nickname, uid, status)
         VALUES ($1, $2, $3, $4, 'INSCRIT')`,
        [
          randomUUID(),
          payment.name,
          payment.nickname,
          payment.uid
        ]
      );
    }

    await client.query(
      "UPDATE payments SET status = $1 WHERE id = $2",
      [status, req.params.id]
    );

    await client.query("COMMIT");

    res.json({
      success: true,
      message: status === "APPROVED"
        ? "Paiement validé et accès au service activé."
        : "Demande refusée.",
      status
    });

  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Payment validation error:", error);

    res.status(500).json({
      success: false,
      message: "Erreur lors de la validation."
    });
  } finally {
    client.release();
  }
});

// ADMIN: PLAYER LIST
app.get("/api/admin/players", adminOnly, async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT * FROM players ORDER BY created_at DESC"
    );

    res.json({
      success: true,
      total: result.rowCount,
      players: result.rows
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: "Erreur serveur."
    });
  }
});

// ADMIN: OPEN OR CLOSE EXAM
app.post("/api/admin/exam", adminOnly, (req, res) => {
  const { open } = req.body;

  if (typeof open !== "boolean") {
    return res.status(400).json({
      success: false,
      message: "Valeur open invalide."
    });
  }

  exam.open = open;

  res.json({
    success: true,
    message: open ? "Examen ouvert." : "Examen fermé.",
    exam
  });
});

// TOP 10
app.get("/api/leaderboard", async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT nickname, score
      FROM players
      WHERE score IS NOT NULL
      ORDER BY score DESC
      LIMIT 10
    `);

    const ranking = result.rows.map((player, index) => ({
      rank: index + 1,
      nickname: player.nickname,
      score: player.score
    }));

    res.json({ success: true, ranking });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: "Erreur serveur."
    });
  }
});

// UNKNOWN ROUTE
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route introuvable."
  });
});
;


// START SERVER
async function startServer() {
  try {
    console.log("Checking database connection...");

    await initializeDatabase();

    console.log("Database connected successfully!");

    app.listen(PORT, "0.0.0.0", () => {
      console.log("ZF FREE FIRE EXAM");
      console.log("Server online on port " + PORT);
    });

  } catch (error) {
    console.error("DATABASE STARTUP FAILED:");
    console.error(error.stack || error.message || error);
    process.exit(1);
  }
}

startServer();
