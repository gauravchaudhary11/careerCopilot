import React from 'react';
export default function Brand({ className = '' }) {
  return <div className={`brand ${className}`}><span className="brandmark">C</span><span>career<span className="brand-light">copilot</span></span></div>;
}
