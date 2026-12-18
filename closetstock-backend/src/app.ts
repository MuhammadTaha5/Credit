import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env';
import healthRoutes from './routes/health.routes';
import cookieParser from 'cookie-parser';
import authRoutes from './modules/auth/auth.routes';
import usersRoutes from "./modules/users/users.routes";
import customersRoutes from "./modules/customers/customers.routes";
import bulkCreditsRoutes from "./modules/bulk-credits/bulk-credits.routes";
import paymentsRoutes from "./modules/payments/payments.routes";
import reportsRoutes from "./modules/reports/reports.routes";
import dashboardRoutes from "./modules/dashboard/dashboard.routes";


const app = express();

app.use(helmet());
app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.get('/api/v1', (_req, res) => {
  res.json({ success: true, name: 'ClosetStock API', version: '1.0.0' });
});

app.use('/api/v1/health', healthRoutes);
app.use('/api/v1/auth', authRoutes);
app.use("/api/v1/users", usersRoutes);
app.use("/api/v1/customers", customersRoutes);
app.use("/api/v1/credits", bulkCreditsRoutes);
app.use("/api/v1", paymentsRoutes);
app.use("/api/v1", reportsRoutes);
app.use("/api/v1/dashboard", dashboardRoutes);
app.use((_req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' });
});

export default app;
