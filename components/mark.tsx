import { MARK_INNER } from '@/lib/mark';
export function Mark({ className = 'size-10' }: { className?: string }) {
  return <svg viewBox="0 0 64 64" className={className} aria-hidden="true" dangerouslySetInnerHTML={{ __html: MARK_INNER }} />;
}
