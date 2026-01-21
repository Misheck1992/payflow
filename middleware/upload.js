const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Create uploads directory if it doesn't exist
const uploadsDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
}

// Configure multer for file uploads
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadsDir);
    },
    filename: (req, file, cb) => {
        // Generate unique filename
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const extension = path.extname(file.originalname);
        cb(null, file.fieldname + '-' + uniqueSuffix + extension);
    }
});

// File filter for Excel files
const fileFilter = (req, file, cb) => {
    const allowedMimes = [
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/vnd.ms-excel.sheet.macroEnabled.12'
    ];
    
    const allowedExtensions = ['.xls', '.xlsx', '.xlsm'];
    const fileExtension = path.extname(file.originalname).toLowerCase();
    
    if (allowedMimes.includes(file.mimetype) || allowedExtensions.includes(fileExtension)) {
        cb(null, true);
    } else {
        cb(new Error('Only Excel files (.xls, .xlsx, .xlsm) are allowed'), false);
    }
};

// Configure upload middleware
const upload = multer({
    storage: storage,
    fileFilter: fileFilter,
    limits: {
        fileSize: 10 * 1024 * 1024, // 10MB limit
        files: 1 // Only one file at a time
    }
});

// Middleware to handle upload errors
const handleUploadError = (error, req, res, next) => {
    if (error instanceof multer.MulterError) {
        if (error.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({
                success: false,
                message: 'File too large. Maximum size is 10MB.',
                timestamp: new Date().toISOString()
            });
        }
        if (error.code === 'LIMIT_FILE_COUNT') {
            return res.status(400).json({
                success: false,
                message: 'Too many files. Only one file is allowed.',
                timestamp: new Date().toISOString()
            });
        }
        if (error.code === 'LIMIT_UNEXPECTED_FILE') {
            return res.status(400).json({
                success: false,
                message: 'Unexpected file field.',
                timestamp: new Date().toISOString()
            });
        }
    }
    
    if (error.message === 'Only Excel files (.xls, .xlsx, .xlsm) are allowed') {
        return res.status(400).json({
            success: false,
            message: error.message,
            timestamp: new Date().toISOString()
        });
    }
    
    return res.status(500).json({
        success: false,
        message: 'File upload failed',
        error: error.message,
        timestamp: new Date().toISOString()
    });
};

// Clean up uploaded file
const cleanupFile = (filePath) => {
    try {
        if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
        }
    } catch (error) {
        console.error('Error cleaning up file:', error);
    }
};

// Middleware to clean up file after processing
const cleanupMiddleware = (req, res, next) => {
    const originalSend = res.send;
    
    res.send = function(data) {
        // Clean up uploaded file after response is sent
        if (req.file && req.file.path) {
            setTimeout(() => {
                cleanupFile(req.file.path);
            }, 1000); // Delay to ensure response is sent
        }
        
        originalSend.call(this, data);
    };
    
    next();
};

module.exports = {
    upload,
    handleUploadError,
    cleanupFile,
    cleanupMiddleware
};
