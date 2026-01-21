const { executeQuery } = require('../config/database');
const { generateUUID } = require('../utils/helpers');

class Department {
    constructor(data) {
        this.id = data.id || generateUUID();
        this.institution_id = data.institution_id;
        this.department_code = data.department_code;
        this.department_name = data.department_name;
        this.description = data.description || null;
        this.parent_department_id = data.parent_department_id || null;
        this.department_head_id = data.department_head_id || null;
        this.location = data.location || null;
        this.cost_center = data.cost_center || null;
        this.created_at = data.created_at || new Date();
        this.updated_at = data.updated_at || new Date();
        this.created_by = data.created_by || null;
        this.updated_by = data.updated_by || null;
    }

    async save() {
        try {
            const query = `
                INSERT INTO departments (
                    id, institution_id, department_code, department_name, description,
                    parent_department_id, department_head_id, location, cost_center,
                    created_at, updated_at, created_by, updated_by
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `;
            
            const values = [
                this.id, this.institution_id, this.department_code, this.department_name,
                this.description, this.parent_department_id, this.department_head_id,
                this.location, this.cost_center, this.created_at, this.updated_at,
                this.created_by, this.updated_by
            ];

            await executeQuery(query, values);
            return this;
        } catch (error) {
            if (error.code === 'ER_DUP_ENTRY') {
                throw new Error('Department code already exists for this institution');
            }
            throw error;
        }
    }

    async update() {
        try {
            this.updated_at = new Date();
            
            const query = `
                UPDATE departments SET
                    department_code = ?, department_name = ?, description = ?,
                    parent_department_id = ?, department_head_id = ?, location = ?,
                    cost_center = ?, updated_at = ?, updated_by = ?
                WHERE id = ? AND institution_id = ?
            `;
            
            const values = [
                this.department_code, this.department_name, this.description,
                this.parent_department_id, this.department_head_id, this.location,
                this.cost_center, this.updated_at, this.updated_by, this.id, this.institution_id
            ];

            const result = await executeQuery(query, values);
            
            if (result.affectedRows === 0) {
                throw new Error('Department not found or access denied');
            }
            
            return this;
        } catch (error) {
            if (error.code === 'ER_DUP_ENTRY') {
                throw new Error('Department code already exists for this institution');
            }
            throw error;
        }
    }

    static async findById(id, institutionId = null) {
        try {
            let query = `
                SELECT d.*, 
                       pd.department_name as parent_department_name,
                       CONCAT(e.first_name, ' ', e.last_name) as department_head_name
                FROM departments d
                LEFT JOIN departments pd ON d.parent_department_id = pd.id
                LEFT JOIN employees e ON d.department_head_id = e.id
                WHERE d.id = ?
            `;
            
            const params = [id];
            
            if (institutionId) {
                query += ' AND d.institution_id = ?';
                params.push(institutionId);
            }

            const results = await executeQuery(query, params);
            
            if (results.length === 0) {
                return null;
            }

            const departmentData = results[0];
            return new Department(departmentData);
        } catch (error) {
            throw error;
        }
    }

    static async findByInstitution(institutionId, filters = {}) {
        try {
            // Simple query first to test
            const query = `SELECT * FROM departments WHERE institution_id = ? ORDER BY department_name`;
            const params = [institutionId];

            const results = await executeQuery(query, params);

            return results.map(departmentData => {
                return new Department(departmentData);
            });
        } catch (error) {
            throw error;
        }
    }

    static async getHierarchy(institutionId) {
        try {
            const query = `
                WITH RECURSIVE department_hierarchy AS (
                    SELECT d.*, 0 as level, CAST(d.department_name AS CHAR(1000)) as path
                    FROM departments d
                    WHERE d.institution_id = ? AND d.parent_department_id IS NULL
                    
                    UNION ALL
                    
                    SELECT d.*, dh.level + 1, CONCAT(dh.path, ' > ', d.department_name)
                    FROM departments d
                    INNER JOIN department_hierarchy dh ON d.parent_department_id = dh.id
                    WHERE d.institution_id = ?
                )
                SELECT * FROM department_hierarchy ORDER BY path
            `;

            const results = await executeQuery(query, [institutionId, institutionId]);
            
            return results.map(departmentData => {
                const dept = new Department(departmentData);
                dept.level = departmentData.level;
                dept.path = departmentData.path;
                return dept;
            });
        } catch (error) {
            throw error;
        }
    }

    static async delete(id, institutionId) {
        try {
            // Check if department has employees
            const employeeCheck = await executeQuery(
                'SELECT COUNT(*) as count FROM employees WHERE department_id = ? AND employment_status = "ACTIVE"',
                [id]
            );

            if (employeeCheck[0].count > 0) {
                throw new Error('Cannot delete department with active employees');
            }

            // Check if department has sub-departments
            const subDeptCheck = await executeQuery(
                'SELECT COUNT(*) as count FROM departments WHERE parent_department_id = ?',
                [id]
            );

            if (subDeptCheck[0].count > 0) {
                throw new Error('Cannot delete department with sub-departments');
            }

            const query = 'DELETE FROM departments WHERE id = ? AND institution_id = ?';
            const result = await executeQuery(query, [id, institutionId]);
            
            if (result.affectedRows === 0) {
                throw new Error('Department not found or access denied');
            }
            
            return true;
        } catch (error) {
            throw error;
        }
    }

    static async getStats(institutionId) {
        try {
            const query = `
                SELECT 
                    COUNT(*) as total_departments,
                    COUNT(CASE WHEN parent_department_id IS NULL THEN 1 END) as root_departments,
                    COUNT(CASE WHEN parent_department_id IS NOT NULL THEN 1 END) as sub_departments,
                    COUNT(CASE WHEN department_head_id IS NOT NULL THEN 1 END) as departments_with_heads
                FROM departments 
                WHERE institution_id = ?
            `;

            const results = await executeQuery(query, [institutionId]);
            return results[0];
        } catch (error) {
            throw error;
        }
    }
}

module.exports = Department;
