const router = require('express').Router();
const rewardController = require('../controllers/rewardController');
const { authenticate } = require('../middleware/auth');
const crypto = require('crypto');
const superheroService = require('../services/superheroService');
const { User } = require('../models');

router.get('/summary', authenticate, rewardController.summary);
router.get('/transactions', authenticate, rewardController.transactions);
router.get('/payouts', authenticate, rewardController.payouts);
router.post('/claim', authenticate, rewardController.claim);
router.post('/payout-contact', authenticate, rewardController.setPayoutContact);
router.post('/payout', authenticate, rewardController.requestPayout);
router.post('/referral-download', rewardController.trackReferralDownload);

// Superheroes: people who brought friends in (registered + finished a lesson).
router.get('/superheroes', async (req, res) => {
  try {
    const superheroes = await superheroService.listSuperheroes();
    res.set('Cache-Control', 'public, max-age=300');
    res.json({ success: true, superheroes });
  } catch (error) {
    console.error('Superheroes error:', error);
    res.status(500).json({ success: false, error: 'Failed to load superheroes' });
  }
});

// The signed-in user's invite code and how many friends they have brought in.
router.get('/my-hero', authenticate, async (req, res) => {
  try {
    const user = await User.findByPk(req.user.id, { attributes: ['id', 'invite_code'] });
    if (user && !user.invite_code) {
      user.invite_code = crypto.randomBytes(4).toString('hex');
      await user.save({ fields: ['invite_code'] });
    }
    const stats = await superheroService.getMyHeroStats(req.user.id);
    res.json({ success: true, invite_code: user?.invite_code || null, ...stats });
  } catch (error) {
    console.error('My hero error:', error);
    res.status(500).json({ success: false, error: 'Failed to load your superhero level' });
  }
});

module.exports = router;
