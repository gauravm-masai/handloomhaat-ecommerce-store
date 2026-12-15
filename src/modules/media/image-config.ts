export const IMAGE_VARIANTS = {
  thumbnail: {
    width: 160,
    height: 200,
    quality: 80,
  },
  small: {
    width: 320,
    height: 400,
    quality: 80,
  },
  medium: {
    width: 480,
    height: 600,
    quality: 82,
  },
  large: {
    width: 640,
    height: 800,
    quality: 85,
  },
  xl: {
    width: 960,
    height: 1200,
    quality: 88,
  },
  xxl: {
    width: 1280,
    height: 1600,
    quality: 90,
  },
  zoom: {
    width: 1920,
    height: 2400,
    quality: 92,
  },
} as const;

export const TRY_ON_CONFIG = {
  width: 1024,
  height: 1280,
  quality: 95,
} as const;

export type ImageVariant = keyof typeof IMAGE_VARIANTS;