const express = require('express');
const { body, validationResult, query } = require('express-validator');
const PurchaseRequest = require('../models/PurchaseRequest');
const { protect, authorize, hasPermission } = require('../middleware/auth');

const router = express.Router();

// @route   POST /api/purchases
// @desc    Create a new purchase request
// @access  Private
router.post('/', [
  protect,
  hasPermission('create_request'),
  body('title')
    .trim()
    .isLength({ min: 5, max: 200 })
    .withMessage('Title must be between 5 and 200 characters'),
  body('description')
    .trim()
    .isLength({ min: 10 })
    .withMessage('Description must be at least 10 characters'),
  body('justification')
    .trim()
    .isLength({ min: 10 })
    .withMessage('Justification must be at least 10 characters'),
  body('items')
    .isArray({ min: 1 })
    .withMessage('At least one item is required'),
  body('items.*.name')
    .trim()
    .notEmpty()
    .withMessage('Item name is required'),
  body('items.*.quantity')
    .isInt({ min: 1 })
    .withMessage('Quantity must be at least 1'),
  body('items.*.unitPrice')
    .isFloat({ min: 0 })
    .withMessage('Unit price must be a positive number'),
  body('items.*.category')
    .trim()
    .notEmpty()
    .withMessage('Item category is required'),
  body('priority')
    .optional()
    .isIn(['low', 'medium', 'high', 'urgent'])
    .withMessage('Invalid priority level'),
  body('dueDate')
    .optional()
    .isISO8601()
    .withMessage('Invalid date format'),
  body('budgetCode')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Budget code cannot be empty if provided')
], async (req, res) => {
  try {
    // Check for validation errors
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        errors: errors.array()
      });
    }

    const {
      title,
      description,
      items,
      priority = 'medium',
      dueDate,
      budgetCode,
      justification,
      tags = []
    } = req.body;

    // Create approval steps based on total amount
    const totalAmount = items.reduce((sum, item) => sum + (item.quantity * item.unitPrice), 0);
    
    let approvalSteps = [];
    if (totalAmount <= 1000) {
      approvalSteps = [
        { step: 'manager', required: true }
      ];
    } else if (totalAmount <= 5000) {
      approvalSteps = [
        { step: 'manager', required: true },
        { step: 'finance', required: true }
      ];
    } else {
      approvalSteps = [
        { step: 'manager', required: true },
        { step: 'finance', required: true },
        { step: 'procurement', required: true }
      ];
    }

    // Create purchase request
    const purchaseRequest = new PurchaseRequest({
      requester: req.user.id,
      department: req.user.department,
      title,
      description,
      items,
      priority,
      dueDate: dueDate ? new Date(dueDate) : null,
      budgetCode,
      justification,
      tags,
      approvalSteps,
      status: 'draft'
    });

    // Add initial status change
    purchaseRequest.addStatusChange('created', 'draft', req.user.id, 'Request created');

    await purchaseRequest.save();

    // Populate requester details
    await purchaseRequest.populate('requester', 'firstName lastName email department');

    res.status(201).json({
      success: true,
      message: 'Purchase request created successfully',
      data: {
        purchaseRequest
      }
    });
  } catch (error) {
    console.error('Create purchase request error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error creating purchase request'
    });
  }
});

// @route   GET /api/purchases
// @desc    Get all purchase requests (filtered by user role and permissions)
// @access  Private
router.get('/', [
  protect,
  query('status').optional().isIn(['draft', 'submitted', 'manager_approved', 'finance_approved', 'procurement_approved', 'completed', 'rejected', 'cancelled']),
  query('priority').optional().isIn(['low', 'medium', 'high', 'urgent']),
  query('department').optional().trim(),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('sortBy').optional().isIn(['createdAt', 'updatedAt', 'totalAmount', 'priority', 'status']),
  query('sortOrder').optional().isIn(['asc', 'desc'])
], async (req, res) => {
  try {
    // Check for validation errors
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        errors: errors.array()
      });
    }

    const {
      status,
      priority,
      department,
      page = 1,
      limit = 10,
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = req.query;

    // Build query based on user role and permissions
    let query = {};

    if (req.user.hasPermission('view_all_requests')) {
      // Admin, finance, procurement can see all requests
    } else if (req.user.hasPermission('view_department_requests')) {
      // Manager can see department requests
      query.department = req.user.department;
    } else {
      // Employee can only see their own requests
      query.requester = req.user.id;
    }

    // Apply filters
    if (status) query.status = status;
    if (priority) query.priority = priority;
    if (department && req.user.hasPermission('view_all_requests')) {
      query.department = department;
    }

    // Calculate pagination
    const skip = (page - 1) * limit;
    const sort = { [sortBy]: sortOrder === 'desc' ? -1 : 1 };

    // Execute query
    const purchaseRequests = await PurchaseRequest.find(query)
      .populate('requester', 'firstName lastName email department')
      .populate('statusHistory.changedBy', 'firstName lastName')
      .sort(sort)
      .skip(skip)
      .limit(parseInt(limit));

    const total = await PurchaseRequest.countDocuments(query);

    res.json({
      success: true,
      data: {
        purchaseRequests,
        pagination: {
          currentPage: parseInt(page),
          totalPages: Math.ceil(total / limit),
          totalItems: total,
          itemsPerPage: parseInt(limit)
        }
      }
    });
  } catch (error) {
    console.error('Get purchase requests error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error retrieving purchase requests'
    });
  }
});

