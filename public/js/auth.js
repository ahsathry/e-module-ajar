(() => {
  const STORAGE_KEY = "authSession";
  const PUNISHMENT_KEY = "punishmentLockV1";
  const pathName = window.location.pathname;
  const inQuiz = pathName.includes("/quiz/");
  const inTokoh = pathName.includes("/tokoh/");
  const inSubdir = inQuiz || inTokoh;
  const topPrefix = inSubdir ? "../" : "";
  const quizPrefix = inQuiz ? "" : (inTokoh ? "../quiz/" : "quiz/");

  const LOGIN_PAGE = `${topPrefix}login.html`;
  const HOME_PAGE = `${topPrefix}index.html`;
  const QUIZ_USER_PAGE = `${quizPrefix}QuizUser.html`;
  const PUNISHMENT_PAGE = `${quizPrefix}punishment-game.html`;
  const FORTUNE_PAGE = `${quizPrefix}fortune-wheel.html`;
  const HASIL_BELAJAR_PAGE = `${topPrefix}hasil-belajar.html`;
  const HASIL_PENSKORAN_PAGE = `${topPrefix}hasil-penskoran.html`;
  const restrictedForUser = new Set(["materi.html", "Quiz.html", "hasil-penskoran.html"]);
  const allowedWhenPunished = new Set(["QuizUser.html", "punishment-game.html", "fortune-wheel.html"]);

  const getPageName = (value) => {
    try {
      const path = new URL(value, window.location.href).pathname;
      const page = path.split("/").pop();
      return page && page.length ? page : "index.html";
    } catch (_) {
      const raw = String(value || "").split(/[?#]/)[0];
      const page = raw.split("/").pop();
      return page && page.length ? page : "index.html";
    }
  };

  const currentPage = getPageName(window.location.pathname);

  const parseSession = () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || (data.role !== "ADMIN" && data.role !== "USER")) return null;
      return data;
    } catch (_) {
      return null;
    }
  };

  const parsePunishment = () => {
    try {
      const raw = localStorage.getItem(PUNISHMENT_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || typeof data !== "object") return null;
      return data;
    } catch (_) {
      return null;
    }
  };

  const session = parseSession();
  const punishmentState = parsePunishment();
  const punishmentLocked = !!(
    punishmentState &&
    punishmentState.locked &&
    (!punishmentState.owner || (session && punishmentState.owner === session.username))
  );

  if (currentPage === "login.html") {
    if (session) {
      window.location.replace(HOME_PAGE);
    }
    return;
  }

  if (!session) {
      const next = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    window.location.replace(`${LOGIN_PAGE}?next=${encodeURIComponent(next)}`);
    return;
  }

  if (session.role === "USER" && restrictedForUser.has(getPageName(currentPage))) {
    alert("Akun USER tidak memiliki akses ke halaman ini.");
    window.location.replace(HOME_PAGE);
    return;
  }

  if (session.role === "USER" && punishmentLocked && !allowedWhenPunished.has(getPageName(currentPage))) {
    alert("Akses dikunci. Selesaikan punishment game terlebih dahulu.");
    window.location.replace(QUIZ_USER_PAGE);
    return;
  }

  document.addEventListener("DOMContentLoaded", () => {
    const navList = document.querySelector("nav ul");
    if (navList) {
      const ensureNavLink = (href, label) => {
        const exists = Array.from(navList.querySelectorAll("a[href]")).some((link) => {
          return getPageName(link.getAttribute("href") || "") === getPageName(href);
        });
        if (exists) return;
        const item = document.createElement("li");
        const a = document.createElement("a");
        a.href = href;
        a.textContent = label;
        a.style.background = "#218838";
        a.style.color = "#fff";
        a.style.borderRadius = "6px";
        a.style.padding = "0.7rem 1rem";
        item.appendChild(a);
        navList.appendChild(item);
      };

      if (session.role === "ADMIN") {
        ensureNavLink(HASIL_PENSKORAN_PAGE, "Hasil Penskoran");
        ensureNavLink(HASIL_BELAJAR_PAGE, "Hasil Belajar");
      } else {
        ensureNavLink(HASIL_BELAJAR_PAGE, "Hasil Belajar");
      }

      const logoutItem = document.createElement("li");
      const logoutBtn = document.createElement("button");
      logoutBtn.type = "button";
      logoutBtn.textContent = "Logout";
      logoutBtn.style.background = "#dc3545";
      logoutBtn.style.color = "#fff";
      logoutBtn.style.border = "none";
      logoutBtn.style.borderRadius = "6px";
      logoutBtn.style.padding = "0.7rem 1rem";
      logoutBtn.style.cursor = "pointer";
      logoutBtn.style.fontWeight = "500";
      logoutBtn.onclick = () => {
        localStorage.removeItem(STORAGE_KEY);
        window.location.replace(LOGIN_PAGE);
      };
      logoutItem.appendChild(logoutBtn);
      navList.appendChild(logoutItem);
    }

    if (session.role === "USER") {
      const links = document.querySelectorAll("a[href]");
      links.forEach((link) => {
        const page = getPageName(link.getAttribute("href") || "");
        if (!restrictedForUser.has(page)) return;
        link.style.opacity = "0.5";
        link.style.pointerEvents = "none";
        link.style.cursor = "not-allowed";
        link.title = "Hanya ADMIN";
      });

      if (punishmentLocked) {
        const navLinks = document.querySelectorAll("a[href]");
        navLinks.forEach((link) => {
          const href = link.getAttribute("href") || "";
          const cleanHref = getPageName(href);
          if (!cleanHref || allowedWhenPunished.has(cleanHref)) return;
          link.style.opacity = "0.5";
          link.style.pointerEvents = "none";
          link.style.cursor = "not-allowed";
          link.title = "Selesaikan punishment game dulu";
        });
      }
    }
  });
})();
