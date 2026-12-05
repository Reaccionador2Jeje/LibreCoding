/* LibreCoding — authenticated public chat.
   Uses AtDev Accounts OIDC access tokens. No private messaging. */
(function () {
  "use strict";

  var account = window.LCAccount;
  var issuer = account && account.issuer;
  var statusEl = document.getElementById("lc-chat-status");
  var loginEl = document.getElementById("lc-chat-login");
  var loginButton = document.getElementById("lc-chat-login-button");
  var panelEl = document.getElementById("lc-chat-panel");
  var messagesEl = document.getElementById("lc-chat-messages");
  var formEl = document.getElementById("lc-chat-form");
  var inputEl = document.getElementById("lc-chat-input");
  var sendEl = document.getElementById("lc-chat-send");
  var countEl = document.getElementById("lc-chat-count");
  var errorEl = document.getElementById("lc-chat-error");

  if (!statusEl || !messagesEl || !formEl) return;

  var timer = null;
  var busy = false;
  var lastSignature = "";

  function setStatus(mode, label) {
    statusEl.dataset.mode = mode;
    statusEl.textContent = label;
  }

  function showError(message) {
    errorEl.hidden = !message;
    errorEl.textContent = message || "";
  }

  function token() {
    return account && account.getAccessToken ? account.getAccessToken() : null;
  }

  function request(path, options) {
    var access = token();
    if (!access) return Promise.reject(new Error("Inicia sesión para participar en el chat."));
    var config = options || {};
    config.headers = Object.assign({}, config.headers || {}, {
      Authorization: "Bearer " + access
    });
    config.cache = "no-store";
    return fetch(issuer + path, config).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (data) {
        if (!response.ok) throw new Error(data.detail || "No se pudo conectar con el chat.");
        return data;
      });
    });
  }

  function formatTime(value) {
    var date = new Date(value);
    if (isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat("es-CL", {
      hour: "2-digit",
      minute: "2-digit",
      day: "2-digit",
      month: "short"
    }).format(date);
  }

  function appendText(parent, tag, className, value) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    node.textContent = value;
    parent.appendChild(node);
    return node;
  }

  function reportMessage(message) {
    var reason = window.prompt("¿Por qué quieres reportar este mensaje? No incluyas datos personales.");
    if (!reason || !reason.trim()) return;
    request("/api/chat/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message_id: message.id, reason: reason.trim().slice(0, 250) })
    }).then(function () {
      showError("Reporte enviado. Gracias por ayudar a cuidar la comunidad.");
    }).catch(function (error) {
      showError(error.message);
    });
  }

  function deleteMessage(message) {
    if (!window.confirm("¿Borrar tu mensaje?")) return;
    request("/api/chat/messages/" + encodeURIComponent(message.id), {
      method: "DELETE"
    }).then(loadMessages).catch(function (error) {
      showError(error.message);
    });
  }

  function renderMessages(messages) {
    var signature = messages.map(function (m) {
      return [m.id, m.body, m.created_at, m.mine ? 1 : 0].join(":");
    }).join("|");
    if (signature === lastSignature) return;
    var nearBottom = messagesEl.scrollHeight - messagesEl.scrollTop - messagesEl.clientHeight < 70;
    lastSignature = signature;
    messagesEl.replaceChildren();

    if (!messages.length) {
      appendText(messagesEl, "li", "lc-chat-empty", "Todavía no hay mensajes. ¡Inicia la conversación!");
      return;
    }

    messages.forEach(function (message) {
      var item = document.createElement("li");
      item.className = "lc-chat-message" + (message.mine ? " lc-chat-message--mine" : "");
      var head = document.createElement("div");
      head.className = "lc-chat-message-head";
      appendText(head, "span", "lc-chat-author", message.author || "Aprendiz");
      appendText(head, "time", "lc-chat-time", formatTime(message.created_at));
      item.appendChild(head);
      appendText(item, "p", "lc-chat-message-body", message.body);

      var actions = document.createElement("div");
      actions.className = "lc-chat-message-actions";
      var report = document.createElement("button");
      report.type = "button";
      report.textContent = "Reportar";
      report.addEventListener("click", function () { reportMessage(message); });
      actions.appendChild(report);

      if (message.mine) {
        var remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "Borrar";
        remove.addEventListener("click", function () { deleteMessage(message); });
        actions.appendChild(remove);
      }
      item.appendChild(actions);
      messagesEl.appendChild(item);
    });

    if (nearBottom) messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function loadMessages() {
    return request("/api/chat/messages", { method: "GET" }).then(function (messages) {
      renderMessages(Array.isArray(messages) ? messages : []);
      setStatus("server", "Chat conectado");
      showError("");
      return messages;
    });
  }

  function updateCount() {
    countEl.textContent = inputEl.value.length + " / 500";
    sendEl.disabled = busy || !inputEl.value.trim();
  }

  function showLogin() {
    panelEl.hidden = true;
    loginEl.hidden = false;
    setStatus("offline", "Inicia sesión");
  }

  function showChat() {
    loginEl.hidden = true;
    panelEl.hidden = false;
    setStatus("checking", "Conectando…");
    loadMessages().catch(function (error) {
      if (/inicia sesión|sign in|invalid_token/i.test(error.message)) {
        showLogin();
      } else {
        setStatus("offline", "Sin conexión");
        showError(error.message);
      }
    });
    if (timer) window.clearInterval(timer);
    timer = window.setInterval(function () {
      if (!document.hidden && token()) {
        loadMessages().catch(function (error) {
          setStatus("offline", "Reconectando…");
          showError(error.message);
        });
      }
    }, 5000);
  }

  loginButton.addEventListener("click", function () {
    if (account && account.startLogin) account.startLogin();
  });

  inputEl.addEventListener("input", updateCount);
  formEl.addEventListener("submit", function (event) {
    event.preventDefault();
    var message = inputEl.value.trim();
    if (!message || busy) return;
    busy = true;
    updateCount();
    sendEl.textContent = "Enviando…";
    request("/api/chat/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: message })
    }).then(function () {
      inputEl.value = "";
      updateCount();
      return loadMessages();
    }).catch(function (error) {
      showError(error.message);
    }).then(function () {
      busy = false;
      sendEl.textContent = "Enviar mensaje";
      updateCount();
    });
  });

  if (!issuer || !token()) {
    showLogin();
  } else {
    showChat();
  }
  updateCount();

  window.addEventListener("beforeunload", function () {
    if (timer) window.clearInterval(timer);
  });
})();
