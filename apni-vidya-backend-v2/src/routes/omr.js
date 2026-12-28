const router = require('express').Router();
const { authorize } = require('../middleware/auth');
const o = require('../controllers/omr');
router.get('/mine', authorize('student', 'parent'), o.mine);
router.use(authorize('institute_admin', 'teacher'));
router.get('/', o.list);
router.get('/queue-key', o.queueKey);
router.get('/trends', o.trends);
router.post('/', o.save);
router.get('/:id', o.detail);
router.get('/:id/history', o.history);
for (const action of ['session', 'save', 'finalize', 'scan', 'review', 'publish', 'key'])
  router.post('/:id/' + action, o[action]);
module.exports = router;
