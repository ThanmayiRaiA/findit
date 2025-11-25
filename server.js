
// server.js
const express = require('express');
const path = require('path');
const multer = require('multer');
const db = require('./db'); // Your MySQL connection
const { spawn } = require('child_process');
const app = express();

// ---------------- CONFIG ----------------
const MATCH_THRESHOLD = 0.70; // 0-1 (0.7 = 70%)
const PYTHON_CMD = 'python';   // or 'python3' on some systems
const PYTHON_SCRIPT = path.join(__dirname, 'ai_matcher.py');

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname)));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// --- Multer setup ---
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, 'uploads/'),
  filename: (req, file, cb) => cb(null, Date.now() + '-' + Math.round(Math.random() * 1e9) + path.extname(file.originalname))
});
const upload = multer({ storage });

// --- Default route ---
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));

/* ---------------- Student Registration ---------------- */
app.post('/register/student', (req, res) => {
  const { usn, name, department, email, password } = req.body;
  if (!email || !email.endsWith('@vcetputtur.ac.in'))
    return res.json({ success: false, message: 'Email must end with @vcetputtur.ac.in' });

  db.query('SELECT * FROM students WHERE email=?', [email], (err, results) => {
    if (err) return res.json({ success: false, message: 'Database error' });
    if (results.length > 0)
      return res.json({ success: false, message: 'Email already registered' });

    db.query(
      'INSERT INTO students (usn, name, department, email, password) VALUES (?, ?, ?, ?, ?)',
      [usn, name, department, email, password],
      (err2) => {
        if (err2) return res.json({ success: false, message: 'Error registering student' });
        res.json({ success: true, message: 'Student registered successfully!' });
      }
    );
  });
});

/* ---------------- Faculty Registration ---------------- */
app.post('/register/faculty', (req, res) => {
  const { name, department, email, password } = req.body;
  if (!email || !email.endsWith('@vcetputtur.ac.in'))
    return res.json({ success: false, message: 'Email must end with @vcetputtur.ac.in' });

  db.query('SELECT * FROM faculty WHERE email=?', [email], (err, results) => {
    if (err) return res.json({ success: false, message: 'Database error' });
    if (results.length > 0)
      return res.json({ success: false, message: 'Email already registered' });

    db.query(
      'INSERT INTO faculty (name, department, email, password) VALUES (?, ?, ?, ?)',
      [name, department, email, password],
      (err2) => {
        if (err2) return res.json({ success: false, message: 'Error registering faculty' });
        res.json({ success: true, message: 'Faculty registered successfully!' });
      }
    );
  });
});

/* ---------------- Admin Registration ---------------- */
app.post('/register/admin', (req, res) => {
  const { admin_id, password } = req.body;
  db.query('SELECT * FROM admin WHERE admin_id=?', [admin_id], (err, results) => {
    if (err) return res.json({ success: false, message: 'Database error' });
    if (results.length > 0) return res.json({ success: false, message: 'Admin already registered' });

    db.query('INSERT INTO admin (admin_id, password) VALUES (?, ?)', [admin_id, password], (err2) => {
      if (err2) return res.json({ success: false, message: 'Error registering admin' });
      res.json({ success: true, message: 'Admin registered successfully!' });
    });
  });
});

/* ---------------- Student Login ---------------- */
app.post('/login/student', (req, res) => {
  const { email, password } = req.body;
  db.query(
    'SELECT usn, name, department, email FROM students WHERE email=? AND password=?',
    [email, password],
    (err, results) => {
      if (err) return res.json({ success: false, message: 'Database error' });
      if (results.length > 0) return res.json({ success: true, message: 'Student login successful!', user: results[0] });
      res.json({ success: false, message: 'Invalid credentials' });
    }
  );
});

/* ---------------- Faculty Login ---------------- */
app.post('/login/faculty', (req, res) => {
  const { email, password } = req.body;
  db.query('SELECT email FROM faculty WHERE email=? AND password=?', [email, password], (err, results) => {
    if (err) return res.json({ success: false, message: 'Database error' });
    if (results.length > 0) return res.json({ success: true, message: 'Faculty login successful!', user: results[0] });
    res.json({ success: false, message: 'Invalid credentials' });
  });
});

