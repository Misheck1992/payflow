# PayFlow Malawi - Payroll Deduction Management System

A comprehensive payroll deduction management system designed to facilitate payroll deductions between employers, SACCOs (Savings and Credit Cooperative Organizations), and financial institutions in Malawi.

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Technology Stack](#technology-stack)
- [Project Structure](#project-structure)
- [Requirements](#requirements)
- [Installation](#installation)
- [Configuration](#configuration)
- [Database Setup](#database-setup)
- [Running the Application](#running-the-application)
- [API Documentation](#api-documentation)
- [Deployment](#deployment)
- [Security](#security)

---

## Overview

PayFlow Malawi manages the entire lifecycle of deduction requests, processing, and validation with a multi-tenant architecture supporting different institution types.

### Key Business Objectives

- Enable SACCOs and financial institutions to request payroll deductions from employers
- Provide employers with a platform to manage and approve/reject deduction requests
- Support affordability assessments for employees before deductions
- Track deduction requests through multiple workflow states
- Generate comprehensive reports and analytics
- Maintain audit trails for compliance

### Supported Institution Types

| Type | Code | Description |
|------|------|-------------|
| Employer | EMPLOYER | Organizations with employees on payroll |
| SACCO | SACCO | Savings and Credit Cooperative Organizations |
| Financial Institution | FINANCIAL_INSTITUTION | Banks and lending institutions |
| Hybrid | HYBRID | Organizations with multiple roles |

### Institution Status

| Status | Description |
|--------|-------------|
| PENDING | Newly created, awaiting approval |
| ACTIVE | Approved and operational |
| SUSPENDED | Temporarily disabled |
| TERMINATED | Permanently disabled |

---

## Features

- **Multi-tenant Architecture** - Complete data isolation between institutions
- **Role-Based Access Control** - Granular permission management
- **Employee Management** - Full employee lifecycle with bulk import support
- **Deduction Request Workflow** - Complete request-approval-processing cycle
- **Affordability Assessment** - Risk scoring and lending recommendations
- **Batch Processing** - Scheduled deduction processing
- **Audit Trail** - Complete change history tracking
- **API Rate Limiting** - Protection against abuse
- **JWT Authentication** - Secure token-based auth

---

## Technology Stack

| Category | Technology | Version |
|----------|------------|---------|
| Runtime | Node.js | 14+ |
| Framework | Express.js | 5.1.0 |
| Database | MySQL | 8.0+ |
| Authentication | JWT (jsonwebtoken) | 9.0.2 |
| Password Hashing | bcryptjs | 3.0.2 |
| Validation | express-validator | 7.2.1 |
| File Upload | multer | 2.0.2 |
| Excel Processing | xlsx | 0.18.5 |
| Security | helmet, cors, express-rate-limit | Latest |

---

## Project Structure

```
Payflow/
├── config/
│   └── database.js              # MySQL connection configuration
├── middleware/
│   ├── auth.js                  # JWT authentication & authorization
│   ├── validation.js            # Input validation rules
│   └── upload.js                # File upload middleware
├── models/
│   ├── Institution.js           # Institution CRUD operations
│   ├── User.js                  # User authentication & management
│   ├── Role.js                  # Role-based access control
│   ├── Employee.js              # Employee records management
│   ├── Department.js            # Department management
│   ├── Position.js              # Job positions/designations
│   ├── DeductionRequest.js      # Deduction request management
│   ├── DeductionProcessing.js   # Batch processing operations
│   ├── DeductionFile.js         # File upload management
│   ├── Batch.js                 # Batch processing records
│   └── EmployerPayment.js       # Payment tracking
├── controllers/
│   ├── institutionController.js
│   ├── authController.js
│   ├── userController.js
│   ├── employeeController.js
│   ├── departmentController.js
│   ├── positionController.js
│   ├── roleController.js
│   ├── deductionRequestController.js
│   ├── deductionProcessingRecordsController.js
│   ├── deductionApprovalController.js
│   ├── superAdminController.js
│   ├── superAdminDeductionController.js
│   ├── employerStatsController.js
│   ├── saccoStatsController.js
│   ├── hubStatsController.js
│   └── scheduledProcessingController.js
├── services/
│   ├── affordabilityService.js  # Affordability calculations
│   ├── employeeSearchService.js # Employee search functionality
│   ├── permissionService.js     # Access control logic
│   └── roleSeederService.js     # Default role initialization
├── routes/
│   ├── institutions.js
│   ├── auth.js
│   ├── users.js
│   ├── employees.js
│   ├── departments.js
│   ├── positions.js
│   ├── roles.js
│   ├── deductionRequests.js
│   ├── deductionProcessing.js
│   ├── roleManagement.js
│   ├── superAdmin.js
│   ├── hub.js
│   ├── employerStats.js
│   └── saccoStats.js
├── utils/
│   └── helpers.js               # Utility functions
├── public/
│   └── index.html               # Web interface
├── uploads/                     # File upload storage
├── app.js                       # Application entry point
├── package.json                 # Dependencies
├── .env                         # Environment configuration
└── payflow.sql                  # Database schema
```

---

## Requirements

### System Requirements

- **Node.js** v14.0.0 or higher
- **npm** v6.0.0 or higher
- **MySQL** v8.0 or higher
- **RAM** 512MB minimum (1GB+ recommended)
- **Disk** 500MB minimum for application

### Production Requirements

- SSL/TLS certificate for HTTPS
- Process manager (PM2 recommended)
- Reverse proxy (Nginx/Apache)
- Backup solution for database

---

## Installation

### 1. Clone the Repository

```bash
git clone https://github.com/your-username/payflow.git
cd payflow
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Create Environment File

```bash
cp .env.example .env
```

Edit `.env` with your configuration (see [Configuration](#configuration) section).

---

## Configuration

### Environment Variables

Create a `.env` file in the project root:

```env
# Database Configuration
DB_HOST=localhost
DB_PORT=3306
DB_NAME=payflow
DB_USER=root
DB_PASSWORD=your_password

# Server Configuration
PORT=3000
NODE_ENV=development

# JWT Configuration
JWT_SECRET=your-super-secret-key-change-in-production
JWT_EXPIRES_IN=24h

# Security
BCRYPT_ROUNDS=12

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100

# CORS
CORS_ORIGIN=http://localhost:3000
```

### Production Configuration Checklist

- [ ] Set `NODE_ENV=production`
- [ ] Use strong, unique `JWT_SECRET`
- [ ] Set secure database password
- [ ] Configure proper CORS origins
- [ ] Enable HTTPS
- [ ] Set up log rotation

---

## Database Setup

### 1. Create Database

```sql
CREATE DATABASE payflow CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

### 2. Import Schema

```bash
mysql -u root -p payflow < payflow.sql
```

### 3. Verify Installation

```bash
mysql -u root -p -e "USE payflow; SHOW TABLES;"
```

### Core Database Tables

| Table | Description |
|-------|-------------|
| `institutions` | Organization records (employers, SACCOs, FIs) |
| `users` | System users with authentication |
| `roles` | Role definitions with permissions |
| `employees` | Employee master records |
| `departments` | Organizational departments |
| `positions` | Job positions/designations |
| `deduction_requests` | Deduction request records |
| `deduction_processing` | Batch processing records |
| `institution_members` | SACCO membership records |
| `affordability_assessments` | Lending assessments |
| `audit_trail` | Change history |

---

## Running the Application

### Development Mode

```bash
npm run dev
```

This starts the server with nodemon for auto-reload on file changes.

### Production Mode

```bash
npm start
```

### Verify Application

```bash
curl http://localhost:3000/health
```

Expected response:
```json
{
  "status": "OK",
  "timestamp": "2025-01-15T10:30:00.000Z"
}
```

---

## API Documentation

### Base URL

```
http://localhost:3000/api
```

### Authentication

All protected endpoints require a JWT token in the Authorization header:

```
Authorization: Bearer <token>
```

### Main Endpoints

#### Authentication

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/register` | Register new user |
| POST | `/api/auth/login` | User login |
| POST | `/api/auth/refresh` | Refresh token |

#### Institutions

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/institutions` | List all institutions |
| POST | `/api/institutions` | Create institution |
| GET | `/api/institutions/:id` | Get institution by ID |
| GET | `/api/institutions/code/:code` | Get institution by code |
| PUT | `/api/institutions/:id` | Update institution |
| DELETE | `/api/institutions/:id` | Delete institution |
| GET | `/api/institutions/stats` | Get statistics |

#### Employees

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/employees` | List employees |
| POST | `/api/employees` | Create employee |
| POST | `/api/employees/bulk` | Bulk import employees |
| GET | `/api/employees/template` | Download Excel template |
| POST | `/api/employees/upload` | Upload employee Excel |
| GET | `/api/employees/:id` | Get employee details |
| PUT | `/api/employees/:id` | Update employee |
| DELETE | `/api/employees/:id` | Delete employee |

#### Deduction Requests

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/deduction-requests` | List sent requests |
| GET | `/api/deduction-requests/received` | List received requests |
| POST | `/api/deduction-requests` | Create deduction request |
| POST | `/api/deduction-requests/affordability` | Calculate affordability |
| GET | `/api/deduction-requests/search/employees` | Search employees |
| PUT | `/api/deduction-requests/:id` | Update request |
| DELETE | `/api/deduction-requests/:id` | Cancel request |

#### Deduction Processing

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/deduction-processing` | List processing records |
| POST | `/api/deduction-processing` | Start batch processing |
| PUT | `/api/deduction-processing/:id` | Update processing status |

#### Departments

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/departments` | List departments |
| POST | `/api/departments` | Create department |
| GET | `/api/departments/:id` | Get department |
| PUT | `/api/departments/:id` | Update department |
| DELETE | `/api/departments/:id` | Delete department |

#### Positions

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/positions` | List positions |
| POST | `/api/positions` | Create position |
| GET | `/api/positions/:id` | Get position |
| PUT | `/api/positions/:id` | Update position |
| DELETE | `/api/positions/:id` | Delete position |

#### Super Admin

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/super-admin/institutions` | Create institution |
| GET | `/api/super-admin/institutions` | Get all institutions |
| GET | `/api/super-admin/dashboard/stats` | System dashboard stats |
| PUT | `/api/super-admin/institutions/:id` | Update institution |
| DELETE | `/api/super-admin/institutions/:id` | Delete institution |

### Response Format

All API responses follow this structure:

```json
{
  "success": true,
  "message": "Operation successful",
  "timestamp": "2025-01-15T10:30:00.000Z",
  "data": { }
}
```

### Pagination

Paginated endpoints support these query parameters:

| Parameter | Default | Description |
|-----------|---------|-------------|
| `page` | 1 | Page number |
| `limit` | 10 | Items per page |

Response includes pagination metadata:

```json
{
  "data": [...],
  "total": 100,
  "page": 1,
  "limit": 10,
  "pages": 10
}
```

### API Usage Examples

#### Create Institution
```bash
curl -X POST http://localhost:3000/api/institutions \
  -H "Content-Type: application/json" \
  -d '{
    "institution_name": "Example SACCO",
    "institution_type": "SACCO",
    "contact_email": "info@example.mw",
    "contact_phone": "+265999123456"
  }'
```

#### Get All Institutions
```bash
curl http://localhost:3000/api/institutions
```

#### Login
```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "username": "admin",
    "password": "password123"
  }'
```

---

## Deployment

### Deployment Flow

```
Development (Local)
       |
       v
Git Push to Repository
       |
       v
Pull to Server
       |
       v
Install Dependencies (npm install)
       |
       v
Run Migrations (if any)
       |
       v
Restart Application (PM2/systemd)
```

### Production Deployment with PM2

#### 1. Install PM2 Globally

```bash
npm install -g pm2
```

#### 2. Create PM2 Ecosystem File

Create `ecosystem.config.js`:

```javascript
module.exports = {
  apps: [{
    name: 'payflow',
    script: 'app.js',
    instances: 'max',
    exec_mode: 'cluster',
    env: {
      NODE_ENV: 'development'
    },
    env_production: {
      NODE_ENV: 'production'
    },
    error_file: './logs/error.log',
    out_file: './logs/output.log',
    merge_logs: true,
    time: true
  }]
};
```

#### 3. Start Application

```bash
pm2 start ecosystem.config.js --env production
```

#### 4. Enable Startup Script

```bash
pm2 startup
pm2 save
```

### Nginx Reverse Proxy Configuration

```nginx
server {
    listen 80;
    server_name payflow.example.com;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
```

### SSL with Let's Encrypt

```bash
sudo certbot --nginx -d payflow.example.com
```

### Docker Deployment (Alternative)

Create `Dockerfile`:

```dockerfile
FROM node:18-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --only=production

COPY . .

EXPOSE 3000

CMD ["node", "app.js"]
```

Create `docker-compose.yml`:

```yaml
version: '3.8'

services:
  app:
    build: .
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - DB_HOST=db
    depends_on:
      - db
    restart: unless-stopped

  db:
    image: mysql:8.0
    environment:
      MYSQL_ROOT_PASSWORD: ${DB_PASSWORD}
      MYSQL_DATABASE: payflow
    volumes:
      - mysql_data:/var/lib/mysql
      - ./payflow.sql:/docker-entrypoint-initdb.d/init.sql
    restart: unless-stopped

volumes:
  mysql_data:
```

Run with:
```bash
docker-compose up -d
```

---

## Security

### Implemented Security Features

| Feature | Implementation |
|---------|---------------|
| Authentication | JWT tokens with expiration |
| Password Security | bcrypt hashing (12 rounds) |
| HTTP Headers | Helmet.js security headers |
| CORS | Configurable origin whitelist |
| Rate Limiting | 100 requests/15 min per IP |
| Input Validation | express-validator |
| SQL Injection | Parameterized queries |
| Account Locking | After failed login attempts |
| Audit Trail | All changes logged |

### Security Recommendations

1. **Always use HTTPS in production**
2. **Change default JWT secret**
3. **Use strong database passwords**
4. **Enable database SSL**
5. **Regular security updates**
6. **Implement backup strategy**
7. **Monitor error logs**
8. **Set up intrusion detection**

---

## Troubleshooting

### Common Issues

**Database Connection Failed**
```
Error: connect ECONNREFUSED 127.0.0.1:3306
```
Solution: Ensure MySQL is running and credentials are correct in `.env`

**Port Already in Use**
```
Error: listen EADDRINUSE: address already in use :::3000
```
Solution: Change PORT in `.env` or kill the process using port 3000

**JWT Token Expired**
```
{ "success": false, "message": "Token expired" }
```
Solution: Refresh token or login again

---

## Future Enhancements

- [ ] Real-time notifications (email, SMS)
- [ ] Mobile app support
- [ ] Advanced reporting and analytics
- [ ] Payment integration (bank transfers)
- [ ] Mobile money integration (MTN, Airtel)
- [ ] Scheduled batch processing automation
- [ ] Machine learning for affordability predictions
- [ ] API documentation (Swagger/OpenAPI)
- [ ] Integration webhooks for external systems
- [ ] Audit report generation
- [ ] Multi-factor authentication (MFA)
- [ ] Role-based dashboard customization

---

## License

This project is proprietary software. All rights reserved.

---

## Support

For technical support, please contact the development team.
