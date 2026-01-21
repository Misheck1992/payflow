const Employee = require('../models/Employee');
const Department = require('../models/Department');
const Position = require('../models/Position');
const { formatResponse } = require('../utils/helpers');
const { parseExcelFile, validateEmployeeData, generateEmployeeTemplate } = require('../utils/excelParser');
const XLSX = require('xlsx');

/**
 * Create a new employee
 */
const createEmployee = async (req, res) => {
    try {
        const { institution_id } = req.user;
        const employeeData = {
            ...req.body,
            institution_id,
            created_by: req.user.id
        };

        // Generate employee number if not provided
        if (!employeeData.employee_number) {
            employeeData.employee_number = await Employee.generateEmployeeNumber(institution_id);
        }

        const employee = new Employee(employeeData);
        await employee.save();

        // Fetch the complete employee data with relationships
        const completeEmployee = await Employee.findById(employee.id, institution_id);

        res.status(201).json(
            formatResponse(true, 'Employee created successfully', completeEmployee)
        );
    } catch (error) {
        console.error('Create employee error:', error);
        
        if (error.message.includes('already exists')) {
            return res.status(409).json(
                formatResponse(false, error.message)
            );
        }

        res.status(500).json(
            formatResponse(false, 'Failed to create employee', null, [error.message])
        );
    }
};

/**
 * Get all employees for institution
 */
const getEmployees = async (req, res) => {
    try {
        const { institution_id } = req.user;
        const filters = {
            department_id: req.query.department_id,
            position_id: req.query.position_id,
            employment_status: req.query.employment_status || 'ACTIVE',
            employee_type: req.query.employee_type,
            search: req.query.search,
            page: parseInt(req.query.page) || 1,
            limit: parseInt(req.query.limit) || 50
        };

        const employees = await Employee.findByInstitution(institution_id, filters);

        res.json(
            formatResponse(true, 'Employees retrieved successfully', {
                employees,
                pagination: {
                    page: filters.page,
                    limit: filters.limit,
                    total: employees.length
                }
            })
        );
    } catch (error) {
        console.error('Get employees error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve employees', null, [error.message])
        );
    }
};

/**
 * Get employee by ID
 */
const getEmployeeById = async (req, res) => {
    try {
        const { id } = req.params;
        const { institution_id } = req.user;

        const employee = await Employee.findById(id, institution_id);

        if (!employee) {
            return res.status(404).json(
                formatResponse(false, 'Employee not found')
            );
        }

        res.json(
            formatResponse(true, 'Employee retrieved successfully', employee)
        );
    } catch (error) {
        console.error('Get employee error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve employee', null, [error.message])
        );
    }
};

/**
 * Update employee
 */
const updateEmployee = async (req, res) => {
    try {
        const { id } = req.params;
        const { institution_id } = req.user;

        const employee = await Employee.findById(id, institution_id);

        if (!employee) {
            return res.status(404).json(
                formatResponse(false, 'Employee not found')
            );
        }

        // Update employee properties
        Object.assign(employee, req.body);
        employee.updated_by = req.user.id;

        await employee.update();

        // Fetch the complete updated employee data
        const updatedEmployee = await Employee.findById(id, institution_id);

        res.json(
            formatResponse(true, 'Employee updated successfully', updatedEmployee)
        );
    } catch (error) {
        console.error('Update employee error:', error);
        
        if (error.message.includes('already exists')) {
            return res.status(409).json(
                formatResponse(false, error.message)
            );
        }

        res.status(500).json(
            formatResponse(false, 'Failed to update employee', null, [error.message])
        );
    }
};

/**
 * Delete employee (soft delete)
 */
const deleteEmployee = async (req, res) => {
    try {
        const { id } = req.params;
        const { institution_id } = req.user;

        await Employee.delete(id, institution_id);

        res.json(
            formatResponse(true, 'Employee deleted successfully')
        );
    } catch (error) {
        console.error('Delete employee error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to delete employee', null, [error.message])
        );
    }
};

