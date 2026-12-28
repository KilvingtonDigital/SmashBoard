const express = require('express');
const rateLimit = require('express-rate-limit');
const pool = require('../config/database');
const router = express.Router();

const EVENT = 'ot-sloan-2027-04-17';
const VERSION = 'tournament-operations-v3-2026-12-28';
const CONSENT_TEXT = 'I agree to receive transactional tournament SMS notifications from DinkSync, operated by Kilvington Digital Marketing LLC, for the selected event, including check-in confirmations, on-deck alerts, upcoming match reminders, court assignments, and schedule changes or delays. Message frequency varies based on tournament activity and my participation. Message and data rates may apply. Reply STOP to opt out or HELP for help. SMS consent is optional and not required to register or participate.';
const POLICY_TEXT = 'I have read and agree to the DinkSync Terms & Conditions and acknowledge the Privacy Policy.';
const origins = new Set(['https://www.dinksync.app', 'https://dinksync.app']);

function validate(body) {
  if (!body || body.event !== EVENT || body.consent !== true || body.policyAcknowledged !== true || body.version !== VERSION) return null;
  if (typeof body.phone !== 'string' || typeof body.email !== 'string') return null;
  const raw = body.phone.trim();
  if (!/^\+?[0-9 ()-]{10,20}$/.test(raw)) return null;
  let digits = raw.replace(/\D/g, '');
  if (digits.length === 10) digits = '1' + digits;
  if (!/^1[2-9]\d{2}[2-9]\d{6}$/.test(digits)) return null;
  const email = body.email.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return { event: EVENT, phone: '+' + digits, email };
}

router.use(rateLimit({ windowMs: 60 * 60 * 1000, max: 40, standardHeaders: true,
  legacyHeaders: false, message: { error: 'Too many requests. Please try again later.' } }));
router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
router.get('/status', async (_req, res) => {
  try {
    await pool.query('SELECT policy_acknowledgment_text FROM sms_consent_receipts LIMIT 0');
    res.json({ available: true, consentVersion: VERSION });
  } catch (_) {
    res.status(503).json({ available: false });
  }
});
router.post('/', async (req, res) => {
  if (!origins.has(req.get('origin')) || !req.is('application/json')) {
    return res.status(403).json({ error: 'Please use the DinkSync consent form.' });
  }
  const input = validate(req.body);
  if (!input) return res.status(400).json({ error: 'Select the event, enter a valid US mobile number and email, affirm SMS consent, and acknowledge the policies.' });
  try {
    await pool.query(
      'INSERT INTO sms_consent_receipts (event_key, phone_e164, registration_email, consent_version, consent_text, source, policy_acknowledgment_text) VALUES ($1,$2,$3,$4,$5,$6,$7)',
      [input.event, input.phone, input.email, VERSION, CONSENT_TEXT, 'public_sms_opt_in', POLICY_TEXT]);
    res.status(201).json({ recorded: true });
  } catch (_) {
    console.error('SMS consent receipt could not be saved');
    res.status(503).json({ error: 'Consent could not be saved. Please try again.' });
  }
});
module.exports = router;
module.exports.validate = validate;
module.exports.CONSENT_TEXT = CONSENT_TEXT;
module.exports.POLICY_TEXT = POLICY_TEXT;
