export default function SkeletonRows({ count = 3, className = '' }) {
  return (
    <div aria-label="Loading content" className={`skeleton-rows ${className}`} role="status">
      {Array.from({ length: count }, (_value, index) => (
        <div className="skeleton-row" key={index}>
          <span className="skeleton-avatar" />
          <span className="skeleton-lines"><i /><i /><i /></span>
        </div>
      ))}
    </div>
  );
}
