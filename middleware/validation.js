const { body, param, query, validationResult } = require('express-validator');
const { isValidEmail, isValidPhoneNumber } = require('../utils/helpers');

// Institution validation rules
const institutionValidation = {
    create: [
        body('institution_name')
            .notEmpty()
            .withMessage('Institution name is required')
            .isLength({ min: 2, max: 255 })
            .withMessage('Institution name must be between 2 and 255 characters')
            .trim(),
        
        body('institution_type')
            .notEmpty()
            .withMessage('Institution type is required')
            .isIn(['EMPLOYER', 'SACCO', 'FINANCIAL_INSTITUTION', 'HYBRID'])
            .withMessage('Invalid institution type'),
        
        body('registration_number')
            .optional()
            .isLength({ max: 100 })
            .withMessage('Registration number must not exceed 100 characters')
            .trim(),
        
        body('tax_number')
            .optional()
            .isLength({ max: 50 })
            .withMessage('Tax number must not exceed 50 characters')
            .trim(),
        
        body('contact_phone')
            .optional()
            .custom((value) => {
                if (value && !isValidPhoneNumber(value)) {
                    throw new Error('Invalid phone number format');
                }
                return true;
            }),
        
        body('contact_email')
            .optional()
            .custom((value) => {
                if (value && !isValidEmail(value)) {
                    throw new Error('Invalid email format');
                }
                return true;
            })
            .normalizeEmail(),
        
        body('physical_address')
            .optional()
            .isLength({ max: 1000 })
            .withMessage('Physical address must not exceed 1000 characters')
            .trim(),
        
        body('postal_address')
            .optional()
            .isLength({ max: 1000 })
            .withMessage('Postal address must not exceed 1000 characters')
            .trim(),
        
        body('website')
            .optional()
            .isURL()
            .withMessage('Invalid website URL')
            .isLength({ max: 255 })
            .withMessage('Website URL must not exceed 255 characters'),
        
        body('logo_url')
            .optional()
            .isURL()
            .withMessage('Invalid logo URL')
            .isLength({ max: 500 })
            .withMessage('Logo URL must not exceed 500 characters'),
        
        body('settings')
            .optional()
            .isObject()
            .withMessage('Settings must be a valid JSON object'),
        
        body('features_enabled')
            .optional()
            .isObject()
            .withMessage('Features enabled must be a valid JSON object')
    ],
    
    update: [
        body('institution_name')
            .optional()
            .isLength({ min: 2, max: 255 })
            .withMessage('Institution name must be between 2 and 255 characters')
            .trim(),
        
        body('institution_type')
            .optional()
            .isIn(['EMPLOYER', 'SACCO', 'FINANCIAL_INSTITUTION', 'HYBRID'])
            .withMessage('Invalid institution type'),
        
        body('status')
            .optional()
            .isIn(['ACTIVE', 'SUSPENDED', 'TERMINATED', 'PENDING'])
            .withMessage('Invalid status'),
        
        body('registration_number')
            .optional()
            .isLength({ max: 100 })
            .withMessage('Registration number must not exceed 100 characters')
            .trim(),
        
        body('tax_number')
            .optional()
            .isLength({ max: 50 })
            .withMessage('Tax number must not exceed 50 characters')
            .trim(),
        
        body('contact_phone')
            .optional()
            .custom((value) => {
                if (value && !isValidPhoneNumber(value)) {
                    throw new Error('Invalid phone number format');
                }
                return true;
            }),
        
        body('contact_email')
            .optional()
            .custom((value) => {
                if (value && !isValidEmail(value)) {
                    throw new Error('Invalid email format');
                }
                return true;
            })
            .normalizeEmail(),
        
        body('physical_address')
            .optional()
            .isLength({ max: 1000 })
            .withMessage('Physical address must not exceed 1000 characters')
            .trim(),
        
        body('postal_address')
            .optional()
            .isLength({ max: 1000 })
            .withMessage('Postal address must not exceed 1000 characters')
            .trim(),
        
        body('website')
            .optional()
            .isURL()
            .withMessage('Invalid website URL')
            .isLength({ max: 255 })
            .withMessage('Website URL must not exceed 255 characters'),
        
        body('logo_url')
            .optional()
            .isURL()
            .withMessage('Invalid logo URL')
            .isLength({ max: 500 })
            .withMessage('Logo URL must not exceed 500 characters'),
        
        body('settings')
            .optional()
            .isObject()
            .withMessage('Settings must be a valid JSON object'),
        
        body('features_enabled')
            .optional()
            .isObject()
            .withMessage('Features enabled must be a valid JSON object')
    ]
};

