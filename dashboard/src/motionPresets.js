// Shared Motion.dev spring & transition presets for DROWNT Console
export const SPRING_SNAPPY = {
  type: 'spring',
  stiffness: 340,
  damping: 25,
  mass: 0.85,
};

export const SPRING_GENTLE = {
  type: 'spring',
  stiffness: 240,
  damping: 24,
};

export const PAGE_VARIANTS = {
  initial: { opacity: 0, y: 18, scale: 0.99 },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { type: 'spring', stiffness: 300, damping: 26 },
  },
  exit: {
    opacity: 0,
    y: -10,
    scale: 0.99,
    transition: { duration: 0.16, ease: [0.4, 0, 1, 1] },
  },
};

export const CARD_STAGGER = (index = 0) => ({
  initial: { opacity: 0, y: 18, scale: 0.97 },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      delay: Math.min(index * 0.065, 0.32),
      type: 'spring',
      stiffness: 310,
      damping: 24,
    },
  },
});
