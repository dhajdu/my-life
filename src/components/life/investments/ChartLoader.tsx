'use client';

import dynamic from 'next/dynamic';
import type { ComponentProps } from 'react';
import type { ChartDesk as Desk } from './ChartDesk';

// The chart library draws on a canvas and is only wanted here, so it loads in
// the browser, after the page.
const ChartDesk = dynamic(() => import('./ChartDesk').then((m) => m.ChartDesk), {
  ssr: false,
  loading: () => <div className="life-card life-ch-loading">Loading the chart…</div>,
});

export const ChartLoader = (props: ComponentProps<typeof Desk>) => <ChartDesk {...props} />;