/* ---------------- Admin Login ---------------- */
app.post('/login/admin', (req, res) => {
  const { admin_id, password } = req.body;
  db.query('SELECT admin_id FROM admin WHERE admin_id=? AND password=?', [admin_id, password], (err, results) => {
    if (err) return res.json({ success: false, message: 'Database error' });
    if (results.length > 0) return res.json({ success: true, message: 'Admin login successful!', user: results[0] });
    res.json({ success: false, message: 'Invalid credentials' });
  });
});

/* ---------------- Student Profile ---------------- */
app.get('/api/student/profile', (req, res) => {
  const { studentEmail } = req.query;
  if (!studentEmail) return res.status(401).json({ success: false, message: 'Missing email' });

  db.query('SELECT usn, name, department, email FROM students WHERE email=?', [studentEmail], (err, results) => {
    if (err || results.length === 0) return res.status(404).json({ success: false, message: 'Student profile not found' });
    res.json(results[0]);
  });
});

/* ---------------- Notifications - KEEP existing and ADD /api/ versions ---------------- */

/* Existing route (keeps backward compatibility with older code) */
app.get('/notifications/:email', (req, res) => {
  const email = req.params.email;
  db.query('SELECT id, student_id, message, is_read, created_at FROM notifications WHERE student_id = ? ORDER BY created_at DESC', [email], (err, rows) => {
    if (err) {
      console.error('Error fetching notifications:', err);
      return res.status(500).json({ success: false, message: 'DB error' });
    }
    res.json({ success: true, notifications: rows });
  });
});

/* New API route that your student_dashboard.html expects:
   GET /api/notifications?email=student@vcetputtur.ac.in
   Returns: { success:true, notifications: [...] }
*/
app.get('/api/notifications', (req, res) => {
  const email = req.query.email;
  if (!email) return res.status(400).json({ success: false, message: 'Missing email query param' });

  db.query('SELECT id, student_id, message, is_read, created_at FROM notifications WHERE student_id = ? ORDER BY created_at DESC', [email], (err, rows) => {
    if (err) {
      console.error('Error fetching notifications (api):', err);
      return res.status(500).json({ success: false, message: 'DB error' });
    }
    // Return in shape frontend expects
    return res.json({ success: true, notifications: rows });
  });
});

/* Mark notifications read - support both POST body and GET query (frontend used GET in your html) */

/* GET /api/notifications/mark-read?email=...  --> mark all unread for that student as read */
app.get('/api/notifications/mark-read', (req, res) => {
  const email = req.query.email;
  if (!email) return res.status(400).json({ success: false, message: 'Missing email' });

  db.query('UPDATE notifications SET is_read = 1 WHERE student_id = ? AND is_read = 0', [email], (err) => {
    if (err) {
      console.error('Error marking notifications read (api):', err);
      return res.status(500).json({ success: false, message: 'DB error' });
    }
    return res.json({ success: true });
  });
});

/* Existing mark-read endpoint (keeps backward compatibility) */
app.post('/notifications/mark-read', (req, res) => {
  const { id } = req.body;
  if (!id) return res.status(400).json({ success: false, message: 'Missing id' });
  db.query('UPDATE notifications SET is_read = TRUE WHERE id = ?', [id], (err) => {
    if (err) {
      console.error('Error marking read:', err);
      return res.status(500).json({ success: false, message: 'DB error' });
    }
    res.json({ success: true, message: 'Marked read' });
  });
});

