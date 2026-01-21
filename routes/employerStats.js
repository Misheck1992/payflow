const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');

const {
    getEmployerDashboardStats,
    getEmployerPerformanceByBatches
} = require('../controllers/employerStatsController');

// Employer dashboard statistics
router.get('/dashboard', authenticate, getEmployerDashboardStats);

// Employer batch performance statistics
router.get('/batch-performance', authenticate, getEmployerPerformanceByBatches);

module.exports = router;