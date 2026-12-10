
/* ZF FREE FIRE EXAM - FRONTEND */

const API_BASE = "https://zf-free-fire-exam.onrender.com";

const $ = id => document.getElementById(id);

// API REQUEST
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
    throw new Error("Réponse invalide du serveur.");
  }

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Erreur serveur.");
  }

  return data;
}

// NOTIFICATION
function notify(message) {
  const toast = $("toast");
  if (!toast) return;

  toast.textContent = message;
  toast.classList.add("show");

  setTimeout(() => {
    toast.classList.remove("show");
  }, 3500);
}

// MENU
function toggleMenu() {
  $("navigation")?.classList.toggle("active");
}

// NAVIGATION
function showPage(id) {
  const element = $(id);

  if (element) {
    element.scrollIntoView({ behavior: "smooth" });
  }

  $("navigation")?.classList.remove("active");
}

// PLAYER PAYMENT REQUEST
const registerForm = $("registerForm");

if (registerForm) {
  registerForm.addEventListener("submit", async event => {
    event.preventDefault();

    const button = $("registerButton");
    const message = $("registerMessage");

    const player = {
      name: $("playerName").value.trim(),
      nickname: $("playerNick").value.trim(),
      uid: $("playerUID").value.trim(),
      reference: $("paymentReference").value.trim()
    };

    if (!player.name || !player.nickname ||
        !player.uid || !player.reference) {
      message.textContent = "Remplis tous les champs.";
      message.style.color = "#ff5261";
      return;
    }

    button.disabled = true;
    button.textContent = "ENVOI EN COURS...";
    message.textContent = "";

    try {
      const result = await api("/api/payment/request", {
        method: "POST",
        body: JSON.stringify(player)
      });

      message.textContent =
        "Demande reçue ! Statut : EN ATTENTE DE VÉRIFICATION.";

      message.style.color = "#43d98b";

      notify("Demande envoyée avec succès.");

      registerForm.reset();

    } catch (error) {
      message.textContent = error.message;
      message.style.color = "#ff5261";
    } finally {
      button.disabled = false;
      button.textContent = "ENVOYER MA DEMANDE";
    }
  });
}

// EXAM STATUS
async function loadExam() {
  try {
    const result = await api("/api/exam");

    if (result.exam.open) {
      $("examStatus").textContent = "EXAMEN OUVERT";

      $("examDescription").textContent =
        "L'examen est ouvert.";

      $("examButton").textContent = "EXAMEN OUVERT";
    } else {
      $("examStatus").textContent = "EXAMEN FERMÉ";

      $("examDescription").textContent =
        "En attente de l'ouverture par l'administrateur.";

      $("examButton").textContent = "S'INSCRIRE";
    }

  } catch (error) {
    $("examStatus").textContent = "SERVEUR INDISPONIBLE";

    $("examDescription").textContent =
      "Impossible de contacter le serveur.";
  }
}

// LEADERBOARD
async function loadRanking() {
  const list = $("rankingList");

  if (!list) return;

  list.innerHTML = '<p class="loading">Chargement...</p>';

  try {
    const result = await api("/api/leaderboard");

    if (!result.ranking || !result.ranking.length) {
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

// HTML SECURITY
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