// @route   GET /api/purchases/approval-queue
// @desc    Get requests pending approval by current user
// @access  Private
router.get('/approval-queue', [
  protect,
  hasPermission('approve_requests')
], async (req, res) => {
  try {
    const purchaseRequests = await PurchaseRequest.getRequestsForApproval(req.user);

    res.json({
      success: true,
      data: {
        purchaseRequests,
        count: purchaseRequests.length
      }
    });
  } catch (error) {
    console.error('Get approval queue error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error retrieving approval queue'
    });
  }
});

// @route   GET /api/purchases/:id
// @desc    Get single purchase request by ID
// @access  Private
router.get('/:id', [
  protect,
  body('id').isMongoId().withMessage('Invalid request ID')
], async (req, res) => {
  try {
    const purchaseRequest = await PurchaseRequest.findById(req.params.id)
      .populate('requester', 'firstName lastName email department')
      .populate('statusHistory.changedBy', 'firstName lastName')
      .populate('approvalSteps.approver', 'firstName lastName email role');

    if (!purchaseRequest) {
      return res.status(404).json({
        success: false,
        message: 'Purchase request not found'
      });
    }

    // Check if user has permission to view this request
    if (!req.user.hasPermission('view_all_requests') && 
        !req.user.hasPermission('view_department_requests') && 
        purchaseRequest.requester.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to view this request'
      });
    }

    res.json({
      success: true,
      data: {
        purchaseRequest
      }
    });
  } catch (error) {
    console.error('Get purchase request error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error retrieving purchase request'
    });
  }
});

// @route   PUT /api/purchases/:id
// @desc    Update purchase request
// @access  Private
router.put('/:id', [
  protect,
  body('id').isMongoId().withMessage('Invalid request ID'),
  body('title')
    .optional()
    .trim()
    .isLength({ min: 5, max: 200 })
    .withMessage('Title must be between 5 and 200 characters'),
  body('description')
    .optional()
    .trim()
    .isLength({ min: 10 })
    .withMessage('Description must be at least 10 characters'),
  body('justification')
    .optional()
    .trim()
    .isLength({ min: 10 })
    .withMessage('Justification must be at least 10 characters'),
  body('priority')
    .optional()
    .isIn(['low', 'medium', 'high', 'urgent'])
    .withMessage('Invalid priority level'),
  body('dueDate')
    .optional()
    .isISO8601()
    .withMessage('Invalid date format')
], async (req, res) => {
  try {
    // Check for validation errors
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        errors: errors.array()
      });
    }

    const purchaseRequest = await PurchaseRequest.findById(req.params.id);

    if (!purchaseRequest) {
      return res.status(404).json({
        success: false,
        message: 'Purchase request not found'
      });
    }

    // Check if user can update this request
    if (purchaseRequest.requester.toString() !== req.user.id && 
        !req.user.hasPermission('manage_system')) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to update this request'
      });
    }

    // Only allow updates if request is in draft or submitted status
    if (!['draft', 'submitted'].includes(purchaseRequest.status)) {
      return res.status(400).json({
        success: false,
        message: 'Cannot update request in current status'
      });
    }

    // Update fields
    const updateFields = ['title', 'description', 'justification', 'priority', 'dueDate', 'budgetCode', 'tags'];
    updateFields.forEach(field => {
      if (req.body[field] !== undefined) {
        purchaseRequest[field] = req.body[field];
      }
    });

    // Update items if provided
    if (req.body.items) {
      purchaseRequest.items = req.body.items;
    }

    await purchaseRequest.save();

    // Populate for response
    await purchaseRequest.populate('requester', 'firstName lastName email department');

    res.json({
      success: true,
      message: 'Purchase request updated successfully',
      data: {
        purchaseRequest
      }
    });
  } catch (error) {
    console.error('Update purchase request error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error updating purchase request'
    });
  }
});

