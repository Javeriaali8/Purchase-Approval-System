const express = require('express');
const { query, validationResult } = require('express-validator');
const PurchaseRequest = require('../models/PurchaseRequest');
const User = require('../models/User');
const { protect, hasPermission } = require('../middleware/auth');

const router = express.Router();

// @route   GET /api/dashboard/overview
// @desc    Get dashboard overview metrics
// @access  Private
router.get('/overview', [
  protect,
  hasPermission('view_dashboard'),
  query('period').optional().isIn(['7d', '30d', '90d', '1y']),
  query('department').optional().trim()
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

    const { period = '30d', department } = req.query;

    // Calculate date range
    const now = new Date();
    let startDate;
    switch (period) {
      case '7d':
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case '30d':
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      case '90d':
        startDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
        break;
      case '1y':
        startDate = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
        break;
      default:
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    }

    // Build query
    let query = {
      createdAt: { $gte: startDate }
    };

    // Filter by department if specified and user has permission
    if (department && req.user.hasPermission('view_all_requests')) {
      query.department = department;
    } else if (!req.user.hasPermission('view_all_requests')) {
      // Filter by user's department or own requests
      if (req.user.hasPermission('view_department_requests')) {
        query.department = req.user.department;
      } else {
        query.requester = req.user.id;
      }
    }

    // Get request counts by status
    const statusCounts = await PurchaseRequest.aggregate([
      { $match: query },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          totalAmount: { $sum: '$totalAmount' }
        }
      }
    ]);

    // Get total requests and amount
    const totals = await PurchaseRequest.aggregate([
      { $match: query },
      {
        $group: {
          _id: null,
          totalRequests: { $sum: 1 },
          totalAmount: { $sum: '$totalAmount' },
          avgAmount: { $avg: '$totalAmount' }
        }
      }
    ]);

    // Get requests by priority
    const priorityCounts = await PurchaseRequest.aggregate([
      { $match: query },
      {
        $group: {
          _id: '$priority',
          count: { $sum: 1 }
        }
      }
    ]);

    // Get requests by department
    const departmentCounts = await PurchaseRequest.aggregate([
      { $match: query },
      {
        $group: {
          _id: '$department',
          count: { $sum: 1 },
          totalAmount: { $sum: '$totalAmount' }
        }
      },
      { $sort: { count: -1 } },
      { $limit: 10 }
    ]);

    // Calculate approval time metrics
    const approvalTimeMetrics = await PurchaseRequest.aggregate([
      { 
        $match: { 
          ...query,
          status: { $in: ['completed', 'rejected'] }
        } 
      },
      {
        $addFields: {
          approvalTime: {
            $divide: [
              { $subtract: ['$updatedAt', '$createdAt'] },
              1000 * 60 * 60 * 24 // Convert to days
            ]
          }
        }
      },
      {
        $group: {
          _id: null,
          avgApprovalTime: { $avg: '$approvalTime' },
          minApprovalTime: { $min: '$approvalTime' },
          maxApprovalTime: { $max: '$approvalTime' }
        }
      }
    ]);

    // Format response
    const statusCountsMap = {};
    statusCounts.forEach(item => {
      statusCountsMap[item._id] = {
        count: item.count,
        totalAmount: item.totalAmount
      };
    });

    const priorityCountsMap = {};
    priorityCounts.forEach(item => {
      priorityCountsMap[item._id] = item.count;
    });

    const overview = {
      period,
      dateRange: {
        start: startDate,
        end: now
      },
      totals: totals[0] || {
        totalRequests: 0,
        totalAmount: 0,
        avgAmount: 0
      },
      statusCounts: statusCountsMap,
      priorityCounts: priorityCountsMap,
      departmentCounts,
      approvalTimeMetrics: approvalTimeMetrics[0] || {
        avgApprovalTime: 0,
        minApprovalTime: 0,
        maxApprovalTime: 0
      }
    };

    res.json({
      success: true,
      data: overview
    });
  } catch (error) {
    console.error('Dashboard overview error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error retrieving dashboard overview'
    });
  }
});