/**
 * Get employees by department
 */
const getEmployeesByDepartment = async (req, res) => {
    try {
        const { departmentId } = req.params;
        const { institution_id } = req.user;
        const status = req.query.status || 'ACTIVE';

        const employees = await Employee.findByDepartment(departmentId, institution_id, status);

        res.json(
            formatResponse(true, 'Employees retrieved successfully', employees)
        );
    } catch (error) {
        console.error('Get employees by department error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve employees', null, [error.message])
        );
    }
};

/**
 * Get employees by position
 */
const getEmployeesByPosition = async (req, res) => {
    try {
        const { positionId } = req.params;
        const { institution_id } = req.user;
        const status = req.query.status || 'ACTIVE';

        const employees = await Employee.findByPosition(positionId, institution_id, status);

        res.json(
            formatResponse(true, 'Employees retrieved successfully', employees)
        );
    } catch (error) {
        console.error('Get employees by position error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve employees', null, [error.message])
        );
    }
};

/**
 * Get employee statistics
 */
const getEmployeeStats = async (req, res) => {
    try {
        const { institution_id } = req.user;
        const stats = await Employee.getStats(institution_id);

        res.json(
            formatResponse(true, 'Employee statistics retrieved successfully', stats)
        );
    } catch (error) {
        console.error('Get employee stats error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to retrieve employee statistics', null, [error.message])
        );
    }
};

/**
 * Bulk create employees
 */
const bulkCreateEmployees = async (req, res) => {
    try {
        const { institution_id } = req.user;
        const { employees } = req.body;

        if (!Array.isArray(employees) || employees.length === 0) {
            return res.status(400).json(
                formatResponse(false, 'Employees array is required and cannot be empty')
            );
        }

        const result = await Employee.bulkCreate(employees, institution_id, req.user.id);

        if (result.success) {
            res.status(201).json(
                formatResponse(true, 'Employees created successfully', {
                    created: result.created,
                    summary: {
                        total: employees.length,
                        created: result.created.length,
                        failed: result.errors.length
                    }
                })
            );
        } else {
            res.status(400).json(
                formatResponse(false, 'Some employees could not be created', {
                    errors: result.errors,
                    summary: {
                        total: employees.length,
                        created: 0,
                        failed: result.errors.length
                    }
                })
            );
        }
    } catch (error) {
        console.error('Bulk create employees error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to create employees', null, [error.message])
        );
    }
};

/**
 * Generate employee number
 */
const generateEmployeeNumber = async (req, res) => {
    try {
        const { institution_id } = req.user;
        const employeeNumber = await Employee.generateEmployeeNumber(institution_id);

        res.json(
            formatResponse(true, 'Employee number generated successfully', { employee_number: employeeNumber })
        );
    } catch (error) {
        console.error('Generate employee number error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to generate employee number', null, [error.message])
        );
    }
};

/**
 * Upload Excel file and import employees
 */
