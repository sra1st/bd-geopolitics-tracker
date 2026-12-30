(() => {
  const toggleBtn = document.getElementById("theme-toggle");
  if (!toggleBtn) return;

  const syncAria = () => {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    toggleBtn.setAttribute("aria-label", isDark ? "Switch to light mode" : "Switch to dark mode");
  };

  syncAria();

  toggleBtn.addEventListener("click", () => {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    document.documentElement.setAttribute("data-theme", isDark ? "light" : "dark");
    syncAria();
    try { localStorage.setItem("theme", isDark ? "light" : "dark"); } catch (e) {}
    if (typeof window.onThemeChange === "function") {
      window.onThemeChange();
    }
  });
})();
