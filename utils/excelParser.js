const XLSX = require('xlsx');
const path = require('path');

/**
 * Parse Excel file and convert to JSON
 */
const parseExcelFile = (filePath, sheetName = null) => {
    try {
        // Read the Excel file
        const workbook = XLSX.readFile(filePath);
        
        // Get sheet name (use first sheet if not specified)
        const sheet = sheetName || workbook.SheetNames[0];
        
        if (!workbook.Sheets[sheet]) {
            throw new Error(`Sheet "${sheet}" not found in Excel file`);
        }
        
        // Convert sheet to JSON
        const jsonData = XLSX.utils.sheet_to_json(workbook.Sheets[sheet], {
            header: 1, // Use first row as header
            defval: null // Default value for empty cells
        });
        
        if (jsonData.length === 0) {
            throw new Error('Excel file is empty');
        }
        
        // Extract headers and data
        const headers = jsonData[0];
        const rows = jsonData.slice(1);
        
        // Convert to array of objects
        const data = rows.map((row, index) => {
            const obj = {};
            headers.forEach((header, colIndex) => {
                if (header) {
                    obj[header.toString().trim()] = row[colIndex] || null;
                }
            });
            obj._rowNumber = index + 2; // Excel row number (accounting for header)
            return obj;
        });
        
        return {
            success: true,
            data: data.filter(row => Object.keys(row).length > 1), // Remove empty rows
            headers,
            totalRows: rows.length
        };
    } catch (error) {
        return {
            success: false,
            error: error.message,
            data: [],
            headers: [],
            totalRows: 0
        };
    }
};

/**
 * Validate employee data from Excel
 */
const validateEmployeeData = (data, requiredFields = []) => {
    const errors = [];
    const validData = [];
    
    // Default required fields for employees
    const defaultRequired = ['first_name', 'last_name', 'employment_date'];
    const required = requiredFields.length > 0 ? requiredFields : defaultRequired;
    
    data.forEach((row, index) => {
        const rowErrors = [];
        const rowNumber = row._rowNumber || index + 1;
        
        // Check required fields
        required.forEach(field => {
            if (!row[field] || row[field].toString().trim() === '') {
                rowErrors.push(`${field} is required`);
            }
        });
        
        // Validate email format if provided
        if (row.email && row.email.trim() !== '') {
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(row.email.trim())) {
                rowErrors.push('Invalid email format');
            }
        }
        
        // Validate phone number format if provided
        if (row.phone_number && row.phone_number.toString().trim() !== '') {
            const phoneRegex = /^[\+]?[0-9\-\(\)\s]+$/;
            if (!phoneRegex.test(row.phone_number.toString().trim())) {
                rowErrors.push('Invalid phone number format');
            }
        }
        
        // Validate date fields
        const dateFields = ['date_of_birth', 'employment_date', 'contract_start_date', 'contract_end_date'];
        dateFields.forEach(field => {
            if (row[field] && row[field] !== null) {
                const date = new Date(row[field]);
                if (isNaN(date.getTime())) {
                    rowErrors.push(`Invalid date format for ${field}`);
                } else {
                    // Convert to YYYY-MM-DD format
                    row[field] = date.toISOString().split('T')[0];
                }
            }
        });
        
        // Validate gender
        if (row.gender && row.gender.trim() !== '') {
            const validGenders = ['MALE', 'FEMALE', 'OTHER'];
            if (!validGenders.includes(row.gender.toString().toUpperCase())) {
                rowErrors.push('Gender must be MALE, FEMALE, or OTHER');
            } else {
                row.gender = row.gender.toString().toUpperCase();
            }
        }
        
        // Validate employment status
        if (row.employment_status && row.employment_status.trim() !== '') {
            const validStatuses = ['ACTIVE', 'INACTIVE', 'TERMINATED', 'ON_LEAVE'];
            if (!validStatuses.includes(row.employment_status.toString().toUpperCase())) {
                rowErrors.push('Employment status must be ACTIVE, INACTIVE, TERMINATED, or ON_LEAVE');
            } else {
                row.employment_status = row.employment_status.toString().toUpperCase();
            }
        } else {
            row.employment_status = 'ACTIVE'; // Default status
        }
        
        // Validate marital status
        if (row.marital_status && row.marital_status.trim() !== '') {
            const validMaritalStatuses = ['SINGLE', 'MARRIED', 'DIVORCED', 'WIDOWED'];
            if (!validMaritalStatuses.includes(row.marital_status.toString().toUpperCase())) {
                rowErrors.push('Marital status must be SINGLE, MARRIED, DIVORCED, or WIDOWED');
            } else {
                row.marital_status = row.marital_status.toString().toUpperCase();
            }
        }
        
        // Validate salary (if provided)
        if (row.basic_salary && row.basic_salary !== null) {
            const salary = parseFloat(row.basic_salary);
            if (isNaN(salary) || salary < 0) {
                rowErrors.push('Basic salary must be a valid positive number');
            } else {
                row.basic_salary = salary;
            }
        }
        
        // Clean up string fields
        const stringFields = [
            'first_name', 'last_name', 'middle_name', 'employee_number',
            'national_id', 'passport_number', 'phone_number', 'email',
            'physical_address', 'postal_address', 'emergency_contact_name',
            'emergency_contact_phone', 'employee_type', 'bank_name',
            'bank_account_number', 'bank_branch', 'tax_number', 'pension_number'
        ];
        
        stringFields.forEach(field => {
            if (row[field] && typeof row[field] === 'string') {
                row[field] = row[field].trim();
                if (row[field] === '') {
                    row[field] = null;
                }
            }
        });
        
        if (rowErrors.length > 0) {
            errors.push({
                row: rowNumber,
                errors: rowErrors,
                data: row
            });
        } else {
            validData.push(row);
        }
    });
    
    return {
        validData,
        errors,
        summary: {
            total: data.length,
            valid: validData.length,
            invalid: errors.length
        }
    };
};