// @route   POST /api/purchases/:id/submit
// @desc    Submit purchase request for approval
// @access  Private
router.post('/:id/submit', [
  protect,
  body('id').isMongoId().withMessage('Invalid request ID')
], async (req, res) => {
  try {
    const purchaseRequest = await PurchaseRequest.findById(req.params.id);

    if (!purchaseRequest) {
      return res.status(404).json({
        success: false,
        message: 'Purchase request not found'
      });
    }

    // Check if user can submit this request
    if (purchaseRequest.requester.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to submit this request'
      });
    }

    // Check if request can be submitted
    if (purchaseRequest.status !== 'draft') {
      return res.status(400).json({
        success: false,
        message: 'Request cannot be submitted in current status'
      });
    }

    // Update status
    const previousStatus = purchaseRequest.status;
    purchaseRequest.status = 'submitted';
    purchaseRequest.addStatusChange(previousStatus, 'submitted', req.user.id, 'Request submitted for approval');

    await purchaseRequest.save();

    res.json({
      success: true,
      message: 'Purchase request submitted successfully',
      data: {
        purchaseRequest
      }
    });
  } catch (error) {
    console.error('Submit purchase request error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error submitting purchase request'
    });
  }
});

// @route   POST /api/purchases/:id/approve
// @desc    Approve or reject purchase request
// @access  Private
router.post('/:id/approve', [
  protect,
  hasPermission('approve_requests'),
  body('id').isMongoId().withMessage('Invalid request ID'),
  body('action')
    .isIn(['approve', 'reject'])
    .withMessage('Action must be either approve or reject'),
  body('comments')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Comments cannot exceed 500 characters')
], async (req, res) => {
  try {
    // Check for validation errors
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        errors: errors.array()
      });
    }

    const { action, comments } = req.body;

    const purchaseRequest = await PurchaseRequest.findById(req.params.id)
      .populate('requester', 'firstName lastName email department');

    if (!purchaseRequest) {
      return res.status(404).json({
        success: false,
        message: 'Purchase request not found'
      });
    }

    // Check if user can approve this request
    if (!purchaseRequest.canUserApprove(req.user)) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to approve this request'
      });
    }

    const currentStep = purchaseRequest.getCurrentApprovalStep();
    if (!currentStep) {
      return res.status(400).json({
        success: false,
        message: 'No pending approval step found'
      });
    }

    // Update approval step
    currentStep.status = action === 'approve' ? 'approved' : 'rejected';
    currentStep.approver = req.user.id;
    currentStep.comments = comments;
    currentStep.approvedAt = new Date();

    // Update overall status
    const previousStatus = purchaseRequest.status;
    let newStatus;

    if (action === 'reject') {
      newStatus = 'rejected';
    } else {
      // Check if all required steps are approved
      const allStepsApproved = purchaseRequest.approvalSteps.every(step => 
        !step.required || step.status === 'approved'
      );

      if (allStepsApproved) {
        newStatus = 'completed';
      } else {
        newStatus = purchaseRequest.getNextStatus();
      }
    }

    purchaseRequest.status = newStatus;
    purchaseRequest.addStatusChange(previousStatus, newStatus, req.user.id, comments);

    await purchaseRequest.save();

    res.json({
      success: true,
      message: `Purchase request ${action}d successfully`,
      data: {
        purchaseRequest
      }
    });
  } catch (error) {
    console.error('Approve purchase request error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error processing approval'
    });
  }
});

// @route   DELETE /api/purchases/:id
// @desc    Cancel purchase request
// @access  Private
router.delete('/:id', [
  protect,
  body('id').isMongoId().withMessage('Invalid request ID')
], async (req, res) => {
  try {
    const purchaseRequest = await PurchaseRequest.findById(req.params.id);

    if (!purchaseRequest) {
      return res.status(404).json({
        success: false,
        message: 'Purchase request not found'
      });
    }

    // Check if user can cancel this request
    if (purchaseRequest.requester.toString() !== req.user.id && 
        !req.user.hasPermission('manage_system')) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to cancel this request'
      });
    }

    // Only allow cancellation if request is not completed
    if (['completed', 'rejected'].includes(purchaseRequest.status)) {
      return res.status(400).json({
        success: false,
        message: 'Cannot cancel request in current status'
      });
    }

    // Update status
    const previousStatus = purchaseRequest.status;
    purchaseRequest.status = 'cancelled';
    purchaseRequest.addStatusChange(previousStatus, 'cancelled', req.user.id, 'Request cancelled');

    await purchaseRequest.save();

    res.json({
      success: true,
      message: 'Purchase request cancelled successfully'
    });
  } catch (error) {
    console.error('Cancel purchase request error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error cancelling purchase request'
    });
  }
});

module.exports = router;
