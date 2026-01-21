const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');

const {
    getHubDashboardStats,
    getBatchPerformanceStats
} = require('../controllers/hubStatsController');

// Hub dashboard statistics
router.get('/stats', authenticate, getHubDashboardStats);

// Batch performance statistics
router.get('/batch-performance', authenticate, getBatchPerformanceStats);

module.exports = router;