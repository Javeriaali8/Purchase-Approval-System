const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  firstName: {
    type: String,
    required: [true, 'First name is required'],
    trim: true,
    maxlength: [50, 'First name cannot exceed 50 characters']
  },
  lastName: {
    type: String,
    required: [true, 'Last name is required'],
    trim: true,
    maxlength: [50, 'Last name cannot exceed 50 characters']
  },
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    lowercase: true,
    match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Please enter a valid email']
  },
  password: {
    type: String,
    required: [true, 'Password is required'],
    minlength: [6, 'Password must be at least 6 characters'],
    select: false
  },
  role: {
    type: String,
    enum: ['employee', 'manager', 'finance', 'procurement', 'admin'],
    default: 'employee',
    required: true
  },
  department: {
    type: String,
    required: [true, 'Department is required'],
    trim: true
  },
  isActive: {
    type: Boolean,
    default: true
  },
  lastLogin: {
    type: Date
  },
  passwordChangedAt: Date,
  passwordResetToken: String,
  passwordResetExpires: Date
}, {
  timestamps: true
});

// Index for better query performance
userSchema.index({ email: 1 });
userSchema.index({ role: 1 });
userSchema.index({ department: 1 });

// Virtual for full name
userSchema.virtual('fullName').get(function() {
  return `${this.firstName} ${this.lastName}`;
});

// Pre-save middleware to hash password
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  
  try {
    const salt = await bcrypt.genSalt(parseInt(process.env.BCRYPT_ROUNDS) || 12);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// Method to compare password
userSchema.methods.comparePassword = async function(candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

// Method to check if password was changed after token was issued
userSchema.methods.changedPasswordAfter = function(JWTTimestamp) {
  if (this.passwordChangedAt) {
    const changedTimestamp = parseInt(this.passwordChangedAt.getTime() / 1000, 10);
    return JWTTimestamp < changedTimestamp;
  }
  return false;
};

// Method to get user permissions based on role
userSchema.methods.getPermissions = function() {
  const permissions = {
    employee: ['create_request', 'view_own_requests', 'update_own_requests'],
    manager: ['create_request', 'view_own_requests', 'update_own_requests', 'approve_requests', 'view_department_requests'],
    finance: ['create_request', 'view_own_requests', 'update_own_requests', 'approve_requests', 'view_all_requests', 'view_financial_data'],
    procurement: ['create_request', 'view_own_requests', 'update_own_requests', 'approve_requests', 'view_all_requests', 'manage_vendors'],
    admin: ['create_request', 'view_own_requests', 'update_own_requests', 'approve_requests', 'view_all_requests', 'manage_users', 'view_dashboard', 'manage_system']
  };
  
  return permissions[this.role] || [];
};

// Method to check if user has specific permission
userSchema.methods.hasPermission = function(permission) {
  return this.getPermissions().includes(permission);
};

module.exports = mongoose.model('User', userSchema);
