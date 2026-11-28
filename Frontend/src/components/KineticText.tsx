import { useRef } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';

interface KineticTextProps {
  text: string;
}

const KineticText: React.FC<KineticTextProps> = ({ text }) => {
  const containerRef = useRef<HTMLDivElement>(null);

  const { scrollYProgress } = useScroll();

  // Translate the text horizontally as the user scrolls (moves left by up to 25%)
  const x = useTransform(scrollYProgress, [0, 1], ['5%', '-25%']);

  return (
    <div
      ref={containerRef}
      className="fixed top-1/2 left-0 w-full -translate-y-1/2 pointer-events-none z-0 overflow-hidden"
    >
      <motion.h1
        style={{ x }}
        className="whitespace-nowrap font-heading text-[15vw] leading-none uppercase tracking-[-0.04em] text-white/[0.03] select-none"
      >
        {text}
      </motion.h1>
    </div>
  );
};

export default KineticText;
