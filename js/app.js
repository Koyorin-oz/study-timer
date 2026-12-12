// Find all the tab buttons and all the screens
const tabs = document.querySelectorAll(".tab");
const views = document.querySelectorAll(".view");

// For each tab button...
tabs.forEach((tab) => {
  // ...run this code when it's clicked
  tab.addEventListener("click", () => {
    const target = tab.dataset.view;   // reads data-view: "timer", "tasks" or "stats"

    // 1. Take "active" off every tab and every screen
    tabs.forEach((t) => t.classList.remove("active"));
    views.forEach((v) => v.classList.remove("active"));

    // 2. Put "active" on the clicked tab and its matching screen
    tab.classList.add("active");
    document.getElementById(target).classList.add("active");
  });
});