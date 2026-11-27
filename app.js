"use strict";

// 1. SETTINGS AND SAMPLE DATA.
// The database is a real SQLite database (tables, keys and SQL queries) that runs inside
// the browser using the sql.js library in the vendor folder. After every change the whole
// database file is saved into the browser's localStorage, so accounts and projects stay
// after a refresh or restart.
const dbKey = "form-folio-sql-v1";
const sessionKey = "form-folio-class-user";
const themeKey = "form-folio-theme";
const categories = ["Design", "Branding", "Photography", "Development"];
const statuses = ["Draft", "In review", "Approved", "Rejected"];
const covers = {
  Design: "orbit.svg",
  Branding: "morrow.svg",
  Photography: "frames.svg",
  Development: "field.svg"
};
const pageTitles = {
  showcase: "Showcase", login: "Sign in", register: "Create account",
  dashboard: "Dashboard", saved: "Saved projects", editor: "Project editor",
  reviews: "Review queue", reports: "Reports", users: "User management",
  activity: "Activity", profile: "Creator profile"
};
// Only these fixed ORDER BY texts are ever added to a query, never user text.
const sortOrders = {
  newest: "p.updated DESC",
  oldest: "p.updated ASC",
  title: "lower(p.title) ASC",
  likes: "likes DESC, p.updated DESC"
};

// The table definitions. PRIMARY KEY, UNIQUE, CHECK and FOREIGN KEY rules protect the data.
const schema = `
  CREATE TABLE users (
    id    TEXT PRIMARY KEY,
    name  TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    role  TEXT NOT NULL CHECK (role IN ('Creator', 'Admin')),
    salt  TEXT,
    hash  TEXT
  );
  CREATE TABLE projects (
    id          TEXT PRIMARY KEY,
    owner       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title       TEXT NOT NULL,
    category    TEXT NOT NULL,
    summary     TEXT NOT NULL,
    description TEXT NOT NULL,
    url         TEXT NOT NULL DEFAULT '',
    status      TEXT NOT NULL CHECK (status IN ('Draft', 'In review', 'Approved', 'Rejected')),
    feedback    TEXT NOT NULL DEFAULT '',
    updated     TEXT NOT NULL
  );
  CREATE TABLE likes (
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, project_id)
  );
  CREATE TABLE notices (
    id      INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    text    TEXT NOT NULL,
    date    TEXT NOT NULL
  );
`;

const sampleUsers = [
  ["creator", "Alex Morgan", "creator@example.com", "Creator"],
  ["admin", "Jamie Chen", "admin@example.com", "Admin"],
  ["sam", "Sam Rivera", "sam@example.com", "Creator"]
];
const sampleProjects = [
  ["orbit", "creator", "Orbit Dashboard", "Design", "A calmer way to read complex data.",
    "A dashboard concept with clear charts and an organized layout.", "Approved", "2026-11-01"],
  ["morrow", "creator", "Morrow Botanicals", "Branding", "A botanical packaging concept.",
    "A brand identity using a leaf motif and distinctive packaging.", "Approved", "2026-11-02"],
  ["frames", "creator", "Quiet Horizons", "Photography", "A visual study of stillness and scale.",
    "A landscape concept with layered mountain silhouettes.", "Approved", "2026-11-03"],
  ["studio", "creator", "Studio Index", "Design", "A home for creative experiments.",
    "An early concept for organizing sketches and works in progress.", "Draft", "2026-11-04"],
  ["field", "sam", "Field Notes", "Development", "A tiny notebook app for quick ideas.",
    "A responsive notes interface built with plain HTML, CSS and JavaScript.", "Approved", "2026-11-05"]
];
const sampleLikes = [
  ["admin", "orbit"], ["admin", "field"], ["creator", "field"], ["sam", "morrow"]
];

// Sample accounts you can sign in with by typing the email and password:
//   admin@example.com   / Admin@12345    (Admin)
//   creator@example.com / Creator@12345  (Creator)
// Only the salt and the PBKDF2 hash are stored below, never the passwords themselves.
const sampleLogins = [
  ["admin", "form-folio-admin-salt", "699e791d4960f06f86a8f9e3a142e0a97ec9749e7c31c83dba9e0ca6ff78d354"],
  ["creator", "form-folio-creator-salt", "414bd64e75b0146ba27a8544a64e55c2f8f267d249bcce1b273e036a2da719f7"]
];

let SQL = null;
let db = null;
let currentPage = "showcase";
let editingId = "";
let detailId = "";
let profileId = "";
let messageTimer = 0;

// 2. DATABASE: open, query, change and save.
function toBase64(bytes) {
  let text = "";
  for (let i = 0; i < bytes.length; i++) {
    text += String.fromCharCode(bytes[i]);
  }
  return btoa(text);
}

