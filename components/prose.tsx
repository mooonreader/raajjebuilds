import type { ReactNode } from 'react';
export const Prose = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="wrap py-10 md:py-16"><h1 className="text-5xl md:text-7xl">{title}</h1><div className="prose mt-6 text-lg">{children}</div></div>
);
