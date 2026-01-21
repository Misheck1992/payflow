const { v4: uuidv4 } = require('uuid');

/**
 * Generate UUID
 */
const generateUUID = () => {
    return uuidv4();
};

/**
 * Generate username from first name and last name
 * Format: First letter of first name + last name + two random numbers
 * Example: John Smith -> jsmith47
 */
const generateUsername = (firstName, lastName) => {
    if (!firstName || !lastName) {
        throw new Error('First name and last name are required for username generation');
    }

    // Get first letter of first name and convert to lowercase
    const firstLetter = firstName.charAt(0).toLowerCase();

    // Get last name and convert to lowercase, remove spaces and special characters
    const cleanLastName = lastName.toLowerCase().replace(/[^a-z]/g, '');

    // Generate two random numbers (10-99)
    const randomNumbers = Math.floor(Math.random() * 90) + 10;

    // Combine to create username
    const username = `${firstLetter}${cleanLastName}${randomNumbers}`;

    return username;
};

/**
 * Format response for API
 */
const formatResponse = (success, message, data = null, errors = null) => {
    const response = {
        success,
        message,
        timestamp: new Date().toISOString()
    };

    if (data !== null) {
        response.data = data;
    }

    if (errors !== null) {
        // Ensure errors is an array of strings
        if (Array.isArray(errors)) {
            response.errors = errors.map(error =>
                typeof error === 'string' ? error : String(error)
            );
        } else {
            response.errors = [typeof errors === 'string' ? errors : String(errors)];
        }
    }

    return response;
};

/**
 * Format validation errors
 */
const formatValidationErrors = (errors) => {
    return errors.map(error => {
        const field = error.path || error.param || error.location;
        const message = error.msg || error.message;
        const value = error.value;

        return `${field}: ${message}`;
    });
};

/**
 * Generate institution code
 */
const generateInstitutionCode = (institutionName, institutionType) => {
    const namePrefix = institutionName
        .replace(/[^a-zA-Z0-9]/g, '')
        .substring(0, 6)
        .toUpperCase();
    
    const typePrefix = institutionType.substring(0, 3).toUpperCase();
    const randomSuffix = Math.random().toString(36).substring(2, 5).toUpperCase();
    
    return `${typePrefix}${namePrefix}${randomSuffix}`;
};

/**
 * Sanitize input data
 */
const sanitizeInput = (input) => {
    if (typeof input === 'string') {
        return input.trim();
    }
    if (typeof input === 'object' && input !== null) {
        const sanitized = {};
        for (const [key, value] of Object.entries(input)) {
            sanitized[key] = sanitizeInput(value);
        }
        return sanitized;
    }
    return input;
};

/**
 * Check if value is empty
 */
const isEmpty = (value) => {
    return value === null || 
           value === undefined || 
           value === '' || 
           (Array.isArray(value) && value.length === 0) ||
           (typeof value === 'object' && Object.keys(value).length === 0);
};

/**
 * Validate email format
 */
const isValidEmail = (email) => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
};

/**
 * Validate phone number format (Malawi format)
 */
const isValidPhoneNumber = (phone) => {
    // Malawi phone number formats: +265xxxxxxxxx, 265xxxxxxxxx, 0xxxxxxxxx
    const phoneRegex = /^(\+?265|0)?[1-9]\d{7,8}$/;
    return phoneRegex.test(phone.replace(/\s+/g, ''));
};

/**
 * Format phone number to standard format
 */
const formatPhoneNumber = (phone) => {
    const cleaned = phone.replace(/\s+/g, '');
    if (cleaned.startsWith('+265')) {
        return cleaned;
    }
    if (cleaned.startsWith('265')) {
        return `+${cleaned}`;
    }
    if (cleaned.startsWith('0')) {
        return `+265${cleaned.substring(1)}`;
    }
    return `+265${cleaned}`;
};

/**
 * Paginate results
 */
const paginate = (page = 1, limit = 10) => {
    const offset = (page - 1) * limit;
    return {
        limit: parseInt(limit),
        offset: parseInt(offset),
        page: parseInt(page)
    };
};

/**
 * Format pagination response
 */
const formatPaginationResponse = (data, total, page, limit) => {
    const totalPages = Math.ceil(total / limit);
    return {
        data,
        pagination: {
            currentPage: parseInt(page),
            totalPages,
            totalItems: total,
            itemsPerPage: parseInt(limit),
            hasNextPage: page < totalPages,
            hasPrevPage: page > 1
        }
    };
};

/**
 * Handle validation errors middleware
 */
const handleValidationErrors = (req, res, next) => {
    const { validationResult } = require('express-validator');
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
        const formattedErrors = formatValidationErrors(errors.array());
        return res.status(400).json(
            formatResponse(false, 'Validation failed', null, formattedErrors.map(e => e.message))
        );
    }

    next();
};

module.exports = {
    generateUUID,
    generateUsername,
    formatResponse,
    formatValidationErrors,
    generateInstitutionCode,
    sanitizeInput,
    isEmpty,
    isValidEmail,
    isValidPhoneNumber,
    formatPhoneNumber,
    paginate,
    formatPaginationResponse,
    handleValidationErrors
};