/* ---------------- Helper: run python ai_matcher ----------------
   Expect ai_matcher.py to read JSON from stdin and print JSON array to stdout.
   Format expected: [{ "lost_id": <n>, "found_id": <m>, "score": 0.92, ...}, ...]
*/
function runAIMatcher(payload) {
  return new Promise((resolve, reject) => {
    const py = spawn(PYTHON_CMD, [PYTHON_SCRIPT], { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '', errOut = '';

    py.stdout.on('data', (d) => out += d.toString());
    py.stderr.on('data', (d) => errOut += d.toString());

    py.on('close', (code) => {
      if (errOut) console.error('AI matcher stderr:', errOut);
      if (!out) return resolve([]);
      try {
        const parsed = JSON.parse(out);
        return resolve(parsed);
      } catch (e) {
        console.error('Error parsing AI output:', e, 'raw:', out);
        return resolve([]);
      }
    });

    try {
      py.stdin.write(JSON.stringify(payload));
      py.stdin.end();
    } catch (e) {
      reject(e);
    }
  });
}

/* ---------------- Submit Lost Item ---------------- */
app.post("/submit-lost", upload.single("image_file"), (req, res) => {
  const { student_email, item_name, color, brand, model, material, shape, condition, description, lost_date } = req.body;
  const image_file = req.file;
  const imagePath = image_file ? '/uploads/' + image_file.filename : null;

  if (!student_email || !item_name || !color || !brand || !model || !material || !shape || !condition || !description || !lost_date) {
    return res.status(400).json({ success: false, message: 'Please fill in all required fields.' });
  }

  const sql = `
    INSERT INTO lost_items 
    (submitted_by, item_name, color, brand, model, material, shape, \`condition\`, description, image_path, lost_date, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'In Progress')
  `;

  db.query(sql, [student_email, item_name, color, brand, model, material, shape, condition, description, imagePath, lost_date], async (err, result) => {
    if (err) {
      console.error("❌ Database error inserting lost item:", err);
      return res.status(500).json({ success: false, message: "Database error inserting report" });
    }
    console.log("✅ Lost item added successfully");
    const insertedLostId = result.insertId;
    res.json({ success: true, message: "Lost item reported successfully!", insertId: insertedLostId });

    // -----------------------------
    // BROADCAST: inform ALL registered students (except the reporter) that an item was reported lost.
    // Only the item name will be shared in the message (no details).
    // Example message: "A Watch has been reported as LOST."
    // -----------------------------
    try {
      const itemLabel = (item_name || '').toString().trim();
      const capitalized = itemLabel.length ? (itemLabel.charAt(0).toUpperCase() + itemLabel.slice(1)) : 'Item';
      const broadcastMsg = `A ${capitalized} has been reported as LOST.`;

      // Insert notifications for all students except the submitter
      // This uses an INSERT ... SELECT so it's a single query (efficient)
      db.query(
        'INSERT INTO notifications (student_id, message) SELECT email, ? FROM students WHERE email != ?',
        [broadcastMsg, student_email],
        (bErr) => {
          if (bErr) console.error('Error broadcasting lost notification:', bErr);
        }
      );
    } catch (bcastErr) {
      console.error('Broadcast error (lost):', bcastErr);
    }

    // --- Trigger AI matcher asynchronously (compare this new lost with all found items)
    (async () => {
      try {
        db.query("SELECT * FROM found_items WHERE status = 'In Progress' OR status IS NULL", async (fErr, foundRows) => {
          if (fErr) {
            console.error('Error fetching found items for AI match:', fErr);
            return;
          }

          // prepare payload: lost = [newLost], found = all foundRows
          const newLost = {
            id: insertedLostId,
            desc: description || '',
            image: imagePath ? path.join(__dirname, imagePath) : null
          };

          const formattedFound = foundRows.map(f => ({
            id: f.id,
            desc: f.description || '',
            image: f.image_path ? path.join(__dirname, f.image_path) : null
          }));

          if (formattedFound.length === 0) return;

          const payload = { lost: [newLost], found: formattedFound };
          const matches = await runAIMatcher(payload);

          if (!Array.isArray(matches) || matches.length === 0) return;

          // For each match where score >= threshold, update DB and create notifications
          for (const match of matches) {
            const score = (match.score !== undefined) ? match.score : (match.final_similarity !== undefined ? match.final_similarity : 0);
            const normalized = (score > 1 ? Math.max(0, Math.min(1, score / 1.0)) : Math.max(0, Math.min(1, score)));
            if (normalized >= MATCH_THRESHOLD) {
              const lostId = match.lost_id || insertedLostId;
              const foundId = match.found_id;

              // Update found_items with match info
              if (foundId) {
                db.query("UPDATE found_items SET match_score = ?, matched_item_id = ? WHERE id = ?", [normalized, lostId, foundId], (uErr) => {
                  if (uErr) console.error('Error updating found_items match info:', uErr);
                });
              }

              // Update lost_items with match info
              if (lostId && foundId) {
                db.query("UPDATE lost_items SET match_score = ?, matched_item_id = ? WHERE id = ?", [normalized, foundId, lostId], (uErr2) => {
                  if (uErr2) console.error('Error updating lost_items match info:', uErr2);
                });
              }

              // Insert notifications for both students (found's submitter and lost's submitter)
              if (foundId) {
                db.query("SELECT submitted_by FROM found_items WHERE id = ?", [foundId], (fe, frows) => {
                  if (!fe && frows && frows[0]) {
                    const foundOwner = frows[0].submitted_by;
                    const msg = `Potential match: Found ${foundId} ↔ Lost ${lostId}, Score ${(normalized*100).toFixed(1)}%`;
                    db.query("INSERT INTO notifications (student_id, message) VALUES (?, ?)", [foundOwner, msg], (niErr) => {
                      if (niErr) console.error('Error inserting notification for foundOwner:', niErr);
                    });
                  }
                });
              }

              if (lostId) {
                db.query("SELECT submitted_by FROM lost_items WHERE id = ?", [lostId], (le, lrows) => {
                  if (!le && lrows && lrows[0]) {
                    const lostOwner = lrows[0].submitted_by;
                    const msg2 = `Potential match: Lost ${lostId} ↔ Found ${foundId}, Score ${(normalized*100).toFixed(1)}%`;
                    db.query("INSERT INTO_notifications (student_id, message) VALUES (?, ?)", [lostOwner, msg2], (niErr2) => {
                      // NOTE: keep original notifications insertion; fallback to correct table if typo occurs
                      if (niErr2) {
                        // try correct table insert if previous failed due to naming
                        db.query("INSERT INTO notifications (student_id, message) VALUES (?, ?)", [lostOwner, msg2], (niErr3) => {
                          if (niErr3) console.error('Error inserting notification for lostOwner (fallback):', niErr3);
                        });
                      }
                    });
                  }
                });
              }
            }
          } // end for matches
        }); // end db.query found_items
      } catch (e) {
        console.error('Error during async AI matching (lost):', e);
      }
    })(); // end async IIFE
  });
});

/* ---------------- Submit Found Item ---------------- */
app.post("/submit-found", upload.single("image_file"), (req, res) => {
  const { student_email, item_name, color, brand, model, material, shape, condition, description, found_date } = req.body;
  const image_file = req.file;
  const imagePath = image_file ? '/uploads/' + image_file.filename : null;

  if (!student_email || !item_name || !color || !brand || !model || !material || !shape || !condition || !description || !found_date) {
    return res.status(400).json({ success: false, message: 'Please fill in all required fields.' });
  }

  const sql = `
    INSERT INTO found_items 
    (submitted_by, item_name, color, brand, model, material, shape, \`condition\`, description, image_path, found_date, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'In Progress')
  `;

  db.query(sql, [student_email, item_name, color, brand, model, material, shape, condition, description, imagePath, found_date], (err, result) => {
    if (err) {
      console.error("❌ Database error inserting found item:", err);
      return res.status(500).json({ success: false, message: "Database error inserting report" });
    }
    console.log("✅ Found item added successfully");
    const insertedFoundId = result.insertId;
    res.json({ success: true, message: "Found item reported successfully!", insertId: insertedFoundId });

    // -----------------------------
    // BROADCAST: inform ALL registered students (except the reporter) that an item was reported found.
    // Only the item name will be shared in the message (no details).
    // Example message: "A Watch has been reported as FOUND."
    // -----------------------------
    try {
      const itemLabel = (item_name || '').toString().trim();
      const capitalized = itemLabel.length ? (itemLabel.charAt(0).toUpperCase() + itemLabel.slice(1)) : 'Item';
      const broadcastMsg = `A ${capitalized} has been reported as FOUND.`;

      // Insert notifications for all students except the submitter
      db.query(
        'INSERT INTO notifications (student_id, message) SELECT email, ? FROM students WHERE email != ?',
        [broadcastMsg, student_email],
        (bErr) => {
          if (bErr) console.error('Error broadcasting found notification:', bErr);
        }
      );
    } catch (bcastErr) {
      console.error('Broadcast error (found):', bcastErr);
    }

    // --- Trigger AI matcher asynchronously (compare this new found with all lost items)
    (async () => {
      try {
        db.query("SELECT * FROM lost_items WHERE status = 'In Progress' OR status IS NULL", async (lErr, lostRows) => {
          if (lErr) {
            console.error('Error fetching lost items for AI match:', lErr);
            return;
          }

          const newFound = {
            id: insertedFoundId,
            desc: description || '',
            image: imagePath ? path.join(__dirname, imagePath) : null
          };

          const formattedLost = lostRows.map(l => ({
            id: l.id,
            desc: l.description || '',
            image: l.image_path ? path.join(__dirname, l.image_path) : null
          }));

          if (formattedLost.length === 0) return;

          const payload = { lost: formattedLost, found: [newFound] }; // ai_matcher expects lost & found arrays
          const matches = await runAIMatcher(payload);

          if (!Array.isArray(matches) || matches.length === 0) return;

          for (const match of matches) {
            const score = (match.score !== undefined) ? match.score : (match.final_similarity !== undefined ? match.final_similarity : 0);
            const normalized = (score > 1 ? Math.max(0, Math.min(1, score / 1.0)) : Math.max(0, Math.min(1, score)));
            if (normalized >= MATCH_THRESHOLD) {
              const lostId = match.lost_id;
              const foundId = insertedFoundId;

              // Update found_items and lost_items
              if (foundId) {
                db.query("UPDATE found_items SET match_score = ?, matched_item_id = ? WHERE id = ?", [normalized, lostId, foundId], (uErr) => {
                  if (uErr) console.error('Error updating found_items match info:', uErr);
                });
              }
              if (lostId) {
                db.query("UPDATE lost_items SET match_score = ?, matched_item_id = ? WHERE id = ?", [normalized, foundId, lostId], (uErr2) => {
                  if (uErr2) console.error('Error updating lost_items match info:', uErr2);
                });
              }

              // Send notifications to owners of found and lost reports
              if (lostId) {
                db.query("SELECT submitted_by FROM lost_items WHERE id = ?", [lostId], (le, lrows) => {
                  if (!le && lrows && lrows[0]) {
                    const lostOwner = lrows[0].submitted_by;
                    const msg = `Potential match: Lost ${lostId} ↔ Found ${foundId}, Score ${(normalized*100).toFixed(1)}%.`;
                    db.query("INSERT INTO notifications (student_id, message) VALUES (?, ?)", [lostOwner, msg], (niErr) => {
                      if (niErr) console.error('Error inserting notification for lostOwner:', niErr);
                    });
                  }
                });
              }

              if (foundId) {
                db.query("SELECT submitted_by FROM found_items WHERE id = ?", [foundId], (fe, frows) => {
                  if (!fe && frows && frows[0]) {
                    const foundOwner = frows[0].submitted_by;
                    const msg2 = `Potential match: Found ${foundId} ↔ Lost ${lostId}, Score ${(normalized*100).toFixed(1)}%.`;
                    db.query("INSERT INTO notifications (student_id, message) VALUES (?, ?)", [foundOwner, msg2], (niErr2) => {
                      if (niErr2) console.error('Error inserting notification for foundOwner:', niErr2);
                    });
                  }
                });
              }
            }
          } // end for matches
        }); // end db.query lost_items
      } catch (errTrigger) {
        console.error('Error during async AI matching (found):', errTrigger);
      }
    })(); // end async IIFE
  });
});

/* ---------------- Get All Reports (Lost + Found) for a Specific Student ---------------- */
app.get("/get-reports/:email", (req, res) => {
  const studentEmail = req.params.email;

  const lostQuery = "SELECT *, 'Lost' AS type FROM lost_items WHERE submitted_by = ?";
  const foundQuery = "SELECT *, 'Found' AS type FROM found_items WHERE submitted_by = ?";

  db.query(lostQuery, [studentEmail], (err, lostResults) => {
    if (err) {
      console.error("❌ Error fetching lost items:", err);
      return res.status(500).json({ success: false, message: "Error fetching lost items" });
    }

    db.query(foundQuery, [studentEmail], (err, foundResults) => {
      if (err) {
        console.error("❌ Error fetching found items:", err);
        return res.status(500).json({ success: false, message: "Error fetching found items" });
      }

      const allReports = [...lostResults, ...foundResults].sort(
        (a, b) => new Date(b.lost_date || b.found_date) - new Date(a.lost_date || a.found_date)
      );

      res.json({ success: true, reports: allReports });
    });
  });
});

/* ---------------- Update Status (Lost or Found) ---------------- */
app.post('/student/update-status', (req, res) => {
  const { id, type, status } = req.body;
  if (!id || !type || !status) return res.status(400).json({ success: false, message: 'Missing fields' });

  const table = type === 'Lost' ? 'lost_items' : 'found_items';
  const sql = `UPDATE ${table} SET status = ? WHERE id = ?`;

  db.query(sql, [status, id], (err) => {
    if (err) {
      console.error('Error updating status:', err);
      return res.status(500).json({ success: false, message: 'Database error updating status' });
    }
    res.json({ success: true, message: 'Status updated successfully' });
  });
});

/* ---------------- Run whole DB matcher (optional) ---------------- */
app.get("/run-ai-matcher", (req, res) => {
  const lostQuery = "SELECT id, description, image_path FROM lost_items WHERE status = 'In Progress' OR status IS NULL";
  const foundQuery = "SELECT id, description, image_path FROM found_items WHERE status = 'In Progress' OR status IS NULL";

  db.query(lostQuery, (err, lostResults) => {
    if (err) return res.status(500).json({ success: false, message: 'DB error fetching lost items' });

    db.query(foundQuery, (err2, foundResults) => {
      if (err2) return res.status(500).json({ success: false, message: 'DB error fetching found items' });

      const lost = lostResults.map(item => ({
        id: item.id,
        desc: item.description,
        image: item.image_path ? path.join(__dirname, item.image_path) : null
      }));

      const found = foundResults.map(item => ({
        id: item.id,
        desc: item.description,
        image: item.image_path ? path.join(__dirname, item.image_path) : null
      }));

      runAIMatcher({ lost, found }).then(matches => {
        return res.json({ success: true, matches });
      }).catch(e => {
        console.error('Error running ai matcher:', e);
        return res.status(500).json({ success: false, message: 'AI matcher error' });
      });
    });
  });
});

/* ---------------- Logout ---------------- */
app.get('/logout', (req, res) => res.json({ success: true, message: 'Logout simulated' }));
/* ---------------- Security Question: Generate Questions ---------------- */
app.get("/api/generate-questions", (req, res) => {
  const questions = [
    { id: 1, q: "What is the color of the sky?", a: "blue" },
    { id: 2, q: "How many days are there in a week?", a: "7" },
    { id: 3, q: "What is 5 + 5?", a: "10" },
    { id: 4, q: "What comes after letter C?", a: "d" },
    { id: 5, q: "How many hours are there in a day?", a: "24" },
    { id: 6, q: "What is the first month of the year?", a: "january" },
    { id: 7, q: "What is the opposite of Hot?", a: "cold" }
  ];

  // Select 1 random question
  const random = questions[Math.floor(Math.random() * questions.length)];

  res.json({
    success: true,
    question_id: random.id,
    question: random.q
  });
});

/* ---------------- Security Question: Verify Answer ---------------- */
app.post("/api/verify-answer", (req, res) => {
  const { question_id, answer } = req.body;

  const questionBank = {
    1: "blue",
    2: "7",
    3: "10",
    4: "d",
    5: "24",
    6: "january",
    7: "cold"
  };

  if (!question_id || !answer)
    return res.json({ success: false, message: "Missing input" });

  const correct = questionBank[question_id];

  if (!correct)
    return res.json({ success: false, message: "Invalid question ID" });

  if (answer.toString().toLowerCase().trim() === correct.toLowerCase()) {
    return res.json({ success: true, message: "Verification Passed" });
  }

  return res.json({ success: false, message: "Incorrect Answer" });
});

/* ---------------- Start Server ---------------- */
app.listen(3000, () => {
  console.log('🚀 Server running at http://localhost:3000');
});