// Parameter validation
const paramValidation = {
    uuid: [
        param('id')
            .isUUID()
            .withMessage('Invalid ID format')
    ],
    
    institutionCode: [
        param('code')
            .isLength({ min: 3, max: 20 })
            .withMessage('Institution code must be between 3 and 20 characters')
            .matches(/^[A-Z0-9]+$/)
            .withMessage('Institution code must contain only uppercase letters and numbers')
    ]
};

// Query validation
const queryValidation = {
    pagination: [
        query('page')
            .optional()
            .isInt({ min: 1 })
            .withMessage('Page must be a positive integer')
            .toInt(),
        
        query('limit')
            .optional()
            .isInt({ min: 1, max: 100 })
            .withMessage('Limit must be between 1 and 100')
            .toInt()
    ],
    
    institutionFilters: [
        query('institution_type')
            .optional()
            .isIn(['EMPLOYER', 'SACCO', 'FINANCIAL_INSTITUTION', 'HYBRID'])
            .withMessage('Invalid institution type'),
        
        query('status')
            .optional()
            .isIn(['ACTIVE', 'SUSPENDED', 'TERMINATED', 'PENDING'])
            .withMessage('Invalid status'),
        
        query('search')
            .optional()
            .isLength({ min: 1, max: 100 })
            .withMessage('Search term must be between 1 and 100 characters')
            .trim()
    ]
};

// User validation rules
const userValidation = {
    create: [
        body('institution_id')
            .notEmpty()
            .withMessage('Institution ID is required')
            .isUUID()
            .withMessage('Invalid institution ID format'),

        body('username')
            .optional()
            .isLength({ min: 3, max: 100 })
            .withMessage('Username must be between 3 and 100 characters')
            .matches(/^[a-zA-Z0-9_.-]+$/)
            .withMessage('Username can only contain letters, numbers, dots, hyphens, and underscores')
            .trim(),

        body('email')
            .notEmpty()
            .withMessage('Email is required')
            .custom((value) => {
                if (!isValidEmail(value)) {
                    throw new Error('Invalid email format');
                }
                return true;
            })
            .normalizeEmail(),

        body('password')
            .notEmpty()
            .withMessage('Password is required')
            .isLength({ min: 8 })
            .withMessage('Password must be at least 8 characters long')
            .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
            .withMessage('Password must contain at least one lowercase letter, one uppercase letter, and one number'),

        body('first_name')
            .notEmpty()
            .withMessage('First name is required')
            .isLength({ min: 1, max: 100 })
            .withMessage('First name must be between 1 and 100 characters')
            .trim(),

        body('last_name')
            .notEmpty()
            .withMessage('Last name is required')
            .isLength({ min: 1, max: 100 })
            .withMessage('Last name must be between 1 and 100 characters')
            .trim(),

        body('middle_name')
            .optional()
            .isLength({ max: 100 })
            .withMessage('Middle name must not exceed 100 characters')
            .trim(),

        body('phone_number')
            .optional()
            .custom((value) => {
                if (value && !isValidPhoneNumber(value)) {
                    throw new Error('Invalid phone number format');
                }
                return true;
            }),

        body('role_id')
            .optional()
            .isUUID()
            .withMessage('Invalid role ID format'),

        body('status')
            .optional()
            .isIn(['ACTIVE', 'INACTIVE', 'SUSPENDED', 'TERMINATED'])
            .withMessage('Invalid status')
    ],

    update: [
        body('first_name')
            .optional()
            .isLength({ min: 1, max: 100 })
            .withMessage('First name must be between 1 and 100 characters')
            .trim(),

        body('last_name')
            .optional()
            .isLength({ min: 1, max: 100 })
            .withMessage('Last name must be between 1 and 100 characters')
            .trim(),

        body('middle_name')
            .optional()
            .isLength({ max: 100 })
            .withMessage('Middle name must not exceed 100 characters')
            .trim(),

        body('phone_number')
            .optional()
            .custom((value) => {
                if (value && !isValidPhoneNumber(value)) {
                    throw new Error('Invalid phone number format');
                }
                return true;
            }),

        body('role_id')
            .optional()
            .isUUID()
            .withMessage('Invalid role ID format'),

        body('status')
            .optional()
            .isIn(['ACTIVE', 'INACTIVE', 'SUSPENDED', 'TERMINATED'])
            .withMessage('Invalid status')
    ]
};

