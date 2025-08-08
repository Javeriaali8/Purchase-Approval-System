import axios from 'axios';

// Create axios instance
const api = axios.create({
  baseURL: process.env.REACT_APP_API_URL || 'http://localhost:5000/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor to handle auth errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// Auth API
export const authAPI = {
  login: (email, password) => api.post('/auth/login', { email, password }),
  register: (userData) => api.post('/auth/register', userData),
  logout: () => api.post('/auth/logout'),
  getCurrentUser: () => api.get('/auth/me'),
  changePassword: (currentPassword, newPassword) =>
    api.post('/auth/change-password', { currentPassword, newPassword }),
  updateProfile: (profileData) => api.put('/users/profile', profileData),
};

// Users API
export const usersAPI = {
  getUsers: (params) => api.get('/users', { params }),
  getUser: (id) => api.get(`/users/${id}`),
  updateUser: (id, userData) => api.put(`/users/${id}`, userData),
  deleteUser: (id) => api.delete(`/users/${id}`),
  reactivateUser: (id) => api.post(`/users/${id}/reactivate`),
  resetPassword: (id, newPassword) =>
    api.post(`/users/${id}/reset-password`, { newPassword }),
  getDepartments: () => api.get('/users/departments'),
  getApprovers: () => api.get('/users/approvers'),
  getProfile: () => api.get('/users/profile'),
  updateProfile: (profileData) => api.put('/users/profile', profileData),
};

// Purchase Requests API
export const purchaseAPI = {
  getRequests: (params) => api.get('/purchases', { params }),
  getRequest: (id) => api.get(`/purchases/${id}`),
  createRequest: (requestData) => api.post('/purchases', requestData),
  updateRequest: (id, requestData) => api.put(`/purchases/${id}`, requestData),
  deleteRequest: (id) => api.delete(`/purchases/${id}`),
  submitRequest: (id) => api.post(`/purchases/${id}/submit`),
  approveRequest: (id, action, comments) =>
    api.post(`/purchases/${id}/approve`, { action, comments }),
  getApprovalQueue: () => api.get('/purchases/approval-queue'),
};

// Dashboard API
export const dashboardAPI = {
  getOverview: (params) => api.get('/dashboard/overview', { params }),
  getFrequentItems: (params) =>
    api.get('/dashboard/frequently-requested-items', { params }),
  getApprovalTimeline: (params) =>
    api.get('/dashboard/approval-timeline', { params }),
  getUserActivity: (params) => api.get('/dashboard/user-activity', { params }),
  getApprovalPerformance: (params) =>
    api.get('/dashboard/approval-performance', { params }),
};

export default api;
