const path = require('path');
const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-this';
const db = new sqlite3.Database(path.join(__dirname, 'data.db'));

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      username TEXT NOT NULL,
      text TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(user_id) REFERENCES users(id)
    )
  `);
});

function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Token requerido' });
  }

  const token = authHeader.split(' ')[1];
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Token inválido o expirado' });
  }
}

app.post('/api/register', (req, res) => {
  const { username, password } = req.body;

  if (!username || !password || username.length < 3 || password.length < 6) {
    return res.status(400).json({ error: 'Usuario mínimo 3 caracteres y contraseña mínimo 6' });
  }

  const hash = bcrypt.hashSync(password, 10);

  db.run(
    'INSERT INTO users (username, password_hash) VALUES (?, ?)',
    [username.trim(), hash],
    function onInsert(err) {
      if (err) {
        if (err.message.includes('UNIQUE')) {
          return res.status(409).json({ error: 'Ese nombre de usuario ya existe' });
        }
        return res.status(500).json({ error: 'Error creando usuario' });
      }

      const token = jwt.sign({ userId: this.lastID, username: username.trim() }, JWT_SECRET, {
        expiresIn: '14d',
      });

      return res.status(201).json({ token, username: username.trim() });
    }
  );
});

app.post('/api/login', (req, res) => {
  const { username, password } = req.body;

  db.get('SELECT id, username, password_hash FROM users WHERE username = ?', [username], (err, row) => {
    if (err) return res.status(500).json({ error: 'Error de servidor' });
    if (!row) return res.status(401).json({ error: 'Credenciales inválidas' });

    const ok = bcrypt.compareSync(password, row.password_hash);
    if (!ok) return res.status(401).json({ error: 'Credenciales inválidas' });

    const token = jwt.sign({ userId: row.id, username: row.username }, JWT_SECRET, {
      expiresIn: '14d',
    });

    return res.json({ token, username: row.username });
  });
});

app.get('/api/messages', (_req, res) => {
  db.all(
    'SELECT id, username, text, lat, lng, created_at FROM messages ORDER BY datetime(created_at) DESC LIMIT 2000',
    [],
    (err, rows) => {
      if (err) return res.status(500).json({ error: 'No se pudieron cargar mensajes' });
      return res.json(rows);
    }
  );
});

app.post('/api/messages', authMiddleware, (req, res) => {
  const { text, lat, lng } = req.body;

  if (!text || text.trim().length < 2) {
    return res.status(400).json({ error: 'El mensaje es demasiado corto' });
  }

  const latitude = Number(lat);
  const longitude = Number(lng);

  if (Number.isNaN(latitude) || Number.isNaN(longitude)) {
    return res.status(400).json({ error: 'Ubicación inválida' });
  }

  db.run(
    'INSERT INTO messages (user_id, username, text, lat, lng) VALUES (?, ?, ?, ?, ?)',
    [req.user.userId, req.user.username, text.trim().slice(0, 300), latitude, longitude],
    function onInsert(err) {
      if (err) return res.status(500).json({ error: 'No se pudo guardar el mensaje' });

      db.get(
        'SELECT id, username, text, lat, lng, created_at FROM messages WHERE id = ?',
        [this.lastID],
        (queryErr, row) => {
          if (queryErr) return res.status(500).json({ error: 'Mensaje guardado, pero no se pudo recuperar' });
          return res.status(201).json(row);
        }
      );
    }
  );
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Servidor iniciado en http://localhost:${PORT}`);
});