// Authentication validation rules
const authValidation = {
    login: [
        body('username')
            .notEmpty()
            .withMessage('Username or email is required')
            .trim(),

        body('password')
            .notEmpty()
            .withMessage('Password is required')
    ],

    changePassword: [
        body('current_password')
            .notEmpty()
            .withMessage('Current password is required'),

        body('new_password')
            .notEmpty()
            .withMessage('New password is required')
            .isLength({ min: 8 })
            .withMessage('New password must be at least 8 characters long')
            .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
            .withMessage('New password must contain at least one lowercase letter, one uppercase letter, and one number')
    ],

    updateProfile: [
        body('first_name')
            .optional()
            .isLength({ min: 1, max: 100 })
            .withMessage('First name must be between 1 and 100 characters')
            .trim(),

        body('last_name')
            .optional()
            .isLength({ min: 1, max: 100 })
            .withMessage('Last name must be between 1 and 100 characters')
            .trim(),

        body('middle_name')
            .optional()
            .isLength({ max: 100 })
            .withMessage('Middle name must not exceed 100 characters')
            .trim(),

        body('phone_number')
            .optional()
            .custom((value) => {
                if (value && !isValidPhoneNumber(value)) {
                    throw new Error('Invalid phone number format');
                }
                return true;
            })
    ]
};

// Role validation rules
const roleValidation = {
    create: [
        body('institution_id')
            .notEmpty()
            .withMessage('Institution ID is required')
            .isUUID()
            .withMessage('Invalid institution ID format'),

        body('role_name')
            .notEmpty()
            .withMessage('Role name is required')
            .isLength({ min: 2, max: 100 })
            .withMessage('Role name must be between 2 and 100 characters')
            .trim(),

        body('role_code')
            .notEmpty()
            .withMessage('Role code is required')
            .isLength({ min: 2, max: 50 })
            .withMessage('Role code must be between 2 and 50 characters')
            .matches(/^[A-Z0-9_-]+$/)
            .withMessage('Role code must contain only uppercase letters, numbers, underscores, and hyphens')
            .trim(),

        body('description')
            .optional()
            .isLength({ max: 500 })
            .withMessage('Description must not exceed 500 characters')
            .trim(),

        body('permissions')
            .optional()
            .isObject()
            .withMessage('Permissions must be a valid JSON object')
    ],

    update: [
        body('role_name')
            .optional()
            .isLength({ min: 2, max: 100 })
            .withMessage('Role name must be between 2 and 100 characters')
            .trim(),

        body('description')
            .optional()
            .isLength({ max: 500 })
            .withMessage('Description must not exceed 500 characters')
            .trim(),

        body('permissions')
            .optional()
            .isObject()
            .withMessage('Permissions must be a valid JSON object')
    ]
};

// Department validation rules
const departmentValidation = {
    create: [
        body('department_code')
            .notEmpty()
            .withMessage('Department code is required')
            .isLength({ max: 20 })
            .withMessage('Department code must not exceed 20 characters')
            .trim(),

        body('department_name')
            .notEmpty()
            .withMessage('Department name is required')
            .isLength({ max: 255 })
            .withMessage('Department name must not exceed 255 characters')
            .trim(),

        body('description')
            .optional()
            .isLength({ max: 1000 })
            .withMessage('Description must not exceed 1000 characters')
            .trim(),

        body('parent_department_id')
            .optional()
            .isUUID()
            .withMessage('Parent department ID must be a valid UUID'),

        body('department_head_id')
            .optional()
            .isUUID()
            .withMessage('Department head ID must be a valid UUID'),

        body('location')
            .optional()
            .isLength({ max: 255 })
            .withMessage('Location must not exceed 255 characters')
            .trim(),

        body('cost_center')
            .optional()
            .isLength({ max: 50 })
            .withMessage('Cost center must not exceed 50 characters')
            .trim()
    ],

    update: [
        body('department_code')
            .optional()
            .isLength({ max: 20 })
            .withMessage('Department code must not exceed 20 characters')
            .trim(),

        body('department_name')
            .optional()
            .isLength({ max: 255 })
            .withMessage('Department name must not exceed 255 characters')
            .trim(),

        body('description')
            .optional()
            .isLength({ max: 1000 })
            .withMessage('Description must not exceed 1000 characters')
            .trim(),

        body('parent_department_id')
            .optional()
            .isUUID()
            .withMessage('Parent department ID must be a valid UUID'),

        body('department_head_id')
            .optional()
            .isUUID()
            .withMessage('Department head ID must be a valid UUID'),

        body('location')
            .optional()
            .isLength({ max: 255 })
            .withMessage('Location must not exceed 255 characters')
            .trim(),

        body('cost_center')
            .optional()
            .isLength({ max: 50 })
            .withMessage('Cost center must not exceed 50 characters')
            .trim()
    ]
};

