const { executeQuery } = require('../config/database');
const { generateUUID } = require('../utils/helpers');

class Employee {
    constructor(data) {
        this.id = data.id || generateUUID();
        this.institution_id = data.institution_id;
        this.employee_number = data.employee_number;
        this.national_id = data.national_id || null;
        this.passport_number = data.passport_number || null;
        this.first_name = data.first_name;
        this.last_name = data.last_name;
        this.middle_name = data.middle_name || null;
        this.date_of_birth = data.date_of_birth || null;
        this.gender = data.gender || null;
        this.marital_status = data.marital_status || null;
        this.phone_number = data.phone_number || null;
        this.email = data.email || null;
        this.physical_address = data.physical_address || null;
        this.postal_address = data.postal_address || null;
        this.emergency_contact_name = data.emergency_contact_name || null;
        this.emergency_contact_phone = data.emergency_contact_phone || null;
        this.department_id = data.department_id || null;
        this.position_id = data.position_id || null;
        this.employment_date = data.employment_date;
        this.contract_start_date = data.contract_start_date || null;
        this.contract_end_date = data.contract_end_date || null;
        this.employee_type = data.employee_type || null;
        this.employment_status = data.employment_status || 'ACTIVE';
        this.supervisor_id = data.supervisor_id || null;
        this.basic_salary = data.basic_salary || null;
        this.bank_name = data.bank_name || null;
        this.bank_account_number = data.bank_account_number || null;
        this.bank_branch = data.bank_branch || null;
        this.tax_number = data.tax_number || null;
        this.pension_number = data.pension_number || null;
        this.created_at = data.created_at || new Date();
        this.updated_at = data.updated_at || new Date();
        this.created_by = data.created_by || null;
        this.updated_by = data.updated_by || null;
    }

    async save() {
        try {
            const query = `
                INSERT INTO employees (
                    id, institution_id, employee_number, national_id, passport_number,
                    first_name, last_name, middle_name, date_of_birth, gender,
                    marital_status, phone_number, email, physical_address, postal_address,
                    emergency_contact_name, emergency_contact_phone, department_id, position_id,
                    employment_date, contract_start_date, contract_end_date, employee_type,
                    employment_status, supervisor_id, basic_salary, bank_name, bank_account_number,
                    bank_branch, tax_number, pension_number, created_at, updated_at,
                    created_by, updated_by
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `;
            
            const values = [
                this.id, this.institution_id, this.employee_number, this.national_id,
                this.passport_number, this.first_name, this.last_name, this.middle_name,
                this.date_of_birth, this.gender, this.marital_status, this.phone_number,
                this.email, this.physical_address, this.postal_address,
                this.emergency_contact_name, this.emergency_contact_phone,
                this.department_id, this.position_id, this.employment_date,
                this.contract_start_date, this.contract_end_date, this.employee_type,
                this.employment_status, this.supervisor_id, this.basic_salary,
                this.bank_name, this.bank_account_number, this.bank_branch,
                this.tax_number, this.pension_number, this.created_at, this.updated_at,
                this.created_by, this.updated_by
            ];

            await executeQuery(query, values);
            return this;
        } catch (error) {
            if (error.code === 'ER_DUP_ENTRY') {
                if (error.sqlMessage.includes('employee_number')) {
                    throw new Error('Employee number already exists for this institution');
                }
                if (error.sqlMessage.includes('national_id')) {
                    throw new Error('National ID already exists');
                }
                if (error.sqlMessage.includes('email')) {
                    throw new Error('Email already exists');
                }
            }
            throw error;
        }
    }

