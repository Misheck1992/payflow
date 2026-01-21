const RoleSeederService = require('./roleSeederService');

class PermissionService {
    /**
     * Get all available permissions that institutions can assign to roles
     * @returns {Object} Available permissions structure
     */
    static getAvailablePermissions() {
        return RoleSeederService.getAvailablePermissions();
    }

    /**
     * Get permission suggestions based on institution type
     * @param {string} institutionType - Institution type
     * @returns {Object} Suggested permissions for different role levels
     */
    static getPermissionSuggestions(institutionType) {
        const allPermissions = this.getAvailablePermissions();
        
        const suggestions = {
            'SACCO': {
                admin_suggestions: {
                    users: ['create', 'read', 'update', 'delete'],
                    roles: ['create', 'read', 'update', 'delete'],
                    settings: ['read', 'update'],
                    reports: ['read', 'export', 'create'],
                    members: ['create', 'read', 'update', 'delete'],
                    loans: ['create', 'read', 'update', 'approve', 'delete'],
                    shares: ['create', 'read', 'update', 'delete'],
                    deductions: ['create', 'read', 'update', 'approve', 'delete'],
                    affordability: ['calculate', 'view'],
                    employees: ['search', 'view'],
                    transactions: ['create', 'read', 'update', 'approve'],
                    audit: ['read', 'export'],
                    dashboard: ['view', 'customize']
                },
                manager_suggestions: {
                    reports: ['read', 'export'],
                    members: ['create', 'read', 'update'],
                    loans: ['create', 'read', 'update', 'approve'],
                    shares: ['read', 'update'],
                    deductions: ['create', 'read', 'update', 'approve'],
                    affordability: ['calculate', 'view'],
                    employees: ['search', 'view'],
                    transactions: ['read', 'update', 'approve'],
                    dashboard: ['view']
                },
                officer_suggestions: {
                    members: ['create', 'read', 'update'],
                    loans: ['create', 'read', 'update'],
                    shares: ['read', 'update'],
                    deductions: ['create', 'read', 'update'],
                    affordability: ['calculate', 'view'],
                    employees: ['search', 'view'],
                    transactions: ['create', 'read', 'update'],
                    reports: ['read'],
                    dashboard: ['view']
                },
                staff_suggestions: {
                    members: ['read'],
                    loans: ['read'],
                    shares: ['read'],
                    deductions: ['read'],
                    reports: ['read'],
                    dashboard: ['view']
                }
            },
            'MFI': {
                admin_suggestions: {
                    users: ['create', 'read', 'update', 'delete'],
                    roles: ['create', 'read', 'update', 'delete'],
                    settings: ['read', 'update'],
                    reports: ['read', 'export', 'create'],
                    clients: ['create', 'read', 'update', 'delete'],
                    loans: ['create', 'read', 'update', 'approve', 'delete'],
                    deductions: ['create', 'read', 'update', 'approve', 'delete'],
                    affordability: ['calculate', 'view'],
                    employees: ['search', 'view'],
                    audit: ['read', 'export'],
                    dashboard: ['view', 'customize']
                },
                manager_suggestions: {
                    reports: ['read', 'export'],
                    clients: ['create', 'read', 'update'],
                    loans: ['create', 'read', 'update', 'approve'],
                    deductions: ['create', 'read', 'update', 'approve'],
                    affordability: ['calculate', 'view'],
                    employees: ['search', 'view'],
                    dashboard: ['view']
                },
                officer_suggestions: {
                    clients: ['create', 'read', 'update'],
                    loans: ['create', 'read', 'update'],
                    deductions: ['create', 'read', 'update'],
                    affordability: ['calculate', 'view'],
                    employees: ['search', 'view'],
                    reports: ['read'],
                    dashboard: ['view']
                },
                staff_suggestions: {
                    clients: ['read'],
                    loans: ['read'],
                    deductions: ['read'],
                    reports: ['read'],
                    dashboard: ['view']
                }
            },
            'BANK': {
                admin_suggestions: {
                    users: ['create', 'read', 'update', 'delete'],
                    roles: ['create', 'read', 'update', 'delete'],
                    settings: ['read', 'update'],
                    reports: ['read', 'export', 'create'],
                    accounts: ['create', 'read', 'update', 'delete'],
                    loans: ['create', 'read', 'update', 'approve', 'delete'],
                    deductions: ['create', 'read', 'update', 'approve', 'delete'],
                    affordability: ['calculate', 'view'],
                    employees: ['search', 'view'],
                    transactions: ['create', 'read', 'update', 'approve'],
                    audit: ['read', 'export'],
                    dashboard: ['view', 'customize']
                },
                manager_suggestions: {
                    reports: ['read', 'export'],
                    accounts: ['create', 'read', 'update'],
                    loans: ['create', 'read', 'update', 'approve'],
                    deductions: ['create', 'read', 'update', 'approve'],
                    affordability: ['calculate', 'view'],
                    employees: ['search', 'view'],
                    transactions: ['read', 'update', 'approve'],
                    dashboard: ['view']
                },
                officer_suggestions: {
                    accounts: ['create', 'read', 'update'],
                    loans: ['create', 'read', 'update'],
                    deductions: ['create', 'read', 'update'],
                    affordability: ['calculate', 'view'],
                    employees: ['search', 'view'],
                    transactions: ['create', 'read', 'update'],
                    reports: ['read'],
                    dashboard: ['view']
                },
                staff_suggestions: {
                    accounts: ['read'],
                    loans: ['read'],
                    deductions: ['read'],
                    reports: ['read'],
                    dashboard: ['view']
                }
            },
            'EMPLOYER': {
                admin_suggestions: {
                    users: ['create', 'read', 'update', 'delete'],
                    roles: ['create', 'read', 'update', 'delete'],
                    settings: ['read', 'update'],
                    reports: ['read', 'export', 'create'],
                    employees: ['create', 'read', 'update', 'delete'],
                    departments: ['create', 'read', 'update', 'delete'],
                    positions: ['create', 'read', 'update', 'delete'],
                    payroll: ['create', 'read', 'update', 'delete'],
                    deductions: ['read', 'update', 'approve'],
                    audit: ['read', 'export'],
                    dashboard: ['view', 'customize']
                },
                manager_suggestions: {
                    reports: ['read', 'export'],
                    employees: ['create', 'read', 'update'],
                    departments: ['read', 'update'],
                    positions: ['read', 'update'],
                    payroll: ['read', 'update'],
                    deductions: ['read', 'update', 'approve'],
                    dashboard: ['view']
                },
                officer_suggestions: {
                    employees: ['read'],
                    payroll: ['create', 'read', 'update'],
                    deductions: ['read', 'update'],
                    reports: ['read'],
                    dashboard: ['view']
                },
                staff_suggestions: {
                    employees: ['read'],
                    deductions: ['read'],
                    reports: ['read'],
                    dashboard: ['view']
                }
            }
        };

        return suggestions[institutionType] || suggestions['SACCO'];
    }

