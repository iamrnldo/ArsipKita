import {Router} from 'express';
import {summary,exportCsv} from '../controllers/analytics.controller.js';
import {authenticate,requireAdmin} from '../middlewares/auth.middleware.js';
import {asyncHandler} from '../utils/async-handler.js';
const router=Router();
router.use(authenticate);
router.get('/summary',asyncHandler(summary));
router.get('/export.csv',requireAdmin,asyncHandler(exportCsv));
export default router;
