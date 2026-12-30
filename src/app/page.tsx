import Link from "next/link";
import styles from "./page.module.css";

export default function Home() {
  return (
    <main className={styles.landing}>
      <h1 className="font-evanescent"><span className="st-brand">SERRIAN TIDE</span></h1>
      <Link href="/login" className={styles.enter} aria-label="Enter Your Imagination" aria-describedby="entrance-hint">
        Enter Your Imagination
        <span className={styles.hint} id="entrance-hint" role="tooltip">Sign in, create an account or use a recovery code.</span>
      </Link>
    </main>
  );
}