    /**
     * Validate permissions structure
     * @param {Object} permissions - Permissions object to validate
     * @returns {Object} Validation result
     */
    static validatePermissions(permissions) {
        const availablePermissions = this.getAvailablePermissions();
        const errors = [];
        const warnings = [];

        if (!permissions || typeof permissions !== 'object') {
            return {
                valid: false,
                errors: ['Permissions must be an object'],
                warnings: []
            };
        }

        // Check each permission category
        Object.keys(permissions).forEach(resource => {
            if (!availablePermissions[resource]) {
                warnings.push(`Unknown permission resource: ${resource}`);
                return;
            }

            if (!Array.isArray(permissions[resource])) {
                errors.push(`Permissions for ${resource} must be an array`);
                return;
            }

            // Check each action
            permissions[resource].forEach(action => {
                if (!availablePermissions[resource].includes(action)) {
                    warnings.push(`Unknown action '${action}' for resource '${resource}'`);
                }
            });
        });

        return {
            valid: errors.length === 0,
            errors,
            warnings
        };
    }

    /**
     * Get permission categories grouped by functionality
     * @returns {Object} Grouped permission categories
     */
    static getPermissionCategories() {
        return {
            'System Management': {
                description: 'Core system administration',
                permissions: ['users', 'roles', 'settings', 'audit']
            },
            'Employee Management': {
                description: 'Employee and HR operations',
                permissions: ['employees', 'departments', 'positions', 'payroll']
            },
            'Financial Operations': {
                description: 'Financial services and operations',
                permissions: ['members', 'clients', 'accounts', 'loans', 'shares', 'transactions']
            },
            'Deduction Management': {
                description: 'Payroll deduction services',
                permissions: ['deductions', 'affordability']
            },
            'Reporting & Analytics': {
                description: 'Reports and business intelligence',
                permissions: ['reports', 'dashboard']
            },
            'Communication': {
                description: 'Notifications and messaging',
                permissions: ['notifications']
            }
        };
    }
}

module.exports = PermissionService;
