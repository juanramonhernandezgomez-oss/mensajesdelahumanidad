const api = {
  async request(url, options = {}) {
    const token = localStorage.getItem('token');
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    };

    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(url, { ...options, headers });
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.error || 'Error inesperado');
    }

    return data;
  },
};

const state = {
  selectedLatLng: null,
  markers: [],
  user: localStorage.getItem('username') || null,
};

const map = L.map('map', {
  worldCopyJump: true,
  minZoom: 2,
  maxZoom: 18,
  zoomControl: true,
}).setView([20, 0], 2);

L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: '&copy; OpenStreetMap contributors',
  noWrap: false,
}).addTo(map);

const selectionMarker = L.marker([0, 0], { opacity: 0.8 });

map.on('click', (event) => {
  setLocation(event.latlng.lat, event.latlng.lng);
});

const authStatus = document.getElementById('authStatus');
const messageStatus = document.getElementById('messageStatus');
const messageBox = document.getElementById('messageBox');
const userLabel = document.getElementById('userLabel');
const locationLabel = document.getElementById('locationLabel');
const feed = document.getElementById('feed');

function setStatus(element, text, isError = false) {
  element.textContent = text;
  element.classList.toggle('error', isError);
}

function showLoggedIn(username) {
  userLabel.textContent = `Conectado como @${username}`;
  messageBox.classList.remove('hidden');
}

function hideLoggedIn() {
  messageBox.classList.add('hidden');
}

function setLocation(lat, lng) {
  state.selectedLatLng = { lat, lng };
  selectionMarker.setLatLng([lat, lng]).addTo(map);
  locationLabel.textContent = `Ubicación seleccionada: ${lat.toFixed(4)}, ${lng.toFixed(4)}`;
}

async function refreshMessages() {
  const messages = await api.request('/api/messages');

  state.markers.forEach((marker) => marker.remove());
  state.markers = [];

  feed.innerHTML = '';

  messages.forEach((msg) => {
    const marker = L.circleMarker([msg.lat, msg.lng], {
      radius: 7,
      color: '#2dd4bf',
      fillColor: '#2dd4bf',
      fillOpacity: 0.85,
    }).addTo(map);

    marker.bindPopup(
      `<strong>@${msg.username}</strong><br/>${escapeHTML(msg.text)}<br/><small>${new Date(
        msg.created_at
      ).toLocaleString()}</small>`
    );

    state.markers.push(marker);

    const item = document.createElement('li');
    item.innerHTML = `<div><strong>@${msg.username}</strong></div><div>${escapeHTML(
      msg.text
    )}</div><div class="meta">${msg.lat.toFixed(2)}, ${msg.lng.toFixed(2)} · ${new Date(
      msg.created_at
    ).toLocaleString()}</div>`;
    feed.appendChild(item);
  });
}

function escapeHTML(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

async function handleAuth(endpoint) {
  const username = document.getElementById('username').value.trim();
  const password = document.getElementById('password').value;

  if (!username || !password) {
    setStatus(authStatus, 'Completa usuario y contraseña', true);
    return;
  }

  try {
    const data = await api.request(`/api/${endpoint}`, {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });

    localStorage.setItem('token', data.token);
    localStorage.setItem('username', data.username);
    state.user = data.username;

    setStatus(authStatus, `Hola ${data.username}, sesión iniciada.`);
    showLoggedIn(data.username);
  } catch (error) {
    setStatus(authStatus, error.message, true);
  }
}

document.getElementById('registerBtn').addEventListener('click', () => handleAuth('register'));
document.getElementById('loginBtn').addEventListener('click', () => handleAuth('login'));

document.getElementById('useMyLocationBtn').addEventListener('click', () => {
  if (!navigator.geolocation) {
    setStatus(messageStatus, 'Tu navegador no soporta geolocalización', true);
    return;
  }

  navigator.geolocation.getCurrentPosition(
    (position) => {
      const { latitude, longitude } = position.coords;
      map.flyTo([latitude, longitude], 7);
      setLocation(latitude, longitude);
      setStatus(messageStatus, 'Ubicación detectada ✅');
    },
    () => {
      setStatus(messageStatus, 'No se pudo obtener tu ubicación', true);
    }
  );
});

document.getElementById('publishBtn').addEventListener('click', async () => {
  const text = document.getElementById('messageText').value.trim();

  if (!state.user) {
    setStatus(messageStatus, 'Debes iniciar sesión', true);
    return;
  }

  if (!state.selectedLatLng) {
    setStatus(messageStatus, 'Selecciona un punto en el mapa', true);
    return;
  }

  if (text.length < 2) {
    setStatus(messageStatus, 'El mensaje debe tener al menos 2 caracteres', true);
    return;
  }

  try {
    await api.request('/api/messages', {
      method: 'POST',
      body: JSON.stringify({
        text,
        lat: state.selectedLatLng.lat,
        lng: state.selectedLatLng.lng,
      }),
    });

    document.getElementById('messageText').value = '';
    setStatus(messageStatus, 'Mensaje publicado en el mapa 🌎');
    await refreshMessages();
  } catch (error) {
    setStatus(messageStatus, error.message, true);
  }
});

(async function init() {
  if (state.user) {
    showLoggedIn(state.user);
    setStatus(authStatus, `Sesión recuperada: @${state.user}`);
  } else {
    hideLoggedIn();
  }

  try {
    await refreshMessages();
  } catch (error) {
    setStatus(messageStatus, `No se pudieron cargar mensajes: ${error.message}`, true);
  }
})();
