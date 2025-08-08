# Purchase Approval System

A comprehensive ERP-like platform for managing purchase requests and approvals built with the MERN stack (MongoDB, Express.js, React.js, Node.js).

## Features

### 🔐 Authentication & Authorization
- **Role-based access control** with 5 user roles: Employee, Manager, Finance, Procurement, Admin
- **JWT-based authentication** with secure token management
- **Permission-based actions** - users can only perform actions they're authorized for
- **Password security** with bcrypt hashing and password change tracking

### 📋 Purchase Request Workflow
- **Multi-step approval process** based on request amount:
  - ≤ $1,000: Manager approval only
  - $1,001 - $5,000: Manager + Finance approval
  - > $5,000: Manager + Finance + Procurement approval
- **Status tracking** with complete audit trail
- **No step skipping** - strict workflow enforcement
- **Conditional updates** - requests can only be modified in certain statuses

### 📊 Dashboard & Analytics
- **Real-time metrics** with configurable time periods
- **Request status distribution** charts
- **Approval timeline** visualization
- **Department performance** tracking
- **Frequently requested items** analysis
- **Approval time metrics** (average, fastest, slowest)

### 👥 User Management
- **Complete user CRUD operations** (Admin only)
- **Department management**
- **User activation/deactivation**
- **Password reset functionality**
- **Profile management**

### 🔍 Request Management
- **Create, view, update, and delete** purchase requests
- **Multi-item support** per request
- **File attachments** support
- **Priority levels** (low, medium, high, urgent)
- **Budget code tracking**
- **Vendor information**
- **Due date management**

## Tech Stack

### Backend
- **Node.js** with Express.js framework
- **MongoDB** with Mongoose ODM
- **JWT** for authentication
- **bcryptjs** for password hashing
- **express-validator** for input validation
- **helmet** for security headers
- **cors** for cross-origin requests
- **morgan** for logging

### Frontend
- **React.js** with functional components and hooks
- **React Router** for navigation
- **React Query** for server state management
- **React Hook Form** for form handling
- **Tailwind CSS** for styling
- **Lucide React** for icons
- **Recharts** for data visualization
- **React Hot Toast** for notifications

## Prerequisites

- Node.js (v14 or higher)
- MongoDB (v4.4 or higher)
- npm or yarn package manager

## Installation

### 1. Clone the repository
```bash
git clone <repository-url>
cd purchase-approval-system
```

### 2. Install dependencies
```bash
# Install root dependencies
npm install

# Install all dependencies (backend + frontend)
npm run install-all
```

### 3. Environment Setup

#### Backend Environment
Create a `.env` file in the `backend` directory:
```env
NODE_ENV=development
PORT=5000
MONGODB_URI=mongodb://localhost:27017/purchase-approval-system
JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
JWT_EXPIRE=30d
BCRYPT_ROUNDS=12
```

#### Frontend Environment
Create a `.env` file in the `frontend` directory:
```env
REACT_APP_API_URL=http://localhost:5000/api
```

### 4. Database Setup
Make sure MongoDB is running on your system. The application will automatically create the database and collections on first run.

### 5. Start the application

#### Development Mode (Both backend and frontend)
```bash
npm run dev
```

#### Production Mode
```bash
# Build frontend
npm run build

# Start backend
npm start
```

The application will be available at:
- Frontend: http://localhost:3000
- Backend API: http://localhost:5000

## API Documentation

### Authentication Endpoints

#### POST /api/auth/register
Register a new user
```json
{
  "firstName": "John",
  "lastName": "Doe",
  "email": "john.doe@company.com",
  "password": "password123",
  "role": "employee",
  "department": "IT"
}
```

#### POST /api/auth/login
Login user
```json
{
  "email": "john.doe@company.com",
  "password": "password123"
}
```

#### GET /api/auth/me
Get current user information

#### POST /api/auth/change-password
Change user password
```json
{
  "currentPassword": "oldpassword",
  "newPassword": "newpassword123"
}
```

### Purchase Request Endpoints

