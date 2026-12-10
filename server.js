import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { randomUUID } from "crypto";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;


app.use(helmet());

app.use(cors({
  origin: process.env.FRONTEND_URL || "*"
}));

// Lire les données JSON envoyées par le frontend
app.use(express.json());

// Servir les fichiers du site
app.use(express.static("public"));

app.use("/api/", rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100
}));

// DEMONSTRATION STORAGE
// Data will reset when the server restarts.
// A persistent database will be added next.

const players = new Map();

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

// SERVER STATUS
app.get("/", (req, res) => {
  res.json({
    app: "ZF FREE FIRE EXAM",
    status: "online",
    version: "1.0.0"
  });
});

// EXAM INFORMATION
app.get("/api/exam", (req, res) => {
  res.json({
    success: true,
    exam
  });
});

// PLAYER REGISTRATION
app.post("/api/register", (req, res) => {
  const { name, nickname, uid } = req.body;

  if (!name || !nickname || !uid) {
    return res.status(400).json({
      success: false,
      message: "Tous les champs sont obligatoires."
    });
  }

  if (
    String(name).length > 60 ||
    String(nickname).length > 40 ||
    !/^\d{5,20}$/.test(String(uid))
  ) {
    return res.status(400).json({
      success: false,
      message: "Informations invalides."
    });
  }

  const existing = [...players.values()].find(
    p => p.uid === String(uid)
  );

  if (existing) {
    return res.status(409).json({
      success: false,
      message: "Cet UID est déjà inscrit."
    });
  }

  const player = {
    id: randomUUID(),
    name: String(name).trim(),
    nickname: String(nickname).trim(),
    uid: String(uid),
    status: "INSCRIT",
    score: null,
    createdAt: new Date().toISOString()
  };

  players.set(player.id, player);

  res.status(201).json({
    success: true,
    message: "Inscription enregistrée.",
    player: {
      id: player.id,
      nickname: player.nickname,
      status: player.status
    }
  });
});

// ADMIN: PLAYER LIST
app.get("/api/admin/players", adminOnly, (req, res) => {
  res.json({
    success: true,
    total: players.size,
    players: [...players.values()]
  });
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
    message: open
      ? "Examen ouvert."
      : "Examen fermé.",
    exam
  });
});

// TOP 10
app.get("/api/leaderboard", (req, res) => {
  const ranking = [...players.values()]
    .filter(p => typeof p.score === "number")
    .sort((a, b) => b.score - a.score)
    .slice(0, 10)
    .map((p, index) => ({
      rank: index + 1,
      nickname: p.nickname,
      score: p.score
    }));

  res.json({
    success: true,
    ranking
  });
});

// UNKNOWN ROUTE
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route introuvable."
  });
});

app.listen(PORT, () => {
  console.log("ZF FREE FIRE EXAM");
  console.log("Server online on port " + PORT);
});
