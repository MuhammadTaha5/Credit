import { Router } from 'express';
import { prisma } from '../config/prisma';

const router = Router();

router.get('/', (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'ClosetStock API is running',
    timestamp: new Date().toISOString(),
  });
});

router.get('/db', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({
      success: true,
      message: 'Database connection successful',
      database: 'bliszfaz_khadijas',
    });
  } catch (error) {
    console.error('Database health check failed:', error);
    res.status(503).json({
      success: false,
      message: 'Database connection failed. Check DATABASE_URL and database access permissions.',
    });
  }
});

export default router;
