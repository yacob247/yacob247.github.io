(function () {
  "use strict";

  var appScriptUrl = document.currentScript && document.currentScript.src ? document.currentScript.src : new URL("./app.js", document.baseURI).href;
  var widgetUrl = new URL("widget.js", appScriptUrl).href;
  var apiBaseUrl = (document.documentElement && document.documentElement.dataset.envizionApiBase) || window.ENVIZION_API_BASE || window.location.origin;
  var app = document.getElementById("app");
  var who = document.getElementById("who");
  var state = { csrf: "", publisher: null };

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
    var headers = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (method !== "GET" && method !== "HEAD") headers["X-CSRF-Token"] = state.csrf;
    return fetch(new URL(path, apiBaseUrl).toString(), {
      method: method, headers: headers, credentials: "same-origin",
      body: body === undefined ? undefined : JSON.stringify(body)
    }).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (data) {
        if (!response.ok) {
          var error = new Error(data.message || "Request failed.");
          error.status = response.status;
          throw error;
        }
        return data;
      });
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

  function authView(mode, error) {
    var registering = mode === "register";
    var email = input("email", "", "you@example.com", { autocomplete: "email", required: "required" });
    var password = input("password", "", "At least 12 characters", {
      autocomplete: registering ? "new-password" : "current-password",
      required: "required", minlength: registering ? "12" : null
    });
    var feedback = el("div");
    var form = el("form", { onsubmit: function (event) {
      event.preventDefault();
      api("POST", registering ? "/api/auth/register" : "/api/auth/login", {
        email: email.value, password: password.value
      }).then(boot).catch(function (e) { feedback.replaceChildren(msg(e.message)); });
    } }, [
      field("Email address", email),
      field("Password", password, registering ? "Use 12 or more characters." : null),
      feedback,
      el("div", { class: "actions" }, [
        el("button", { class: "button primary", type: "submit", text: registering ? "Create publisher account" : "Sign in" }),
        button(registering ? "I already have an account" : "Create an account", function () {
          authView(registering ? "login" : "register");
        }, "button text-button")
      ])
    ]);
    if (error) feedback.appendChild(msg(error));
    show(
      el("section", { class: "auth-shell" }, [
        el("div", { class: "eyebrow", text: "PUBLISHER CONSOLE" }),
        el("h1", { text: registering ? "Create your publisher account" : "Welcome back" }),
        el("p", { class: "lead", text: "Verify your website, choose your visitor policy and install Envizion Ads without moving your website behind a proxy." }),
        el("div", { class: "panel" }, [form])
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
      var integrationCode = '<script async src="' + widgetUrl + '" data-envizion-host="' + site.hostname + '"></scr' + 'ipt>';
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
    if (error.status === 401) authView("login");
    else show(msg(error.message));
  }

  function boot() {
    api("GET", "/api/me").then(function (data) {
      state.csrf = data.csrfToken;
      state.publisher = data.publisher;
      who.replaceChildren(
        el("span", { class: "account-email", text: data.publisher.email }),
        button("Sign out", function () {
          api("POST", "/api/auth/logout", {}).then(function () {
            state.csrf = "";
            state.publisher = null;
            who.replaceChildren();
            authView("login");
          }).catch(function (error) { alert(error.message); });
        }, "button small")
      );
      listView();
    }).catch(function () {
      who.replaceChildren();
      authView("login");
    });
  }

  boot();
})();
