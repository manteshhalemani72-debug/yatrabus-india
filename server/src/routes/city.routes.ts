import { Router } from 'express';
import { listCities, listPopularRoutes } from '../controllers/city.controller';

const router = Router();

router.get('/', listCities);
router.get('/popular-routes', listPopularRoutes);

export default router;
