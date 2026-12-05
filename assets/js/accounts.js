/* LibreCoding accounts — AtDev Accounts OIDC client (Authorization Code + PKCE).
   Tokens stay in sessionStorage; passwords are only entered on AtDev Accounts. */
(function () {
  "use strict";

  var ISSUER = "https://atdev-accounts.cristopheriguaran-7.workers.dev";
  var CLIENT_ID = "librecoding";
  var REDIRECT_URI = "https://Reaccionador2Jeje.github.io/LibreCoding/oauth/callback";
  var KEYS = {
    verifier: "lc.oidc.verifier",
    state: "lc.oidc.state",
    access: "lc.auth.access",
    refresh: "lc.auth.refresh",
    expires: "lc.auth.expires",
    user: "lc.auth.user"
  };

  function read(key) {
    try { return sessionStorage.getItem(key); } catch (_) { return null; }
  }
  function write(key, value) {
    try { sessionStorage.setItem(key, value); return true; } catch (_) { return false; }
  }
  function remove(key) {
    try { sessionStorage.removeItem(key); } catch (_) {}
  }
  function clearTokens() {
    [KEYS.access, KEYS.refresh, KEYS.expires, KEYS.user].forEach(remove);
  }
  function randomBytes(length) {
    var bytes = new Uint8Array(length);
    crypto.getRandomValues(bytes);
    return bytes;
  }
  function base64url(bytes) {
    var binary = "";
    bytes.forEach(function (byte) { binary += String.fromCharCode(byte); });
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }
  function makeVerifier() { return base64url(randomBytes(48)); }
  function makeState() { return base64url(randomBytes(24)); }
  function challengeFor(verifier) {
    return crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))
      .then(function (digest) { return base64url(new Uint8Array(digest)); });
  }
  function formBody(values) {
    var body = new URLSearchParams();
    Object.keys(values).forEach(function (key) { body.set(key, values[key]); });
    return body;
  }
  function saveTokens(data) {
    if (!data || !data.access_token || !data.refresh_token) {
      throw new Error("AtDev Accounts no devolvió una sesión renovable.");
    }
    write(KEYS.access, data.access_token);
    write(KEYS.refresh, data.refresh_token);
    write(KEYS.expires, String(Date.now() + Number(data.expires_in || 3600) * 1000));
  }
  function requestToken(values) {
    return fetch(ISSUER + "/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: formBody(values),
      cache: "no-store"
    }).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (data) {
        if (!response.ok) throw new Error(data.error_description || data.detail || "No se pudo iniciar sesión.");
        return data;
      });
    });
  }
  function loadUser() {
    var token = read(KEYS.access);
    if (!token) return Promise.resolve(null);
    return fetch(ISSUER + "/oauth/userinfo", {
      headers: { Authorization: "Bearer " + token },
      cache: "no-store"
    }).then(function (response) {
      if (!response.ok) throw new Error("La sesión ha caducado.");
      return response.json();
    }).then(function (user) {
      write(KEYS.user, JSON.stringify(user));
      return user;
    });
  }
  function refresh() {
    var refreshToken = read(KEYS.refresh);
    if (!refreshToken) return Promise.resolve(null);
    return requestToken({
      grant_type: "refresh_token",
      client_id: CLIENT_ID,
      refresh_token: refreshToken
    }).then(function (data) {
      saveTokens(data);
      return loadUser();
    }).catch(function () {
      clearTokens();
      return null;
    });
  }
  function getUser() {
    try {
      var value = JSON.parse(read(KEYS.user) || "null");
      return value && typeof value === "object" ? value : null;
    } catch (_) { return null; }
  }
  function startLogin() {
    if (!window.crypto || !crypto.subtle || !crypto.getRandomValues) {
      window.alert("Este navegador necesita HTTPS y Web Crypto para iniciar sesión de forma segura.");
      return;
    }
    var verifier = makeVerifier();
    var state = makeState();
    write(KEYS.verifier, verifier);
    write(KEYS.state, state);
    challengeFor(verifier).then(function (challenge) {
      var params = new URLSearchParams({
        response_type: "code",
        client_id: CLIENT_ID,
        redirect_uri: REDIRECT_URI,
        scope: "openid profile email offline_access",
        state: state,
        code_challenge: challenge,
        code_challenge_method: "S256"
      });
      window.location.assign(ISSUER + "/oauth/authorize?" + params.toString());
    }).catch(function () {
      window.alert("No se pudo preparar el inicio de sesión.");
    });
  }
  function handleCallback() {
    var params = new URLSearchParams(window.location.search);
    var code = params.get("code");
    var returnedState = params.get("state");
    var expectedState = read(KEYS.state);
    var verifier = read(KEYS.verifier);
    if (params.get("error")) {
      return Promise.reject(new Error(params.get("error_description") || params.get("error")));
    }
    if (!code || !expectedState || returnedState !== expectedState || !verifier) {
      return Promise.reject(new Error("La respuesta de inicio de sesión no es válida. Vuelve a intentarlo."));
    }
    return requestToken({
      grant_type: "authorization_code",
      client_id: CLIENT_ID,
      code: code,
      redirect_uri: REDIRECT_URI,
      code_verifier: verifier
    }).then(function (data) {
      saveTokens(data);
      remove(KEYS.verifier);
      remove(KEYS.state);
      return loadUser();
    }).then(function (user) {
      if (!user) throw new Error("No se pudo cargar tu perfil.");
      window.history.replaceState({}, document.title, window.location.pathname);
      window.location.replace("/LibreCoding/cuenta.html?welcome=1");
      return user;
    }).catch(function (error) {
      clearTokens();
      remove(KEYS.verifier);
      remove(KEYS.state);
      throw error;
    });
  }
  function logout() {
    var token = read(KEYS.refresh);
    clearTokens();
    if (token) {
      fetch(ISSUER + "/oauth/revoke", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: formBody({ token: token, token_type_hint: "refresh_token" }),
        keepalive: true
      }).catch(function () {});
    }
    window.location.replace("index.html");
  }
  function requireLogin() {
    if (getUser()) return true;
    startLogin();
    return false;
  }

  function renderHeader(user) {
    var header = document.querySelector(".header-inner");
    if (!header || header.querySelector("[data-lc-account-control]")) return;
    var wrap = document.createElement("div");
    wrap.className = "lc-account-control";
    wrap.setAttribute("data-lc-account-control", "");
    var link = document.createElement("a");
    link.className = "btn btn--sm " + (user ? "btn--ghost" : "btn--primary");
    link.href = user ? "cuenta.html" : "#login";
    link.textContent = user ? (user.name || user.preferred_username || "Mi cuenta") : "Iniciar sesión";
    if (!user) link.addEventListener("click", function (event) {
      event.preventDefault();
      startLogin();
    });
    wrap.appendChild(link);
    header.appendChild(wrap);
  }
  function boot() {
    var user = getUser();
    if (user && Number(read(KEYS.expires) || 0) > Date.now() + 60000) {
      renderHeader(user);
      loadUser().then(function (freshUser) { renderHeader(freshUser); if (document.body.hasAttribute("data-account-page")) renderAccountPage(freshUser); }).catch(function () {});
      return;
    }
    if (read(KEYS.refresh)) {
      refresh().then(function (freshUser) {
        renderHeader(freshUser);
        if (document.body.hasAttribute("data-account-page")) renderAccountPage(freshUser);
      });
    } else {
      renderHeader(null);
      if (document.body.hasAttribute("data-account-page")) renderAccountPage(null);
    }
  }
  function renderAccountPage(user) {
    var signedIn = document.getElementById("account-signed-in");
    var signedOut = document.getElementById("account-signed-out");
    if (!signedIn || !signedOut) return;
    signedIn.hidden = !user;
    signedOut.hidden = !!user;
    if (!user) return;
    var name = document.getElementById("account-name");
    var email = document.getElementById("account-email");
    var avatar = document.getElementById("account-avatar");
    if (name) name.textContent = user.name || user.preferred_username || "Usuario";
    if (email) email.textContent = user.email || "Correo no disponible";
    if (avatar) avatar.textContent = (user.name || user.preferred_username || "U").trim().charAt(0).toUpperCase();
  }

  window.LCAccount = {
    issuer: ISSUER,
    clientId: CLIENT_ID,
    getUser: getUser,
    getAccessToken: function () { return read(KEYS.access); },
    startLogin: startLogin,
    handleCallback: handleCallback,
    logout: logout,
    requireLogin: requireLogin,
    refresh: refresh
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
