const { executeQuery } = require('../config/database');
const { v4: uuidv4 } = require('uuid');

class RoleSeederService {
    /**
     * Seed roles for different institution types
     * @param {string} institutionId - Institution ID
     * @param {string} institutionType - Institution type (SACCO, MFI, BANK, EMPLOYER, etc.)
     */
    static async seedRolesForInstitution(institutionId, institutionType) {
        try {
            const roles = this.getRolesByInstitutionType(institutionType);
            
            for (const roleData of roles) {
                await this.createRoleIfNotExists(institutionId, roleData);
            }
            
            return roles.length;
        } catch (error) {
            throw error;
        }
    }

    /**
     * Get basic role definitions by institution type (minimal default roles)
     * @param {string} institutionType - Institution type
     * @returns {Array} Array of basic role definitions
     */
    static getRolesByInstitutionType(institutionType) {
        const roleDefinitions = {
            'SACCO': [
                {
                    role_name: 'Administrator',
                    role_code: 'ADMIN',
                    description: 'Institution administrator with full access',
                    permissions: {}  // Empty - institution will define
                },
                {
                    role_name: 'Manager',
                    role_code: 'MANAGER',
                    description: 'Institution manager',
                    permissions: {}  // Empty - institution will define
                },
                {
                    role_name: 'Officer',
                    role_code: 'OFFICER',
                    description: 'Institution officer',
                    permissions: {}  // Empty - institution will define
                },
                {
                    role_name: 'Staff',
                    role_code: 'STAFF',
                    description: 'General staff member',
                    permissions: {}  // Empty - institution will define
                }
            ],
            'MFI': [
                {
                    role_name: 'Administrator',
                    role_code: 'ADMIN',
                    description: 'Institution administrator with full access',
                    permissions: {}  // Empty - institution will define
                },
                {
                    role_name: 'Manager',
                    role_code: 'MANAGER',
                    description: 'Institution manager',
                    permissions: {}  // Empty - institution will define
                },
                {
                    role_name: 'Officer',
                    role_code: 'OFFICER',
                    description: 'Institution officer',
                    permissions: {}  // Empty - institution will define
                },
                {
                    role_name: 'Staff',
                    role_code: 'STAFF',
                    description: 'General staff member',
                    permissions: {}  // Empty - institution will define
                }
            ],
            'BANK': [
                {
                    role_name: 'Administrator',
                    role_code: 'ADMIN',
                    description: 'Institution administrator with full access',
                    permissions: {}  // Empty - institution will define
                },
                {
                    role_name: 'Manager',
                    role_code: 'MANAGER',
                    description: 'Institution manager',
                    permissions: {}  // Empty - institution will define
                },
                {
                    role_name: 'Officer',
                    role_code: 'OFFICER',
                    description: 'Institution officer',
                    permissions: {}  // Empty - institution will define
                },
                {
                    role_name: 'Staff',
                    role_code: 'STAFF',
                    description: 'General staff member',
                    permissions: {}  // Empty - institution will define
                }
            ],
            'EMPLOYER': [
                {
                    role_name: 'Administrator',
                    role_code: 'ADMIN',
                    description: 'Institution administrator with full access',
                    permissions: {}  // Empty - institution will define
                },
                {
                    role_name: 'Manager',
                    role_code: 'MANAGER',
                    description: 'Institution manager',
                    permissions: {}  // Empty - institution will define
                },
                {
                    role_name: 'Officer',
                    role_code: 'OFFICER',
                    description: 'Institution officer',
                    permissions: {}  // Empty - institution will define
                },
                {
                    role_name: 'Staff',
                    role_code: 'STAFF',
                    description: 'General staff member',
                    permissions: {}  // Empty - institution will define
                }
            ]
        };

        return roleDefinitions[institutionType] || [];
    }

    /**
     * Create role if it doesn't exist
     * @param {string} institutionId - Institution ID
     * @param {Object} roleData - Role data
     */
    static async createRoleIfNotExists(institutionId, roleData) {
        try {
            // Check if role already exists
            const checkQuery = `
                SELECT id FROM roles 
                WHERE institution_id = ? AND role_code = ?
            `;
            const existing = await executeQuery(checkQuery, [institutionId, roleData.role_code]);
            
            if (existing.length > 0) {
                return existing[0].id;
            }

            // Create new role
            const roleId = uuidv4();
            const insertQuery = `
                INSERT INTO roles (
                    id, institution_id, role_name, role_code, description, 
                    permissions, is_system_role, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, false, NOW(), NOW())
            `;
            
            await executeQuery(insertQuery, [
                roleId,
                institutionId,
                roleData.role_name,
                roleData.role_code,
                roleData.description,
                JSON.stringify(roleData.permissions)
            ]);
            
            return roleId;
        } catch (error) {
            throw error;
        }
    }

    /**
     * Get default role for institution type
     * @param {string} institutionType - Institution type
     * @returns {string} Default role code
     */
    static getDefaultRoleCode(institutionType) {
        return 'STAFF';  // Default role for all institution types
    }

    /**
     * Get admin role for institution type
     * @param {string} institutionType - Institution type
     * @returns {string} Admin role code
     */
    static getAdminRoleCode(institutionType) {
        return 'ADMIN';  // Admin role for all institution types
    }

    /**
     * Get available permission categories and actions
     * @returns {Object} Available permissions structure
     */
    static getAvailablePermissions() {
        return {
            // Core system permissions
            users: ['create', 'read', 'update', 'delete'],
            roles: ['create', 'read', 'update', 'delete'],
            settings: ['read', 'update'],
            reports: ['read', 'export', 'create'],

            // Employee management (for employers)
            employees: ['create', 'read', 'update', 'delete', 'search', 'view'],
            departments: ['create', 'read', 'update', 'delete'],
            positions: ['create', 'read', 'update', 'delete'],
            payroll: ['create', 'read', 'update', 'delete'],

            // Financial institution permissions
            members: ['create', 'read', 'update', 'delete'],
            clients: ['create', 'read', 'update', 'delete'],
            accounts: ['create', 'read', 'update', 'delete'],
            loans: ['create', 'read', 'update', 'approve', 'delete'],
            shares: ['create', 'read', 'update', 'delete'],
            transactions: ['create', 'read', 'update', 'approve'],

            // Deduction system permissions
            deductions: ['create', 'read', 'update', 'approve', 'delete'],
            affordability: ['calculate', 'view'],

            // Additional permissions
            audit: ['read', 'export'],
            notifications: ['create', 'read', 'update', 'delete'],
            dashboard: ['view', 'customize']
        };
    }
}

module.exports = RoleSeederService;
