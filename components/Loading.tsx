export default function Loading({ label = 'Loading your workspace…' }: { label?: string }) {
  return <div className="fpp-loading-screen"><div className="fpp-loader-wrap"><div className="fpp-loader-orbit"/><div className="fpp-loader-core">F</div></div><p className="fpp-loading-label">{label}</p><span className="fpp-loading-caption">FURTHER PROCESSING PROJECT</span></div>;
}
