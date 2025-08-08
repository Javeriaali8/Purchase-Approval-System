const mongoose = require('mongoose');

const itemSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Item name is required'],
    trim: true
  },
  description: {
    type: String,
    trim: true
  },
  quantity: {
    type: Number,
    required: [true, 'Quantity is required'],
    min: [1, 'Quantity must be at least 1']
  },
  unitPrice: {
    type: Number,
    required: [true, 'Unit price is required'],
    min: [0, 'Unit price cannot be negative']
  },
  totalPrice: {
    type: Number,
    required: true
  },
  category: {
    type: String,
    required: [true, 'Category is required'],
    trim: true
  },
  vendor: {
    type: String,
    trim: true
  },
  priority: {
    type: String,
    enum: ['low', 'medium', 'high', 'urgent'],
    default: 'medium'
  }
});

// Calculate total price before saving
itemSchema.pre('save', function(next) {
  this.totalPrice = this.quantity * this.unitPrice;
  next();
});

const approvalStepSchema = new mongoose.Schema({
  step: {
    type: String,
    enum: ['manager', 'finance', 'procurement'],
    required: true
  },
  status: {
    type: String,
    enum: ['pending', 'approved', 'rejected'],
    default: 'pending'
  },
  approver: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  comments: {
    type: String,
    trim: true
  },
  approvedAt: Date,
  required: {
    type: Boolean,
    default: true
  }
});

const statusChangeSchema = new mongoose.Schema({
  fromStatus: {
    type: String,
    required: true
  },
  toStatus: {
    type: String,
    required: true
  },
  changedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  comments: {
    type: String,
    trim: true
  },
  timestamp: {
    type: Date,
    default: Date.now
  }
});

const purchaseRequestSchema = new mongoose.Schema({
  requestNumber: {
    type: String,
    unique: true,
    required: true
  },
  requester: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  department: {
    type: String,
    required: true
  },
  title: {
    type: String,
    required: [true, 'Request title is required'],
    trim: true,
    maxlength: [200, 'Title cannot exceed 200 characters']
  },
  description: {
    type: String,
    required: [true, 'Request description is required'],
    trim: true
  },
  items: [itemSchema],
  totalAmount: {
    type: Number,
    required: true,
    min: [0, 'Total amount cannot be negative']
  },
  currency: {
    type: String,
    default: 'USD',
    enum: ['USD', 'EUR', 'GBP', 'CAD', 'AUD']
  },
  priority: {
    type: String,
    enum: ['low', 'medium', 'high', 'urgent'],
    default: 'medium'
  },
  status: {
    type: String,
    enum: ['draft', 'submitted', 'manager_approved', 'finance_approved', 'procurement_approved', 'completed', 'rejected', 'cancelled'],
    default: 'draft'
  },
  approvalSteps: [approvalStepSchema],
  statusHistory: [statusChangeSchema],
  dueDate: {
    type: Date
  },
  budgetCode: {
    type: String,
    trim: true
  },
  justification: {
    type: String,
    required: [true, 'Justification is required'],
    trim: true
  },
  attachments: [{
    filename: String,
    originalName: String,
    mimeType: String,
    size: Number,
    url: String
  }],
  isUrgent: {
    type: Boolean,
    default: false
  },
  tags: [{
    type: String,
    trim: true
  }]
}, {
  timestamps: true
});

// Indexes for better query performance
purchaseRequestSchema.index({ requestNumber: 1 });
purchaseRequestSchema.index({ requester: 1 });
purchaseRequestSchema.index({ status: 1 });
purchaseRequestSchema.index({ department: 1 });
purchaseRequestSchema.index({ createdAt: -1 });
purchaseRequestSchema.index({ 'approvalSteps.approver': 1 });

// Generate request number before saving
purchaseRequestSchema.pre('save', async function(next) {
  if (this.isNew) {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    
    // Count requests for this month
    const count = await this.constructor.countDocuments({
      createdAt: {
        $gte: new Date(year, date.getMonth(), 1),
        $lt: new Date(year, date.getMonth() + 1, 1)
      }
    });
    
    this.requestNumber = `PR-${year}${month}-${String(count + 1).padStart(4, '0')}`;
  }
  
  // Calculate total amount
  this.totalAmount = this.items.reduce((sum, item) => sum + item.totalPrice, 0);
  
  next();
});

// Method to get current approval step
purchaseRequestSchema.methods.getCurrentApprovalStep = function() {
  return this.approvalSteps.find(step => step.status === 'pending');
};

// Method to check if user can approve this request
purchaseRequestSchema.methods.canUserApprove = function(user) {
  const currentStep = this.getCurrentApprovalStep();
  if (!currentStep) return false;
  
  const userRole = user.role;
  const stepRole = currentStep.step;
  
  const approvalMatrix = {
    manager: ['manager'],
    finance: ['finance'],
    procurement: ['procurement'],
    admin: ['manager', 'finance', 'procurement']
  };
  
  return approvalMatrix[userRole]?.includes(stepRole) || false;
};

// Method to get next status after approval
purchaseRequestSchema.methods.getNextStatus = function() {
  const statusFlow = {
    'draft': 'submitted',
    'submitted': 'manager_approved',
    'manager_approved': 'finance_approved',
    'finance_approved': 'procurement_approved',
    'procurement_approved': 'completed'
  };
  
  return statusFlow[this.status] || this.status;
};

// Method to add status change to history
purchaseRequestSchema.methods.addStatusChange = function(fromStatus, toStatus, changedBy, comments = '') {
  this.statusHistory.push({
    fromStatus,
    toStatus,
    changedBy,
    comments,
    timestamp: new Date()
  });
};

// Method to get approval timeline
purchaseRequestSchema.methods.getApprovalTimeline = function() {
  return this.statusHistory.sort((a, b) => a.timestamp - b.timestamp);
};

// Method to get request age in days
purchaseRequestSchema.methods.getAgeInDays = function() {
  const now = new Date();
  const created = new Date(this.createdAt);
  return Math.floor((now - created) / (1000 * 60 * 60 * 24));
};

// Static method to get requests by status
purchaseRequestSchema.statics.getRequestsByStatus = function(status) {
  return this.find({ status }).populate('requester', 'firstName lastName email');
};

// Static method to get requests for approval by user
purchaseRequestSchema.statics.getRequestsForApproval = function(user) {
  const userRole = user.role;
  const stepRole = userRole === 'admin' ? { $in: ['manager', 'finance', 'procurement'] } : userRole;
  
  return this.find({
    'approvalSteps.step': stepRole,
    'approvalSteps.status': 'pending',
    status: { $nin: ['draft', 'completed', 'rejected', 'cancelled'] }
  }).populate('requester', 'firstName lastName email department');
};

module.exports = mongoose.model('PurchaseRequest', purchaseRequestSchema);
