const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');

const {
    getSaccoDashboardStats,
    getSaccoPerformanceByBatches
} = require('../controllers/saccoStatsController');

// SACCO dashboard statistics
router.get('/dashboard', authenticate, getSaccoDashboardStats);

// SACCO batch performance statistics
router.get('/batch-performance', authenticate, getSaccoPerformanceByBatches);

module.exports = router;