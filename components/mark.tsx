/** Logo: an R whose bowl is a turned lacquer lid. */
export function Mark({ className = 'h-9 w-auto' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 56" className={className} aria-hidden="true">
      <path fill="currentColor" d="M2 2h12v52H2zM18 38h11l17 16H30z" />
      <path fill="#d8232f" d="M18 2h10a16 16 0 0 1 0 32H18z" />
      <path fill="#17120e" d="M18 7h10a11 11 0 0 1 0 22H18z" />
      <path fill="#ffc310" d="M18 9h10a9 9 0 0 1 0 18H18z" />
      <path fill="#17120e" d="M18 13h10a5 5 0 0 1 0 10H18z" />
      <path fill="#0a8a69" d="M18 15h10a3 3 0 0 1 0 6H18z" />
    </svg>
  );
}