    async update() {
        try {
            this.updated_at = new Date();
            
            const query = `
                UPDATE employees SET
                    employee_number = ?, national_id = ?, passport_number = ?,
                    first_name = ?, last_name = ?, middle_name = ?, date_of_birth = ?,
                    gender = ?, marital_status = ?, phone_number = ?, email = ?,
                    physical_address = ?, postal_address = ?, emergency_contact_name = ?,
                    emergency_contact_phone = ?, department_id = ?, position_id = ?,
                    employment_date = ?, contract_start_date = ?, contract_end_date = ?,
                    employee_type = ?, employment_status = ?, supervisor_id = ?,
                    basic_salary = ?, bank_name = ?, bank_account_number = ?,
                    bank_branch = ?, tax_number = ?, pension_number = ?,
                    updated_at = ?, updated_by = ?
                WHERE id = ? AND institution_id = ?
            `;
            
            const values = [
                this.employee_number, this.national_id, this.passport_number,
                this.first_name, this.last_name, this.middle_name, this.date_of_birth,
                this.gender, this.marital_status, this.phone_number, this.email,
                this.physical_address, this.postal_address, this.emergency_contact_name,
                this.emergency_contact_phone, this.department_id, this.position_id,
                this.employment_date, this.contract_start_date, this.contract_end_date,
                this.employee_type, this.employment_status, this.supervisor_id,
                this.basic_salary, this.bank_name, this.bank_account_number,
                this.bank_branch, this.tax_number, this.pension_number,
                this.updated_at, this.updated_by, this.id, this.institution_id
            ];

            const result = await executeQuery(query, values);
            
            if (result.affectedRows === 0) {
                throw new Error('Employee not found or access denied');
            }
            
            return this;
        } catch (error) {
            if (error.code === 'ER_DUP_ENTRY') {
                if (error.sqlMessage.includes('employee_number')) {
                    throw new Error('Employee number already exists for this institution');
                }
                if (error.sqlMessage.includes('national_id')) {
                    throw new Error('National ID already exists');
                }
                if (error.sqlMessage.includes('email')) {
                    throw new Error('Email already exists');
                }
            }
            throw error;
        }
    }

    static async findById(id, institutionId = null) {
        try {
            let query = `
                SELECT e.*, 
                       d.department_name, d.department_code,
                       p.position_title, p.position_code,
                       CONCAT(s.first_name, ' ', s.last_name) as supervisor_name
                FROM employees e
                LEFT JOIN departments d ON e.department_id = d.id
                LEFT JOIN positions p ON e.position_id = p.id
                LEFT JOIN employees s ON e.supervisor_id = s.id
                WHERE e.id = ?
            `;
            
            const params = [id];
            
            if (institutionId) {
                query += ' AND e.institution_id = ?';
                params.push(institutionId);
            }

            const results = await executeQuery(query, params);
            
            if (results.length === 0) {
                return null;
            }

            const employeeData = results[0];
            const employee = new Employee(employeeData);
            employee.department_name = employeeData.department_name;
            employee.department_code = employeeData.department_code;
            employee.position_title = employeeData.position_title;
            employee.position_code = employeeData.position_code;
            employee.supervisor_name = employeeData.supervisor_name;
            return employee;
        } catch (error) {
            throw error;
        }
    }

    static async findByInstitution(institutionId, filters = {}) {
        try {
            // Simple query first to test
            const query = `SELECT * FROM employees WHERE institution_id = ? ORDER BY first_name, last_name`;
            const params = [institutionId];

            const results = await executeQuery(query, params);

            return results.map(employeeData => {
                return new Employee(employeeData);
            });
        } catch (error) {
            throw error;
        }
    }

    static async generateEmployeeNumber(institutionId) {
        try {
            const query = `
                SELECT employee_number
                FROM employees
                WHERE institution_id = ?
                ORDER BY employee_number DESC
                LIMIT 1
            `;

            const results = await executeQuery(query, [institutionId]);

            if (results.length === 0) {
                return 'EMP001';
            }

            const lastNumber = results[0].employee_number;
            const numericPart = parseInt(lastNumber.replace(/\D/g, '')) || 0;
            const nextNumber = numericPart + 1;

            return `EMP${nextNumber.toString().padStart(3, '0')}`;
        } catch (error) {
            throw error;
        }
    }

