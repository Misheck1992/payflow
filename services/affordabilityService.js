const { executeQuery } = require('../config/database');

class AffordabilityService {
    /**
     * Calculate employee affordability for deduction requests
     * @param {string} employeeId - Employee ID
     * @param {number} requestedAmount - Requested deduction amount
     * @returns {Object} Affordability assessment
     */
    static async calculateAffordability(employeeId, requestedAmount) {
        try {
            // Get employee salary information
            const employee = await this.getEmployeeSalaryInfo(employeeId);
            if (!employee) {
                throw new Error('Employee not found');
            }

            // Get existing deductions
            const existingDeductions = await this.getExistingDeductions(employeeId);
            
            // Calculate affordability
            const assessment = this.performAffordabilityCalculation(
                employee.basic_salary,
                existingDeductions.total_deductions,
                requestedAmount
            );

            return {
                employee: {
                    id: employee.id,
                    employee_number: employee.employee_number,
                    full_name: `${employee.first_name} ${employee.middle_name || ''} ${employee.last_name}`.trim(),
                    employer_name: employee.employer_name
                },
                salary_info: {
                    basic_salary: parseFloat(employee.basic_salary),
                    monthly_salary: parseFloat(employee.basic_salary) // Assuming basic salary is monthly
                },
                existing_deductions: {
                    total_amount: parseFloat(existingDeductions.total_deductions),
                    count: existingDeductions.deduction_count,
                    details: existingDeductions.deduction_details
                },
                requested_deduction: {
                    amount: parseFloat(requestedAmount)
                },
                affordability_assessment: assessment,
                assessment_date: new Date().toISOString(),
                recommendation: this.generateRecommendation(assessment)
            };
        } catch (error) {
            throw error;
        }
    }

    /**
     * Get employee salary information
     * @param {string} employeeId - Employee ID
     * @returns {Object} Employee salary info
     */
    static async getEmployeeSalaryInfo(employeeId) {
        try {
            const query = `
                SELECT 
                    e.id,
                    e.employee_number,
                    e.first_name,
                    e.last_name,
                    e.middle_name,
                    e.basic_salary,
                    i.institution_name as employer_name
                FROM employees e
                LEFT JOIN institutions i ON e.institution_id = i.id
                WHERE e.id = ? AND e.employment_status = 'ACTIVE'
            `;
            
            const results = await executeQuery(query, [employeeId]);
            return results.length > 0 ? results[0] : null;
        } catch (error) {
            throw error;
        }
    }

    /**
     * Get existing deductions for an employee
     * @param {string} employeeId - Employee ID
     * @returns {Object} Existing deductions summary
     */
    static async getExistingDeductions(employeeId) {
        try {
            const query = `
                SELECT 
                    COUNT(*) as deduction_count,
                    COALESCE(SUM(dr.amount), 0) as total_deductions,
                    GROUP_CONCAT(
                        CONCAT(dr.deduction_type, ':', dr.amount, ':', i.institution_name)
                        SEPARATOR '|'
                    ) as deduction_details_raw
                FROM deduction_requests dr
                LEFT JOIN institutions i ON dr.institution_id = i.id
                WHERE dr.employee_id = ? 
                AND dr.request_status IN ('APPROVED', 'PROCESSED')
                AND (dr.end_date IS NULL OR dr.end_date >= CURDATE())
            `;
            
            const results = await executeQuery(query, [employeeId]);
            const result = results[0];
            
            // Parse deduction details
            let deduction_details = [];
            if (result.deduction_details_raw) {
                deduction_details = result.deduction_details_raw.split('|').map(detail => {
                    const [type, amount, institution] = detail.split(':');
                    return {
                        type,
                        amount: parseFloat(amount),
                        institution
                    };
                });
            }

            return {
                deduction_count: result.deduction_count,
                total_deductions: result.total_deductions,
                deduction_details
            };
        } catch (error) {
            throw error;
        }
    }

