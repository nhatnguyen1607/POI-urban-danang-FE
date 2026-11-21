export function BrandMark({
  compact = false,
  inverse = false,
  showTagline = true,
}: {
  compact?: boolean;
  inverse?: boolean;
  showTagline?: boolean;
}) {
  return (
    <div className={`ua-brand-mark${compact ? ' ua-brand-mark--compact' : ''}${inverse ? ' ua-brand-mark--inverse' : ''}`}>
      <img
        className="ua-brand-mark__logo"
        src="/assets/brand/navigo-logo.png"
        alt={compact ? 'NaviGo' : ''}
        width={40}
        height={44}
        decoding="async"
      />
      {!compact && (
        <span className="ua-brand-mark__text">
          <strong>NaviGo</strong>
          {showTagline && <small>Explore Da Nang Smarter</small>}
        </span>
      )}
    </div>
  );
}
