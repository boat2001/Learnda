// routes/auth.js
const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const teacherController = require('../controllers/teacherController');
const { authenticate, optionalAuth } = require('../middleware/auth');
const { authLimiter, visitorLimiter } = require('../middleware/rateLimiter');
const { avatarUpload } = require('../config/upload');

// Visitor routes (no auth required)
router.post('/visitor/register', visitorLimiter, authController.registerVisitor);

// Email/password and Google identity flows have been retired. Existing
// sessions can refresh; new sessions use a Learnda ID or phone and PIN.
router.use(['/register', '/login', '/google', '/forgot-password', '/reset-password'], (req, res) => res.status(410).json({
  success: false,
  code: 'EMAIL_SIGN_IN_REMOVED',
  error: 'Use your Learnda username or phone number and PIN.',
}));

// Teachers and full admins sign in with a phone number and PIN.
// Multipart when a photo comes with it ("avatar"), JSON otherwise.
router.post('/teacher/register', authLimiter, avatarUpload, (req, res) => teacherController.register(req, res));
router.post('/teacher/login', authLimiter, (req, res) => teacherController.login(req, res));
router.post('/teacher/rescue', authLimiter, (req, res) => teacherController.rescue(req, res));
router.post('/refresh', authController.refreshToken);

// Protected routes
router.get('/profile', authenticate, authController.getProfile);
router.put('/profile', authenticate, authController.updateProfile);
router.post('/logout', authenticate, authController.logout);

// Optional auth routes
router.get('/session', optionalAuth, (req, res) => {
  res.json({
    success: true,
    user: req.user || null,
    isAuthenticated: !!req.user
  });
});

module.exports = router;
