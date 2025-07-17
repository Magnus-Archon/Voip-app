function toggleTheme() {
  document.body.classList.toggle("dark");
  localStorage.setItem("theme", document.body.classList.contains("dark") ? "dark" : "light");
}
function initTheme() {
  if (localStorage.getItem("theme") === "dark") document.body.classList.add("dark");
}
function toggleChatPanel() {
  document.getElementById("chat-panel").classList.toggle("hidden");
}
document.getElementById("chatToggleBtn")?.addEventListener("click", toggleChatPanel);
initTheme();
