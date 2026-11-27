export function CrosshairBox({ children, className = '', ...props }) {
  return (
    <div className={`rp-crosshair-box ${className}`} {...props}>
      <span className="rp-crosshair tl" aria-hidden="true">+</span>
      <span className="rp-crosshair tr" aria-hidden="true">+</span>
      <span className="rp-crosshair bl" aria-hidden="true">+</span>
      <span className="rp-crosshair br" aria-hidden="true">+</span>
      {children}
    </div>
  );
}
