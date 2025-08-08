import React, { useState } from 'react';
import { useQuery } from 'react-query';
import { dashboardAPI } from '../services/api';
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  FileText,
  Clock,
  CheckCircle,
  XCircle,
  AlertCircle,
  Users,
  Calendar
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line
} from 'recharts';

const Dashboard = () => {
  const [period, setPeriod] = useState('30d');

  const { data: overview, isLoading: overviewLoading } = useQuery(
    ['dashboard-overview', period],
    () => dashboardAPI.getOverview({ period }),
    {
      refetchInterval: 300000, // Refetch every 5 minutes
    }
  );

  const { data: frequentItems, isLoading: itemsLoading } = useQuery(
    ['frequent-items', period],
    () => dashboardAPI.getFrequentItems({ period, limit: 5 }),
    {
      refetchInterval: 300000,
    }
  );

  const { data: timeline, isLoading: timelineLoading } = useQuery(
    ['approval-timeline', period],
    () => dashboardAPI.getApprovalTimeline({ period, groupBy: 'day' }),
    {
      refetchInterval: 300000,
    }
  );

  const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'];

  const StatCard = ({ title, value, change, icon: Icon, color = 'primary' }) => (
    <div className="card">
      <div className="card-body">
        <div className="flex items-center">
          <div className={`flex-shrink-0 p-3 rounded-lg bg-${color}-100`}>
            <Icon className={`h-6 w-6 text-${color}-600`} />
          </div>
          <div className="ml-4 flex-1">
            <p className="text-sm font-medium text-gray-500 truncate">{title}</p>
            <p className="text-2xl font-semibold text-gray-900">{value}</p>
            {change && (
              <div className="flex items-center mt-1">
                {change > 0 ? (
                  <TrendingUp className="h-4 w-4 text-success-500" />
                ) : (
                  <TrendingDown className="h-4 w-4 text-danger-500" />
                )}
                <span
                  className={`ml-1 text-sm font-medium ${
                    change > 0 ? 'text-success-600' : 'text-danger-600'
                  }`}
                >
                  {Math.abs(change)}%
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  const StatusBadge = ({ status }) => {
    const statusConfig = {
      draft: { color: 'secondary', icon: FileText },
      submitted: { color: 'warning', icon: Clock },
      manager_approved: { color: 'info', icon: CheckCircle },
      finance_approved: { color: 'info', icon: CheckCircle },
      procurement_approved: { color: 'info', icon: CheckCircle },
      completed: { color: 'success', icon: CheckCircle },
      rejected: { color: 'danger', icon: XCircle },
      cancelled: { color: 'secondary', icon: AlertCircle },
    };

    const config = statusConfig[status] || statusConfig.draft;
    const Icon = config.icon;

    return (
      <span className={`badge-${config.color} flex items-center`}>
        <Icon className="h-3 w-3 mr-1" />
        {status.replace('_', ' ').toUpperCase()}
      </span>
    );
  };

  if (overviewLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="loading-spinner"></div>
      </div>
    );
  }

  const data = overview?.data || {};
  const statusData = Object.entries(data.statusCounts || {}).map(([status, data]) => ({
    name: status.replace('_', ' ').toUpperCase(),
    value: data.count,
    amount: data.totalAmount,
  }));

  const timelineData = timeline?.data?.timeline || [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-gray-600">Overview of purchase requests and approvals</p>
        </div>
        <div className="flex items-center space-x-2">
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="input w-32"
          >
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="90d">Last 90 days</option>
            <option value="1y">Last year</option>
          </select>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard
          title="Total Requests"
          value={data.totals?.totalRequests || 0}
          icon={FileText}
          color="primary"
        />
        <StatCard
          title="Total Amount"
          value={`$${(data.totals?.totalAmount || 0).toLocaleString()}`}
          icon={DollarSign}
          color="success"
        />
        <StatCard
          title="Pending Approvals"
          value={data.statusCounts?.submitted?.count || 0}
          icon={Clock}
          color="warning"
        />
        <StatCard
          title="Completed"
          value={data.statusCounts?.completed?.count || 0}
          icon={CheckCircle}
          color="success"
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Status Distribution */}
        <div className="card">
          <div className="card-header">
            <h3 className="text-lg font-medium text-gray-900">Request Status Distribution</h3>
          </div>
          <div className="card-body">
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusData}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                    outerRadius={80}
                    fill="#8884d8"
                    dataKey="value"
                  >
                    {statusData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Timeline Chart */}
        <div className="card">
          <div className="card-header">
            <h3 className="text-lg font-medium text-gray-900">Request Timeline</h3>
          </div>
          <div className="card-body">
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={timelineData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="_id" />
                  <YAxis />
                  <Tooltip />
                  <Line
                    type="monotone"
                    dataKey="totalCount"
                    stroke="#3b82f6"
                    strokeWidth={2}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      {/* Department Performance */}
      <div className="card">
        <div className="card-header">
          <h3 className="text-lg font-medium text-gray-900">Department Performance</h3>
        </div>
        <div className="card-body">
          <div className="overflow-x-auto">
            <table className="table">
              <thead className="table-header">
                <tr>
                  <th className="table-header-cell">Department</th>
                  <th className="table-header-cell">Total Requests</th>
                  <th className="table-header-cell">Total Amount</th>
                  <th className="table-header-cell">Avg. Amount</th>
                </tr>
              </thead>
              <tbody className="table-body">
                {data.departmentCounts?.map((dept, index) => (
                  <tr key={index} className="table-row">
                    <td className="table-cell font-medium">{dept._id}</td>
                    <td className="table-cell">{dept.count}</td>
                    <td className="table-cell">${dept.totalAmount.toLocaleString()}</td>
                    <td className="table-cell">
                      ${(dept.totalAmount / dept.count).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Frequently Requested Items */}
      <div className="card">
        <div className="card-header">
          <h3 className="text-lg font-medium text-gray-900">Frequently Requested Items</h3>
        </div>
        <div className="card-body">
          <div className="space-y-4">
            {frequentItems?.data?.frequentItems?.map((item, index) => (
              <div key={index} className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                <div>
                  <h4 className="font-medium text-gray-900">{item.name}</h4>
                  <p className="text-sm text-gray-500">{item.category}</p>
                </div>
                <div className="text-right">
                  <p className="font-medium text-gray-900">{item.count} requests</p>
                  <p className="text-sm text-gray-500">
                    ${item.totalAmount.toLocaleString()} total
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Approval Time Metrics */}
      <div className="card">
        <div className="card-header">
          <h3 className="text-lg font-medium text-gray-900">Approval Time Metrics</h3>
        </div>
        <div className="card-body">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="text-center">
              <p className="text-2xl font-bold text-primary-600">
                {data.approvalTimeMetrics?.avgApprovalTime?.toFixed(1) || 0}
              </p>
              <p className="text-sm text-gray-500">Average Days</p>
            </div>
            <div className="text-center">
              <p className="text-2xl font-bold text-success-600">
                {data.approvalTimeMetrics?.minApprovalTime?.toFixed(1) || 0}
              </p>
              <p className="text-sm text-gray-500">Fastest Approval</p>
            </div>
            <div className="text-center">
              <p className="text-2xl font-bold text-warning-600">
                {data.approvalTimeMetrics?.maxApprovalTime?.toFixed(1) || 0}
              </p>
              <p className="text-sm text-gray-500">Slowest Approval</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
