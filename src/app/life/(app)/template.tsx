// Remounts on every page, so each page arrives with a short fade-up (life.css,
// .life-enter); off for people who ask for reduced motion.
export default function LifeTemplate({ children }: { children: React.ReactNode }) {
  return <div className="life-enter">{children}</div>;
}
