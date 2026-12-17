import React from 'react';

interface ClubBadgeProps {
  name: string;
  shortName: string;
  primaryColor?: string;
  secondaryColor?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

export function ClubBadge({
  name,
  shortName,
  primaryColor = '#1e293b',
  secondaryColor = '#f8fafc',
  size = 'md',
  className = '',
}: ClubBadgeProps) {
  const sizeClasses = {
    sm: 'w-7 h-7 text-xs font-bold',
    md: 'w-10 h-10 text-sm font-extrabold',
    lg: 'w-14 h-14 text-base font-black',
    xl: 'w-20 h-20 text-xl font-black',
  };

  const displayText = (shortName || name.substring(0, 3)).toUpperCase().substring(0, 4);

  return (
    <div
      className={`inline-flex items-center justify-center rounded-xl shadow-md border border-white/10 tracking-wider transition-transform select-none ${sizeClasses[size]} ${className}`}
      style={{
        backgroundColor: primaryColor || '#1e293b',
        color: secondaryColor || '#ffffff',
      }}
      title={name}
    >
      {displayText}
    </div>
  );
}
