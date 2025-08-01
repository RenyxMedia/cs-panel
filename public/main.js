async function apiFetch(url, options = {}) {
  const res = await fetch(url, options);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    alert(err.error || 'An error occurred');
    throw new Error(err.error || 'Error');
  }
  return res.json();
}

function showSection(id) {
  ['dashboard', 'moderation', 'logs', 'settings'].forEach(sec => {
    document.getElementById(sec).style.display = sec === id ? 'block' : 'none';
  });
}

async function logout() {
  await fetch('/logout');
  window.location.href = '/login';
}

async function loadUser() {
  try {
    const user = await apiFetch('/api/user');
    document.getElementById('welcomeMsg').textContent = `Welcome, ${user.username}`;
  } catch {
    window.location.href = '/login';
  }
}

async function loadLogs() {
  const logs = await apiFetch('/api/logs');
  const logsList = document.getElementById('logsList');
  logsList.innerHTML = '';
  logs.forEach(log => {
    if (log.username) {
      logsList.innerHTML += `<li><strong>${log.username}</strong> logged in at ${new Date(log.loginAt).toLocaleString()}</li>`;
    } else if (log.announcement) {
      logsList.innerHTML += `<li><em>Announcement:</em> ${log.announcement} (${new Date(log.createdAt).toLocaleString()})</li>`;
    }
  });
}

async function loadSettings() {
  const settings = await apiFetch('/api/settings');
  document.getElementById('serverName').value = settings.serverName || '';
  document.getElementById('webhookUrl').value = settings.webhookUrl || '';
  document.getElementById('themeColor').value = settings.themeColor || '#3ba1ff';
  document.getElementById('redirectUri').value = settings.discordRedirectUri || '';
}

async function saveSettings() {
  const settings = {
    serverName: document.getElementById('serverName').value,
    webhookUrl: document.getElementById('webhookUrl').value,
    themeColor: document.getElementById('themeColor').value,
    discordRedirectUri: document.getElementById('redirectUri').value
  };
  await apiFetch('/api/settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(settings)
  });
  alert('Settings saved!');
}

async function banUser() {
  const discordId = document.getElementById('banUser').value.trim();
  if (!discordId) return alert('Please enter a Discord ID');
  await apiFetch('/api/ban', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ discordId })
  });
  alert('User banned!');
  document.getElementById('banUser').value = '';
}

async function sendAnnouncement() {
  const message = document.getElementById('announce').value.trim();
  if (!message) return alert('Please enter a message');
  await apiFetch('/api/announcement', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message })
  });
  alert('Announcement sent!');
  document.getElementById('announce').value = '';
}

async function init() {
  await loadUser();
  await loadLogs();
  await loadSettings();
  showSection('dashboard');
}

window.onload = init;
