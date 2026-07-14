// Server statis untuk deploy di Railway
// Menyajikan file HTML/CSS/JS sebagai web app.

const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

// Disable caching during iteration (optional)
app.use((req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

app.use(express.static(__dirname));

// Fallback to index.html
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

