import React from 'react';

interface IconProps {
  name: string;
  filled?: boolean;
  className?: string;
}

export const Icon: React.FC<IconProps> = ({ name, filled = false, className = '' }) => {
  return (
    <span
      aria-hidden="true"
      className={`material-symbols-outlined ${className}`}
      style={
        filled
          ? { fontVariationSettings: "'FILL' 1, 'wght' 400, 'GRAD' 0, 'opsz' 24" }
          : undefined
      }
    >
      {name}
    </span>
  );
};