// @route   GET /api/dashboard/frequently-requested-items
// @desc    Get frequently requested items
// @access  Private
router.get('/frequently-requested-items', [
  protect,
  hasPermission('view_dashboard'),
  query('limit').optional().isInt({ min: 1, max: 50 }),
  query('period').optional().isIn(['7d', '30d', '90d', '1y'])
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

    const { limit = 10, period = '30d' } = req.query;

    // Calculate date range
    const now = new Date();
    let startDate;
    switch (period) {
      case '7d':
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case '30d':
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      case '90d':
        startDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
        break;
      case '1y':
        startDate = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
        break;
      default:
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    }

    // Build query
    let query = {
      createdAt: { $gte: startDate }
    };

    // Filter by user permissions
    if (!req.user.hasPermission('view_all_requests')) {
      if (req.user.hasPermission('view_department_requests')) {
        query.department = req.user.department;
      } else {
        query.requester = req.user.id;
      }
    }

    // Get frequently requested items
    const frequentItems = await PurchaseRequest.aggregate([
      { $match: query },
      { $unwind: '$items' },
      {
        $group: {
          _id: {
            name: '$items.name',
            category: '$items.category'
          },
          count: { $sum: 1 },
          totalQuantity: { $sum: '$items.quantity' },
          totalAmount: { $sum: '$items.totalPrice' },
          avgUnitPrice: { $avg: '$items.unitPrice' }
        }
      },
      {
        $project: {
          name: '$_id.name',
          category: '$_id.category',
          count: 1,
          totalQuantity: 1,
          totalAmount: 1,
          avgUnitPrice: 1
        }
      },
      { $sort: { count: -1 } },
      { $limit: parseInt(limit) }
    ]);

    res.json({
      success: true,
      data: {
        period,
        frequentItems
      }
    });
  } catch (error) {
    console.error('Frequently requested items error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error retrieving frequently requested items'
    });
  }
});

// @route   GET /api/dashboard/approval-timeline
// @desc    Get approval timeline metrics
// @access  Private
router.get('/approval-timeline', [
  protect,
  hasPermission('view_dashboard'),
  query('period').optional().isIn(['7d', '30d', '90d', '1y']),
  query('groupBy').optional().isIn(['day', 'week', 'month'])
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

    const { period = '30d', groupBy = 'day' } = req.query;

    // Calculate date range
    const now = new Date();
    let startDate;
    switch (period) {
      case '7d':
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case '30d':
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      case '90d':
        startDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
        break;
      case '1y':
        startDate = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
        break;
      default:
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    }

    // Build query
    let query = {
      createdAt: { $gte: startDate }
    };

    // Filter by user permissions
    if (!req.user.hasPermission('view_all_requests')) {
      if (req.user.hasPermission('view_department_requests')) {
        query.department = req.user.department;
      } else {
        query.requester = req.user.id;
      }
    }

    // Determine date format for grouping
    let dateFormat;
    switch (groupBy) {
      case 'day':
        dateFormat = { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } };
        break;
      case 'week':
        dateFormat = { $dateToString: { format: '%Y-%U', date: '$createdAt' } };
        break;
      case 'month':
        dateFormat = { $dateToString: { format: '%Y-%m', date: '$createdAt' } };
        break;
      default:
        dateFormat = { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } };
    }

    // Get timeline data
    const timeline = await PurchaseRequest.aggregate([
      { $match: query },
      {
        $group: {
          _id: {
            date: dateFormat,
            status: '$status'
          },
          count: { $sum: 1 },
          totalAmount: { $sum: '$totalAmount' }
        }
      },
      {
        $group: {
          _id: '$_id.date',
          statuses: {
            $push: {
              status: '$_id.status',
              count: '$count',
              totalAmount: '$totalAmount'
            }
          },
          totalCount: { $sum: '$count' },
          totalAmount: { $sum: '$totalAmount' }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    res.json({
      success: true,
      data: {
        period,
        groupBy,
        timeline
      }
    });
  } catch (error) {
    console.error('Approval timeline error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error retrieving approval timeline'
    });
  }
});

