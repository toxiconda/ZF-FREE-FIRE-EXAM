/*
  Si frontend lan sou GitHub Pages,
  mete URL Render backend la nan API_BASE.
  Egzanp: https://non-sèvè.onrender.com

  Si frontend lan sou menm sèvè ak backend:
  kite API_BASE vid.
*/

const API_BASE = "https://zf-free-fire-exam.onrender.com";

const $ = id => document.getElementById(id);


async function api(path, options = {}) {
  const response = await fetch(API_BASE + path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options.headers
    }
  });

  const contentType = response.headers.get("content-type") || "";

  if (!contentType.includes("application/json")) {
    throw new Error(
      "Le serveur n'a pas retourné de JSON. Vérifie l'URL API et les routes."
    );
  }

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Erreur serveur.");
  }

  return data;
}

function notify(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.classList.add("show");

  setTimeout(() => {
    toast.classList.remove("show");
  }, 3500);
}

function toggleMenu() {
  $("navigation").classList.toggle("active");
}

function showPage(id) {
  const element = $(id);

  if (element) {
    element.scrollIntoView({ behavior: "smooth" });
  }

  $("navigation").classList.remove("active");
}

// PLAYER REGISTRATION
$("registerForm").addEventListener("submit", async event => {
  event.preventDefault();

  const button = $("registerButton");
  const message = $("registerMessage");

  const player = {
    name: $("playerName").value.trim(),
    nickname: $("playerNick").value.trim(),
    uid: $("playerUID").value.trim()
  };

  button.disabled = true;
  button.textContent = "ENREGISTREMENT...";
  message.textContent = "";

  try {
    const result = await api("/api/register", {
      method: "POST",
      body: JSON.stringify(player)
    });

    message.textContent =
      "Inscription réussie ! Ton identifiant : " +
      result.player.id;

    message.style.color = "#43d98b";

    $("registerForm").reset();

    notify("Inscription enregistrée avec succès.");

  } catch (error) {
    message.textContent = error.message;
    message.style.color = "#ff5261";
  } finally {
    button.disabled = false;
    button.textContent = "CRÉER MON INSCRIPTION";
  }
});

// EXAM STATUS
async function loadExam() {
  try {
    const result = await api("/api/exam");

    if (result.exam.open) {
      $("examStatus").textContent = "EXAMEN OUVERT";
      $("examDescription").textContent =
        "L'examen est ouvert. Connecte-toi à ton compte participant.";
      $("examButton").textContent = "ACCÈS EXAMEN";
    } else {
      $("examStatus").textContent = "EXAMEN FERMÉ";
      $("examDescription").textContent =
        "En attente de l'ouverture par l'administrateur.";
      $("examButton").textContent = "S'INSCRIRE";
    }

  } catch (error) {
    $("examStatus").textContent = "SERVEUR INDISPONIBLE";
    $("examDescription").textContent =
      "Impossible de contacter le serveur pour le moment.";
  }
}

// LEADERBOARD
async function loadRanking() {
  const list = $("rankingList");
  list.innerHTML = '<p class="loading">Chargement...</p>';

  try {
    const result = await api("/api/leaderboard");

    if (!result.ranking.length) {
      list.innerHTML =
        '<p class="loading">Aucun résultat disponible.</p>';
      return;
    }

    list.innerHTML = result.ranking.map(player => `
      <div class="ranking-row">
        <strong>#${player.rank}</strong>
        <span>${escapeHTML(player.nickname)}</span>
        <strong>${player.score}/300</strong>
      </div>
    `).join("");

  } catch (error) {
    list.innerHTML =
      '<p class="loading">Erreur de connexion au serveur.</p>';
  }
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

// INITIALIZATION
document.addEventListener("DOMContentLoaded", () => {
  loadExam();
  loadRanking();
});