/**
 * Generate Excel template for employee import
 */
const generateEmployeeTemplate = () => {
    const headers = [
        'employee_number', 'first_name', 'last_name', 'middle_name',
        'national_id', 'passport_number', 'date_of_birth', 'gender',
        'marital_status', 'phone_number', 'email', 'physical_address',
        'postal_address', 'emergency_contact_name', 'emergency_contact_phone',
        'department_code', 'position_code', 'employment_date',
        'contract_start_date', 'contract_end_date', 'employee_type',
        'employment_status', 'basic_salary', 'bank_name', 'bank_account_number',
        'bank_branch', 'tax_number', 'pension_number'
    ];
    
    const sampleData = [
        {
            employee_number: 'EMP001',
            first_name: 'John',
            last_name: 'Doe',
            middle_name: 'Smith',
            national_id: '123456789',
            passport_number: 'P123456',
            date_of_birth: '1990-01-15',
            gender: 'MALE',
            marital_status: 'MARRIED',
            phone_number: '+265888123456',
            email: 'john.doe@example.com',
            physical_address: '123 Main Street, Lilongwe',
            postal_address: 'P.O. Box 123, Lilongwe',
            emergency_contact_name: 'Jane Doe',
            emergency_contact_phone: '+265888654321',
            department_code: 'HR',
            position_code: 'HR001',
            employment_date: '2024-01-01',
            contract_start_date: '2024-01-01',
            contract_end_date: '2025-12-31',
            employee_type: 'PERMANENT',
            employment_status: 'ACTIVE',
            basic_salary: 500000,
            bank_name: 'Standard Bank',
            bank_account_number: '1234567890',
            bank_branch: 'Lilongwe Branch',
            tax_number: 'TAX123456',
            pension_number: 'PEN123456'
        }
    ];
    
    // Create workbook
    const wb = XLSX.utils.book_new();
    
    // Create worksheet with headers and sample data
    const ws = XLSX.utils.json_to_sheet(sampleData, { header: headers });
    
    // Add worksheet to workbook
    XLSX.utils.book_append_sheet(wb, ws, 'Employee Template');
    
    return wb;
};

module.exports = {
    parseExcelFile,
    validateEmployeeData,
    generateEmployeeTemplate
};
