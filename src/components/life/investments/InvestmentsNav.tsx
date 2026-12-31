import Link from 'next/link';

const VIEWS = [
  ['overview', 'Overview', '/life/investments'],
  ['chart', 'Chart', '/life/investments/chart'],
] as const;

export function InvestmentsNav({ current }: { current: (typeof VIEWS)[number][0] }) {
  return (
    <nav className="life-seg" aria-label="Investments views">
      {VIEWS.map(([k, label, href]) => (
        <Link key={k} href={href} aria-current={k === current ? 'page' : undefined}>{label}</Link>
      ))}
    </nav>
  );
}
