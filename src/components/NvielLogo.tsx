import React, { useState } from 'react';
import officialLogoAsset from '../assets/images/nviel_official_logo_1788140483904.jpg';

interface NvielLogoProps {
  className?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'full' | 'icon' | 'image' | 'wordmark' | 'badge';
  lightText?: boolean;
}

export const NvielLogo: React.FC<NvielLogoProps> = ({
  className = '',
  size = 'md',
}) => {
  const [imgSrc, setImgSrc] = useState<string>('/nviel_official_logo.png');

  // Height and max-width scaling for responsive, prominent, and adaptive display across all viewports
  const sizeClasses = {
    xs: 'h-9 sm:h-11 md:h-12 max-w-[140px] sm:max-w-[170px] md:max-w-[200px]',
    sm: 'h-12 sm:h-15 md:h-16 max-w-[180px] sm:max-w-[230px] md:max-w-[260px]',
    md: 'h-14 sm:h-18 md:h-21 lg:h-24 max-w-[210px] sm:max-w-[290px] md:max-w-[360px] lg:max-w-[420px]',
    lg: 'h-20 sm:h-26 md:h-32 lg:h-38 max-w-[280px] sm:max-w-[400px] md:max-w-[500px]',
    xl: 'h-28 sm:h-40 md:h-52 lg:h-64 max-w-[340px] sm:max-w-[560px] md:max-w-[720px]',
  };

  const selectedSize = sizeClasses[size] || sizeClasses.md;

  return (
    <div
      className={`inline-flex items-center justify-center shrink-0 select-none transition-transform duration-200 hover:scale-[1.02] active:scale-[0.98] ${className}`}
      title="NVIEL — World's Personalization Platform"
    >
      <img
        src={imgSrc}
        alt="NVIEL — World's Personalization Platform"
        onError={() => {
          if (imgSrc !== '/nviel_official_logo.jpg') {
            setImgSrc('/nviel_official_logo.jpg');
          }
        }}
        referrerPolicy="no-referrer"
        loading="eager"
        decoding="async"
        className={`${selectedSize} w-auto max-w-full object-contain rounded-xl drop-shadow-sm transition-opacity duration-300`}
        style={{
          objectFit: 'contain',
        }}
      />
    </div>
  );
};