    static async bulkCreate(employees, institutionId, createdBy) {
        try {
            await executeQuery('START TRANSACTION');

            const createdEmployees = [];
            const errors = [];

            for (let i = 0; i < employees.length; i++) {
                try {
                    const employeeData = employees[i];

                    // Generate employee number if not provided
                    if (!employeeData.employee_number) {
                        employeeData.employee_number = await Employee.generateEmployeeNumber(institutionId);
                    }

                    const employee = new Employee({
                        ...employeeData,
                        institution_id: institutionId,
                        created_by: createdBy
                    });

                    await employee.save();
                    createdEmployees.push(employee);
                } catch (error) {
                    errors.push({
                        row: i + 1,
                        data: employees[i],
                        error: error.message
                    });
                }
            }

            if (errors.length > 0) {
                await executeQuery('ROLLBACK');
                return { success: false, errors, created: [] };
            }

            await executeQuery('COMMIT');
            return { success: true, created: createdEmployees, errors: [] };
        } catch (error) {
            await executeQuery('ROLLBACK');
            throw error;
        }
    }

    static async getStats(institutionId) {
        try {
            const query = `
                SELECT
                    COUNT(*) as total_employees,
                    COUNT(CASE WHEN employment_status = 'ACTIVE' THEN 1 END) as active_employees,
                    COUNT(CASE WHEN employment_status = 'INACTIVE' THEN 1 END) as inactive_employees,
                    COUNT(CASE WHEN employment_status = 'TERMINATED' THEN 1 END) as terminated_employees,
                    COUNT(CASE WHEN employment_status = 'ON_LEAVE' THEN 1 END) as on_leave_employees,
                    COUNT(CASE WHEN gender = 'MALE' THEN 1 END) as male_employees,
                    COUNT(CASE WHEN gender = 'FEMALE' THEN 1 END) as female_employees,
                    COUNT(DISTINCT department_id) as departments_with_employees,
                    AVG(basic_salary) as average_salary,
                    MIN(employment_date) as earliest_employment_date,
                    MAX(employment_date) as latest_employment_date
                FROM employees
                WHERE institution_id = ?
            `;

            const results = await executeQuery(query, [institutionId]);
            return results[0];
        } catch (error) {
            throw error;
        }
    }

    static async delete(id, institutionId) {
        try {
            // Soft delete - change status to TERMINATED
            const query = `
                UPDATE employees
                SET employment_status = 'TERMINATED', updated_at = NOW()
                WHERE id = ? AND institution_id = ?
            `;

            const result = await executeQuery(query, [id, institutionId]);

            if (result.affectedRows === 0) {
                throw new Error('Employee not found or access denied');
            }

            return true;
        } catch (error) {
            throw error;
        }
    }

    static async findByDepartment(departmentId, institutionId, status = 'ACTIVE') {
        try {
            const query = `
                SELECT e.*, p.position_title, p.position_code
                FROM employees e
                LEFT JOIN positions p ON e.position_id = p.id
                WHERE e.department_id = ? AND e.institution_id = ? AND e.employment_status = ?
                ORDER BY e.first_name, e.last_name
            `;

            const results = await executeQuery(query, [departmentId, institutionId, status]);

            return results.map(employeeData => {
                const employee = new Employee(employeeData);
                employee.position_title = employeeData.position_title;
                employee.position_code = employeeData.position_code;
                return employee;
            });
        } catch (error) {
            throw error;
        }
    }

    static async findByPosition(positionId, institutionId, status = 'ACTIVE') {
        try {
            const query = `
                SELECT e.*, d.department_name, d.department_code
                FROM employees e
                LEFT JOIN departments d ON e.department_id = d.id
                WHERE e.position_id = ? AND e.institution_id = ? AND e.employment_status = ?
                ORDER BY e.first_name, e.last_name
            `;

            const results = await executeQuery(query, [positionId, institutionId, status]);

            return results.map(employeeData => {
                const employee = new Employee(employeeData);
                employee.department_name = employeeData.department_name;
                employee.department_code = employeeData.department_code;
                return employee;
            });
        } catch (error) {
            throw error;
        }
    }
}

module.exports = Employee;
