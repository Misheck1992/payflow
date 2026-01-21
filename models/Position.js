const { executeQuery } = require('../config/database');
const { generateUUID } = require('../utils/helpers');

class Position {
    constructor(data) {
        this.id = data.id || generateUUID();
        this.institution_id = data.institution_id;
        this.position_code = data.position_code;
        this.position_title = data.position_title;
        this.department_id = data.department_id;
        this.job_description = data.job_description || null;
        this.requirements = data.requirements || null;
        this.salary_grade = data.salary_grade || null;
        this.min_salary = data.min_salary || null;
        this.max_salary = data.max_salary || null;
        this.created_at = data.created_at || new Date();
        this.updated_at = data.updated_at || new Date();
        this.created_by = data.created_by || null;
        this.updated_by = data.updated_by || null;
    }

    async save() {
        try {
            const query = `
                INSERT INTO positions (
                    id, institution_id, position_code, position_title, department_id,
                    job_description, requirements, salary_grade, min_salary, max_salary,
                    created_at, updated_at, created_by, updated_by
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `;
            
            const values = [
                this.id, this.institution_id, this.position_code, this.position_title,
                this.department_id, this.job_description, this.requirements,
                this.salary_grade, this.min_salary, this.max_salary,
                this.created_at, this.updated_at, this.created_by, this.updated_by
            ];

            await executeQuery(query, values);
            return this;
        } catch (error) {
            if (error.code === 'ER_DUP_ENTRY') {
                throw new Error('Position code already exists for this institution');
            }
            throw error;
        }
    }

    async update() {
        try {
            this.updated_at = new Date();
            
            const query = `
                UPDATE positions SET
                    position_code = ?, position_title = ?, department_id = ?,
                    job_description = ?, requirements = ?, salary_grade = ?,
                    min_salary = ?, max_salary = ?, updated_at = ?, updated_by = ?
                WHERE id = ? AND institution_id = ?
            `;
            
            const values = [
                this.position_code, this.position_title, this.department_id,
                this.job_description, this.requirements, this.salary_grade,
                this.min_salary, this.max_salary, this.updated_at, this.updated_by,
                this.id, this.institution_id
            ];

            const result = await executeQuery(query, values);
            
            if (result.affectedRows === 0) {
                throw new Error('Position not found or access denied');
            }
            
            return this;
        } catch (error) {
            if (error.code === 'ER_DUP_ENTRY') {
                throw new Error('Position code already exists for this institution');
            }
            throw error;
        }
    }

    static async findById(id, institutionId = null) {
        try {
            let query = `
                SELECT p.*, d.department_name, d.department_code
                FROM positions p
                LEFT JOIN departments d ON p.department_id = d.id
                WHERE p.id = ?
            `;
            
            const params = [id];
            
            if (institutionId) {
                query += ' AND p.institution_id = ?';
                params.push(institutionId);
            }

            const results = await executeQuery(query, params);
            
            if (results.length === 0) {
                return null;
            }

            const positionData = results[0];
            const position = new Position(positionData);
            position.department_name = positionData.department_name;
            position.department_code = positionData.department_code;
            return position;
        } catch (error) {
            throw error;
        }
    }

    static async findByInstitution(institutionId, filters = {}) {
        try {
            // Simple query first to test
            const query = `SELECT * FROM positions WHERE institution_id = ? ORDER BY position_title`;
            const params = [institutionId];

            const results = await executeQuery(query, params);

            return results.map(positionData => {
                return new Position(positionData);
            });
        } catch (error) {
            throw error;
        }
    }

    static async findByDepartment(departmentId, institutionId) {
        try {
            const query = `
                SELECT p.*, COUNT(e.id) as employee_count
                FROM positions p
                LEFT JOIN employees e ON p.id = e.position_id AND e.employment_status = 'ACTIVE'
                WHERE p.department_id = ? AND p.institution_id = ?
                GROUP BY p.id
                ORDER BY p.position_title
            `;

            const results = await executeQuery(query, [departmentId, institutionId]);
            
            return results.map(positionData => {
                const position = new Position(positionData);
                position.employee_count = positionData.employee_count;
                return position;
            });
        } catch (error) {
            throw error;
        }
    }

    static async getSalaryGrades(institutionId) {
        try {
            const query = `
                SELECT DISTINCT salary_grade, 
                       MIN(min_salary) as min_salary_range,
                       MAX(max_salary) as max_salary_range,
                       COUNT(*) as position_count
                FROM positions 
                WHERE institution_id = ? AND salary_grade IS NOT NULL
                GROUP BY salary_grade
                ORDER BY salary_grade
            `;

            const results = await executeQuery(query, [institutionId]);
            return results;
        } catch (error) {
            throw error;
        }
    }

    static async delete(id, institutionId) {
        try {
            // Check if position has employees
            const employeeCheck = await executeQuery(
                'SELECT COUNT(*) as count FROM employees WHERE position_id = ? AND employment_status = "ACTIVE"',
                [id]
            );

            if (employeeCheck[0].count > 0) {
                throw new Error('Cannot delete position with active employees');
            }

            const query = 'DELETE FROM positions WHERE id = ? AND institution_id = ?';
            const result = await executeQuery(query, [id, institutionId]);
            
            if (result.affectedRows === 0) {
                throw new Error('Position not found or access denied');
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
                    COUNT(*) as total_positions,
                    COUNT(DISTINCT department_id) as departments_with_positions,
                    COUNT(DISTINCT salary_grade) as salary_grades,
                    AVG(min_salary) as avg_min_salary,
                    AVG(max_salary) as avg_max_salary,
                    COUNT(CASE WHEN min_salary IS NOT NULL AND max_salary IS NOT NULL THEN 1 END) as positions_with_salary_range
                FROM positions 
                WHERE institution_id = ?
            `;

            const results = await executeQuery(query, [institutionId]);
            return results[0];
        } catch (error) {
            throw error;
        }
    }

    static async bulkCreate(positions, institutionId, createdBy) {
        const connection = await executeQuery('SELECT CONNECTION_ID()');
        
        try {
            await executeQuery('START TRANSACTION');
            
            const createdPositions = [];
            
            for (const positionData of positions) {
                const position = new Position({
                    ...positionData,
                    institution_id: institutionId,
                    created_by: createdBy
                });
                
                await position.save();
                createdPositions.push(position);
            }
            
            await executeQuery('COMMIT');
            return createdPositions;
        } catch (error) {
            await executeQuery('ROLLBACK');
            throw error;
        }
    }
}

module.exports = Position;
