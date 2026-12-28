const express = require('express');
const router = express.Router();
const publicController = require('../controllers/publicController');

router.use('/sms-consent', require('./smsConsent'));

// Validate public registration slug
router.get('/join/:slug', publicController.validateSlug);

// Submit registration payload
router.post('/join/:slug', publicController.registerPlayer);

module.exports = router;
