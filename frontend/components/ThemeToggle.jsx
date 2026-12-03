import React from 'react';
export default function ThemeToggle({ theme, onToggle }) {
  const night = theme === 'light';
  return <button className="theme-toggle" type="button" onClick={onToggle}
    aria-label={night ? 'Switch to night mode' : 'Switch to day mode'} title={night ? 'Night mode' : 'Day mode'}>
    {night ? '☾' : '☀'} <span>{night ? 'Night' : 'Day'} mode</span>
  </button>;
}
