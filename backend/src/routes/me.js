const router = require('express').Router();
const { authenticate } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimiter');
const meController = require('../controllers/meController');
const authController = require('../controllers/authController');
const teacherController = require('../controllers/teacherController');

router.get('/', authenticate, meController.getMe);
router.get('/academic-catalog', authenticate, authController.getRegistrationAcademicCatalog);
router.patch('/profile', authenticate, authLimiter, meController.updateProfile);
// PUT, not PATCH: class placement is set once, never edited (§1.4).
router.put('/class-placement', authenticate, authLimiter, meController.setClassPlacement);
// Teachers: the classes and subjects they teach, and the class they are viewing.
router.put('/teacher', authenticate, authLimiter, (req, res) => teacherController.updateTeaching(req, res));
router.put('/teacher/class', authenticate, (req, res) => teacherController.viewClass(req, res));
router.post('/teacher/rescue-code', authenticate, authLimiter, (req, res) => teacherController.newRescue(req, res));
router.post('/promotion-notice/seen', authenticate, authLimiter, meController.markPromotionNoticeSeen);
router.patch('/password', authenticate, authLimiter, meController.updatePassword);
router.patch('/pin', authenticate, authLimiter, meController.updatePin);
router.patch('/username', authenticate, authLimiter, meController.updateUsername);
router.post('/select-plan', authenticate, authLimiter, meController.selectPlan);

module.exports = router;
