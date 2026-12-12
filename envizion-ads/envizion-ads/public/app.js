(function () {
  "use strict";
  var app = document.getElementById("app");
  var who = document.getElementById("who");
  var state = { csrf: "", publisher: null };

  function el(tag, attrs, children) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "text") n.textContent = attrs[k];
      else if (k === "class") n.className = attrs[k];
      else if (k.indexOf("on") === 0) n.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== false && attrs[k] !== null && attrs[k] !== undefined) n.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { if (c) n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return n;
  }
  function show() { app.replaceChildren.apply(app, arguments); }

  function api(method, path, body) {
    var headers = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (method !== "GET") headers["X-CSRF-Token"] = state.csrf;
    return fetch(path, { method: method, headers: headers, credentials: "same-origin", body: body === undefined ? undefined : JSON.stringify(body) })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (data) {
          if (!r.ok) { var e = new Error(data.message || "Request failed."); e.status = r.status; throw e; }
          return data;
        });
      });
  }

  function msg(text, ok) { return el("div", { class: "msg" + (ok ? " ok" : ""), role: ok ? "status" : "alert", text: text }); }
  function field(label, input, hint) {
    return el("div", {}, [el("label", {}, [label, hint ? el("span", { class: "hint", text: hint }) : null]), input]);
  }

  /* ---------- sign in / register ---------- */
  function authView(mode, error) {
    var isReg = mode === "register";
    var email = el("input", { type: "email", autocomplete: "email", required: "required" });
    var pw = el("input", { type: "password", autocomplete: isReg ? "new-password" : "current-password", required: "required", minlength: isReg ? "12" : false });
    var box = el("div");
    var form = el("form", { onsubmit: function (e) {
      e.preventDefault();
      api("POST", isReg ? "/api/auth/register" : "/api/auth/login", { email: email.value, password: pw.value })
        .then(boot).catch(function (err) { box.replaceChildren(msg(err.message)); });
    } }, [
      field("Email", email),
      field("Password", pw, isReg ? "At least 12 characters." : null),
      box,
      el("div", { class: "row" }, [
        el("button", { class: "primary", type: "submit", text: isReg ? "Create account" : "Sign in" }),
        el("button", { class: "link", type: "button", text: isReg ? "I already have an account" : "Create an account", onclick: function () { authView(isReg ? "login" : "register"); } })
      ])
    ]);
    if (error) box.appendChild(msg(error));
    show(el("h1", { text: isReg ? "Create your publisher account" : "Sign in" }),
      el("p", { class: "lead", text: "Connect your website to Envizion Ads. Nothing changes on your site until you prove you own it and switch the integration on." }),
      el("div", { class: "panel" }, [form]));
  }

  /* ---------- site list ---------- */
  function listView() {
    var host = el("input", { type: "text", placeholder: "www.example.com", required: "required" });
    var out = el("div");
    api("GET", "/api/sites").then(function (d) {
      var sites = d.sites;
      show(
        el("h1", { text: "Your websites" }),
        el("p", { class: "lead", text: "Add a website, verify that you own it, then choose where Envizion Ads applies." }),
        el("div", { class: "panel" }, [el("form", { onsubmit: function (e) {
          e.preventDefault();
          api("POST", "/api/sites", { url: host.value }).then(function (r) { detailView(r.site.id); })
            .catch(function (err) { out.replaceChildren(msg(err.message)); });
        } }, [field("Website address", host, "A hostname or URL. Entering it does not change your site."), out,
          el("div", { class: "row" }, [el("button", { class: "primary", type: "submit", text: "Add website" })])])]),
        sites.length ? null : el("p", { text: "No websites yet. Add your first one above." }),
        el("div", {}, sites.map(function (s) {
          return el("div", { class: "panel site" }, [
            el("a", { class: "name", href: "#", text: s.hostname, onclick: function (e) { e.preventDefault(); detailView(s.id); } }),
            el("span", {}, [el("span", { class: "tag " + s.status, text: s.status }), " ", el("span", { class: "tag", text: s.enabled ? "integration on" : "integration off" })])
          ]);
        }))
      );
    }).catch(handleAuthError);
  }

  /* ---------- site detail ---------- */
  function detailView(id) {
    api("GET", "/api/sites/" + id).then(function (d) {
      var s = d.site;
      var box = el("div");
      var origin = el("input", { type: "text", value: s.origin, placeholder: "https://origin.example.com" });
      var scopeType = el("select", {}, [["hostname", "Whole hostname"], ["path_prefix", "A path and its subpaths"], ["exact_url", "One exact URL"]]
        .map(function (o) { return el("option", { value: o[0], text: o[1], selected: s.scope.type === o[0] ? "selected" : false }); }));
      var scopeVal = el("input", { type: "text", value: s.scope.value || "", placeholder: "/blog" });
      var policyName = el("input", { type: "text", value: s.notice.publisherName });
      var policyUrl = el("input", { type: "url", value: s.notice.policyUrl, placeholder: "https://www.example.com/privacy" });
      var access = el("select", {}, [["open", "Open: content shows, ads follow the visitor's choice"],
        ["alternative", "Alternative: visitors who decline get a link you provide"],
        ["restricted", "Restricted: content needs acceptance (check your local law)"]]
        .map(function (o) { return el("option", { value: o[0], text: o[1], selected: s.accessPolicy === o[0] ? "selected" : false }); }));
      var altUrl = el("input", { type: "url", value: s.notice.alternativeUrl, placeholder: "https://www.example.com/subscribe" });
      var adProvider = el("select", {}, [["none", "No advertising provider"], ["script", "Approved external ad script"]]
        .map(function (o) { return el("option", { value: o[0], text: o[1], selected: (s.ads && s.ads.provider) === o[0] ? "selected" : false }); }));
      var adScriptUrl = el("input", { type: "url", value: s.ads ? s.ads.scriptUrl : "", placeholder: "https://approved-provider.example/ads.js" });
      var enabled = el("input", { type: "checkbox", checked: s.enabled ? "checked" : false });

      var verifyPanel = s.status === "verified"
        ? el("p", { text: "Ownership verified by " + s.verification.method.replace(/_/g, " ") + "." })
        : el("div", {}, [
            el("p", { text: "Prove you control " + s.hostname + " with either option, then press Check ownership." }),
            el("p", { text: "Option 1. Publish this file at " + s.verification.fileOption.url }),
            el("pre", { text: s.verification.fileOption.content }),
            el("p", { text: "Option 2. Add a DNS TXT record named " + s.verification.dnsOption.name }),
            el("pre", { text: s.verification.dnsOption.value }),
            el("button", { class: "primary", type: "button", text: "Check ownership", onclick: function (e) {
              e.target.disabled = true;
              api("POST", "/api/sites/" + id + "/verify").then(function (r) {
                if (r.verified) detailView(id);
                else { e.target.disabled = false; box.replaceChildren(msg(r.message + " (file: " + r.checks.wellKnownFile + ", DNS: " + r.checks.dnsTxt + ")")); }
              }).catch(function (err) { e.target.disabled = false; box.replaceChildren(msg(err.message)); });
            } })
          ]);

      var form = el("form", { onsubmit: function (e) {
        e.preventDefault();
        api("PATCH", "/api/sites/" + id, {
          origin: origin.value,
          scope: scopeType.value === "hostname" ? { type: "hostname" } : { type: scopeType.value, value: scopeVal.value },
          accessPolicy: access.value,
          notice: { publisherName: policyName.value, policyUrl: policyUrl.value, alternativeUrl: altUrl.value },
          ads: { provider: adProvider.value, scriptUrl: adScriptUrl.value },
          enabled: enabled.checked
        }).then(function () { box.replaceChildren(msg("Saved.", true)); detailMeta(id); })
          .catch(function (err) { box.replaceChildren(msg(err.message)); });
      } }, [
        field("Origin", origin, "Where Envizion fetches your pages from: a different hostname on your domain, such as https://origin.example.com."),
        el("div", { class: "grid2" }, [field("Where it applies", scopeType), field("Path", scopeVal, "Used for the path and exact URL options.")]),
        el("div", { class: "grid2" }, [field("Name shown to visitors", policyName), field("Privacy policy URL", policyUrl, "Required before you can switch on.")]),
        field("Access policy", access), field("Alternative URL", altUrl, "Needed for the alternative policy."),
        el("h2", { text: "Advertising provider" }),
        field("Provider", adProvider, "Envizion does not include an ad network. Choose none until you have a provider you are authorised to use."),
        field("Provider script URL", adScriptUrl, "Must be HTTPS and its hostname must be approved by the Envizion operator in ADS_SCRIPT_ALLOWLIST. It loads only after visitor consent and is disabled by browser privacy signals."),
        el("label", { class: "check" }, [enabled, "Integration on"]),
        el("div", { class: "row" }, [el("button", { class: "primary", type: "submit", text: "Save settings" })])
      ]);

      var meta = el("div", { id: "meta" });
      show(
        el("a", { class: "back", href: "#", text: "All websites", onclick: function (e) { e.preventDefault(); listView(); } }),
        el("h1", { text: s.hostname }),
        el("p", { class: "lead" }, [el("span", { class: "tag " + s.status, text: s.status })]),
        el("div", { class: "panel" }, [el("h2", { text: "Ownership" }), verifyPanel]),
        el("div", { class: "panel" }, [el("h2", { text: "Settings" }), box, form]),
        el("div", { class: "panel" }, [el("h2", { text: "Activity" }), meta]),
        el("div", { class: "row" }, [el("button", { class: "danger", type: "button", text: "Remove website", onclick: function () {
          if (window.confirm("Remove " + s.hostname + " and its statistics?")) api("DELETE", "/api/sites/" + id).then(listView).catch(function (err) { box.replaceChildren(msg(err.message)); });
        } })])
      );
      detailMeta(id);
    }).catch(handleAuthError);
  }

  function detailMeta(id) {
    var meta = document.getElementById("meta");
    if (!meta) return;
    Promise.all([api("GET", "/api/sites/" + id + "/analytics?days=30"), api("GET", "/api/sites/" + id + "/audit")]).then(function (r) {
      var a = r[0], t = r[1].events;
      var rows = Object.keys(a.totals).map(function (k) { return el("tr", {}, [el("td", { text: k.replace(/_/g, " ") }), el("td", { text: String(a.totals[k]) })]); });
      meta.replaceChildren(
        el("p", { class: "hint", text: "Last 30 days. Ad script loaded means the file loaded in the visitor's browser, not that an ad was shown. Ad impressions and clicks are not measured." }),
        el("table", {}, [el("tbody", {}, rows)]),
        el("h2", { text: "Recent changes" }),
        t.length ? el("table", {}, [el("tbody", {}, t.slice(0, 10).map(function (e) { return el("tr", {}, [el("td", { text: e.time.slice(0, 16).replace("T", " ") }), el("td", { text: e.action })]); }))]) : el("p", { text: "Nothing yet." })
      );
    }).catch(function () {});
  }

  function handleAuthError(err) { if (err.status === 401) authView("login"); else show(msg(err.message)); }

  function boot() {
    api("GET", "/api/me").then(function (d) {
      state.csrf = d.csrfToken; state.publisher = d.publisher;
      who.replaceChildren(el("span", { text: d.publisher.email }), el("button", { class: "link", type: "button", text: "Sign out", onclick: function () {
        api("POST", "/api/auth/logout").then(function () { state.publisher = null; who.replaceChildren(); authView("login"); });
      } }));
      listView();
    }).catch(function () { who.replaceChildren(); authView("login"); });
  }
  boot();
})();
