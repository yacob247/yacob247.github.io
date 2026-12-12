(function () {
  "use strict";

  var appScriptUrl = document.currentScript && document.currentScript.src ? document.currentScript.src : new URL("./app.js", document.baseURI).href;
  var widgetUrl = new URL("widget.js", appScriptUrl).href;
  var app = document.getElementById("app");
  var who = document.getElementById("who");
  var state = { publisher: null, bridge: null };
  var firebaseAuth = null;
  try {
    if (window.firebase && window.ENVIZION_FIREBASE_CONFIG) {
      if (!window.firebase.apps.length) window.firebase.initializeApp(window.ENVIZION_FIREBASE_CONFIG);
      firebaseAuth = window.firebase.auth();
    }
  } catch (firebaseInitError) {
    console.error("Envizion Firebase initialisation failed:", firebaseInitError);
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (key) {
      var value = attrs[key];
      if (key === "text") node.textContent = value;
      else if (key === "class") node.className = value;
      else if (key.indexOf("on") === 0) node.addEventListener(key.slice(2), value);
      else if (value !== false && value !== null && value !== undefined) node.setAttribute(key, value);
    });
    (children || []).forEach(function (child) {
      if (child !== null && child !== undefined) node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
    });
    return node;
  }

  function show() { app.replaceChildren.apply(app, arguments); }
  function api(method, path, body) {
    var webAppUrl = window.ENVIZION_APPS_SCRIPT_URL || "";
    if (!webAppUrl) {
      return Promise.reject(new Error("Your Firebase account is connected. The Google Apps Script data connection still needs its deployed /exec URL in public/firebase-config.js."));
    }
    if (!firebaseAuth || !firebaseAuth.currentUser) {
      return Promise.reject(new Error("Please sign in again."));
    }
    var parsed = new URL(path, window.location.origin);
    var pathname = parsed.pathname;
    var request = {};
    if (pathname === "/api/me") request.action = "me";
    else if (pathname === "/api/sites" && method === "GET") request.action = "listSites";
    else if (pathname === "/api/sites" && method === "POST") {
      request.action = "createSite";
      request.payload = body || {};
    } else {
      var routeParts = pathname.split("/");
      var match = routeParts.length >= 4 && routeParts[1] === "api" && routeParts[2] === "sites" && /^site_[a-zA-Z0-9_-]+$/.test(routeParts[3]) && routeParts.length <= 5
        ? [null, routeParts[3], routeParts[4] || ""] : null;
      if (!match) return Promise.reject(new Error("Unknown dashboard operation."));
      request.siteId = match[1];
      if (match[2] === "verify" && method === "POST") request.action = "verifySite";
      else if (match[2] === "analytics" && method === "GET") {
        request.action = "getAnalytics";
        request.days = Number(parsed.searchParams.get("days") || 30);
      } else if (match[2] === "audit" && method === "GET") request.action = "listAudit";
      else if (!match[2] && method === "GET") request.action = "getSite";
      else if (!match[2] && method === "PATCH") {
        request.action = "updateSite";
        request.payload = body || {};
      } else if (!match[2] && method === "DELETE") request.action = "deleteSite";
      else return Promise.reject(new Error("Unsupported dashboard operation."));
    }
    return firebaseAuth.currentUser.getIdToken().then(function (idToken) {
      request.idToken = idToken;
      if (!state.bridge) {
        return window.EnvizionAppsBridge.connect(webAppUrl).then(function (bridge) {
          state.bridge = bridge;
          return bridge.call(request);
        });
      }
      return state.bridge.call(request);
    });
  }

  function msg(text, ok) {
    return el("div", { class: "msg" + (ok ? " ok" : ""), role: ok ? "status" : "alert", text: text });
  }
  function field(label, input, hint) {
    return el("div", { class: "field" }, [
      el("label", {}, [label, hint ? el("span", { class: "hint", text: hint }) : null]), input
    ]);
  }
  function input(type, value, placeholder, extra) {
    return el("input", Object.assign({ type: type, value: value || "", placeholder: placeholder || "" }, extra || {}));
  }
  function button(text, handler, style) {
    return el("button", { type: "button", class: style || "button", text: text, onclick: handler });
  }
  function copyText(value, label) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(value).then(function () { alert(label || "Copied."); })
        .catch(function () { window.prompt("Copy this text:", value); });
    } else window.prompt("Copy this text:", value);
  }

  function authErrorText(error) {
    var code = error && error.code ? error.code : "";
    if (code === "auth/email-already-in-use") return "An account already exists for this email. Sign in instead.";
    if (code === "auth/invalid-email") return "Enter a valid email address.";
    if (code === "auth/weak-password") return "Choose a stronger password.";
    if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") {
      return "The email or password is incorrect. You can reset the password using the link below.";
    }
    if (code === "auth/too-many-requests") return "Too many attempts. Please try again later.";
    if (code === "auth/network-request-failed") return "Network error. Check your connection and try again.";
    return error && error.message ? error.message : "Authentication could not be completed.";
  }

  function authView(mode, error) {
    var registering = mode === "register";
    var resetting = mode === "reset";
    var email = input("email", "", "you@example.com", { autocomplete: "email", required: "required" });
    var password = resetting ? null : input("password", "", registering ? "At least 6 characters" : "Password", {
      autocomplete: registering ? "new-password" : "current-password",
      required: "required", minlength: registering ? "6" : null
    });
    var feedback = el("div");
    var form = el("form", { onsubmit: function (event) {
      event.preventDefault();
      var submit = form.querySelector('[type="submit"]');
      submit.disabled = true;
      feedback.replaceChildren();
      var task;
      if (resetting) {
        task = firebaseAuth.sendPasswordResetEmail(email.value.trim()).then(function () {
          feedback.replaceChildren(msg("If an account uses that email address, Firebase has sent a password-reset link. Check your inbox and spam folder.", true));
        });
      } else if (registering) {
        task = firebaseAuth.createUserWithEmailAndPassword(email.value.trim(), password.value);
      } else {
        task = firebaseAuth.signInWithEmailAndPassword(email.value.trim(), password.value);
      }
      task.catch(function (e) {
        feedback.replaceChildren(msg(authErrorText(e)));
      }).finally(function () {
        submit.disabled = false;
      });
    } }, [
      field("Email address", email),
      resetting ? null : field("Password", password, registering ? "Firebase requires at least 6 characters by default." : null),
      feedback,
      el("div", { class: "actions" }, [
        el("button", { class: "button primary", type: "submit", text: resetting ? "Send reset email" : registering ? "Create publisher account" : "Sign in" })
      ])
    ]);

    var actions = [];
    if (!resetting) {
      if (!registering) actions.push(button("Forgot password?", function () { authView("reset"); }, "button text-button"));
      actions.push(button(registering ? "I already have an account" : "Create an account", function () {
        authView(registering ? "login" : "register");
      }, "button text-button"));
    } else {
      actions.push(button("Back to sign in", function () { authView("login"); }, "button text-button"));
    }

    show(
      el("section", { class: "auth-shell" }, [
        el("div", { class: "eyebrow", text: "PUBLISHER CONSOLE" }),
        el("h1", { text: resetting ? "Reset your password" : registering ? "Create your publisher account" : "Welcome back" }),
        el("p", { class: "lead", text: resetting
          ? "Enter the email address used for Envizion. Firebase will send a secure link to choose a new password."
          : "Sign in with your email and Envizion password. Firebase securely manages account passwords and password resets." }),
        el("div", { class: "panel" }, [
          form,
          el("div", { class: "actions" }, actions)
        ])
      ])
    );
    if (error) feedback.appendChild(msg(error));
  }

  function setupView() {
    show(
      el("section", { class: "auth-shell" }, [
        el("div", { class: "eyebrow", text: "ACCOUNT CONNECTED" }),
        el("h1", { text: "Connect publisher data" }),
        el("p", { class: "lead", text: "Firebase sign-in is ready for this account. The website list and publisher settings are stored through Google Apps Script, not a Cloudflare server." }),
        el("div", { class: "panel" }, [
          msg("The Apps Script web app has not been connected yet. Deploy the files in apps-script/ as a Google Apps Script Web App, then paste its /exec URL into public/firebase-config.js and refresh this page."),
          el("p", { class: "hint", text: "Your password remains with Firebase. The Apps Script spreadsheet stores website settings only. Stripe handles checkout and bank details separately." })
        ])
      ])
    );
  }

  function listView() {
    var address = input("url", "", "https://www.example.com", { required: "required" });
    var feedback = el("div");
    api("GET", "/api/sites").then(function (data) {
      show(
        el("div", { class: "page-heading" }, [
          el("div", { class: "eyebrow", text: "PUBLISHER CONSOLE" }),
          el("h1", { text: "Your websites" }),
          el("p", { class: "lead", text: "Add your website, prove ownership with one line in your homepage, then install the Envizion script." })
        ]),
        el("section", { class: "panel add-site" }, [
          el("h2", { text: "Add a website" }),
          el("form", { onsubmit: function (event) {
            event.preventDefault();
            api("POST", "/api/sites", { url: address.value }).then(function (result) {
              detailView(result.site.id);
            }).catch(function (e) { feedback.replaceChildren(msg(e.message)); });
          } }, [
            field("Website address", address, "Use the canonical hostname visitors see in their browser."),
            feedback,
            el("div", { class: "actions" }, [
              el("button", { class: "button primary", type: "submit", text: "Add website" })
            ])
          ])
        ]),
        el("div", { class: "section-heading" }, [
          el("h2", { text: "Connected websites" }),
          el("span", { class: "muted", text: String(data.sites.length) + " total" })
        ]),
        data.sites.length ? el("div", { class: "site-list" }, data.sites.map(function (site) {
          return el("button", { class: "site-card", type: "button", onclick: function () { detailView(site.id); } }, [
            el("span", { class: "site-card-title", text: site.hostname }),
            el("span", { class: "status " + site.status, text: site.status }),
            el("span", { class: "muted", text: site.enabled ? "Integration enabled" : "Integration disabled" })
          ]);
        })) : el("div", { class: "empty panel" }, [
          el("h3", { text: "No websites added yet" }),
          el("p", { text: "Add your first website above to generate its verification line." })
        ])
      );
    }).catch(handleAuthError);
  }

  function detailView(id) {
    api("GET", "/api/sites/" + encodeURIComponent(id)).then(function (data) {
      var site = data.site;
      var feedback = el("div");
      var verification = site.verification || {};
      var integrationCode = '<script async src="' + widgetUrl + '" data-envizion-host="' + site.hostname + '" data-envizion-apps-script="' + (window.ENVIZION_APPS_SCRIPT_URL || "") + '"></scr' + 'ipt>';
      var verified = site.status === "verified";

      var verificationPanel;
      if (verified) {
        verificationPanel = el("div", { class: "verified-card" }, [
          el("span", { class: "status verified", text: "Ownership verified" }),
          el("p", { text: "Envizion has found your unique verification line on the published homepage." })
        ]);
      } else {
        verificationPanel = el("div", { class: "verify-content" }, [
          el("p", { text: "Add this single line inside the <head> section of your homepage index.html, publish your changes, then verify below." }),
          el("pre", { class: "code-block", text: verification.line || "" }),
          el("div", { class: "actions" }, [
            button("Copy verification line", function () { copyText(verification.line || ""); }, "button"),
            button("Check ownership", function (event) {
              event.target.disabled = true;
              api("POST", "/api/sites/" + id + "/verify", {}).then(function (result) {
                if (result.verified) detailView(id);
                else {
                  event.target.disabled = false;
                  feedback.replaceChildren(msg(result.message || "The verification line was not found. Publish it on the homepage and try again."));
                }
              }).catch(function (e) { event.target.disabled = false; feedback.replaceChildren(msg(e.message)); });
            }, "button primary")
          ]),
          el("p", { class: "hint", text: "Envizion checks the publicly published homepage. It does not edit your website during verification." })
        ]);
      }

      var name = input("text", site.notice.publisherName, "Publisher or website name");
      var policy = input("url", site.notice.policyUrl, "https://example.com/privacy");
      var access = el("select", {}, [
        el("option", { value: "alternative", selected: site.accessPolicy === "alternative" ? "selected" : null, text: "Ads or an alternative access option" }),
        el("option", { value: "restricted", selected: site.accessPolicy === "restricted" ? "selected" : null, text: "Require ad support after the grace visits" }),
        el("option", { value: "open", selected: site.accessPolicy === "open" ? "selected" : null, text: "Warnings only; never restrict access" })
      ]);
      var payment = input("url", site.paymentUrl || "", "https://checkout.example.com/...");
      var grace = input("number", String(site.graceVisits == null ? 3 : site.graceVisits), "3", { min: "0", max: "10", step: "1" });
      var delay = input("number", String(site.overlayDelaySeconds == null ? 60 : site.overlayDelaySeconds), "60", { min: "0", max: "600", step: "5" });
      var adsProvider = el("select", {}, [
        el("option", { value: "none", selected: site.ads.provider === "none" ? "selected" : null, text: "No ad script configured" }),
        el("option", { value: "script", selected: site.ads.provider === "script" ? "selected" : null, text: "Approved external ad script" })
      ]);
      var adScript = input("url", site.ads.scriptUrl || "", "https://ads-provider.example/ads.js");
      var enabled = el("input", { type: "checkbox", checked: site.enabled ? "checked" : null });
      var scope = el("select", {}, [
        el("option", { value: "hostname", selected: site.scope.type === "hostname" ? "selected" : null, text: "Entire website" }),
        el("option", { value: "path_prefix", selected: site.scope.type === "path_prefix" ? "selected" : null, text: "A path and its subpages" }),
        el("option", { value: "exact_url", selected: site.scope.type === "exact_url" ? "selected" : null, text: "One exact page" })
      ]);
      var scopeValue = input("text", site.scope.value || "", "/news");

      var settingsForm = el("form", { onsubmit: function (event) {
        event.preventDefault();
        var payload = {
          scope: scope.value === "hostname" ? { type: "hostname" } : { type: scope.value, value: scopeValue.value },
          accessPolicy: access.value,
          notice: { publisherName: name.value, policyUrl: policy.value },
          paymentUrl: payment.value,
          graceVisits: Number(grace.value),
          overlayDelaySeconds: Number(delay.value),
          ads: { provider: adsProvider.value, scriptUrl: adScript.value },
          enabled: enabled.checked
        };
        api("PATCH", "/api/sites/" + id, payload).then(function () {
          feedback.replaceChildren(msg("Settings saved.", true));
          detailView(id);
        }).catch(function (e) { feedback.replaceChildren(msg(e.message)); });
      } }, [
        el("div", { class: "form-grid" }, [
          field("Publisher display name", name),
          field("Privacy policy URL", policy, "Visitors should be able to read the policy before making an advertising choice.")
        ]),
        field("Visitor access policy", access, "Choose what happens after the free grace visits. Respect applicable privacy requirements."),
        field("Ad-free payment or subscription URL", payment, "Links to your own checkout. Automatic payment verification and unlocking require a connected payment provider."),
        el("div", { class: "form-grid" }, [
          field("Free visits when blocking is detected", grace, "Default: 3 visits on this browser."),
          field("Warning delay (seconds)", delay, "Default: 60 seconds before the warning overlay.")
        ]),
        el("h3", { text: "Advertising provider" }),
        field("Provider", adsProvider, "Only use an advertising provider you are authorised to load."),
        field("Provider script URL", adScript, "HTTPS URL; its host must be enabled in the Envizion operator allowlist."),
        el("div", { class: "form-grid" }, [
          field("Apply to", scope),
          field("Path (when required)", scopeValue, "For example /articles")
        ]),
        el("label", { class: "check-row" }, [enabled, "Enable Envizion on this website"]),
        el("div", { class: "actions" }, [
          el("button", { class: "button primary", type: "submit", text: "Save settings" })
        ])
      ]);

      show(
        el("a", { class: "back-link", href: "#", text: "← All websites", onclick: function (event) { event.preventDefault(); listView(); } }),
        el("div", { class: "page-heading" }, [
          el("div", { class: "eyebrow", text: "WEBSITE SETTINGS" }),
          el("h1", { text: site.hostname }),
          el("p", { class: "lead", text: "Verify ownership, choose the visitor experience, then install one script in your shared website template." })
        ]),
        el("section", { class: "panel" }, [
          el("div", { class: "section-heading" }, [el("h2", { text: "1. Verify website ownership" }), el("span", { class: "status " + site.status, text: site.status })]),
          verificationPanel
        ]),
        el("section", { class: "panel" }, [
          el("div", { class: "section-heading" }, [el("h2", { text: "2. Configure visitor access" })]),
          feedback, settingsForm
        ]),
        el("section", { class: "panel" }, [
          el("div", { class: "section-heading" }, [el("h2", { text: "3. Install Envizion" }), el("span", { class: "status " + (site.enabled ? "verified" : "pending"), text: site.enabled ? "Enabled" : "Disabled" })]),
          el("p", { text: "Copy this single script tag into the shared header or footer used by your pages. On a site with a shared template, it will load on every page using that template." }),
          el("pre", { class: "code-block", text: integrationCode }),
          el("div", { class: "actions" }, [
            button("Copy installation code", function () { copyText(integrationCode); }, "button primary")
          ]),
          el("div", { class: "install-options" }, [
            el("div", { class: "install-option" }, [
              el("h3", { text: "GitHub connected installation" }),
              el("p", { text: "Automatic repository installation requires Envizion's GitHub App to be configured. It should create a reviewable pull request limited to the selected repository." }),
              el("span", { class: "tag", text: "GitHub App setup required" })
            ]),
            el("div", { class: "install-option" }, [
              el("h3", { text: "Manual installation" }),
              el("p", { text: "No repository access is required. Paste the script tag into your shared site template and publish it." }),
              el("span", { class: "tag success", text: "Available now" })
            ])
          ]),
          el("p", { class: "hint", text: "Verification proves you can edit the homepage. It does not grant Envizion permission to change other files. Websites without a shared template need the script added to each independent HTML page or a supported repository integration." })
        ]),
        el("section", { class: "panel" }, [
          el("h2", { text: "Activity and reporting" }),
          el("p", { class: "muted", text: "Central visitor analytics is not enabled in this release. The grace-visit counter is stored locally in each visitor's browser; it is not a cross-device count." })
        ]),
        el("div", { class: "actions" }, [
          button("Remove website", function () {
            if (confirm("Remove this website and its Envizion settings?")) {
              api("DELETE", "/api/sites/" + id).then(listView).catch(function (e) { alert(e.message); });
            }
          }, "button danger")
        ])
      );
    }).catch(handleAuthError);
  }

  function analytics(id) {
    var node = el("div", { class: "muted", text: "Loading activity…" });
    Promise.all([
      api("GET", "/api/sites/" + id + "/analytics?days=30"),
      api("GET", "/api/sites/" + id + "/audit")
    ]).then(function (result) {
      var totals = result[0].totals || {};
      var labels = [
        ["Page views observed", totals.pageviews || 0],
        ["Visitor warning pages", totals.gated_documents || 0],
        ["Ad script loaded", totals.ad_script_loaded || 0],
        ["Ad script failed", totals.ad_script_failed || 0]
      ];
      node.replaceChildren(
        el("div", { class: "stats-grid" }, labels.map(function (item) {
          return el("div", { class: "stat" }, [
            el("strong", { text: String(item[1]) }),
            el("span", { text: item[0] })
          ]);
        })),
        el("p", { class: "hint", text: "Browser-side counts are indicative only. Ad script loading is not proof that an ad was displayed, and ad impressions or clicks are not measured." })
      );
    }).catch(function () { node.textContent = "Activity is not available yet."; });
    return node;
  }

  function handleAuthError(error) {
    if (error && error.code && error.code.indexOf("auth/") === 0) authView("login", authErrorText(error));
    else show(msg(error.message || "The publisher data service could not be reached."));
  }

  function boot() {
    if (!firebaseAuth) {
      show(msg("Firebase could not be loaded. Check that the Firebase scripts and configuration are present."));
      return;
    }
    function observeAuthState() {
      firebaseAuth.onAuthStateChanged(function (user) {
        state.publisher = user || null;
        if (!user) {
          state.bridge = null;
          who.replaceChildren();
          authView("login");
          return;
        }
        who.replaceChildren(
          el("span", { class: "account-email", text: user.email || "" }),
          button("Sign out", function () {
            firebaseAuth.signOut().catch(function (error) { alert(authErrorText(error)); });
          }, "button small")
        );
        if (!window.ENVIZION_APPS_SCRIPT_URL) setupView();
        else listView();
      });
    }
    firebaseAuth.setPersistence(firebase.auth.Auth.Persistence.LOCAL)
      .then(observeAuthState)
      .catch(observeAuthState);
  }

  boot();
})();