    /**
     * Perform affordability calculation
     * @param {number} basicSalary - Employee basic salary
     * @param {number} existingDeductions - Total existing deductions
     * @param {number} requestedAmount - Requested deduction amount
     * @returns {Object} Affordability calculation results
     */
    static performAffordabilityCalculation(basicSalary, existingDeductions, requestedAmount) {
        const salary = parseFloat(basicSalary);
        const existing = parseFloat(existingDeductions);
        const requested = parseFloat(requestedAmount);

        // Calculate net salary after existing deductions
        const netSalaryAfterExisting = salary - existing;
        
        // Calculate net salary after new deduction
        const netSalaryAfterNew = salary - existing - requested;
        
        // Calculate percentages
        const existingDeductionPercentage = (existing / salary) * 100;
        const requestedDeductionPercentage = (requested / salary) * 100;
        const totalDeductionPercentage = ((existing + requested) / salary) * 100;
        
        // Available amount for deductions (assuming 40% of salary is safe limit)
        const safeDeductionLimit = salary * 0.40;
        const availableAmount = Math.max(0, safeDeductionLimit - existing);
        
        // Risk assessment
        let riskScore = 0;
        let riskLevel = 'LOW';
        let canAfford = true;
        
        if (totalDeductionPercentage > 60) {
            riskScore = 90;
            riskLevel = 'VERY_HIGH';
            canAfford = false;
        } else if (totalDeductionPercentage > 50) {
            riskScore = 75;
            riskLevel = 'HIGH';
            canAfford = false;
        } else if (totalDeductionPercentage > 40) {
            riskScore = 60;
            riskLevel = 'MEDIUM';
            canAfford = true; // Borderline
        } else if (totalDeductionPercentage > 25) {
            riskScore = 35;
            riskLevel = 'LOW';
            canAfford = true;
        } else {
            riskScore = 15;
            riskLevel = 'VERY_LOW';
            canAfford = true;
        }

        // Adjust affordability based on available amount
        if (requested > availableAmount) {
            canAfford = false;
            riskScore = Math.max(riskScore, 70);
        }

        return {
            basic_salary: salary,
            existing_deductions: existing,
            requested_amount: requested,
            total_deductions: existing + requested,
            net_salary_current: netSalaryAfterExisting,
            net_salary_after_deduction: netSalaryAfterNew,
            existing_deduction_percentage: Math.round(existingDeductionPercentage * 100) / 100,
            requested_deduction_percentage: Math.round(requestedDeductionPercentage * 100) / 100,
            total_deduction_percentage: Math.round(totalDeductionPercentage * 100) / 100,
            safe_deduction_limit: safeDeductionLimit,
            available_amount: availableAmount,
            can_afford: canAfford,
            risk_score: riskScore,
            risk_level: riskLevel,
            assessment_result: canAfford ? 'APPROVED' : 'REJECTED'
        };
    }

    /**
     * Generate recommendation based on affordability assessment
     * @param {Object} assessment - Affordability assessment
     * @returns {string} Recommendation text
     */
    static generateRecommendation(assessment) {
        if (assessment.can_afford) {
            if (assessment.risk_level === 'VERY_LOW') {
                return 'Employee has excellent affordability. Deduction can be approved without concerns.';
            } else if (assessment.risk_level === 'LOW') {
                return 'Employee has good affordability. Deduction can be approved with minimal risk.';
            } else if (assessment.risk_level === 'MEDIUM') {
                return 'Employee has moderate affordability. Consider monitoring payment performance closely.';
            }
        } else {
            if (assessment.total_deduction_percentage > 60) {
                return 'Employee has excessive deduction burden. Recommend reducing existing deductions before approving new ones.';
            } else if (assessment.requested_amount > assessment.available_amount) {
                return `Employee can only afford ${assessment.available_amount.toFixed(2)} based on safe deduction limits. Consider reducing the requested amount.`;
            } else {
                return 'Employee cannot afford the requested deduction amount. Consider alternative payment arrangements.';
            }
        }
    }

    /**
     * Get affordability statistics for an institution
     * @param {string} institutionId - Institution ID
     * @param {boolean} isRequester - Whether institution is requester or employer
     * @returns {Object} Affordability statistics
     */
    static async getAffordabilityStats(institutionId, isRequester = true) {
        try {
            const whereClause = isRequester ? 'dr.institution_id' : 'dr.employer_institution_id';
            
            const query = `
                SELECT 
                    COUNT(*) as total_assessments,
                    AVG(aa.affordability_percentage) as avg_affordability,
                    COUNT(CASE WHEN aa.assessment_result = 'APPROVED' THEN 1 END) as approved_count,
                    COUNT(CASE WHEN aa.assessment_result = 'REJECTED' THEN 1 END) as rejected_count,
                    AVG(aa.risk_score) as avg_risk_score,
                    SUM(aa.requested_amount) as total_requested_amount,
                    SUM(CASE WHEN aa.assessment_result = 'APPROVED' THEN aa.requested_amount ELSE 0 END) as total_approved_amount
                FROM affordability_assessments aa
                LEFT JOIN deduction_requests dr ON aa.employee_id = dr.employee_id
                WHERE ${whereClause} = ?
                AND aa.assessment_date >= DATE_SUB(NOW(), INTERVAL 30 DAY)
            `;
            
            const results = await executeQuery(query, [institutionId]);
            return results[0];
        } catch (error) {
            // Return default stats if table doesn't exist or no data
            return {
                total_assessments: 0,
                avg_affordability: 0,
                approved_count: 0,
                rejected_count: 0,
                avg_risk_score: 0,
                total_requested_amount: 0,
                total_approved_amount: 0
            };
        }
    }

    /**
     * Save affordability assessment to database (optional)
     * @param {Object} assessment - Affordability assessment
     * @returns {boolean} Success status
     */
    static async saveAssessment(assessment) {
        try {
            // This would save to affordability_assessments table if needed
            // For now, we'll just return true as assessments are calculated on-demand
            return true;
        } catch (error) {
            throw error;
        }
    }
}

module.exports = AffordabilityService;
