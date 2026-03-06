(function () {
  const RESULTS_KEY = "quizResultsV1";
  const DRIVE_FOLDER_ID = "1ROkiHS5yb3zzlG270KEkzOEl3upYF6fe";
  const FIXED_CLIENT_ID = "745506950581-it12hsa58qefs0ole0vh8qrs65n7inkk.apps.googleusercontent.com";
  const DRIVE_FILE_HTML_KEY = "quizResultDriveHtmlFileId";
  const DRIVE_FILE_JSON_KEY = "quizResultDriveJsonFileId";

  let tokenClient = null;
  let accessToken = "";

  function parseJSON(raw, fallback) {
    try {
      const parsed = JSON.parse(raw);
      return parsed == null ? fallback : parsed;
    } catch (_) {
      return fallback;
    }
  }

  function escapeHtml(value) {
    return String(value || "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  function getSession() {
    return parseJSON(localStorage.getItem("authSession"), null);
  }

  function loadResults() {
    const data = parseJSON(localStorage.getItem(RESULTS_KEY), []);
    return Array.isArray(data) ? data : [];
  }

  function saveResults(results) {
    localStorage.setItem(RESULTS_KEY, JSON.stringify(results));
  }

  function getDriveClientId() {
    const cfg = parseJSON(localStorage.getItem("driveCfgV1"), {});
    return (cfg && cfg.clientId) || FIXED_CLIENT_ID;
  }

  function gradeFromScore(score) {
    if (score >= 91) return "A";
    if (score >= 76) return "B";
    if (score >= 51) return "C";
    if (score >= 21) return "D";
    return "F";
  }

  function buildSubmission(payload) {
    const questions = Array.isArray(payload.questions) ? payload.questions : [];
    const selectedAnswers = Array.isArray(payload.selectedAnswers) ? payload.selectedAnswers : [];
    let scoreRaw = 0;

    const answerDetails = questions.map((q, idx) => {
      const selected = selectedAnswers[idx] || "";
      const correct = selected === q.answer;
      if (correct) {
        scoreRaw += 100 / (questions.length || 1);
      }
      return {
        question: q.q || "",
        selectedAnswer: selected,
        correctAnswer: q.answer || "",
        isCorrect: correct,
      };
    });

    const score = Math.round(scoreRaw);
    const grade = gradeFromScore(score);
    const session = getSession();

    return {
      id: "result-" + Date.now() + "-" + Math.random().toString(16).slice(2),
      submittedAt: new Date().toISOString(),
      quizMeta: payload.quizMeta || { name: "Quiz", theme: "-", type: "-" },
      identity: {
        nama: (payload.identity && payload.identity.nama) || "",
        nis: (payload.identity && payload.identity.nis) || "",
        kelas: (payload.identity && payload.identity.kelas) || "",
      },
      studentAccount: (session && session.username) || "USER",
      score,
      grade,
      answerDetails,
      adminNote: "",
      adminScoredBy: "",
      adminScoredAt: "",
    };
  }

  function addSubmission(result) {
    const results = loadResults();
    results.unshift(result);
    saveResults(results);
    return results;
  }

  function updateAdminNote(resultId, note) {
    const results = loadResults();
    const session = getSession();
    const next = results.map((item) => {
      if (item.id !== resultId) return item;
      return {
        ...item,
        adminNote: note,
        adminScoredBy: (session && session.username) || "ADMIN",
        adminScoredAt: new Date().toISOString(),
      };
    });
    saveResults(next);
    return next;
  }

  function filterByIdentity(identity) {
    const name = String((identity && identity.nama) || "").trim().toLowerCase();
    const nis = String((identity && identity.nis) || "").trim().toLowerCase();
    return loadResults().filter((item) => {
      const itemName = String(item.identity && item.identity.nama || "").trim().toLowerCase();
      const itemNis = String(item.identity && item.identity.nis || "").trim().toLowerCase();
      if (nis && itemNis !== nis) return false;
      if (name && itemName !== name) return false;
      return true;
    });
  }

  async function ensureDriveToken() {
    const clientId = getDriveClientId();
    if (!clientId) {
      throw new Error("Google OAuth Client ID belum diisi di halaman Materi Guru.");
    }
    if (!window.google || !google.accounts || !google.accounts.oauth2) {
      throw new Error("Google Identity script belum siap.");
    }
    if (!tokenClient) {
      tokenClient = google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: "https://www.googleapis.com/auth/drive.file",
        callback: function () {},
      });
    }
    return new Promise((resolve, reject) => {
      tokenClient.callback = (resp) => {
        if (resp.error) {
          reject(new Error(resp.error));
          return;
        }
        accessToken = resp.access_token;
        resolve(accessToken);
      };
      tokenClient.requestAccessToken({ prompt: accessToken ? "" : "consent" });
    });
  }

  function reportHtml(results) {
    const rows = results.map((item) => {
      const answers = item.answerDetails.map((a, idx) => {
        return (
          "<li>" +
          (idx + 1) +
          ". " +
          escapeHtml(a.question) +
          " | Jawaban: <b>" +
          escapeHtml(a.selectedAnswer || "-") +
          "</b> | Kunci: " +
          escapeHtml(a.correctAnswer || "-") +
          " | " +
          (a.isCorrect ? "Benar" : "Salah") +
          "</li>"
        );
      }).join("");

      return (
        "<div class='row'>" +
        "<h3>" + escapeHtml(item.identity.nama) + " (" + escapeHtml(item.identity.nis) + ")</h3>" +
        "<p>Kelas: " + escapeHtml(item.identity.kelas || "-") + "</p>" +
        "<p>Quiz: " + escapeHtml(item.quizMeta.name) + " | Skor: <b>" + item.score + "</b> | Nilai: <b>" + escapeHtml(item.grade) + "</b></p>" +
        "<p>Waktu: " + escapeHtml(item.submittedAt) + "</p>" +
        "<p>Catatan Guru: " + escapeHtml(item.adminNote || "-") + "</p>" +
        "<ul>" + answers + "</ul>" +
        "</div>"
      );
    }).join("");

    return (
      "<!DOCTYPE html><html lang='id'><head><meta charset='UTF-8'><meta name='viewport' content='width=device-width, initial-scale=1.0'>" +
      "<title>Laporan Hasil Penskoran Quiz</title>" +
      "<style>body{font-family:Arial,sans-serif;background:#f4f7f4;color:#1f2d1f;margin:0}header{background:#155724;color:#fff;padding:1rem;text-align:center}.wrap{max-width:1000px;margin:1rem auto;padding:0 1rem}.row{background:#fff;padding:1rem;border-radius:8px;box-shadow:0 1px 3px rgba(0,0,0,.1);margin-bottom:1rem}h3{color:#155724;margin-bottom:.4rem}ul{padding-left:1.2rem}</style>" +
      "</head><body><header><h1>Laporan Hasil Penskoran Quiz</h1></header><div class='wrap'>" +
      (rows || "<div class='row'><p>Belum ada data hasil.</p></div>") +
      "</div></body></html>"
    );
  }

  async function upsertDriveFile(token, fileName, mimeType, content, idStorageKey) {
    const existingId = localStorage.getItem(idStorageKey) || "";
    const boundary = "-------314159265358979323846";
    const metadata = existingId
      ? { name: fileName, mimeType }
      : { name: fileName, mimeType, parents: [DRIVE_FOLDER_ID] };

    const multipartBody =
      "--" + boundary + "\r\n" +
      "Content-Type: application/json; charset=UTF-8\r\n\r\n" +
      JSON.stringify(metadata) + "\r\n" +
      "--" + boundary + "\r\n" +
      "Content-Type: " + mimeType + "\r\n\r\n" +
      content + "\r\n" +
      "--" + boundary + "--";

    const endpoint = existingId
      ? "https://www.googleapis.com/upload/drive/v3/files/" + encodeURIComponent(existingId) + "?uploadType=multipart&fields=id,webViewLink"
      : "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink";

    const res = await fetch(endpoint, {
      method: existingId ? "PATCH" : "POST",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "multipart/related; boundary=" + boundary,
      },
      body: multipartBody,
    });

    if (!res.ok) {
      throw new Error("Drive API " + res.status + ": " + await res.text());
    }

    const data = await res.json();
    localStorage.setItem(idStorageKey, data.id);

    await fetch("https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(data.id) + "/permissions", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ type: "anyone", role: "reader" }),
    });

    return data;
  }

  async function uploadResultsToDrive() {
    const token = await ensureDriveToken();
    const results = loadResults();
    const html = reportHtml(results);
    const json = JSON.stringify(results, null, 2);

    const htmlResult = await upsertDriveFile(
      token,
      "hasil-penskoran-quiz.html",
      "text/html",
      html,
      DRIVE_FILE_HTML_KEY
    );
    const jsonResult = await upsertDriveFile(
      token,
      "hasil-penskoran-quiz.json",
      "application/json",
      json,
      DRIVE_FILE_JSON_KEY
    );

    return { html: htmlResult, json: jsonResult };
  }

  window.ScoringSystem = {
    loadResults,
    saveResults,
    buildSubmission,
    addSubmission,
    updateAdminNote,
    filterByIdentity,
    gradeFromScore,
    uploadResultsToDrive,
  };
})();
