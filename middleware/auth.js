const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { formatResponse } = require('../utils/helpers');

// Authenticate user with JWT token
const authenticate = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json(
                formatResponse(false, 'Access token required')
            );
        }

        const token = authHeader.substring(7); // Remove 'Bearer ' prefix

        // Verify token
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        
        // Get user from database
        const user = await User.findById(decoded.id);
        
        if (!user) {
            return res.status(401).json(
                formatResponse(false, 'Invalid token - user not found')
            );
        }

        if (user.status !== 'ACTIVE') {
            return res.status(401).json(
                formatResponse(false, 'User account is not active')
            );
        }

        if (user.isLocked()) {
            return res.status(401).json(
                formatResponse(false, 'User account is temporarily locked')
            );
        }

        // Add user to request object
        req.user = user;
        next();
    } catch (error) {
        if (error.name === 'JsonWebTokenError') {
            return res.status(401).json(
                formatResponse(false, 'Invalid token')
            );
        }
        
        if (error.name === 'TokenExpiredError') {
            return res.status(401).json(
                formatResponse(false, 'Token expired')
            );
        }

        console.error('Authentication error:', error);
        return res.status(500).json(
            formatResponse(false, 'Authentication failed')
        );
    }
};

// Authorize user based on roles
const authorize = (allowedRoles = []) => {
    return (req, res, next) => {
        try {
            if (!req.user) {
                return res.status(401).json(
                    formatResponse(false, 'Authentication required')
                );
            }

            // Super admin can access everything
            if (req.user.is_super_admin) {
                return next();
            }

            // Check if user has required role
            if (allowedRoles.length === 0) {
                return next(); // No specific role required
            }

            if (!req.user.role) {
                return res.status(403).json(
                    formatResponse(false, 'No role assigned to user')
                );
            }

            if (!allowedRoles.includes(req.user.role.code)) {
                return res.status(403).json(
                    formatResponse(false, 'Insufficient permissions')
                );
            }

            next();
        } catch (error) {
            console.error('Authorization error:', error);
            return res.status(500).json(
                formatResponse(false, 'Authorization failed')
            );
        }
    };
};

// Check if user belongs to specific institution
const requireInstitution = (institutionIdParam = 'institution_id') => {
    return (req, res, next) => {
        try {
            if (!req.user) {
                return res.status(401).json(
                    formatResponse(false, 'Authentication required')
                );
            }

            // Super admin can access any institution
            if (req.user.is_super_admin) {
                return next();
            }

            const requestedInstitutionId = req.params[institutionIdParam] || req.body[institutionIdParam];
            
            if (!requestedInstitutionId) {
                return res.status(400).json(
                    formatResponse(false, 'Institution ID required')
                );
            }

            if (req.user.institution_id !== requestedInstitutionId) {
                return res.status(403).json(
                    formatResponse(false, 'Access denied - different institution')
                );
            }

            next();
        } catch (error) {
            console.error('Institution check error:', error);
            return res.status(500).json(
                formatResponse(false, 'Institution check failed')
            );
        }
    };
};

// Check specific permission
const requirePermission = (resource, action) => {
    return (req, res, next) => {
        try {
            if (!req.user) {
                return res.status(401).json(
                    formatResponse(false, 'Authentication required')
                );
            }

            // Super admin has all permissions
            if (req.user.is_super_admin) {
                return next();
            }

            if (!req.user.role || !req.user.role.permissions) {
                return res.status(403).json(
                    formatResponse(false, 'No permissions assigned')
                );
            }

            const resourcePermissions = req.user.role.permissions[resource];
            
            if (!resourcePermissions || !resourcePermissions.includes(action)) {
                return res.status(403).json(
                    formatResponse(false, `Permission denied: ${resource}:${action}`)
                );
            }

            next();
        } catch (error) {
            console.error('Permission check error:', error);
            return res.status(500).json(
                formatResponse(false, 'Permission check failed')
            );
        }
    };
};

// Optional authentication (for public endpoints that can benefit from user context)
const optionalAuth = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return next(); // No token provided, continue without user
        }

        const token = authHeader.substring(7);

        try {
            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            const user = await User.findById(decoded.id);
            
            if (user && user.status === 'ACTIVE' && !user.isLocked()) {
                req.user = user;
            }
        } catch (tokenError) {
            // Invalid token, but continue without user
            console.log('Optional auth - invalid token:', tokenError.message);
        }

        next();
    } catch (error) {
        console.error('Optional auth error:', error);
        next(); // Continue even if there's an error
    }
};

// Rate limiting for authentication endpoints
const authRateLimit = require('express-rate-limit')({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 5, // limit each IP to 5 requests per windowMs
    message: formatResponse(false, 'Too many authentication attempts, please try again later'),
    standardHeaders: true,
    legacyHeaders: false,
});

module.exports = {
    authenticate,
    authorize,
    requireInstitution,
    requirePermission,
    optionalAuth,
    authRateLimit
};
