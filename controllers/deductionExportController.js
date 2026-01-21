const XLSX = require('xlsx');
const moment = require('moment');
const { executeQuery } = require('../config/database');
const { formatResponse } = require('../utils/helpers');

// Export deduction requests to Excel for employers
const exportDeductionRequestsExcel = async (req, res) => {
    try {
        const institutionId = req.user.institution_id;
        
        // Get all deduction requests for this employer institution
        const query = `
            SELECT 
                dr.request_number,
                e.employee_number,
                CONCAT(e.first_name, ' ', e.last_name) as employee_name,
                dr.deduction_type,
                dr.amount,
                dr.start_date as invoice_date,
                dr.end_date,
                dr.number_of_installments,
                dr.remaining_installments,
                dr.request_status,
                dr.reason,
                dr.external_reference,
                dr.is_reservation,
                requester.institution_name as requester_name,
                dr.requested_at,
                dr.approved_at
            FROM deduction_requests dr
            LEFT JOIN employees e ON dr.employee_id = e.id
            LEFT JOIN institutions requester ON dr.institution_id = requester.id
            WHERE dr.employer_institution_id = ?
            AND dr.request_status IN ('APPROVED', 'PROCESSED')
            ORDER BY dr.requested_at DESC
        `;

        const deductionRequests = await executeQuery(query, [institutionId]);

        if (deductionRequests.length === 0) {
            return res.status(404).json(
                formatResponse(false, 'No deduction requests found for export')
            );
        }

        // Format data for Excel export
        const excelData = deductionRequests.map(request => ({
            'Request Number': request.request_number,
            'Employee Number': request.employee_number,
            'Employee Name': request.employee_name,
            'Deduction Type': request.deduction_type,
            'Amount (MWK)': parseFloat(request.amount).toLocaleString('en-MW'),
            'Invoice Date': moment(request.invoice_date).format('YYYY-MM-DD'),
            'End Date': request.end_date ? moment(request.end_date).format('YYYY-MM-DD') : '',
            'Installments': request.number_of_installments || '',
            'Remaining': request.remaining_installments || '',
            'Status': request.request_status,
            'Is Reservation': request.is_reservation === 'Yes' ? 'Yes' : 'No',
            'Reason': request.reason || '',
            'External Reference': request.external_reference || '',
            'Requester': request.requester_name,
            'Requested Date': moment(request.requested_at).format('YYYY-MM-DD HH:mm:ss'),
            'Approved Date': request.approved_at ? moment(request.approved_at).format('YYYY-MM-DD HH:mm:ss') : ''
        }));

        // Create workbook and worksheet
        const workbook = XLSX.utils.book_new();
        const worksheet = XLSX.utils.json_to_sheet(excelData);

        // Set column widths
        const columnWidths = [
            { wch: 15 }, // Request Number
            { wch: 15 }, // Employee Number
            { wch: 25 }, // Employee Name
            { wch: 18 }, // Deduction Type
            { wch: 15 }, // Amount
            { wch: 12 }, // Invoice Date
            { wch: 12 }, // End Date
            { wch: 12 }, // Installments
            { wch: 10 }, // Remaining
            { wch: 12 }, // Status
            { wch: 12 }, // Is Reservation
            { wch: 30 }, // Reason
            { wch: 20 }, // External Reference
            { wch: 25 }, // Requester
            { wch: 20 }, // Requested Date
            { wch: 20 }  // Approved Date
        ];
        worksheet['!cols'] = columnWidths;

        // Add worksheet to workbook
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Deduction Requests');

        // Generate filename with timestamp
        const timestamp = moment().format('YYYY-MM-DD_HH-mm-ss');
        const filename = `Deduction_Requests_${timestamp}.xlsx`;

        // Set response headers for file download
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

        // Write workbook to response
        const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
        res.send(buffer);

    } catch (error) {
        console.error('Export deduction requests error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to export deduction requests', null, [error.message])
        );
    }
};

// Get deduction requests summary for export preview
const getDeductionRequestsSummary = async (req, res) => {
    try {
        const institutionId = req.user.institution_id;
        
        const query = `
            SELECT 
                COUNT(*) as total_requests,
                COUNT(CASE WHEN dr.request_status = 'APPROVED' THEN 1 END) as approved_requests,
                COUNT(CASE WHEN dr.request_status = 'PROCESSED' THEN 1 END) as processed_requests,
                SUM(CASE WHEN dr.request_status IN ('APPROVED', 'PROCESSED') THEN dr.amount ELSE 0 END) as total_amount,
                COUNT(CASE WHEN dr.is_reservation = 'Yes' THEN 1 END) as reservation_requests,
                MIN(dr.requested_at) as earliest_request,
                MAX(dr.requested_at) as latest_request
            FROM deduction_requests dr
            WHERE dr.employer_institution_id = ?
            AND dr.request_status IN ('APPROVED', 'PROCESSED')
        `;

        const summary = await executeQuery(query, [institutionId]);

        res.json(
            formatResponse(true, 'Deduction requests summary retrieved successfully', {
                summary: summary[0],
                export_ready: summary[0].total_requests > 0
            })
        );
    } catch (error) {
        console.error('Get deduction requests summary error:', error);
        res.status(500).json(
            formatResponse(false, 'Failed to get deduction requests summary', null, [error.message])
        );
    }
};

module.exports = {
    exportDeductionRequestsExcel,
    getDeductionRequestsSummary
};