// @route   GET /api/dashboard/user-activity
// @desc    Get user activity metrics
// @access  Private
router.get('/user-activity', [
  protect,
  hasPermission('view_dashboard'),
  query('period').optional().isIn(['7d', '30d', '90d', '1y']),
  query('limit').optional().isInt({ min: 1, max: 50 })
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

    const { period = '30d', limit = 10 } = req.query;

    // Calculate date range
    const now = new Date();
    let startDate;
    switch (period) {
      case '7d':
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case '30d':
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      case '90d':
        startDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
        break;
      case '1y':
        startDate = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
        break;
      default:
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    }

    // Build query
    let query = {
      createdAt: { $gte: startDate }
    };

    // Filter by user permissions
    if (!req.user.hasPermission('view_all_requests')) {
      if (req.user.hasPermission('view_department_requests')) {
        query.department = req.user.department;
      } else {
        query.requester = req.user.id;
      }
    }

    // Get user activity
    const userActivity = await PurchaseRequest.aggregate([
      { $match: query },
      {
        $lookup: {
          from: 'users',
          localField: 'requester',
          foreignField: '_id',
          as: 'requesterInfo'
        }
      },
      { $unwind: '$requesterInfo' },
      {
        $group: {
          _id: '$requester',
          requesterName: { $first: { $concat: ['$requesterInfo.firstName', ' ', '$requesterInfo.lastName'] } },
          requesterEmail: { $first: '$requesterInfo.email' },
          requesterDepartment: { $first: '$requesterInfo.department' },
          requestCount: { $sum: 1 },
          totalAmount: { $sum: '$totalAmount' },
          avgAmount: { $avg: '$totalAmount' },
          completedRequests: {
            $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] }
          },
          rejectedRequests: {
            $sum: { $cond: [{ $eq: ['$status', 'rejected'] }, 1, 0] }
          }
        }
      },
      {
        $addFields: {
          completionRate: {
            $cond: [
              { $gt: ['$requestCount', 0] },
              { $multiply: [{ $divide: ['$completedRequests', '$requestCount'] }, 100] },
              0
            ]
          }
        }
      },
      { $sort: { requestCount: -1 } },
      { $limit: parseInt(limit) }
    ]);

    res.json({
      success: true,
      data: {
        period,
        userActivity
      }
    });
  } catch (error) {
    console.error('User activity error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error retrieving user activity'
    });
  }
});

// @route   GET /api/dashboard/approval-performance
// @desc    Get approval performance metrics
// @access  Private
router.get('/approval-performance', [
  protect,
  hasPermission('view_dashboard'),
  query('period').optional().isIn(['7d', '30d', '90d', '1y'])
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

    const { period = '30d' } = req.query;

    // Calculate date range
    const now = new Date();
    let startDate;
    switch (period) {
      case '7d':
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case '30d':
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      case '90d':
        startDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
        break;
      case '1y':
        startDate = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
        break;
      default:
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    }

    // Build query
    let query = {
      createdAt: { $gte: startDate },
      status: { $in: ['completed', 'rejected'] }
    };

    // Filter by user permissions
    if (!req.user.hasPermission('view_all_requests')) {
      if (req.user.hasPermission('view_department_requests')) {
        query.department = req.user.department;
      } else {
        query.requester = req.user.id;
      }
    }

    // Get approval performance by step
    const approvalPerformance = await PurchaseRequest.aggregate([
      { $match: query },
      { $unwind: '$approvalSteps' },
      {
        $lookup: {
          from: 'users',
          localField: 'approvalSteps.approver',
          foreignField: '_id',
          as: 'approverInfo'
        }
      },
      { $unwind: { path: '$approverInfo', preserveNullAndEmptyArrays: true } },
      {
        $group: {
          _id: {
            step: '$approvalSteps.step',
            approver: '$approvalSteps.approver'
          },
          step: { $first: '$approvalSteps.step' },
          approverName: { $first: { $concat: ['$approverInfo.firstName', ' ', '$approverInfo.lastName'] } },
          approverEmail: { $first: '$approverInfo.email' },
          totalRequests: { $sum: 1 },
          approvedRequests: {
            $sum: { $cond: [{ $eq: ['$approvalSteps.status', 'approved'] }, 1, 0] }
          },
          rejectedRequests: {
            $sum: { $cond: [{ $eq: ['$approvalSteps.status', 'rejected'] }, 1, 0] }
          },
          avgApprovalTime: {
            $avg: {
              $cond: [
                { $ne: ['$approvalSteps.approvedAt', null] },
                {
                  $divide: [
                    { $subtract: ['$approvalSteps.approvedAt', '$createdAt'] },
                    1000 * 60 * 60 * 24 // Convert to days
                  ]
                },
                null
              ]
            }
          }
        }
      },
      {
        $addFields: {
          approvalRate: {
            $cond: [
              { $gt: ['$totalRequests', 0] },
              { $multiply: [{ $divide: ['$approvedRequests', '$totalRequests'] }, 100] },
              0
            ]
          }
        }
      },
      { $sort: { step: 1, totalRequests: -1 } }
    ]);

    res.json({
      success: true,
      data: {
        period,
        approvalPerformance
      }
    });
  } catch (error) {
    console.error('Approval performance error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error retrieving approval performance'
    });
  }
});

module.exports = router;
