import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const config = window.NCC_CONFIG ?? {};
const supabase = config.supabaseUrl && config.supabaseAnonKey
  ? createClient(config.supabaseUrl, config.supabaseAnonKey)
  : null;
const modal = document.querySelector("#login-modal");
const portal = document.querySelector("#portal");
const loginForm = document.querySelector("#login-form");
const loginMessage = document.querySelector("#login-message");
const portalContent = document.querySelector("#portal-content");
let focusBeforeModal = null;

function showModal(element, visible) {
  element.classList.toggle("is-open", visible);
  element.setAttribute("aria-hidden", String(!visible));
  if (visible) element.querySelector("input, button")?.focus();
  else focusBeforeModal?.focus();
}

document.querySelectorAll(".login-trigger").forEach((button) => {
  button.addEventListener("click", () => {
    focusBeforeModal = button;
    showModal(modal, true);
    if (!supabase) {
      loginMessage.textContent = "The secure portal is not configured yet. Please contact the NCC CTO.";
    }
  });
});
document.querySelector(".modal-close").addEventListener("click", () => showModal(modal, false));
modal.addEventListener("click", (event) => {
  if (event.target === modal) showModal(modal, false);
});

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginMessage.classList.remove("success");
  loginMessage.textContent = "";
  if (!supabase) {
    loginMessage.textContent = "The secure portal is not configured yet. Please contact the NCC CTO.";
    return;
  }
  const submit = loginForm.querySelector('button[type="submit"]');
  submit.disabled = true;
  loginMessage.textContent = "Signing in…";
  const { data, error } = await supabase.auth.signInWithPassword({
    email: document.querySelector("#login-email").value.trim(),
    password: document.querySelector("#login-password").value,
  });
  submit.disabled = false;
  if (error) {
    loginMessage.textContent = error.message;
    return;
  }
  loginMessage.textContent = "";
  showModal(modal, false);
  await renderPortal(data.user);
  showModal(portal, true);
});

async function renderPortal(user) {
  portalContent.innerHTML = '<p class="portal-empty">Loading your secure cadet information…</p>';
  const { data: profile, error: profileError } = await supabase.from("profiles")
    .select("full_name, cadet_id, role").eq("id", user.id).single();
  if (profileError) {
    portalContent.innerHTML = '<p class="portal-empty">Your profile could not be loaded. Please contact the NCC CTO.</p>';
    return;
  }
  const [attendanceResult, campsResult, achievementsResult] = await Promise.all([
    supabase.from("attendance").select("activity, attended_on, status").eq("cadet_id", user.id).order("attended_on", { ascending: false }),
    supabase.from("cadet_camps").select("camp_type, camp_name, location, starts_on, ends_on, status").eq("cadet_id", user.id).order("starts_on", { ascending: false }),
    supabase.from("achievements").select("title, details, achieved_on").eq("cadet_id", user.id).order("achieved_on", { ascending: false }),
  ]);
  const dataError = attendanceResult.error || campsResult.error || achievementsResult.error;
  if (dataError) {
    portalContent.innerHTML = '<p class="portal-empty">Some cadet information could not be loaded. Please contact the NCC CTO.</p>';
    return;
  }
  const safe = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
  const list = (items, format) => items.length
    ? `<ul>${items.map((item) => `<li>${format(item)}</li>`).join("")}</ul>`
    : '<p class="empty-note">No records yet.</p>';
  const attendance = list(attendanceResult.data, (item) =>
    `${safe(item.activity)} · ${safe(item.attended_on)} · ${safe(item.status)}`);
  const camps = list(campsResult.data, (item) =>
    `${safe(item.camp_type)} — ${safe(item.camp_name)}${item.starts_on ? ` · ${safe(item.starts_on)}` : ""}${item.location ? ` · ${safe(item.location)}` : ""}`);
  const achievements = list(achievementsResult.data, (item) =>
    `${safe(item.title)}${item.details ? ` — ${safe(item.details)}` : ""}${item.achieved_on ? ` · ${safe(item.achieved_on)}` : ""}`);
  const ctoForm = profile.role === "cto" ? `
    <section class="portal-cto-tools">
      <h3>Create a cadet account</h3>
      <form class="create-cadet-form" id="create-cadet-form">
        <label>Cadet full name<input name="fullName" maxlength="120" required></label>
        <label>Cadet ID<input name="cadetId" maxlength="40" required></label>
        <label>Cadet email<input name="email" type="email" required></label>
        <label>Temporary password (12+ characters)<input name="password" type="password" minlength="12" maxlength="128" required></label>
        <button class="button button-navy" type="submit">Create account →</button>
      </form><p class="cto-message" id="cto-message" role="status"></p>
    </section>` : "";
  portalContent.innerHTML = `
    <div class="portal-welcome"><div><h3>${safe(profile.full_name)}</h3><p>${profile.cadet_id ? `CADET ID · ${safe(profile.cadet_id)} &nbsp; / &nbsp; ` : ""}${safe(profile.role).toUpperCase()}</p></div><button class="portal-signout" type="button">Sign out</button></div>
    <div class="portal-grid">
      <article class="portal-card"><h4>Attendance</h4>${attendance}</article>
      <article class="portal-card"><h4>Camp details</h4>${camps}</article>
      <article class="portal-card"><h4>Achievements</h4>${achievements}</article>
    </div>${ctoForm}`;
  portalContent.querySelector(".portal-signout").addEventListener("click", async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      portalContent.insertAdjacentHTML("afterbegin", `<p class="portal-empty">${safe(error.message)}</p>`);
      return;
    }
    showModal(portal, false);
  });
  const createForm = portalContent.querySelector("#create-cadet-form");
  createForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const message = portalContent.querySelector("#cto-message");
    const button = createForm.querySelector("button");
    button.disabled = true;
    message.textContent = "Creating account…";
    const formData = new FormData(createForm);
    const { data: result, error } = await supabase.functions.invoke("create-cadet", {
      body: Object.fromEntries(formData.entries()),
    });
    button.disabled = false;
    if (error || result?.error) {
      message.textContent = result?.error ?? error?.message ?? "Could not create the account.";
      return;
    }
    message.textContent = `Account created for ${formData.get("fullName")}. Share the initial password securely.`;
    createForm.reset();
  });
}

document.querySelector(".portal-close").addEventListener("click", () => showModal(portal, false));
portal.addEventListener("click", (event) => {
  if (event.target === portal) showModal(portal, false);
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    if (portal.classList.contains("is-open")) showModal(portal, false);
    if (modal.classList.contains("is-open")) showModal(modal, false);
  }
});
