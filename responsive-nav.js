/* Responsive navigation bridge: supports viewport changes without reloading. */
(function () {
  const nav = document.getElementById("mobileBottomNav");
  if (!nav) return;
  const mobileQuery = window.matchMedia("(max-width: 700px)");
  const sections = {
    home: ["homeBalanceSection", "homeActionsSection", "transactionForm"],
    transactions: ["transactionsSection"],
    summary: ["summaryMonthSection", "summaryChartSection"],
    profile: ["profileSection"]
  };
  let activeView = "home";

  function setView(view, shouldScroll) {
    activeView = sections[view] ? view : "home";
    const isMobile = mobileQuery.matches;
    Object.values(sections).flat().forEach(function (id) {
      const element = document.getElementById(id);
      if (!element) return;
      element.classList.toggle("mobile-view-hidden", isMobile && !sections[activeView].includes(id));
    });
    nav.querySelectorAll(".mobile-nav-item").forEach(function (button) {
      const active = isMobile && button.dataset.view === activeView;
      button.classList.toggle("active", active);
      if (active) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
    document.body.classList.remove("mobile-profile-open");
    const dropdown = document.getElementById("profileDropdown");
    if (dropdown) dropdown.classList.add("hidden");
    const profileButton = document.getElementById("profileMenuBtn");
    if (profileButton) profileButton.setAttribute("aria-expanded", "false");
    if (isMobile && activeView === "profile" && typeof updateProfileOverview === "function") {
      updateProfileOverview();
    }
    if (shouldScroll && isMobile) window.scrollTo({ top: 0, behavior: "smooth" });
  }

  nav.addEventListener("click", function (event) {
    const button = event.target.closest(".mobile-nav-item");
    if (!button) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    setView(button.dataset.view, true);
  }, true);

  function onViewportChange() {
    if (mobileQuery.matches) setView("home", false);
    else setView(activeView, false);
  }
  if (mobileQuery.addEventListener) mobileQuery.addEventListener("change", onViewportChange);
  else mobileQuery.addListener(onViewportChange);

  setView("home", false);
})();
