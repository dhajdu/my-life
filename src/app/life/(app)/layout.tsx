import { Manrope } from 'next/font/google';
import { cookies } from 'next/headers';
import { requireOwner } from '@/lib/life/auth';
import Sidebar from '@/components/life/Sidebar';
import { FOLD_COOKIE } from '@/components/life/nav';
import { ownerName } from '@/lib/life/profile';
import '../life.css';

// The app's typeface.
const manrope = Manrope({ subsets: ['latin'], variable: '--life-font' });

export default async function LifeAppLayout({ children }: { children: React.ReactNode }) {
  const { supabase } = await requireOwner();
  // Pinned pages, shared with the iPhone app's More screen.
  const { data: pins } = await supabase.from('nav_pins').select('href').order('created_at');
  // Folded or open, as last left, so the first frame is drawn that way.
  const folded = (await cookies()).get(FOLD_COOKIE)?.value === '1';

  return (
    <div className={`life-shell ${manrope.variable}`}>
      <Sidebar ownerName={ownerName()} initialFolded={folded} initialPins={(pins ?? []).map((p) => p.href)} />
      <main className="life-main">{children}</main>
    </div>
  );
}
