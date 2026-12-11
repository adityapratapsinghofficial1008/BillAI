const express = require('express');
const router = express.Router();

const gatewayRoutes = require('./gateway.routes');
const authRoutes = require('./auth.routes');
const orgRoutes = require('./org.routes');
const memberRoutes = require('./member.routes');
const dashboardRoutes = require('./dashboard.routes');
const pricingRoutes = require('./pricing.routes');

// Gateway Proxy Routes (/v1/groq, /v1/openai, /v1/anthropic, /v1/gemini)
router.use('/', gatewayRoutes);

// Auth Endpoints (/api/auth)
router.use('/api/auth', authRoutes);

// Dashboard Endpoints (/api/dashboard)
router.use('/api/dashboard', dashboardRoutes);

// Pricing Management Endpoints (/api/pricing)
router.use('/api/pricing', pricingRoutes);

// Organization, Project, Team & Member Endpoints (/api)
router.use('/api', orgRoutes);
router.use('/api', memberRoutes);

module.exports = router;
