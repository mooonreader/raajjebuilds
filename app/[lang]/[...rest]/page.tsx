import { notFound } from 'next/navigation';
// Any address we don't have gets our own 404 page, not the plain one.
export default function Missing() { notFound(); }