#### POST /api/purchases
Create a new purchase request
```json
{
  "title": "Office Supplies Request",
  "description": "Request for office supplies including paper, pens, and notebooks",
  "justification": "Current office supplies are running low and needed for daily operations",
  "items": [
    {
      "name": "Printer Paper",
      "description": "A4 white printer paper",
      "quantity": 10,
      "unitPrice": 15.99,
      "category": "Office Supplies",
      "vendor": "Office Depot"
    }
  ],
  "priority": "medium",
  "dueDate": "2024-01-15",
  "budgetCode": "OFFICE-2024"
}
```

#### GET /api/purchases
Get all purchase requests (with filters)
```
GET /api/purchases?status=submitted&priority=high&page=1&limit=10
```

#### GET /api/purchases/:id
Get specific purchase request

#### PUT /api/purchases/:id
Update purchase request

#### POST /api/purchases/:id/submit
Submit request for approval

#### POST /api/purchases/:id/approve
Approve or reject request
```json
{
  "action": "approve",
  "comments": "Approved based on budget availability"
}
```

#### GET /api/purchases/approval-queue
Get requests pending approval by current user

### Dashboard Endpoints

#### GET /api/dashboard/overview
Get dashboard overview metrics
```
GET /api/dashboard/overview?period=30d&department=IT
```

#### GET /api/dashboard/frequently-requested-items
Get frequently requested items
```
GET /api/dashboard/frequently-requested-items?period=30d&limit=10
```

#### GET /api/dashboard/approval-timeline
Get approval timeline data
```
GET /api/dashboard/approval-timeline?period=30d&groupBy=day
```

### User Management Endpoints

#### GET /api/users
Get all users (Admin only)
```
GET /api/users?role=manager&department=IT&page=1&limit=10
```

#### PUT /api/users/:id
Update user (Admin only)

#### DELETE /api/users/:id
Deactivate user (Admin only)

#### POST /api/users/:id/reactivate
Reactivate user (Admin only)

## User Roles and Permissions

### Employee
- Create purchase requests
- View own requests
- Update own requests (draft/submitted status only)
- Submit requests for approval

### Manager
- All Employee permissions
- Approve requests (Manager step)
- View department requests
- View department dashboard

### Finance
- All Manager permissions
- Approve requests (Finance step)
- View all requests
- View financial data
- Access financial reports

### Procurement
- All Finance permissions
- Approve requests (Procurement step)
- Manage vendor information
- Access procurement reports

### Admin
- All system permissions
- Manage users
- View system dashboard
- Access all reports and analytics
- System configuration

## Database Schema

### User Collection
```javascript
{
  firstName: String,
  lastName: String,
  email: String (unique),
  password: String (hashed),
  role: String (enum),
  department: String,
  isActive: Boolean,
  lastLogin: Date,
  passwordChangedAt: Date
}
```

### PurchaseRequest Collection
```javascript
{
  requestNumber: String (unique),
  requester: ObjectId (ref: User),
  department: String,
  title: String,
  description: String,
  items: [{
    name: String,
    description: String,
    quantity: Number,
    unitPrice: Number,
    totalPrice: Number,
    category: String,
    vendor: String,
    priority: String
  }],
  totalAmount: Number,
  status: String (enum),
  approvalSteps: [{
    step: String,
    status: String,
    approver: ObjectId,
    comments: String,
    approvedAt: Date
  }],
  statusHistory: [{
    fromStatus: String,
    toStatus: String,
    changedBy: ObjectId,
    comments: String,
    timestamp: Date
  }],
  priority: String,
  dueDate: Date,
  budgetCode: String,
  justification: String
}
```

## Security Features

- **JWT token authentication** with expiration
- **Password hashing** with bcrypt
- **Input validation** with express-validator
- **Security headers** with helmet
- **CORS protection**
- **Rate limiting**
- **Role-based access control**
- **Audit trail** for all status changes

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Support

For support and questions, please contact the development team or create an issue in the repository.

## Changelog

### Version 1.0.0
- Initial release
- Complete purchase approval workflow
- Role-based access control
- Dashboard with analytics
- User management system
- API documentation