// Position validation rules
const positionValidation = {
    create: [
        body('position_code')
            .notEmpty()
            .withMessage('Position code is required')
            .isLength({ max: 20 })
            .withMessage('Position code must not exceed 20 characters')
            .trim(),

        body('position_title')
            .notEmpty()
            .withMessage('Position title is required')
            .isLength({ max: 255 })
            .withMessage('Position title must not exceed 255 characters')
            .trim(),

        body('department_id')
            .notEmpty()
            .withMessage('Department ID is required')
            .isUUID()
            .withMessage('Department ID must be a valid UUID'),

        body('job_description')
            .optional()
            .isLength({ max: 2000 })
            .withMessage('Job description must not exceed 2000 characters')
            .trim(),

        body('requirements')
            .optional()
            .isLength({ max: 2000 })
            .withMessage('Requirements must not exceed 2000 characters')
            .trim(),

        body('salary_grade')
            .optional()
            .isLength({ max: 20 })
            .withMessage('Salary grade must not exceed 20 characters')
            .trim(),

        body('min_salary')
            .optional()
            .isFloat({ min: 0 })
            .withMessage('Minimum salary must be a positive number'),

        body('max_salary')
            .optional()
            .isFloat({ min: 0 })
            .withMessage('Maximum salary must be a positive number')
    ],

    update: [
        body('position_code')
            .optional()
            .isLength({ max: 20 })
            .withMessage('Position code must not exceed 20 characters')
            .trim(),

        body('position_title')
            .optional()
            .isLength({ max: 255 })
            .withMessage('Position title must not exceed 255 characters')
            .trim(),

        body('department_id')
            .optional()
            .isUUID()
            .withMessage('Department ID must be a valid UUID'),

        body('job_description')
            .optional()
            .isLength({ max: 2000 })
            .withMessage('Job description must not exceed 2000 characters')
            .trim(),

        body('requirements')
            .optional()
            .isLength({ max: 2000 })
            .withMessage('Requirements must not exceed 2000 characters')
            .trim(),

        body('salary_grade')
            .optional()
            .isLength({ max: 20 })
            .withMessage('Salary grade must not exceed 20 characters')
            .trim(),

        body('min_salary')
            .optional()
            .isFloat({ min: 0 })
            .withMessage('Minimum salary must be a positive number'),

        body('max_salary')
            .optional()
            .isFloat({ min: 0 })
            .withMessage('Maximum salary must be a positive number')
    ]
};

