const inputbox = document.getElementById("handle");
const button   = document.getElementById("button");

function showToast(msg, duration = 4000) {
  const toast = document.getElementById("toast");
  toast.textContent = msg;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), duration);
}

button.addEventListener("click", () => {
  const handle = inputbox.value.trim();
  if (!handle) { 
    showToast("Please enter a Codeforces handle."); 
    return; 
  }
  window.location.href = `result.html?handle=${encodeURIComponent(handle)}`;
});

inputbox.addEventListener("keypress", (e) => {
  if (e.key === "Enter") button.click();
});
