(function () {
  "use strict";

  var config = window.ENVIZION_CONFIG || {};
  var API_BASE = String(config.apiBaseUrl || "").replace(/\/+$/, "");
  var state = {
    user: null,
    businesses: [],
    activeBusiness: null,
    apps: [],
    overview: null,
    notifications: [],
    page: "overview",
    appView: "grid",
    members: [],
    roles: [],
    canManageRoles: false,
    editingRole: null,
    dashboardWidgets: loadJson("envizion_dashboard_widgets", { apps: true, notifications: true, recent: true }),
    favourites: loadJson("envizion_app_favourites", []),
    searchTimer: null
  };

  var titles = {
    overview: "Overview", "my-apps": "My Applications", marketplace: "Application Marketplace",
    business: "Business Profile", access: "Team & Access", employees: "Employees", customers: "Customers",
    notifications: "Notifications", integrations: "Integrations", billing: "Subscription & Billing",
    reports: "Reports", settings: "Settings", support: "Help & Support", admin: "Platform Administration"
  };

  function $(id) { return document.getElementById(id); }
  function loadJson(key, fallback) {
    try { var value = JSON.parse(localStorage.getItem(key) || "null"); return value === null ? fallback : value; }
    catch { return fallback; }
  }
  function saveJson(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
  }
  function esc(value) {
    return String(value === undefined || value === null ? "" : value).replace(/[&<>"']/g, function (char) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char];
    });
  }
  function csrfToken() {
    var match = document.cookie.match(/(?:^|;\s*)envizion_csrf=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : "";
  }
  async function api(path, options) {
    var opts = options || {};
    var headers = new Headers(opts.headers || {});
    headers.set("Accept", "application/json");
    if (opts.body !== undefined) headers.set("Content-Type", "application/json");
    if (opts.method && opts.method !== "GET" && opts.method !== "HEAD") {
      var csrf = csrfToken();
      if (csrf) headers.set("X-CSRF-Token", csrf);
    }
    var response = await fetch(API_BASE + path, {
      method: opts.method || "GET",
      headers: headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      credentials: "include",
      cache: "no-store"
    });
    var data;
    try { data = await response.json(); } catch { data = { ok: false, error: { message: "The server returned an unreadable response." } }; }
    if (!response.ok || data.ok === false) {
      var error = new Error(data.error && data.error.message ? data.error.message : "The request could not be completed.");
      error.code = data.error && data.error.code;
      error.status = response.status;
      throw error;
    }
    return data;
  }
  function toast(message, type) {
    var el = $("toast");
    el.textContent = message;
    el.className = "toast show" + (type === "error" ? " error" : "");
    window.clearTimeout(toast.timer);
    toast.timer = window.setTimeout(function () { el.className = "toast"; }, 3300);
  }
  function setAuthMode(mode) {
    var register = mode === "register";
    $("login-form").hidden = register;
    $("register-form").hidden = !register;
    $("auth-title").textContent = register ? "Create your ENVIZION account" : "Sign in to ENVIZION";
    $("auth-description").textContent = register ? "Create your account and your first business workspace." : "Access your business workspace and applications.";
    $("auth-switch-text").textContent = register ? "Already have an account?" : "New to ENVIZION?";
    $("auth-switch").textContent = register ? "Sign in" : "Create an account";
    $("auth-message").textContent = "";
    $("auth-message").className = "form-message";
  }
  function showAuth(message) {
    $("workspace").hidden = true;
    $("auth-screen").hidden = false;
    if (message) $("auth-message").textContent = message;
  }
  function showWorkspace() {
    $("auth-screen").hidden = true;
    $("workspace").hidden = false;
  }
  function showError(error) {
    if (error && error.status === 401) {
      state.user = null;
      showAuth("Your session has ended. Please sign in again.");
      return;
    }
    toast(error && error.message ? error.message : "Something went wrong.", "error");
  }
  function setUserIdentity() {
    var name = state.user.displayName || state.user.email || "User";
    var initials = name.trim().split(/\s+/).slice(0, 2).map(function (part) { return part[0] || ""; }).join("").toUpperCase();
    $("profile-name").textContent = name;
    $("profile-email").textContent = state.user.email;
    $("profile-avatar").textContent = initials || "U";
    $("top-avatar").textContent = initials || "U";
    $("top-user-name").textContent = name.split(/\s+/)[0];
    $("settings-name").textContent = name;
    $("settings-email").textContent = state.user.email;
    $("settings-platform-role").textContent = state.user.platformRole === "platform_admin" ? "Platform administrator" : "User";
    $("admin-nav").hidden = state.user.platformRole !== "platform_admin";
  }
  function renderBusinesses() {
    var select = $("business-switch");
    select.innerHTML = state.businesses.map(function (business) {
      return '<option value="' + esc(business.id) + '">' + esc(business.name) + '</option>';
    }).join("");
    if (state.activeBusiness) select.value = state.activeBusiness.id;
    $("welcome-heading").textContent = "Welcome, " + (state.user.displayName || "to ENVIZION").split(/\s+/)[0];
  }
  function renderOverview() {
    var summary = state.overview && state.overview.summary ? state.overview.summary : {};
    $("stat-apps").textContent = String(summary.installedApplications || 0);
    $("stat-notifications").textContent = String(summary.unreadNotifications || 0);
    $("stat-role").textContent = (summary.memberRole || "—").replace(/_/g, " ");
    var count = Number(summary.unreadNotifications || 0);
    $("notification-count").hidden = count < 1;
    $("notification-count").textContent = count > 99 ? "99+" : String(count);
    var activity = state.overview && state.overview.recentActivity ? state.overview.recentActivity : [];
    $("recent-activity").innerHTML = activity.length ? activity.map(function (item) {
      return '<div class="activity-row"><span class="activity-bullet"></span><div><strong>' + esc(String(item.event_type || "Activity").replace(/[._]/g, " ")) + '</strong><small>' + esc(item.target_type || "Workspace") + '</small></div><span class="activity-time">' + esc(formatDate(item.created_at)) + '</span></div>';
    }).join("") : '<div class="empty-state">No activity has been recorded yet.</div>';
    Object.keys(state.dashboardWidgets).forEach(function (key) {
      var checkbox = document.querySelector('[data-widget-toggle="' + key + '"]');
      var widget = document.querySelector('[data-widget="' + key + '"]');
      if (checkbox) checkbox.checked = !!state.dashboardWidgets[key];
      if (widget) widget.hidden = !state.dashboardWidgets[key];
    });
  }
  function formatDate(value) {
    if (!value) return "—";
    var date = new Date(value);
    return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
  }
  function statusLabel(status) {
    return String(status || "planned").replace(/_/g, " ");
  }
  function appCard(app) {
    var installed = app.installationStatus === "installed" || app.installationStatus === "active";
    var published = app.status === "published" && !!app.entrypoint;
    var fav = state.favourites.indexOf(app.slug) >= 0;
    var button = installed
      ? '<button class="button secondary" data-open-app="' + esc(app.slug) + '" ' + (app.entrypoint ? "" : "disabled") + '>Open application</button>'
      : (published && app.canInstall
        ? '<button class="button primary" data-install-app="' + esc(app.slug) + '">Install</button>'
        : '<button class="button secondary" disabled>' + (app.status === "published" ? "Not entitled" : "Not available yet") + '</button>');
    var symbol = esc((app.name || "A").slice(0, 1).toUpperCase());
    return '<article class="app-card">' +
      '<div class="app-card-top"><span class="app-symbol">' + symbol + '</span><span class="status-pill ' + (app.status === "published" ? "published" : app.status === "testing" ? "testing" : "") + '">' + esc(statusLabel(app.status)) + '</span></div>' +
      '<div><div class="app-category">' + esc(app.category) + '</div><h3>' + esc(app.name) + '</h3><p>' + esc(app.description) + '</p></div>' +
      '<div class="app-card-footer"><small>Version ' + esc(app.version) + '</small><div><button class="app-fav ' + (fav ? "active" : "") + '" data-favourite="' + esc(app.slug) + '" title="Toggle favourite" aria-label="Toggle favourite">' + (fav ? "★" : "☆") + '</button>' + button + '</div></div>' +
      '</article>';
  }
  function renderApps() {
    var installed = state.apps.filter(function (app) { return app.installationStatus === "installed" || app.installationStatus === "active"; });
    $("installed-apps").innerHTML = installed.length
      ? installed.map(appCard).join("")
      : '<div class="empty-state panel">No applications have been installed in this business yet. Explore the marketplace to see the development catalogue. Applications remain unavailable until they are implemented, tested and published.</div>';
    var categories = Array.from(new Set(state.apps.map(function (app) { return app.category; }))).sort();
    var categorySelect = $("category-filter");
    var previous = categorySelect.value;
    categorySelect.innerHTML = '<option value="">All categories</option>' + categories.map(function (category) {
      return '<option value="' + esc(category) + '">' + esc(category) + '</option>';
    }).join("");
    if (categories.indexOf(previous) >= 0) categorySelect.value = previous;
    renderCatalogue();
  }
  function renderCatalogue() {
    var query = $("app-search").value.trim().toLowerCase();
    var category = $("category-filter").value;
    var status = $("status-filter").value;
    var apps = state.apps.filter(function (app) {
      var searchable = [app.name, app.description, app.category, app.slug].join(" ").toLowerCase();
      return (!query || searchable.indexOf(query) >= 0) &&
        (!category || app.category === category) &&
        (!status || app.status === status);
    });
    apps.sort(function (a, b) {
      var favOrder = Number(state.favourites.indexOf(b.slug) >= 0) - Number(state.favourites.indexOf(a.slug) >= 0);
      return favOrder || a.category.localeCompare(b.category) || a.name.localeCompare(b.name);
    });
    $("catalogue-count").textContent = apps.length + " of " + state.apps.length + " registered applications";
    var grid = $("application-catalogue");
    grid.classList.toggle("list-view", state.appView === "list");
    grid.innerHTML = apps.length ? apps.map(appCard).join("") : '<div class="empty-state panel">No applications match your search and filters.</div>';
  }
  function navigate(page) {
    if (!titles[page]) return;
    if (page === "admin" && state.user.platformRole !== "platform_admin") return;
    state.page = page;
    document.querySelectorAll(".page-view").forEach(function (el) { el.classList.toggle("active", el.id === "view-" + page); });
    document.querySelectorAll("[data-nav]").forEach(function (el) {
      if (el.classList.contains("nav-item")) el.classList.toggle("active", el.dataset.nav === page);
    });
    $("breadcrumb").textContent = "WORKSPACE / " + titles[page].toUpperCase();
    if (page === "business") loadBusinessProfile();
    if (page === "access") loadAccess();
    if (page === "notifications") loadNotifications();
    if (page === "admin") loadAdmin();
    document.title = titles[page] + " | ENVIZION";
    $("sidebar").classList.remove("mobile-open");
  }
  async function loadBusinessProfile() {
    try {
      var data = await api("/api/v1/settings/business");
      var form = $("business-form");
      form.elements.name.value = data.business.name;
      form.elements.currency.value = data.business.currency;
      form.elements.timezone.value = data.business.timezone;
      var manager = data.canEdit === true;
      Array.from(form.elements).forEach(function (element) { element.disabled = !manager; });
      $("business-role-note").textContent = manager ? "You can manage this business profile." : "Your role is read-only for business profile settings.";
    } catch (error) { showError(error); }
  }

  async function loadAccess() {
    $("access-members").innerHTML = '<div class="empty-state">Loading authorised members...</div>';
    $("custom-role-list").innerHTML = '<div class="empty-state">Loading roles...</div>';
    var results = await Promise.allSettled([api("/api/v1/members"), api("/api/v1/roles")]);
    if (results[0].status === "fulfilled") state.members = results[0].value.members || [];
    else {
      $("access-members").innerHTML = '<div class="empty-state panel">You do not have permission to view business members.</div>';
    }
    if (results[1].status === "fulfilled") {
      state.roles = results[1].value.roles || [];
      state.canManageRoles = results[1].value.canManage === true;
    } else {
      state.roles = [];
      state.canManageRoles = false;
      $("custom-role-list").innerHTML = '<div class="empty-state">Role management is restricted to authorised business administrators.</div>';
    }
    renderAccess();
  }
  function renderAccess() {
    var canManage = state.canManageRoles;
    var assignable = state.roles.filter(function (role) {
      if (role.role_key === "owner") return false;
      if (role.role_key === "business_admin" && (!state.activeBusiness || state.activeBusiness.role !== "owner")) return false;
      return true;
    });
    $("access-members").innerHTML = state.members.length ? state.members.map(function (member) {
      var options = (member.role_key === "owner" ? [{ role_key: "owner", name: "Owner" }] : []).concat(assignable).map(function (role) {
        return '<option value="' + esc(role.role_key) + '" ' + (role.role_key === member.role_key ? "selected" : "") + '>' + esc(role.name) + '</option>';
      }).join("");
      var immutable = member.role_key === "owner" || !canManage;
      return '<div class="member-access-row"><span class="avatar member-avatar">' + esc((member.display_name || member.email || "U").slice(0, 1).toUpperCase()) + '</span>' +
        '<span class="member-info"><strong>' + esc(member.display_name || "Unnamed user") + '</strong><small>' + esc(member.email) + '</small></span>' +
        '<select data-member-role="' + esc(member.id) + '" ' + (immutable ? "disabled" : "") + ' aria-label="Role for ' + esc(member.display_name || member.email) + '">' + options + '</select></div>';
    }).join("") : '<div class="empty-state">No authorised member records are available.</div>';
    $("custom-role-list").innerHTML = state.roles.length ? state.roles.map(function (role) {
      return '<div class="custom-role-row"><div><strong>' + esc(role.name) + '</strong><small>' + esc(role.description || statusLabel(role.role_key)) + '</small><p>' +
        (role.permissions || []).map(function (permission) { return '<span class="permission-chip">' + esc(permission) + '</span>'; }).join("") +
        '</p></div><div class="custom-role-actions">' + (Number(role.is_system) === 1
          ? '<span class="status-pill">Built-in</span>'
          : '<button class="text-button" type="button" data-edit-role="' + esc(role.role_key) + '">Edit</button><button class="text-button danger-link" type="button" data-delete-role="' + esc(role.role_key) + '">Delete</button>') + '</div></div>';
    }).join("") : '<div class="empty-state">No roles returned. Check your business administration permissions.</div>';
  }
  function resetRoleForm() {
    state.editingRole = null;
    $("role-form").reset();
    $("role-save").textContent = "Create role";
    $("role-cancel").hidden = true;
  }
  function editRole(roleKey) {
    var role = state.roles.find(function (item) { return item.role_key === roleKey; });
    if (!role || Number(role.is_system) === 1) return;
    state.editingRole = roleKey;
    $("role-name").value = role.name;
    $("role-description").value = role.description || "";
    $("role-permissions").value = (role.permissions || []).join("\n");
    $("role-save").textContent = "Save role changes";
    $("role-cancel").hidden = false;
    $("role-name").focus();
  }
  async function saveRole(event) {
    event.preventDefault();
    var permissions = $("role-permissions").value.split(/[\n,]+/).map(function (item) { return item.trim(); }).filter(Boolean);
    var body = { name: $("role-name").value.trim(), description: $("role-description").value.trim(), permissions: permissions };
    try {
      var wasEditing = !!state.editingRole;
      var path = wasEditing ? "/api/v1/roles/" + encodeURIComponent(state.editingRole) : "/api/v1/roles";
      await api(path, { method: wasEditing ? "PATCH" : "POST", body: body });
      resetRoleForm();
      await loadAccess();
      toast(wasEditing ? "Role updated." : "Custom role created.");
    } catch (error) { showError(error); }
  }
  async function deleteRole(roleKey) {
    if (!window.confirm("Delete this custom role? It must not be assigned to any business member.")) return;
    try {
      await api("/api/v1/roles/" + encodeURIComponent(roleKey), { method: "DELETE", body: {} });
      if (state.editingRole === roleKey) resetRoleForm();
      await loadAccess();
      toast("Custom role deleted.");
    } catch (error) { showError(error); }
  }
  async function assignMemberRole(userId, roleKey) {
    try {
      await api("/api/v1/members/" + encodeURIComponent(userId) + "/role", { method: "POST", body: { roleKey: roleKey } });
      await loadAccess();
      toast("Member role updated.");
    } catch (error) {
      showError(error);
      await loadAccess();
    }
  }

  async function loadNotifications() {
    try {
      var data = await api("/api/v1/notifications");
      state.notifications = data.notifications || [];
      $("notification-list").innerHTML = state.notifications.length ? state.notifications.map(function (item) {
        return '<article class="notification-card"><strong>' + esc(item.title) + '</strong><p>' + esc(item.body) + '</p><small>' + esc(formatDate(item.created_at)) + '</small></article>';
      }).join("") : '<div class="empty-state panel">You have no notifications.</div>';
    } catch (error) { showError(error); }
  }
  async function loadAdmin() {
    if (state.user.platformRole !== "platform_admin") return;
    try {
      var data = await api("/api/v1/admin/overview");
      $("admin-stats").innerHTML = [
        ["Registered users", data.totals.users],
        ["Businesses", data.totals.businesses],
        ["Applications", data.totals.registeredApplications],
        ["Active installations", data.totals.activeInstallations]
      ].map(function (item) { return '<article class="stat-card"><span>' + esc(item[0].toUpperCase()) + '</span><strong>' + esc(item[1]) + '</strong></article>'; }).join("");
      var users = await api("/api/v1/admin/users");
      $("admin-users").innerHTML = users.users.length ? users.users.map(function (user) {
        return '<div class="notification-card"><strong>' + esc(user.display_name) + '</strong><p>' + esc(user.email) + ' · ' + esc(user.status) + '</p><small>Created ' + esc(formatDate(user.created_at)) + '</small></div>';
      }).join("") : '<div class="empty-state">No users yet.</div>';
    } catch (error) { showError(error); }
  }
  async function refreshWorkspace() {
    var data = await api("/api/v1/me");
    state.user = data.user;
    state.businesses = data.businesses || [];
    state.activeBusiness = data.activeBusiness;
    showWorkspace();
    setUserIdentity();
    renderBusinesses();
    if (!state.activeBusiness) {
      $("platform-status-text").textContent = "No business selected";
      return;
    }
    var results = await Promise.all([
      api("/api/v1/overview"),
      api("/api/v1/apps")
    ]);
    state.overview = results[0];
    state.apps = results[1].applications || [];
    $("platform-status-text").textContent = "Connected · API v1";
    renderOverview();
    renderApps();
  }
  async function handleAuth(event, type) {
    event.preventDefault();
    var form = event.currentTarget;
    var submit = form.querySelector('button[type="submit"]');
    var original = submit.textContent;
    submit.disabled = true;
    submit.textContent = type === "register" ? "Creating workspace..." : "Signing in...";
    $("auth-message").textContent = "";
    try {
      var values = Object.fromEntries(new FormData(form).entries());
      await api(type === "register" ? "/api/v1/auth/register" : "/api/v1/auth/login", { method: "POST", body: values });
      form.reset();
      await refreshWorkspace();
      toast(type === "register" ? "Your ENVIZION workspace is ready." : "Signed in successfully.");
    } catch (error) {
      $("auth-message").textContent = error.message || "The request could not be completed.";
    } finally {
      submit.disabled = false;
      submit.textContent = original;
    }
  }
  async function signOut() {
    try { await api("/api/v1/auth/logout", { method: "POST", body: {} }); } catch (error) {
      if (error.status !== 401) return showError(error);
    }
    state.user = null;
    state.businesses = [];
    state.activeBusiness = null;
    state.apps = [];
    showAuth("You have signed out.");
  }
  async function createBusiness(event) {
    event.preventDefault();
    var name = new FormData(event.currentTarget).get("name");
    try {
      await api("/api/v1/businesses", { method: "POST", body: { name: name } });
      $("business-dialog").close();
      event.currentTarget.reset();
      await refreshWorkspace();
      toast("Business workspace created.");
    } catch (error) { showError(error); }
  }
  async function switchBusiness(businessId) {
    try {
      await api("/api/v1/businesses/switch", { method: "POST", body: { businessId: businessId } });
      await refreshWorkspace();
      navigate("overview");
      toast("Business workspace switched.");
    } catch (error) { showError(error); }
  }
  async function saveBusiness(event) {
    event.preventDefault();
    var data = Object.fromEntries(new FormData(event.currentTarget).entries());
    try {
      await api("/api/v1/settings/business", { method: "PATCH", body: data });
      await refreshWorkspace();
      toast("Business profile saved.");
    } catch (error) { showError(error); }
  }
  async function installApp(slug) {
    try {
      await api("/api/v1/apps/" + encodeURIComponent(slug) + "/install", { method: "POST", body: {} });
      await refreshWorkspace();
      toast("Application installed.");
    } catch (error) { showError(error); }
  }
  function toggleFavourite(slug) {
    var index = state.favourites.indexOf(slug);
    if (index >= 0) state.favourites.splice(index, 1);
    else state.favourites.push(slug);
    saveJson("envizion_app_favourites", state.favourites);
    renderApps();
  }
  async function globalSearch(query) {
    if (query.trim().length < 2) {
      $("global-search-results").hidden = true;
      $("global-search-results").innerHTML = "";
      return;
    }
    try {
      var data = await api("/api/v1/search?q=" + encodeURIComponent(query.trim()));
      $("global-search-results").innerHTML = data.results.length ? data.results.map(function (result) {
        return '<button class="search-result" type="button" data-search-type="' + esc(result.type) + '" data-search-id="' + esc(result.id) + '"><strong>' + esc(result.title) + '</strong><small>' + esc(result.type.replace(/_/g, " ")) + ' · ' + esc(result.description || result.status || "") + '</small></button>';
      }).join("") : '<div class="empty-state">No authorised results found.</div>';
      $("global-search-results").hidden = false;
    } catch (error) { showError(error); }
  }
  function bindEvents() {
    $("auth-switch").addEventListener("click", function () {
      setAuthMode($("register-form").hidden ? "register" : "login");
    });
    $("login-form").addEventListener("submit", function (event) { handleAuth(event, "login"); });
    $("register-form").addEventListener("submit", function (event) { handleAuth(event, "register"); });
    $("sign-out").addEventListener("click", signOut);
    $("business-switch").addEventListener("change", function (event) { switchBusiness(event.target.value); });
    $("new-business").addEventListener("click", function () { $("business-dialog").showModal(); });
    $("new-business-form").addEventListener("submit", createBusiness);
    $("business-form").addEventListener("submit", saveBusiness);
    $("reload-access").addEventListener("click", loadAccess);
    $("role-form").addEventListener("submit", saveRole);
    $("role-cancel").addEventListener("click", resetRoleForm);
    $("app-search").addEventListener("input", renderCatalogue);
    $("category-filter").addEventListener("change", renderCatalogue);
    $("status-filter").addEventListener("change", renderCatalogue);
    document.querySelectorAll("[data-nav]").forEach(function (button) {
      button.addEventListener("click", function () { navigate(button.dataset.nav); });
    });
    document.querySelectorAll("[data-close]").forEach(function (button) {
      button.addEventListener("click", function () { $(button.dataset.close).close(); });
    });
    $("customise-dashboard").addEventListener("click", function () {
      $("dashboard-customiser").hidden = !$("dashboard-customiser").hidden;
    });
    document.querySelectorAll("[data-widget-toggle]").forEach(function (checkbox) {
      checkbox.addEventListener("change", function () {
        state.dashboardWidgets[checkbox.dataset.widgetToggle] = checkbox.checked;
        saveJson("envizion_dashboard_widgets", state.dashboardWidgets);
        renderOverview();
      });
    });
    document.querySelectorAll("[data-app-view]").forEach(function (button) {
      button.addEventListener("click", function () {
        state.appView = button.dataset.appView;
        document.querySelectorAll("[data-app-view]").forEach(function (item) { item.classList.toggle("active", item === button); });
        $("application-catalogue").classList.toggle("list-view", state.appView === "list");
      });
    });
    document.addEventListener("click", function (event) {
      var favourite = event.target.closest("[data-favourite]");
      var editRoleButton = event.target.closest("[data-edit-role]");
      var deleteRoleButton = event.target.closest("[data-delete-role]");
      var install = event.target.closest("[data-install-app]");
      var open = event.target.closest("[data-open-app]");
      if (favourite) toggleFavourite(favourite.dataset.favourite);
      if (editRoleButton) editRole(editRoleButton.dataset.editRole);
      if (deleteRoleButton) deleteRole(deleteRoleButton.dataset.deleteRole);
      if (install) installApp(install.dataset.installApp);
      if (open) {
        var app = state.apps.find(function (item) { return item.slug === open.dataset.openApp; });
        if (app && app.entrypoint) window.location.href = app.entrypoint;
      }
      if (!event.target.closest(".global-search-wrap")) $("global-search-results").hidden = true;
      var result = event.target.closest("[data-search-type]");
      if (result && result.dataset.searchType === "application") {
        $("app-search").value = result.dataset.searchId;
        navigate("marketplace");
        renderCatalogue();
      }
    });
    $("access-members").addEventListener("change", function (event) {
      var select = event.target.closest("[data-member-role]");
      if (select) assignMemberRole(select.dataset.memberRole, select.value);
    });
    $("global-search").addEventListener("input", function (event) {
      window.clearTimeout(state.searchTimer);
      var value = event.target.value;
      state.searchTimer = window.setTimeout(function () { globalSearch(value); }, 220);
    });
    document.addEventListener("keydown", function (event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        $("global-search").focus();
      }
      if (event.key === "Escape") $("global-search-results").hidden = true;
    });
    $("user-menu").addEventListener("click", function () { navigate("settings"); });
    document.querySelectorAll(".dialog").forEach(function (dialog) {
      dialog.addEventListener("click", function (event) { if (event.target === dialog) dialog.close(); });
    });
  }
  async function init() {
    bindEvents();
    try {
      await refreshWorkspace();
    } catch (error) {
      if (error.status === 401) showAuth();
      else {
        showAuth("The ENVIZION API is not connected yet. Deploy the Worker and apply the database migrations before signing in.");
        $("platform-status-text").textContent = "API not connected";
      }
    }
  }
  init();
})();