// Employee validation rules
const employeeValidation = {
    create: [
        body('first_name')
            .notEmpty()
            .withMessage('First name is required')
            .isLength({ max: 100 })
            .withMessage('First name must not exceed 100 characters')
            .trim(),

        body('last_name')
            .notEmpty()
            .withMessage('Last name is required')
            .isLength({ max: 100 })
            .withMessage('Last name must not exceed 100 characters')
            .trim(),

        body('middle_name')
            .optional()
            .isLength({ max: 100 })
            .withMessage('Middle name must not exceed 100 characters')
            .trim(),

        body('employee_number')
            .optional()
            .isLength({ max: 50 })
            .withMessage('Employee number must not exceed 50 characters')
            .trim(),

        body('national_id')
            .optional()
            .isLength({ max: 50 })
            .withMessage('National ID must not exceed 50 characters')
            .trim(),

        body('passport_number')
            .optional()
            .isLength({ max: 50 })
            .withMessage('Passport number must not exceed 50 characters')
            .trim(),

        body('date_of_birth')
            .optional()
            .isISO8601()
            .withMessage('Date of birth must be a valid date'),

        body('gender')
            .optional()
            .isIn(['MALE', 'FEMALE', 'OTHER'])
            .withMessage('Gender must be MALE, FEMALE, or OTHER'),

        body('marital_status')
            .optional()
            .isIn(['SINGLE', 'MARRIED', 'DIVORCED', 'WIDOWED'])
            .withMessage('Marital status must be SINGLE, MARRIED, DIVORCED, or WIDOWED'),

        body('phone_number')
            .optional()
            .custom((value) => {
                if (value && !isValidPhoneNumber(value)) {
                    throw new Error('Invalid phone number format');
                }
                return true;
            }),

        body('email')
            .optional()
            .custom((value) => {
                if (value && !isValidEmail(value)) {
                    throw new Error('Invalid email format');
                }
                return true;
            })
            .normalizeEmail(),

        body('employment_date')
            .notEmpty()
            .withMessage('Employment date is required')
            .isISO8601()
            .withMessage('Employment date must be a valid date'),

        body('contract_start_date')
            .optional()
            .isISO8601()
            .withMessage('Contract start date must be a valid date'),

        body('contract_end_date')
            .optional()
            .isISO8601()
            .withMessage('Contract end date must be a valid date'),

        body('employment_status')
            .optional()
            .isIn(['ACTIVE', 'INACTIVE', 'TERMINATED', 'ON_LEAVE'])
            .withMessage('Employment status must be ACTIVE, INACTIVE, TERMINATED, or ON_LEAVE'),

        body('department_id')
            .optional()
            .isUUID()
            .withMessage('Department ID must be a valid UUID'),

        body('position_id')
            .optional()
            .isUUID()
            .withMessage('Position ID must be a valid UUID'),

        body('supervisor_id')
            .optional()
            .isUUID()
            .withMessage('Supervisor ID must be a valid UUID'),

        body('basic_salary')
            .optional()
            .isFloat({ min: 0 })
            .withMessage('Basic salary must be a positive number'),

        body('bank_account_number')
            .optional()
            .isLength({ max: 50 })
            .withMessage('Bank account number must not exceed 50 characters')
            .trim(),

        body('tax_number')
            .optional()
            .isLength({ max: 50 })
            .withMessage('Tax number must not exceed 50 characters')
            .trim(),

        body('pension_number')
            .optional()
            .isLength({ max: 50 })
            .withMessage('Pension number must not exceed 50 characters')
            .trim()
    ],

    update: [
        body('first_name')
            .optional()
            .isLength({ max: 100 })
            .withMessage('First name must not exceed 100 characters')
            .trim(),

        body('last_name')
            .optional()
            .isLength({ max: 100 })
            .withMessage('Last name must not exceed 100 characters')
            .trim(),

        body('middle_name')
            .optional()
            .isLength({ max: 100 })
            .withMessage('Middle name must not exceed 100 characters')
            .trim(),

        body('employee_number')
            .optional()
            .isLength({ max: 50 })
            .withMessage('Employee number must not exceed 50 characters')
            .trim(),

        body('national_id')
            .optional()
            .isLength({ max: 50 })
            .withMessage('National ID must not exceed 50 characters')
            .trim(),

        body('passport_number')
            .optional()
            .isLength({ max: 50 })
            .withMessage('Passport number must not exceed 50 characters')
            .trim(),

        body('date_of_birth')
            .optional()
            .isISO8601()
            .withMessage('Date of birth must be a valid date'),

        body('gender')
            .optional()
            .isIn(['MALE', 'FEMALE', 'OTHER'])
            .withMessage('Gender must be MALE, FEMALE, or OTHER'),

        body('marital_status')
            .optional()
            .isIn(['SINGLE', 'MARRIED', 'DIVORCED', 'WIDOWED'])
            .withMessage('Marital status must be SINGLE, MARRIED, DIVORCED, or WIDOWED'),

        body('phone_number')
            .optional()
            .custom((value) => {
                if (value && !isValidPhoneNumber(value)) {
                    throw new Error('Invalid phone number format');
                }
                return true;
            }),

        body('email')
            .optional()
            .custom((value) => {
                if (value && !isValidEmail(value)) {
                    throw new Error('Invalid email format');
                }
                return true;
            })
            .normalizeEmail(),

        body('employment_date')
            .optional()
            .isISO8601()
            .withMessage('Employment date must be a valid date'),

        body('contract_start_date')
            .optional()
            .isISO8601()
            .withMessage('Contract start date must be a valid date'),

        body('contract_end_date')
            .optional()
            .isISO8601()
            .withMessage('Contract end date must be a valid date'),

        body('employment_status')
            .optional()
            .isIn(['ACTIVE', 'INACTIVE', 'TERMINATED', 'ON_LEAVE'])
            .withMessage('Employment status must be ACTIVE, INACTIVE, TERMINATED, or ON_LEAVE'),

        body('department_id')
            .optional()
            .isUUID()
            .withMessage('Department ID must be a valid UUID'),

        body('position_id')
            .optional()
            .isUUID()
            .withMessage('Position ID must be a valid UUID'),

        body('supervisor_id')
            .optional()
            .isUUID()
            .withMessage('Supervisor ID must be a valid UUID'),

        body('basic_salary')
            .optional()
            .isFloat({ min: 0 })
            .withMessage('Basic salary must be a positive number'),

        body('bank_account_number')
            .optional()
            .isLength({ max: 50 })
            .withMessage('Bank account number must not exceed 50 characters')
            .trim(),

        body('tax_number')
            .optional()
            .isLength({ max: 50 })
            .withMessage('Tax number must not exceed 50 characters')
            .trim(),

        body('pension_number')
            .optional()
            .isLength({ max: 50 })
            .withMessage('Pension number must not exceed 50 characters')
            .trim()
    ],

    bulkCreate: [
        body('employees')
            .isArray({ min: 1 })
            .withMessage('Employees array is required and must contain at least one employee'),

        body('employees.*.first_name')
            .notEmpty()
            .withMessage('First name is required for all employees'),

        body('employees.*.last_name')
            .notEmpty()
            .withMessage('Last name is required for all employees'),

        body('employees.*.employment_date')
            .notEmpty()
            .withMessage('Employment date is required for all employees')
            .isISO8601()
            .withMessage('Employment date must be a valid date for all employees')
    ]
};