const uploadEmployeesExcel = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json(
                formatResponse(false, 'No file uploaded')
            );
        }

        const { institution_id } = req.user;

        // Parse Excel file
        const parseResult = parseExcelFile(req.file.path);

        if (!parseResult.success) {
            return res.status(400).json(
                formatResponse(false, 'Failed to parse Excel file', null, [parseResult.error])
            );
        }

        // Validate employee data
        const validationResult = validateEmployeeData(parseResult.data);

        if (validationResult.errors.length > 0 && validationResult.validData.length === 0) {
            return res.status(400).json(
                formatResponse(false, 'All rows contain validation errors', {
                    errors: validationResult.errors,
                    summary: validationResult.summary
                })
            );
        }

        // Process valid employees
        const processedEmployees = [];
        const processingErrors = [];

        for (const employeeData of validationResult.validData) {
            try {
                // Resolve department and position by codes if provided
                if (employeeData.department_code) {
                    const departments = await Department.findByInstitution(institution_id, {
                        search: employeeData.department_code
                    });
                    const department = departments.find(d =>
                        d.department_code.toLowerCase() === employeeData.department_code.toLowerCase()
                    );
                    if (department) {
                        employeeData.department_id = department.id;
                    }
                    delete employeeData.department_code;
                }

                if (employeeData.position_code) {
                    const positions = await Position.findByInstitution(institution_id, {
                        search: employeeData.position_code
                    });
                    const position = positions.find(p =>
                        p.position_code.toLowerCase() === employeeData.position_code.toLowerCase()
                    );
                    if (position) {
                        employeeData.position_id = position.id;
                    }
                    delete employeeData.position_code;
                }

                // Generate employee number if not provided
                if (!employeeData.employee_number) {
                    employeeData.employee_number = await Employee.generateEmployeeNumber(institution_id);
                }

                processedEmployees.push({
                    ...employeeData,
                    institution_id,
                    created_by: req.user.id
                });
            } catch (error) {
                processingErrors.push({
                    row: employeeData._rowNumber,
                    error: error.message,
                    data: employeeData
                });
            }
        }

        // Bulk create employees
        const createResult = await Employee.bulkCreate(processedEmployees, institution_id, req.user.id);

        res.status(201).json(
            formatResponse(true, 'Excel import completed', {
                imported: createResult.created,
                validation_errors: validationResult.errors,
                processing_errors: processingErrors,
                creation_errors: createResult.errors || [],
                summary: {
                    total_rows: parseResult.totalRows,
                    valid_rows: validationResult.validData.length,
                    processed_rows: processedEmployees.length,
                    imported_employees: createResult.created ? createResult.created.length : 0,
                    validation_errors: validationResult.errors.length,
                    processing_errors: processingErrors.length,
                    creation_errors: createResult.errors ? createResult.errors.length : 0
                }
            })
        );
    } catch (error) {
        console.error('Upload employees Excel error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to import employees from Excel', null, [error.message])
        );
    }
};

/**
 * Download employee Excel template
 */
const downloadEmployeeTemplate = async (req, res) => {
    try {
        const workbook = generateEmployeeTemplate();

        // Generate buffer
        const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

        // Set headers for file download
        res.setHeader('Content-Disposition', 'attachment; filename="employee_import_template.xlsx"');
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Length', buffer.length);

        res.send(buffer);
    } catch (error) {
        console.error('Download template error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to generate template', null, [error.message])
        );
    }
};

/**
 * Preview Excel file before import
 */
const previewEmployeesExcel = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json(
                formatResponse(false, 'No file uploaded')
            );
        }

        // Parse Excel file
        const parseResult = parseExcelFile(req.file.path);

        if (!parseResult.success) {
            return res.status(400).json(
                formatResponse(false, 'Failed to parse Excel file', null, [parseResult.error])
            );
        }

        // Validate employee data
        const validationResult = validateEmployeeData(parseResult.data);

        // Return preview data (first 10 rows)
        const previewData = parseResult.data.slice(0, 10);

        res.json(
            formatResponse(true, 'Excel file preview generated', {
                headers: parseResult.headers,
                preview_data: previewData,
                validation_summary: validationResult.summary,
                validation_errors: validationResult.errors.slice(0, 20), // First 20 errors
                total_rows: parseResult.totalRows
            })
        );
    } catch (error) {
        console.error('Preview Excel error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to preview Excel file', null, [error.message])
        );
    }
};

module.exports = {
    createEmployee,
    getEmployees,
    getEmployeeById,
    updateEmployee,
    deleteEmployee,
    getEmployeesByDepartment,
    getEmployeesByPosition,
    getEmployeeStats,
    bulkCreateEmployees,
    generateEmployeeNumber,
    uploadEmployeesExcel,
    downloadEmployeeTemplate,
    previewEmployeesExcel
};
