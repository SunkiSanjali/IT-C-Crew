import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import announcementRoutes from './routes/announcementRoutes.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import adminRoutes from './routes/adminRoutes.js';
import assignmentRoutes from './routes/assignmentRoutes.js';
import authRoutes from './routes/authRoutes.js';
import classmateRoutes from './routes/classmateRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import discussionRoutes from './routes/discussionRoutes.js';
import eventRoutes from './routes/eventRoutes.js';
import galleryRoutes from './routes/galleryRoutes.js';
import healthRoutes from './routes/healthRoutes.js';
import placementRoutes from './routes/placementRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import studyHubRoutes from './routes/studyHubRoutes.js';

const app = express();

app.use(helmet());
app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:5173',
  credentials: true,
}));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use('/api/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/announcements', announcementRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/assignments', assignmentRoutes);
app.use('/api/classmates', classmateRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/discussions', discussionRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/gallery', galleryRoutes);
app.use('/api/placement', placementRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/study-hub', studyHubRoutes);
app.use(notFound);
app.use(errorHandler);

export default app;
