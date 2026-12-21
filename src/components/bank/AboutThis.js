/**
 * Background explanation kept one click away, so question bank pages lead with the task, not the text.
 * Closed by default; the text stays in the page (screen readers and search still find it).
 */
export function AboutThis({ children, label = 'About this', className = '' }) {
  return (
    <details className={`group text-sm text-gray-600 ${className}`} data-testid="about-this">
      <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-blue-700 hover:underline [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true" className="inline-block transition-transform group-open:rotate-90">›</span> {label}
      </summary>
      <div className="mt-1.5 max-w-3xl space-y-1.5">{children}</div>
    </details>
  );
}

export default AboutThis;
