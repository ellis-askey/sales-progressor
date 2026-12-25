import styles from "./FirstLookSkeleton.module.css";

export function FirstLookSkeleton({ hub = false }: { hub?: boolean }) {
  const panel = (
    <div className={styles.panel}>
      <i style={{ width: "40%" }} />
      <i style={{ height: 5 }} />
      {["62%", "74%", "52%"].map((width) => (
        <div key={width}>
          <i />
          <i style={{ width }} />
        </div>
      ))}
    </div>
  );
  if (!hub)
    return (
      <div role="status" aria-label="Loading example" className={styles.slot}>
        {panel}
      </div>
    );
  return (
    <div role="status" aria-label="Loading your Hub" className={styles.frame}>
      <div className={styles.grid}>
        <div className={styles.hero}>
          <i style={{ width: "53%", height: 26 }} />
          <i style={{ width: "74%" }} />
          <i style={{ width: "46%" }} />
          <i style={{ width: 138, height: 40 }} />
        </div>
        {panel}
        {panel}
        {panel}
      </div>
    </div>
  );
}
