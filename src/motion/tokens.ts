// Motion Design Tokens for Avenor (v2)
// Standardized cubic-bezier easing [0.22, 1, 0.36, 1]
// Standard durations: fast 180ms, base 320ms, slow 600ms

export const MOTION_EASE = [0.22, 1, 0.36, 1] as const;

export const MOTION_DURATION = {
  fast: 0.18, // 180ms
  base: 0.32, // 320ms
  slow: 0.60, // 600ms
} as const;

// Route transitions: fade + 12px slide
export const pageVariants = {
  initial: {
    opacity: 0,
    y: 12,
  },
  animate: {
    opacity: 1,
    y: 0,
    transition: {
      duration: MOTION_DURATION.base,
      ease: MOTION_EASE,
    },
  },
  exit: {
    opacity: 0,
    y: -8,
    transition: {
      duration: MOTION_DURATION.fast,
      ease: MOTION_EASE,
    },
  },
};

// Reduced motion fallback (fades only, no transform)
export const reducedMotionPageVariants = {
  initial: { opacity: 0 },
  animate: {
    opacity: 1,
    transition: { duration: MOTION_DURATION.base },
  },
  exit: {
    opacity: 0,
    transition: { duration: MOTION_DURATION.fast },
  },
};

// Staggered reveal for hero sections and lists
export const staggerContainerVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.08,
      delayChildren: 0.05,
    },
  },
};

export const staggerItemVariants = {
  hidden: { opacity: 0, y: 14 },
  show: {
    opacity: 1,
    y: 0,
    transition: {
      duration: MOTION_DURATION.base,
      ease: MOTION_EASE,
    },
  },
};

// Step slide transitions for registration stepper
export const stepVariants = {
  enter: (direction: number) => ({
    x: direction > 0 ? 20 : -20,
    opacity: 0,
  }),
  center: {
    x: 0,
    opacity: 1,
    transition: {
      duration: MOTION_DURATION.base,
      ease: MOTION_EASE,
    },
  },
  exit: (direction: number) => ({
    x: direction < 0 ? 20 : -20,
    opacity: 0,
    transition: {
      duration: MOTION_DURATION.fast,
      ease: MOTION_EASE,
    },
  }),
};

// Card hover lift and soft shadow deepening
export const cardHoverProps = {
  whileHover: { y: -4, transition: { duration: 0.2, ease: MOTION_EASE } },
  whileTap: { scale: 0.98 },
};
