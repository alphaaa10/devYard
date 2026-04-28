import { useEffect, useState, useRef } from 'react';
import { motion, useMotionValue, useSpring } from 'framer-motion';

const CustomCursor = () => {
  const cursorX = useMotionValue(-100);
  const cursorY = useMotionValue(-100);
  const springX = useSpring(cursorX, { damping: 25, stiffness: 300 });
  const springY = useSpring(cursorY, { damping: 25, stiffness: 300 });

  const [expanded, setExpanded] = useState(false);
  const [cursorText, setCursorText] = useState('');
  const [visible, setVisible] = useState(false);
  const isTouchRef = useRef(false);

  useEffect(() => {
    // Detect touch device
    const checkTouch = () => {
      isTouchRef.current = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    };
    checkTouch();

    if (isTouchRef.current) return;

    const onMouseMove = (e: MouseEvent) => {
      cursorX.set(e.clientX - 6);
      cursorY.set(e.clientY - 6);
      if (!visible) setVisible(true);
    };

    const onMouseOver = (e: MouseEvent) => {
      const target = (e.target as HTMLElement).closest('[data-cursor]');
      if (target) {
        setExpanded(true);
        setCursorText((target as HTMLElement).dataset.cursor || '');
      }
    };

    const onMouseOut = (e: MouseEvent) => {
      const target = (e.target as HTMLElement).closest('[data-cursor]');
      if (target) {
        setExpanded(false);
        setCursorText('');
      }
    };

    const onMouseLeave = () => {
      setVisible(false);
    };

    window.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseover', onMouseOver);
    document.addEventListener('mouseout', onMouseOut);
    document.addEventListener('mouseleave', onMouseLeave);

    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseover', onMouseOver);
      document.removeEventListener('mouseout', onMouseOut);
      document.removeEventListener('mouseleave', onMouseLeave);
    };
  }, [cursorX, cursorY, visible]);

  if (isTouchRef.current) return null;

  return (
    <motion.div
      className={`cursor-dot ${expanded ? 'expanded' : ''}`}
      style={{
        x: springX,
        y: springY,
        opacity: visible ? 1 : 0,
      }}
      animate={{
        width: expanded ? 80 : 12,
        height: expanded ? 80 : 12,
      }}
      transition={{ type: 'spring', damping: 20, stiffness: 300 }}
    >
      {expanded && cursorText && (
        <motion.span
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="flex items-center justify-center w-full h-full text-[10px] uppercase tracking-[0.2em] text-white/70 font-medium"
        >
          {cursorText}
        </motion.span>
      )}
    </motion.div>
  );
};

export default CustomCursor;
