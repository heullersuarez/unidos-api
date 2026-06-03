const express = require('express');
const cors = require('cors');
const path = require('path');
const errorHandler = require('./middlewares/errorHandler');

const authRoutes = require('./routes/auth');
const playerRoutes = require('./routes/players');
const matchRoutes = require('./routes/matches');
const financialRoutes = require('./routes/financial');
const monthlyPaymentRoutes = require('./routes/monthlyPayments');
const suspensionRoutes = require('./routes/suspensions');
const trophyRoutes = require('./routes/trophies');
const playerTrophyRoutes = require('./routes/playerTrophies');
const rankingRoutes = require('./routes/ranking');
const quizRoutes = require('./routes/quizzes');
const settingsRoutes = require('./routes/settings');
const contentRoutes = require('./routes/content');

const app = express();

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

// Routes
app.use('/auth', authRoutes);
app.use('/players', playerRoutes);
app.use('/matches', matchRoutes);
app.use('/financial', financialRoutes);
app.use('/monthly-payments', monthlyPaymentRoutes);
app.use('/suspensions', suspensionRoutes);
app.use('/trophies', trophyRoutes);
app.use('/player-trophies', playerTrophyRoutes);
app.use('/ranking', rankingRoutes);
app.use('/quizzes', quizRoutes);
app.use('/settings', settingsRoutes);
app.use('/content', contentRoutes);

// Health check
app.get('/health', (_req, res) => res.json({ status: 'ok' }));

// Error handler
app.use(errorHandler);

module.exports = app;
