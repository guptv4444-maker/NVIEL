/**
 * High-performance client-side image compression & optimization utility.
 * Designed for mobile networks (2G/3G/4G/5G) across Indian Tier 1/2/3 cities.
 * Compresses heavy smartphone camera photos (5MB-15MB) down to clean WebP/JPEG under 250KB
 * with aspect ratio preservation, canvas resizing, and metadata stripping.
 */

export interface CompressionResult {
  dataUrl: string;
  originalSizeBytes: number;
  compressedSizeBytes: number;
  width: number;
  height: number;
  compressionRatio: number; // e.g. 85 for 85% reduction
  mimeType: string;
}

export interface CompressOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number; // 0.1 to 1.0 (default 0.82)
  targetFormat?: 'image/jpeg' | 'image/webp';
}

export const compressImageFile = async (
  file: File,
  options: CompressOptions = {}
): Promise<CompressionResult> => {
  const {
    maxWidth = 1600,
    maxHeight = 1600,
    quality = 0.82,
    targetFormat = 'image/jpeg'
  } = options;

  const originalSizeBytes = file.size;

  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onerror = () => {
      reject(new Error('Failed to read file for compression'));
    };

    reader.onload = (e) => {
      const img = new Image();
      img.onerror = () => {
        reject(new Error('Failed to load image in browser memory'));
      };

      img.onload = () => {
        try {
          let { width, height } = img;

          // Compute bounded dimensions keeping aspect ratio
          if (width > maxWidth || height > maxHeight) {
            if (width / height > maxWidth / maxHeight) {
              height = Math.round((height * maxWidth) / width);
              width = maxWidth;
            } else {
              width = Math.round((width * maxHeight) / height);
              height = maxHeight;
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;

          const ctx = canvas.getContext('2d', { alpha: false });
          if (!ctx) {
            // Fallback if 2d context fails
            resolve({
              dataUrl: e.target?.result as string,
              originalSizeBytes,
              compressedSizeBytes: originalSizeBytes,
              width: img.width,
              height: img.height,
              compressionRatio: 0,
              mimeType: file.type
            });
            return;
          }

          // Fill white background for transparent PNGs converted to JPEG
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, width, height);

          // Render image smoothly
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, width, height);

          // Convert to target format
          const dataUrl = canvas.toDataURL(targetFormat, quality);
          
          // Estimate compressed size in bytes from base64 length
          const base64Length = dataUrl.split(',')[1]?.length || 0;
          const compressedSizeBytes = Math.round((base64Length * 3) / 4);

          const reduction = Math.max(
            0,
            Math.round(((originalSizeBytes - compressedSizeBytes) / originalSizeBytes) * 100)
          );

          resolve({
            dataUrl,
            originalSizeBytes,
            compressedSizeBytes,
            width,
            height,
            compressionRatio: reduction,
            mimeType: targetFormat
          });
        } catch (err) {
          reject(err);
        }
      };

      img.src = e.target?.result as string;
    };

    reader.readAsDataURL(file);
  });
};

export const formatBytes = (bytes: number): string => {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
};
