(function () {
  "use strict";

  var connections = Object.create(null);
  var sequence = 0;

  function connect(webAppUrl) {
    var url = String(webAppUrl || "").trim();
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec(?:\?.*)?$/.test(url)) {
      return Promise.reject(new Error("Add the deployed Google Apps Script /exec URL in firebase-config.js."));
    }
    if (connections[url]) return Promise.resolve(connections[url]);

    var frame = document.createElement("iframe");
    frame.title = "Envizion data connection";
    frame.setAttribute("aria-hidden", "true");
    frame.tabIndex = -1;
    frame.style.cssText = "position:absolute;width:1px;height:1px;left:-10000px;top:-10000px;border:0;opacity:0";
    var pending = Object.create(null);
    var readyResolve;
    var readyReject;
    var ready = new Promise(function (resolve, reject) {
      readyResolve = resolve;
      readyReject = reject;
    });

    function onMessage(event) {
      if (event.source !== frame.contentWindow || !event.data) return;
      var message = event.data;
      if (message.type === "envizion:bridge-ready") {
        readyResolve();
        return;
      }
      if (message.type !== "envizion:bridge-response" || !pending[message.id]) return;
      var item = pending[message.id];
      delete pending[message.id];
      window.clearTimeout(item.timer);
      if (message.ok) item.resolve(message.result);
      else item.reject(new Error(message.error || "The Google Apps Script request failed."));
    }

    window.addEventListener("message", onMessage);
    frame.onerror = function () {
      readyReject(new Error("The Google Apps Script bridge could not be loaded."));
    };
    frame.src = url;
    document.body.appendChild(frame);

    var connection = {
      call: function (request) {
        return ready.then(function () {
          return new Promise(function (resolve, reject) {
            var id = "envizion-" + Date.now() + "-" + (++sequence);
            var timer = window.setTimeout(function () {
              delete pending[id];
              reject(new Error("The Google Apps Script request timed out. Check that the web app is deployed for access by anyone."));
            }, 30000);
            pending[id] = { resolve: resolve, reject: reject, timer: timer };
            frame.contentWindow.postMessage({
              type: "envizion:bridge-request",
              id: id,
              request: request
            }, "*");
          });
        });
      },
      destroy: function () {
        window.removeEventListener("message", onMessage);
        Object.keys(pending).forEach(function (id) {
          window.clearTimeout(pending[id].timer);
          pending[id].reject(new Error("The connection was closed."));
          delete pending[id];
        });
        frame.remove();
        delete connections[url];
      }
    };
    connections[url] = connection;
    return ready.then(function () { return connection; });
  }

  window.EnvizionAppsBridge = { connect: connect };
})();
