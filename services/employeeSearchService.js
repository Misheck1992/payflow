const { executeQuery } = require('../config/database');

class EmployeeSearchService {
    /**
     * Search employees across all institutions for deduction requests
     * @param {Object} searchCriteria - Search parameters
     * @param {string} searchCriteria.query - Search term (employee number or national ID)
     * @param {string} searchCriteria.employer_institution_id - Optional employer filter
     * @param {number} searchCriteria.limit - Results limit
     * @param {number} searchCriteria.page - Page number
     * @returns {Array} Array of employee objects with institution info
     */
    static async searchEmployees(searchCriteria = {}) {
        try {
            let query = `
                SELECT
                    e.id,
                    e.institution_id,
                    e.employee_number,
                    e.national_id,
                    e.first_name,
                    e.last_name,
                    e.middle_name,
                    e.email,
                    e.phone_number,
                    e.employment_status,
                    e.employment_date,
                    e.basic_salary
                FROM employees e
                WHERE e.employment_status = 'ACTIVE'
            `;

            const params = [];

            // Search by employee number or national ID
            if (searchCriteria.query) {
                query += ` AND (e.employee_number = ? OR e.national_id = ?)`;
                params.push(searchCriteria.query, searchCriteria.query);
            }

            // Filter by employer institution if specified
            if (searchCriteria.employer_institution_id) {
                query += ` AND e.institution_id = ?`;
                params.push(searchCriteria.employer_institution_id);
            }

            query += ` ORDER BY e.first_name, e.last_name`;

            // Apply pagination - must use direct values, not parameters
            const limit = parseInt(searchCriteria.limit) || 50;
            const page = parseInt(searchCriteria.page) || 1;
            const offset = (page - 1) * limit;

            query += ` LIMIT ${limit} OFFSET ${offset}`;

            const results = await executeQuery(query, params);

            return results.map(employee => ({
                id: employee.id,
                institution_id: employee.institution_id,
                employee_number: employee.employee_number,
                national_id: employee.national_id,
                first_name: employee.first_name,
                last_name: employee.last_name,
                middle_name: employee.middle_name,
                full_name: `${employee.first_name} ${employee.middle_name || ''} ${employee.last_name}`.trim(),
                email: employee.email,
                phone_number: employee.phone_number,
                employment_status: employee.employment_status,
                employment_date: employee.employment_date,
                basic_salary: employee.basic_salary,
                employer: {
                    id: employee.institution_id
                }
            }));
        } catch (error) {
            throw error;
        }
    }

    /**
     * Get employee details by ID for deduction request
     * @param {string} employeeId - Employee ID
     * @returns {Object} Employee details with affordability info
     */
    static async getEmployeeDetails(employeeId) {
        try {
            const query = `
                SELECT e.*
                FROM employees e
                WHERE e.id = ? AND e.employment_status = 'ACTIVE'
            `;
            
            const results = await executeQuery(query, [employeeId]);
            
            if (results.length === 0) {
                return null;
            }

            const employee = results[0];
            
            return {
                id: employee.id,
                institution_id: employee.institution_id,
                employee_number: employee.employee_number,
                first_name: employee.first_name,
                last_name: employee.last_name,
                middle_name: employee.middle_name,
                full_name: `${employee.first_name} ${employee.middle_name || ''} ${employee.last_name}`.trim(),
                email: employee.email,
                phone_number: employee.phone_number,
                employment_status: employee.employment_status,
                employment_date: employee.employment_date,
                basic_salary: employee.basic_salary,
                employer: {
                    id: employee.institution_id
                }
            };
        } catch (error) {
            throw error;
        }
    }

    /**
     * Get search statistics
     * @param {Object} searchCriteria - Search parameters
     * @returns {Object} Search statistics
     */
    static async getSearchStats(searchCriteria = {}) {
        try {
            let query = `
                SELECT
                    COUNT(*) as total_employees,
                    COUNT(DISTINCT e.institution_id) as total_employers,
                    AVG(e.basic_salary) as average_salary,
                    MIN(e.basic_salary) as min_salary,
                    MAX(e.basic_salary) as max_salary
                FROM employees e
                WHERE e.employment_status = 'ACTIVE'
            `;
            
            const params = [];

            // Add same filters as search - simplified
            if (searchCriteria.query) {
                query += ` AND e.first_name LIKE ?`;
                const searchTerm = `%${searchCriteria.query}%`;
                params.push(searchTerm);
            }

            if (searchCriteria.employer_institution_id) {
                query += ' AND e.institution_id = ?';
                params.push(searchCriteria.employer_institution_id);
            }

            if (searchCriteria.department_id) {
                query += ' AND e.department_id = ?';
                params.push(searchCriteria.department_id);
            }

            if (searchCriteria.position_id) {
                query += ' AND e.position_id = ?';
                params.push(searchCriteria.position_id);
            }

            const results = await executeQuery(query, params);
            return results[0];
        } catch (error) {
            throw error;
        }
    }
}

module.exports = EmployeeSearchService;
