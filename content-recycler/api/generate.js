// Einstieg für Vercel.
'use strict';
const { handleGenerate } = require('../lib/handler');

module.exports = async (req, res) => {
  if (req.method !== 'POST') { res.status(405).json({ error: 'Nur POST ist erlaubt.' }); return; }
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
  const { status, json } = await handleGenerate(req.body, ip);
  res.status(status).json(json);
};