function fromBase64(text) {
  let raw = atob(text);
  let bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) {
    bytes[i] = raw.charCodeAt(i);
  }
  return bytes;
}

// Create the tables and insert the sample accounts and projects (first visit only).
function createDatabase() {
  db = new SQL.Database();
  db.run("PRAGMA foreign_keys = ON");
  db.exec(schema);
  for (let i = 0; i < sampleUsers.length; i++) {
    db.run("INSERT INTO users (id, name, email, role) VALUES (?, ?, ?, ?)", sampleUsers[i]);
  }
  for (let i = 0; i < sampleProjects.length; i++) {
    let p = sampleProjects[i];
    db.run(`INSERT INTO projects (id, owner, title, category, summary, description, status, updated)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, p);
  }
  for (let i = 0; i < sampleLikes.length; i++) {
    db.run("INSERT INTO likes (user_id, project_id) VALUES (?, ?)", sampleLikes[i]);
  }
  saveDatabase();
}

// Load the saved database from localStorage, or create a new one.
function openDatabase() {
  if (db !== null) db.close();
  db = null;
  let saved = null;
  try {
    saved = localStorage.getItem(dbKey);
  } catch (error) {
    saved = null;
  }
  if (saved !== null) {
    try {
      db = new SQL.Database(fromBase64(saved));
      db.run("PRAGMA foreign_keys = ON");
      db.exec("SELECT COUNT(*) FROM users");
    } catch (error) {
      db = null;
    }
  }
  if (db === null) createDatabase();
  addSampleLogins();
}

// Give the sample accounts a password (also upgrades databases saved by an older version).
function addSampleLogins() {
  let changed = 0;
  for (let i = 0; i < sampleLogins.length; i++) {
    db.run("UPDATE users SET salt = ?, hash = ? WHERE id = ? AND hash IS NULL",
      [sampleLogins[i][1], sampleLogins[i][2], sampleLogins[i][0]]);
    changed += db.getRowsModified();
  }
  if (changed > 0) saveDatabase();
}

// Save the whole database file as text. Exporting resets the foreign key setting, so turn it on again.
function saveDatabase() {
  try {
    localStorage.setItem(dbKey, toBase64(db.export()));
    db.run("PRAGMA foreign_keys = ON");
    return true;
  } catch (error) {
    alert("The browser could not save your changes. Check that browser storage is available.");
    return false;
  }
}

// SELECT: returns an array of row objects. Values always go in as ? parameters.
function query(sql, params) {
  let statement = db.prepare(sql);
  statement.bind(params || []);
  let rows = [];
  while (statement.step()) {
    rows.push(statement.getAsObject());
  }
  statement.free();
  return rows;
}

function queryOne(sql, params) {
  let rows = query(sql, params);
  if (rows.length === 0) return null;
  return rows[0];
}

// INSERT, UPDATE or DELETE.
function run(sql, params) {
  db.run(sql, params || []);
}

function getUser() {
  let id = sessionStorage.getItem(sessionKey);
  if (id === null) return null;
  return getUserById(id);
}

function getUserById(id) {
  return queryOne("SELECT id, name, email, role FROM users WHERE id = ?", [id]);
}

function getProject(id) {
  return queryOne("SELECT * FROM projects WHERE id = ?", [id]);
}

function value(id) {
  return document.getElementById(id).value.trim();
}

// The status message clears itself after a few seconds.
function message(text) {
  let box = document.getElementById("message");
  box.textContent = text;
  clearTimeout(messageTimer);
  messageTimer = setTimeout(function () { box.textContent = ""; }, 6000);
}

// Use textContent for user text. For card templates, escape text before innerHTML.
function escapeText(text) {
  return String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

// Wrap the first search match in <mark>. Each part is escaped separately.
function markText(text, term) {
  let start = term === "" ? -1 : text.toLowerCase().indexOf(term);
  if (start === -1) return escapeText(text);
  let end = start + term.length;
  return escapeText(text.slice(0, start)) + "<mark>" + escapeText(text.slice(start, end))
    + "</mark>" + escapeText(text.slice(end));
}

function safeLink(text) {
  try {
    let url = new URL(text);
    if (url.protocol === "http:" || url.protocol === "https:") {
      return url.href;
    }
  } catch (error) {
    return "";
  }
  return "";
}

function formatDate(text) {
  return new Date(text).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function addNotice(userId, text) {
  run("INSERT INTO notices (user_id, text, date) VALUES (?, ?, ?)",
    [userId, text, new Date().toISOString()]);
}

// One INSERT ... SELECT adds a notice for every admin.
function noticeAdmins(text) {
  run("INSERT INTO notices (user_id, text, date) SELECT id, ?, ? FROM users WHERE role = 'Admin'",
    [text, new Date().toISOString()]);
}

function updateCounter(inputId, outputId, max) {
  document.getElementById(outputId).textContent =
    document.getElementById(inputId).value.length + " / " + max;
}

// 3. THEME: a data-theme attribute on <html> switches the colour variables in CSS.
function applyTheme(theme) {
  let dark = theme === "dark";
  document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
  document.getElementById("theme-button").setAttribute("aria-pressed", String(dark));
  document.getElementById("theme-icon").textContent = dark ? "☀" : "☾";
  document.getElementById("theme-label").textContent = dark ? "Light mode" : "Dark mode";
}

function loadTheme() {
  let theme = "";
  try {
    theme = localStorage.getItem(themeKey) || "";
  } catch (error) {
    theme = "";
  }
  if (theme === "") {
    theme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  applyTheme(theme);
}

function toggleTheme() {
  let next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
  applyTheme(next);
  try {
    localStorage.setItem(themeKey, next);
  } catch (error) {
    // The theme still changes for this visit if storage is blocked.
  }
}

// 4. NAVIGATION: hide sections and show the selected section.
function showPage(page) {
  let user = getUser();
  let publicPages = ["showcase", "login", "register", "profile"];
  if (publicPages.indexOf(page) === -1 && user === null) {
    page = "login";
  }
  if ((page === "reviews" || page === "users") && (user === null || user.role !== "Admin")) {
    page = "dashboard";
  }
  if (page === "profile" && getUserById(profileId) === null) {
    page = "showcase";
  }
  currentPage = page;
  let pages = ["showcase", "login", "register", "dashboard", "saved", "editor",
    "reviews", "reports", "users", "activity", "profile"];
  for (let i = 0; i < pages.length; i++) {
    document.getElementById(pages[i]).hidden = pages[i] !== page;
  }
  document.title = pageTitles[page] + " | Form Folio";

  let signedIn = user !== null;
  document.getElementById("login-button").hidden = signedIn;
  document.getElementById("register-button").hidden = signedIn;
  document.getElementById("logout-button").hidden = !signedIn;
  document.getElementById("account-name").textContent = "";
  if (signedIn) {
    document.getElementById("account-name").textContent = user.name + " · " + user.role;
    document.getElementById("new-project").hidden = user.role !== "Creator";
    document.getElementById("dashboard-heading").textContent =
      user.role === "Admin" ? "All projects" : "My projects";
  }

  let links = ["showcase", "dashboard", "saved", "reviews", "reports", "users", "activity"];
  for (let i = 0; i < links.length; i++) {
    let button = document.getElementById("nav-" + links[i]);
    let visible = links[i] === "showcase" || signedIn;
    if (links[i] === "reviews" || links[i] === "users") {
      visible = signedIn && user.role === "Admin";
    }
    button.parentNode.hidden = !visible;
    button.removeAttribute("aria-current");
    if (links[i] === page) {
      button.setAttribute("aria-current", "page");
    }
  }

  if (page === "showcase") renderStats();
  if (page === "profile") renderProfileHeader();
  if (["showcase", "dashboard", "saved", "reviews", "profile"].indexOf(page) !== -1) {
    renderProjects();
  }
  if (page === "reports") renderReport();
  if (page === "users") renderUsers();
  if (page === "activity") renderActivity();
  document.getElementById("main-content").focus();
}

// 5. ACCOUNT FORMS: native HTML checks required, email, and minlength.
// Register adds a row to the users table. Login looks the row up again with SELECT.
async function register() {
  let name = value("register-name");
  let email = value("register-email").toLowerCase();
  let password = document.getElementById("register-password").value;
  let error = document.getElementById("register-error");
  error.textContent = "";
  if (name === "" || password.length < 8) {
    error.textContent = "Enter your name and a password with at least 8 characters.";
    return;
  }

  try {
    let salt = crypto.randomUUID();
    let hash = await passwordHash(password, salt);
    if (queryOne("SELECT id FROM users WHERE email = ?", [email]) !== null) {
      error.textContent = "An account already uses this email.";
      return;
    }
    let id = crypto.randomUUID();
    run("INSERT INTO users (id, name, email, role, salt, hash) VALUES (?, ?, ?, 'Creator', ?, ?)",
      [id, name, email, salt, hash]);
    if (!saveDatabase()) return;
    sessionStorage.setItem(sessionKey, id);
    document.getElementById("register-password").value = "";
    showPage("dashboard");
    message("Account created and saved. You are signed in.");
  } catch (failure) {
    error.textContent = "Use localhost or HTTPS to create an account with a password.";
  }
}

async function login() {
  let email = value("login-email").toLowerCase();
  let password = document.getElementById("login-password").value;
  let error = document.getElementById("login-error");
  error.textContent = "";
  let user = queryOne("SELECT * FROM users WHERE email = ?", [email]);
  if (user !== null && user.hash) {
    try {
      let hash = await passwordHash(password, user.salt);
      if (hash === user.hash) {
        sessionStorage.setItem(sessionKey, user.id);
        document.getElementById("login-password").value = "";
        showPage("dashboard");
        message("Signed in.");
        return;
      }
    } catch (failure) {
      error.textContent = "Use localhost or HTTPS to sign in with a password.";
      return;
    }
  }
  error.textContent = "The email or password is incorrect.";
}

function demoLogin(id) {
  if (id !== "creator" && id !== "admin") return;
  if (getUserById(id) === null) return;
  sessionStorage.setItem(sessionKey, id);
  showPage("dashboard");
  message("Signed in to the demo account.");
}

function logout() {
  sessionStorage.removeItem(sessionKey);
  document.getElementById("project-dialog").close();
  showPage("showcase");
  message("Signed out.");
}

// 6. PROJECT LISTS: one SELECT with JOIN, WHERE and ORDER BY builds each page.
function renderProjects() {
  let user = getUser();
  let userId = user === null ? "" : user.id;
  let containerId = "gallery";
  let countId = "gallery-count";
  let search = "";
  let sort = "newest";
  let where = [];
  let params = [userId];
  let blocked = false;

  if (currentPage === "showcase") {
    search = value("search").toLowerCase();
    sort = value("sort-filter");
    where.push("p.status = 'Approved'");
    if (value("category-filter") !== "All") {
      where.push("p.category = ?");
      params.push(value("category-filter"));
    }
  } else if (currentPage === "dashboard") {
    containerId = "workspace-projects";
    countId = "workspace-count";
    search = value("workspace-search").toLowerCase();
    sort = value("workspace-sort");
    if (user === null) blocked = true;
    else if (user.role !== "Admin") {
      where.push("p.owner = ?");
      params.push(user.id);
    }
    if (value("status-filter") !== "All") {
      where.push("p.status = ?");
      params.push(value("status-filter"));
    }
  } else if (currentPage === "saved") {
    containerId = "saved-projects";
    countId = "saved-count";
    if (user === null) blocked = true;
    where.push("p.status = 'Approved'");
    where.push("EXISTS (SELECT 1 FROM likes WHERE user_id = ? AND project_id = p.id)");
    params.push(userId);
  } else if (currentPage === "reviews") {
    containerId = "review-projects";
    countId = "review-count";
    if (user === null || user.role !== "Admin") blocked = true;
    where.push("p.status = 'In review'");
  } else if (currentPage === "profile") {
    containerId = "profile-projects";
    countId = "";
    where.push("p.status = 'Approved'");
    where.push("p.owner = ?");
    params.push(profileId);
  } else {
    return;
  }

  if (search !== "") {
    where.push("instr(lower(p.title || ' ' || p.summary || ' ' || u.name), ?) > 0");
    params.push(search);
  }
  let order = sortOrders[sort];
  if (order === undefined) order = sortOrders.newest;

  let entries = [];
  if (!blocked) {
    let sql = `SELECT p.*, u.name AS ownerName,
        (SELECT COUNT(*) FROM likes WHERE project_id = p.id) AS likes,
        EXISTS (SELECT 1 FROM likes WHERE user_id = ? AND project_id = p.id) AS liked
      FROM projects p JOIN users u ON u.id = p.owner`;
    if (where.length > 0) sql += " WHERE " + where.join(" AND ");
    sql += " ORDER BY " + order;
    entries = query(sql, params);
  }

  let html = "";
  for (let i = 0; i < entries.length; i++) {
    html += projectCard(entries[i], user, search);
  }
  if (entries.length === 0) html = '<li class="empty">No projects match this view.</li>';
  document.getElementById(containerId).innerHTML = html;
  if (countId !== "") {
    document.getElementById(countId).textContent =
      entries.length + (entries.length === 1 ? " project" : " projects");
  }
}

function projectCard(project, user, search) {
  // Only generated record IDs enter event handlers. Escape all display text.
  let id = escapeText(project.id);
  let buttons = `<button type="button" onclick="openDetails('${id}')">View project</button>`;
  if (project.status === "Approved") {
    let liked = project.liked === 1;
    buttons += `<button type="button" class="like-button" data-like="${id}" aria-pressed="${liked}"
      aria-label="Like ${escapeText(project.title)}, ${project.likes} likes" onclick="toggleLike('${id}', this)">
      <span aria-hidden="true">${liked ? "♥" : "♡"}</span> ${project.likes}</button>`;
  }
  if (currentPage !== "showcase" && user !== null) {
    if (user.role === "Creator" && project.owner === user.id && project.status !== "In review") {
      buttons += `<button type="button" onclick="openEditor('${id}')">Edit</button>
        <button type="button" onclick="deleteProject('${id}')">Delete</button>`;
      if (project.status === "Draft" || project.status === "Rejected") {
        buttons += `<button type="button" class="primary" onclick="submitProject('${id}')">Submit for review</button>`;
      }
    }
    if (user.role === "Admin" && project.status === "In review") {
      buttons += `<button type="button" class="primary" onclick="openDetails('${id}')">Review</button>`;
    }
  }
  let statusClass = project.status.toLowerCase().replace(" ", "-");
  return `<li><article class="card">
    <figure class="card-figure">
      <img class="cover" src="${covers[project.category]}" alt="" width="420" height="212" loading="lazy">
    </figure>
    <div class="card-content">
      <header>
        <span class="badge">${escapeText(project.category)}</span>
        <span class="badge ${statusClass}">${escapeText(project.status)}</span>
      </header>
      <h3>${markText(project.title, search)}</h3>
      <p>${markText(project.summary, search)}</p>
      <p class="byline">By <button type="button" class="link-button" onclick="openProfile('${escapeText(project.owner)}')">${escapeText(project.ownerName)}</button>
        · <time datetime="${escapeText(project.updated)}">${escapeText(formatDate(project.updated))}</time></p>
      <footer class="card-footer"><div class="actions">${buttons}</div></footer>
    </div>
  </article></li>`;
}

function renderStats() {
  document.getElementById("stat-projects").textContent =
    queryOne("SELECT COUNT(*) AS n FROM projects WHERE status = 'Approved'").n;
  document.getElementById("stat-creators").textContent =
    queryOne("SELECT COUNT(DISTINCT owner) AS n FROM projects WHERE status = 'Approved'").n;
  document.getElementById("stat-likes").textContent =
    queryOne("SELECT COUNT(*) AS n FROM likes").n;
}

// 7. LIKES AND SAVED PROJECTS: one row in the likes table per user and project.
function toggleLike(id, button) {
  let user = getUser();
  let project = getProject(id);
  if (user === null) {
    message("Sign in to like projects.");
    showPage("login");
    return;
  }
  if (project === null || project.status !== "Approved") return;
  let existing = queryOne("SELECT 1 AS found FROM likes WHERE user_id = ? AND project_id = ?", [user.id, id]);
  if (existing !== null) {
    run("DELETE FROM likes WHERE user_id = ? AND project_id = ?", [user.id, id]);
  } else {
    run("INSERT INTO likes (user_id, project_id) VALUES (?, ?)", [user.id, id]);
    burst(button);
  }
  if (!saveDatabase()) return;
  if (currentPage === "showcase") renderStats();
  renderProjects();
  message(existing !== null ? "Removed from your saved projects." : "Saved to your projects.");
  let again = document.querySelector('button[data-like="' + id + '"]');
  if (again !== null) again.focus();
}

// A small burst of symbols. Each piece flies in a random direction, then is removed.
function burstAt(x, y) {
  let symbols = ["♥", "★", "✦", "♥", "✺", "♥", "★"];
  for (let i = 0; i < symbols.length; i++) {
    let piece = document.createElement("span");
    piece.className = "burst-piece";
    piece.textContent = symbols[i];
    piece.setAttribute("aria-hidden", "true");
    piece.style.left = x + "px";
    piece.style.top = y + "px";
    piece.style.setProperty("--x", Math.round(Math.random() * 200 - 100) + "px");
    piece.style.setProperty("--y", -Math.round(50 + Math.random() * 100) + "px");
    piece.style.setProperty("--turn", Math.round(Math.random() * 240 - 120) + "deg");
    document.body.appendChild(piece);
    setTimeout(function () { piece.remove(); }, 1000);
  }
}

function burst(button) {
  let box = button.getBoundingClientRect();
  burstAt(box.left + box.width / 2, box.top + box.height / 2);
}

// 8. CRUD: INSERT, SELECT, UPDATE and DELETE on the projects table.
function canChange(user, project) {
  return user !== null && project !== null && user.role === "Creator"
    && project.owner === user.id && project.status !== "In review";
}

function openEditor(id) {
  let user = getUser();
  let project = getProject(id);
  if (user === null || user.role !== "Creator") return;
  if (id !== "" && !canChange(user, project)) return;
  editingId = id;
  document.getElementById("editor-heading").textContent = id === "" ? "New project" : "Edit project";
  let fields = ["title", "category", "summary", "description", "url"];
  for (let i = 0; i < fields.length; i++) {
    let content = "";
    if (project !== null) content = project[fields[i]];
    if (fields[i] === "category" && content === "") content = "Design";
    document.getElementById("project-" + fields[i]).value = content;
  }
  document.getElementById("project-error").textContent = "";
  updateCounter("project-summary", "summary-counter", 125);
  updateCounter("project-description", "description-counter", 1500);
  showPage("editor");
}

function saveProject() {
  let user = getUser();
  let project = getProject(editingId);
  let error = document.getElementById("project-error");
  error.textContent = "";
  if (user === null || user.role !== "Creator") return;
  if (editingId !== "" && !canChange(user, project)) {
    error.textContent = "This project is no longer available for editing.";
    return;
  }
  let title = value("project-title");
  let summary = value("project-summary");
  let description = value("project-description");
  let category = value("project-category");
  let url = value("project-url");
  if (title === "" || summary === "" || description === "" || categories.indexOf(category) === -1) {
    error.textContent = "Complete all required fields.";
    return;
  }
  if (url !== "" && safeLink(url) === "") {
    error.textContent = "Use a project link starting with https:// or http://.";
    return;
  }
  let duplicate = queryOne(
    "SELECT id FROM projects WHERE owner = ? AND id <> ? AND lower(title) = lower(?)",
    [user.id, editingId, title]);
  if (duplicate !== null) {
    error.textContent = "You already have a project with this title.";
    return;
  }
  let now = new Date().toISOString();
  if (project === null) {
    run(`INSERT INTO projects (id, owner, title, category, summary, description, url, status, updated)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'Draft', ?)`,
      [crypto.randomUUID(), user.id, title, category, summary, description, url, now]);
  } else {
    run(`UPDATE projects SET title = ?, category = ?, summary = ?, description = ?, url = ?,
         status = 'Draft', updated = ? WHERE id = ? AND owner = ?`,
      [title, category, summary, description, url, now, editingId, user.id]);
  }
  if (!saveDatabase()) return;
  document.getElementById("status-filter").value = "All";
  document.getElementById("workspace-search").value = "";
  showPage("dashboard");
  message("Draft saved.");
}

function deleteProject(id) {
  let user = getUser();
  let project = getProject(id);
  if (!canChange(user, project)) return;
  if (!confirm("Delete " + project.title + "?")) return;
  run("DELETE FROM likes WHERE project_id = ?", [id]);
  run("DELETE FROM projects WHERE id = ? AND owner = ?", [id, user.id]);
  if (!saveDatabase()) return;
  renderProjects();
  message("Project deleted.");
}

function submitProject(id) {
  let user = getUser();
  let project = getProject(id);
  if (!canChange(user, project)) return;
  if (project.status !== "Draft" && project.status !== "Rejected") return;
  if (!confirm("Submit " + project.title + " for review?")) return;
  run("UPDATE projects SET status = 'In review', updated = ? WHERE id = ?",
    [new Date().toISOString(), id]);
  addNotice(user.id, project.title + " was submitted for review.");
  noticeAdmins(project.title + " is ready for review.");
  if (!saveDatabase()) return;
  renderProjects();
  message("Project submitted for review.");
}

// 9. PROJECT DETAILS AND ADMIN REVIEW.
function openDetails(id) {
  let user = getUser();
  let project = queryOne(`SELECT p.*, u.name AS ownerName,
      (SELECT COUNT(*) FROM likes WHERE project_id = p.id) AS likes
    FROM projects p JOIN users u ON u.id = p.owner WHERE p.id = ?`, [id]);
  if (project === null) return;
  let internal = user !== null && (user.role === "Admin" || project.owner === user.id);
  if (project.status !== "Approved" && !internal) return;
  detailId = id;
  document.getElementById("detail-title").textContent = project.title;
  document.getElementById("detail-summary").textContent = project.summary;
  document.getElementById("detail-description").textContent = project.description;
  document.getElementById("detail-category").textContent = project.category;
  document.getElementById("detail-status").textContent = project.status;
  document.getElementById("detail-cover").src = covers[project.category];
  document.getElementById("detail-likes").textContent = project.likes;
  let updated = document.getElementById("detail-updated");
  updated.textContent = formatDate(project.updated);
  updated.setAttribute("datetime", project.updated);
  document.getElementById("detail-owner").textContent = project.ownerName;
  document.getElementById("detail-feedback").textContent = "";
  if (internal && project.feedback !== "") {
    document.getElementById("detail-feedback").textContent = "Reviewer feedback: " + project.feedback;
  }
  let link = document.getElementById("detail-link");
  link.hidden = safeLink(project.url) === "";
  link.href = safeLink(project.url);
  document.getElementById("review-form").hidden = !(user !== null && user.role === "Admin" && project.status === "In review");
  document.getElementById("review-feedback").value = "";
  document.getElementById("review-error").textContent = "";
  document.getElementById("project-dialog").showModal();
}

function closeDetails() {
  document.getElementById("project-dialog").close();
}

function reviewProject(decision) {
  let user = getUser();
  let project = getProject(detailId);
  if (user === null || user.role !== "Admin" || project === null || project.status !== "In review") {
    document.getElementById("review-error").textContent = "This submission is no longer available.";
    return;
  }
  if (decision !== "Approved" && decision !== "Rejected") return;
  let feedback = value("review-feedback");
  if (decision === "Rejected" && feedback === "") {
    document.getElementById("review-error").textContent = "Enter feedback before rejecting.";
    return;
  }
  run("UPDATE projects SET status = ?, feedback = ?, updated = ? WHERE id = ?",
    [decision, feedback, new Date().toISOString(), detailId]);
  addNotice(project.owner, project.title + " was " + decision.toLowerCase() + ".");
  if (!saveDatabase()) return;
  closeDetails();
  renderProjects();
  message("Review decision saved.");
  if (decision === "Approved") burstAt(window.innerWidth / 2, window.innerHeight / 2);
}

// 10. CREATOR PROFILES AND USER MANAGEMENT.
function openProfile(id) {
  profileId = id;
  showPage("profile");
}

function renderProfileHeader() {
  let creator = getUserById(profileId);
  if (creator === null) return;
  let live = queryOne("SELECT COUNT(*) AS n FROM projects WHERE owner = ? AND status = 'Approved'", [profileId]).n;
  let likes = queryOne(`SELECT COUNT(*) AS n FROM likes l JOIN projects p ON p.id = l.project_id
    WHERE p.owner = ? AND p.status = 'Approved'`, [profileId]).n;
  document.getElementById("profile-heading").textContent = creator.name;
  document.getElementById("profile-avatar").textContent = creator.name.charAt(0).toUpperCase();
  document.getElementById("profile-projects-count").textContent = live;
  document.getElementById("profile-likes-count").textContent = likes;
}

function renderUsers() {
  let user = getUser();
  if (user === null || user.role !== "Admin") return;
  let rows = query(`SELECT u.id, u.name, u.email, u.role, COUNT(p.id) AS total,
      COALESCE(SUM(CASE WHEN p.status = 'Approved' THEN 1 ELSE 0 END), 0) AS approved
    FROM users u LEFT JOIN projects p ON p.owner = u.id
    GROUP BY u.id ORDER BY u.name`);
  let html = "";
  for (let i = 0; i < rows.length; i++) {
    let person = rows[i];
    let action = "You";
    if (person.id !== user.id) {
      let label = person.role === "Admin" ? "Make creator" : "Make admin";
      action = `<button type="button" onclick="changeRole('${escapeText(person.id)}')">${label}</button>`;
    }
    html += `<tr>
      <th scope="row">${escapeText(person.name)}</th>
      <td>${escapeText(person.email)}</td>
      <td><span class="role-pill ${person.role.toLowerCase()}">${escapeText(person.role)}</span></td>
      <td>${person.total}</td><td>${person.approved}</td><td>${action}</td></tr>`;
  }
  document.getElementById("users-table").innerHTML = html;
}

function changeRole(id) {
  let user = getUser();
  let person = getUserById(id);
  if (user === null || user.role !== "Admin" || person === null || person.id === user.id) return;
  let newRole = person.role === "Admin" ? "Creator" : "Admin";
  if (!confirm("Change " + person.name + " to " + newRole + "?")) return;
  run("UPDATE users SET role = ? WHERE id = ?", [newRole, id]);
  addNotice(id, "Your role was changed to " + newRole + ".");
  if (!saveDatabase()) return;
  renderUsers();
  message(person.name + " is now " + newRole + ".");
}

// 11. REPORTS AND NOTIFICATIONS. GROUP BY counts the projects for each status or category.
// Admins report on every project. Creators report on their own projects only.
function reportScope(user) {
  if (user.role === "Admin") return { sql: "", params: [] };
  return { sql: " WHERE owner = ?", params: [user.id] };
}

function renderReport() {
  let user = getUser();
  if (user === null) return;
  let scope = reportScope(user);
  let total = queryOne("SELECT COUNT(*) AS n FROM projects" + scope.sql, scope.params).n;
  let likes = queryOne("SELECT COUNT(*) AS n FROM likes WHERE project_id IN (SELECT id FROM projects"
    + scope.sql + ")", scope.params).n;

  let groups = [statuses, categories];
  let targets = ["status-report", "category-report"];
  let footers = ["status-foot", "category-foot"];
  let fields = ["status", "category"];
  let approved = 0;
  let rejected = 0;
  for (let group = 0; group < groups.length; group++) {
    // fields[group] is a fixed column name from the list above, not user input.
    let rows = query("SELECT " + fields[group] + " AS name, COUNT(*) AS n FROM projects"
      + scope.sql + " GROUP BY " + fields[group], scope.params);
    let html = "";
    for (let i = 0; i < groups[group].length; i++) {
      let count = 0;
      for (let j = 0; j < rows.length; j++) {
        if (rows[j].name === groups[group][i]) count = rows[j].n;
      }
      if (fields[group] === "status" && groups[group][i] === "Approved") approved = count;
      if (fields[group] === "status" && groups[group][i] === "Rejected") rejected = count;
      let percent = total === 0 ? 0 : Math.round(count * 100 / total);
      html += "<tr><th scope='row'>" + groups[group][i] + "</th><td>" + count + "</td>"
        + "<td class='bar-cell'><span class='bar' style='--width:" + percent + "%'></span>"
        + "<span class='bar-label'>" + percent + "%</span></td></tr>";
    }
    document.getElementById(targets[group]).innerHTML = html;
    document.getElementById(footers[group]).innerHTML =
      "<tr><th scope='row'>Total</th><td>" + total + "</td><td>" + (total === 0 ? 0 : 100) + "%</td></tr>";
  }
  document.getElementById("report-total").textContent = total + " projects in total";
  document.getElementById("report-projects").textContent = total;
  document.getElementById("report-likes").textContent = likes;
  document.getElementById("report-rate").textContent =
    approved + rejected === 0 ? "n/a" : Math.round(approved * 100 / (approved + rejected)) + "%";
}

function renderActivity() {
  let user = getUser();
  if (user === null) return;
  let rows = query("SELECT text, date FROM notices WHERE user_id = ? ORDER BY id DESC", [user.id]);
  let html = "";
  for (let i = 0; i < rows.length; i++) {
    html += "<li><p>" + escapeText(rows[i].text) + "</p><time datetime='" + escapeText(rows[i].date) + "'>"
      + new Date(rows[i].date).toLocaleString() + "</time></li>";
  }
  if (html === "") html = "<li><p>No updates yet.</p></li>";
  document.getElementById("notifications").innerHTML = html;
}

function csvCell(text) {
  text = String(text);
  // Prefix spreadsheet formulas so exported project titles remain text.
  if (/^\s*[=+@-]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

function downloadReport() {
  let user = getUser();
  if (user === null) return;
  let scope = reportScope(user);
  let projects = query(`SELECT title, category, status, updated,
      (SELECT COUNT(*) FROM likes WHERE project_id = projects.id) AS likes
    FROM projects` + scope.sql + " ORDER BY updated DESC", scope.params);
  let csv = "Title,Category,Status,Likes,Updated\r\n";
  for (let i = 0; i < projects.length; i++) {
    let project = projects[i];
    csv += csvCell(project.title) + "," + csvCell(project.category) + ","
      + csvCell(project.status) + "," + project.likes + ","
      + csvCell(project.updated) + "\r\n";
  }
  let file = new Blob([csv], { type: "text/csv;charset=utf-8" });
  let address = URL.createObjectURL(file);
  let link = document.createElement("a");
  link.href = address;
  link.download = "form-folio-report.csv";
  link.click();
  setTimeout(function () { URL.revokeObjectURL(address); }, 1000);
}

// 12. ADDITIONAL BROWSER API: password hashing.
// Kept in one function so the core project uses ordinary functions and loops.
// PBKDF2 stores a derived value instead of the password itself.
async function passwordHash(password, salt) {
  let encoder = new TextEncoder();
  let key = await crypto.subtle.importKey(
    "raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]
  );
  let result = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: encoder.encode(salt), iterations: 210000 },
    key, 256
  );
  let bytes = new Uint8Array(result);
  let text = "";
  for (let i = 0; i < bytes.length; i++) {
    text += bytes[i].toString(16).padStart(2, "0");
  }
  return text;
}

// 13. START: load the SQL engine, open the database, then show the first page.
// A second tab must reload the database when the same browser saves a change.
window.addEventListener("storage", function (event) {
  if (SQL === null) return;
  if (event.key === dbKey) {
    closeDetails();
    openDatabase();
    showPage(currentPage);
  }
  if (event.key === themeKey && event.newValue !== null) {
    applyTheme(event.newValue);
  }
});

async function startApp() {
  loadTheme();
  try {
    SQL = await initSqlJs({ locateFile: function (file) { return "vendor/" + file; } });
    openDatabase();
    showPage("showcase");
  } catch (failure) {
    message("The database could not start: " + failure.message);
  }
}

startApp();