// Deduction Request Validation
const deductionRequestValidation = {
    create: [
        body('employee_id')
            .notEmpty()
            .withMessage('Employee ID is required')
            .isUUID()
            .withMessage('Employee ID must be a valid UUID'),

        body('employer_institution_id')
            .notEmpty()
            .withMessage('Employer institution ID is required')
            .isUUID()
            .withMessage('Employer institution ID must be a valid UUID'),

        body('deduction_type')
            .notEmpty()
            .withMessage('Deduction type is required')
            .isIn(['SHARE', 'LOAN_REPAYMENT', 'FINE', 'INSURANCE', 'OTHER'])
            .withMessage('Invalid deduction type'),

        body('amount')
            .notEmpty()
            .withMessage('Amount is required')
            .isFloat({ min: 0.01 })
            .withMessage('Amount must be a positive number'),

        body('start_date')
            .notEmpty()
            .withMessage('Start date is required')
            .isISO8601()
            .withMessage('Start date must be a valid date'),

        body('end_date')
            .optional()
            .isISO8601()
            .withMessage('End date must be a valid date'),

        body('number_of_installments')
            .optional()
            .isInt({ min: 1 })
            .withMessage('Number of installments must be a positive integer'),

        body('reason')
            .optional()
            .isLength({ max: 1000 })
            .withMessage('Reason must not exceed 1000 characters'),

        body('external_reference')
            .optional()
            .isLength({ max: 100 })
            .withMessage('External reference must not exceed 100 characters'),

        body('is_reservation')
            .optional()
            .isBoolean()
            .withMessage('is_reservation must be a boolean value (true or false)')
    ],

    update: [
        body('request_status')
            .optional()
            .isIn(['PENDING', 'APPROVED', 'PROCESSED', 'FAILED', 'CANCELLED'])
            .withMessage('Invalid request status'),

        body('end_date')
            .optional()
            .isISO8601()
            .withMessage('End date must be a valid date'),

        body('number_of_installments')
            .optional()
            .isInt({ min: 1 })
            .withMessage('Number of installments must be a positive integer'),

        body('remaining_installments')
            .optional()
            .isInt({ min: 0 })
            .withMessage('Remaining installments must be a non-negative integer'),

        body('reason')
            .optional()
            .isLength({ max: 1000 })
            .withMessage('Reason must not exceed 1000 characters'),

        body('external_reference')
            .optional()
            .isLength({ max: 100 })
            .withMessage('External reference must not exceed 100 characters'),

        body('is_reservation')
            .optional()
            .isBoolean()
            .withMessage('is_reservation must be a boolean value (true or false)')
    ],

    affordability: [
        body('employee_id')
            .notEmpty()
            .withMessage('Employee ID is required')
            .isUUID()
            .withMessage('Employee ID must be a valid UUID'),

        body('requested_amount')
            .notEmpty()
            .withMessage('Requested amount is required')
            .isFloat({ min: 0.01 })
            .withMessage('Requested amount must be a positive number')
    ]
};

