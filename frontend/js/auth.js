const API_BASE = 'http://localhost:3000';
const TOKEN_KEY = 'smartcity_token';

function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}

function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

async function apiFetch(path, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {})
  };

  const response = await fetch(API_BASE + path, { ...options, headers });

  if (response.status === 401) {
    clearToken();
    showLoginModal();
    throw new Error('Authentication required');
  }

  const json = await response.json();
  if (!json.success) throw new Error(json.error || 'Request failed');
  return json.data;
}

function checkAuth() {
  if (!getToken()) {
    showLoginModal();
    return false;
  }
  return true;
}

function enterDemoMode() {
  setToken('demo-token-' + Date.now());
  document.getElementById('sc-auth-modal').style.display = 'none';
  window.location.reload();
}

function showLoginModal() {
  let modal = document.getElementById('sc-auth-modal');
  if (modal) {
    modal.style.display = 'flex';
    return;
  }

  modal = document.createElement('div');
  modal.id = 'sc-auth-modal';
  modal.style.cssText = [
    'position:fixed', 'inset:0', 'background:rgba(0,0,0,0.85)',
    'display:flex', 'align-items:center', 'justify-content:center', 'z-index:9999'
  ].join(';');

  modal.innerHTML = `
    <div style="background:#1f2937;padding:2rem;border-radius:0.75rem;width:100%;max-width:400px;box-shadow:0 25px 50px rgba(0,0,0,0.5)">
      <h2 style="color:white;font-size:1.5rem;font-weight:700;margin:0 0 0.5rem">TPT Smart City</h2>
      <p style="color:#9ca3af;margin:0 0 1.5rem;font-size:0.875rem">Sign in to access the dashboard</p>
      <div id="sc-auth-error" style="color:#f87171;background:#450a0a;border:1px solid #7f1d1d;padding:0.75rem;border-radius:0.375rem;margin-bottom:1rem;display:none;font-size:0.875rem"></div>
      <input type="email" id="sc-auth-email" placeholder="Email address"
        style="width:100%;background:#374151;border:1px solid #4b5563;color:white;padding:0.75rem;border-radius:0.375rem;margin-bottom:0.75rem;box-sizing:border-box;font-size:1rem;outline:none">
      <input type="password" id="sc-auth-password" placeholder="Password"
        style="width:100%;background:#374151;border:1px solid #4b5563;color:white;padding:0.75rem;border-radius:0.375rem;margin-bottom:1.25rem;box-sizing:border-box;font-size:1rem;outline:none">
      <button id="sc-login-btn" onclick="doLogin()"
        style="width:100%;background:#3b82f6;color:white;padding:0.75rem;border-radius:0.375rem;border:none;cursor:pointer;font-size:1rem;font-weight:600">
        Sign In
      </button>
      <button onclick="enterDemoMode()"
        style="width:100%;background:#374151;color:#9ca3af;padding:0.75rem;border-radius:0.375rem;border:1px solid #4b5563;cursor:pointer;font-size:0.875rem;font-weight:500;margin-top:0.5rem">
        🚀 Demo Mode (offline preview)
      </button>
      <p style="color:#6b7280;font-size:0.75rem;text-align:center;margin:1rem 0 0">
        No account? Use <code style="color:#9ca3af">admin@smartcity.local</code> / <code style="color:#9ca3af">password123</code>
      </p>
    </div>
  `;

  document.body.appendChild(modal);

  document.getElementById('sc-auth-password').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') doLogin();
  });
}

async function doLogin() {
  const email = (document.getElementById('sc-auth-email').value || '').trim();
  const password = document.getElementById('sc-auth-password').value || '';
  const errorEl = document.getElementById('sc-auth-error');
  const btn = document.getElementById('sc-login-btn');

  if (!email || !password) {
    errorEl.textContent = 'Email and password are required.';
    errorEl.style.display = 'block';
    return;
  }

  btn.textContent = 'Signing in...';
  btn.disabled = true;
  errorEl.style.display = 'none';

  try {
    const response = await fetch(API_BASE + '/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      errorEl.textContent = data.error || 'Login failed. Please check your credentials.';
      errorEl.style.display = 'block';
      return;
    }

    setToken(data.data.token);
    document.getElementById('sc-auth-modal').style.display = 'none';
    window.location.reload();
  } catch (err) {
    errorEl.textContent = 'Cannot connect to server. Is the gateway running on port 3000?';
    errorEl.style.display = 'block';
  } finally {
    btn.textContent = 'Sign In';
    btn.disabled = false;
  }
}

function logout() {
  clearToken();
  showLoginModal();
}
