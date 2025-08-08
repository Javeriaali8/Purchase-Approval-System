import React from 'react';
import { useParams } from 'react-router-dom';

const RequestDetail = () => {
  const { id } = useParams();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Purchase Request Details</h1>
        <p className="text-gray-600">View and manage purchase request #{id}</p>
      </div>
      
      <div className="card">
        <div className="card-body">
          <p className="text-gray-500">Request Detail page - Implementation in progress</p>
          <p className="text-sm text-gray-400">Request ID: {id}</p>
        </div>
      </div>
    </div>
  );
};

export default RequestDetail;
