import React from 'react';
import './Logo.css';

const Logo = ({ className = '' }) => {
  return (
    <div className={`logo-component ${className}`}>
      <div className="logo-icon">
        <svg width="32" height="32" viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="logoIconGradient" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" style={{stopColor:"#ffffff", stopOpacity:1}} />
              <stop offset="100%" style={{stopColor:"#f0f2ff", stopOpacity:1}} />
            </linearGradient>
            <radialGradient id="logoGlow" cx="50%" cy="30%" r="60%">
              <stop offset="0%" style={{stopColor:"#ffffff", stopOpacity:0.3}} />
              <stop offset="100%" style={{stopColor:"#ffffff", stopOpacity:0}} />
            </radialGradient>
          </defs>
          
          {/* Background circle with subtle glow */}
          <circle cx="16" cy="16" r="15" fill="rgba(255,255,255,0.1)" stroke="rgba(255,255,255,0.2)" strokeWidth="1"/>
          
          {/* Rocket */}
          <g transform="translate(11, 6)">
            {/* Rocket body */}
            <path d="M5 2 C6.5 2 8 3.5 8 5 L8 16 C8 17.5 6.5 19 5 19 C3.5 19 2 17.5 2 16 L2 5 C2 3.5 3.5 2 5 2 Z" 
                  fill="url(#logoIconGradient)" opacity="0.95"/>
            
            {/* Rocket tip */}
            <path d="M5 2 C6 2 7 2.5 7 3.5 L5 0 L3 3.5 C3 2.5 4 2 5 2 Z" 
                  fill="url(#logoIconGradient)"/>
            
            {/* Rocket flames */}
            <g transform="translate(0, 16)">
              <ellipse cx="3" cy="2" rx="0.8" ry="1.5" fill="#ff6b6b" opacity="0.9"/>
              <ellipse cx="5" cy="3" rx="0.8" ry="2" fill="#feca57"/>
              <ellipse cx="7" cy="2" rx="0.8" ry="1.5" fill="#ff6b6b" opacity="0.9"/>
            </g>
            
            {/* Rocket windows */}
            <circle cx="5" cy="7" r="1.2" fill="rgba(102,126,234,0.3)"/>
            <circle cx="5" cy="12" r="0.8" fill="rgba(102,126,234,0.3)"/>
          </g>
          
          {/* Glow effect */}
          <circle cx="16" cy="16" r="15" fill="url(#logoGlow)"/>
        </svg>
      </div>
      <div className="logo-text">
        <span className="logo-main">Runara</span>
        <span className="logo-subtitle">Process Manager</span>
      </div>
    </div>
  );
};

export default Logo;