// Handle validation errors middleware
const handleValidationErrors = (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        const { formatResponse, formatValidationErrors } = require('../utils/helpers');
        return res.status(400).json(
            formatResponse(false, 'Validation failed', null, formatValidationErrors(errors.array()))
        );
    }
    next();
};

module.exports = {
    institutionValidation,
    userValidation,
    authValidation,
    roleValidation,
    departmentValidation,
    positionValidation,
    employeeValidation,
    deductionRequestValidation,
    paramValidation,
    queryValidation,
    handleValidationErrors
};

// Deduction file validation
const deductionFileValidation = {
    approve: [
        body('approval_comment')
            .optional()
            .isLength({ max: 1000 })
            .withMessage('Approval comment must not exceed 1000 characters')
    ],

    reject: [
        body('rejection_reason')
            .notEmpty()
            .withMessage('Rejection reason is required')
            .isLength({ max: 1000 })
            .withMessage('Rejection reason must not exceed 1000 characters')
    ]
};

// Super Admin validation
const superAdminValidation = {
    createInstitution: [
        body('institution_code')
            .notEmpty()
            .withMessage('Institution code is required')
            .isLength({ min: 3, max: 20 })
            .withMessage('Institution code must be between 3 and 20 characters')
            .matches(/^[A-Z0-9_]+$/)
            .withMessage('Institution code must contain only uppercase letters, numbers, and underscores'),

        body('institution_name')
            .notEmpty()
            .withMessage('Institution name is required')
            .isLength({ min: 2, max: 255 })
            .withMessage('Institution name must be between 2 and 255 characters'),

        body('institution_type')
            .notEmpty()
            .withMessage('Institution type is required')
            .isIn(['EMPLOYER', 'SACCO', 'FINANCIAL_INSTITUTION', 'HYBRID'])
            .withMessage('Invalid institution type'),

        body('contact_email')
            .optional()
            .isEmail()
            .withMessage('Invalid email format'),

        body('contact_phone')
            .optional()
            .matches(/^\+?[1-9]\d{1,14}$/)
            .withMessage('Invalid phone number format'),

        body('registration_number')
            .optional()
            .isLength({ max: 100 })
            .withMessage('Registration number must not exceed 100 characters'),

        body('tax_number')
            .optional()
            .isLength({ max: 50 })
            .withMessage('Tax number must not exceed 50 characters')
    ],

    createInstitutionAdmin: [
        param('institution_id')
            .notEmpty()
            .withMessage('Institution ID is required')
            .isUUID()
            .withMessage('Institution ID must be a valid UUID'),

        body('first_name')
            .notEmpty()
            .withMessage('First name is required')
            .isLength({ min: 2, max: 50 })
            .withMessage('First name must be between 2 and 50 characters')
            .matches(/^[a-zA-Z\s\-'\.]+$/)
            .withMessage('First name contains invalid characters'),

        body('last_name')
            .notEmpty()
            .withMessage('Last name is required')
            .isLength({ min: 2, max: 50 })
            .withMessage('Last name must be between 2 and 50 characters')
            .matches(/^[a-zA-Z\s\-'\.]+$/)
            .withMessage('Last name contains invalid characters'),

        body('email')
            .notEmpty()
            .withMessage('Email is required')
            .isEmail()
            .withMessage('Invalid email format')
            .normalizeEmail(),

        body('password')
            .notEmpty()
            .withMessage('Password is required')
            .isLength({ min: 8 })
            .withMessage('Password must be at least 8 characters long')
            .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/)
            .withMessage('Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character')
    ],

    updateInstitution: [
        param('id')
            .notEmpty()
            .withMessage('Institution ID is required')
            .isUUID()
            .withMessage('Institution ID must be a valid UUID'),

        body('institution_name')
            .optional()
            .isLength({ min: 2, max: 255 })
            .withMessage('Institution name must be between 2 and 255 characters'),

        body('contact_email')
            .optional()
            .isEmail()
            .withMessage('Invalid email format'),

        body('contact_phone')
            .optional()
            .matches(/^\+?[1-9]\d{1,14}$/)
            .withMessage('Invalid phone number format'),

        body('status')
            .optional()
            .isIn(['ACTIVE', 'INACTIVE', 'SUSPENDED'])
            .withMessage('Invalid status')
    ],

    createInstitutionUser: [
        param('institution_id')
            .notEmpty()
            .withMessage('Institution ID is required')
            .isUUID()
            .withMessage('Institution ID must be a valid UUID'),

        body('first_name')
            .notEmpty()
            .withMessage('First name is required')
            .isLength({ min: 2, max: 50 })
            .withMessage('First name must be between 2 and 50 characters')
            .matches(/^[a-zA-Z\s\-'\.]+$/)
            .withMessage('First name contains invalid characters'),

        body('last_name')
            .notEmpty()
            .withMessage('Last name is required')
            .isLength({ min: 2, max: 50 })
            .withMessage('Last name must be between 2 and 50 characters')
            .matches(/^[a-zA-Z\s\-'\.]+$/)
            .withMessage('Last name contains invalid characters'),

        body('email')
            .notEmpty()
            .withMessage('Email is required')
            .isEmail()
            .withMessage('Invalid email format'),

        body('role_id')
            .notEmpty()
            .withMessage('Role ID is required')
            .isUUID()
            .withMessage('Role ID must be a valid UUID'),

        body('password')
            .notEmpty()
            .withMessage('Password is required')
            .isLength({ min: 8 })
            .withMessage('Password must be at least 8 characters long')
    ],

    updateInstitutionUser: [
        param('institution_id')
            .notEmpty()
            .withMessage('Institution ID is required')
            .isUUID()
            .withMessage('Institution ID must be a valid UUID'),

        param('user_id')
            .notEmpty()
            .withMessage('User ID is required')
            .isUUID()
            .withMessage('User ID must be a valid UUID'),

        body('first_name')
            .optional()
            .isLength({ min: 2, max: 50 })
            .withMessage('First name must be between 2 and 50 characters')
            .matches(/^[a-zA-Z\s\-'\.]+$/)
            .withMessage('First name contains invalid characters'),

        body('last_name')
            .optional()
            .isLength({ min: 2, max: 50 })
            .withMessage('Last name must be between 2 and 50 characters')
            .matches(/^[a-zA-Z\s\-'\.]+$/)
            .withMessage('Last name contains invalid characters'),

        body('email')
            .optional()
            .isEmail()
            .withMessage('Invalid email format'),

        body('role_id')
            .optional()
            .isUUID()
            .withMessage('Role ID must be a valid UUID'),

        body('status')
            .optional()
            .isIn(['ACTIVE', 'INACTIVE', 'SUSPENDED'])
            .withMessage('Invalid status')
    ]
};

// Super Admin Deduction File validation rules
const superAdminDeductionValidation = {
    approve: [
        body('approval_comment')
            .optional()
            .isLength({ min: 10, max: 500 })
            .withMessage('Approval comment must be between 10 and 500 characters'),

        body('processing_date')
            .optional()
            .isISO8601()
            .withMessage('Processing date must be a valid date'),

        body('notify_institution')
            .optional()
            .isBoolean()
            .withMessage('Notify institution must be a boolean'),

        body('notify_saccos')
            .optional()
            .isBoolean()
            .withMessage('Notify SACCOs must be a boolean')
    ],

    reject: [
        body('rejection_reason')
            .notEmpty()
            .withMessage('Rejection reason is required')
            .isIn(['VALIDATION_ERRORS', 'INSUFFICIENT_FUNDS', 'POLICY_VIOLATION', 'TECHNICAL_ISSUES', 'OTHER'])
            .withMessage('Invalid rejection reason'),

        body('rejection_comment')
            .notEmpty()
            .withMessage('Rejection comment is required')
            .isLength({ min: 10, max: 500 })
            .withMessage('Rejection comment must be between 10 and 500 characters'),

        body('notify_institution')
            .optional()
            .isBoolean()
            .withMessage('Notify institution must be a boolean'),

        body('allow_resubmission')
            .optional()
            .isBoolean()
            .withMessage('Allow resubmission must be a boolean')
    ]
};

module.exports = {
    institutionValidation,
    userValidation,
    authValidation,
    roleValidation,
    departmentValidation,
    positionValidation,
    employeeValidation,
    deductionRequestValidation,
    deductionFileValidation,
    superAdminValidation,
    superAdminDeductionValidation,
    paramValidation,
    queryValidation,
    handleValidationErrors
};
