import { connection } from 'next/server';
import { Manrope } from 'next/font/google';
import LoginForm from './LoginForm';
import { lifeTimeZone, ownerFirstName } from '@/lib/life/profile';
import '../life.css';

const manrope = Manrope({ subsets: ['latin'], variable: '--life-font' });

// The link under the form: the site's own address when one is set.
function homeLabel(): string {
  const url = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!url) return 'Back to the home page';
  try {
    return `Back to ${new URL(url).hostname.replace(/^www\./, '')}`;
  } catch {
    return 'Back to the home page';
  }
}

export default async function LifeLoginPage() {
  // Render per request: the form creates a Supabase client, which needs env
  // vars that are not available when prerendering at build time.
  await connection();
  return (
    <div className={`life-shell ${manrope.variable}`}>
      <LoginForm firstName={ownerFirstName()} timeZone={lifeTimeZone()} homeLabel={homeLabel()} />
    </div>
  );
}
