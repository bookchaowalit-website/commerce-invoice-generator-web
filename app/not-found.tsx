import Link from "next/link";
import { AppTop } from "@/components/app-shell";

export default function NotFound() {
  return (
    <div className="as">
      <a className="as-skip" href="#main">Skip to content</a>
      <AppTop name="Ledger" tagline="THB invoice draft" />
      <main id="main" className="iv-page" tabIndex={-1}>
        <h1>Page not found</h1>
        <p><Link className="iv-back" href="/">Back to the invoice draft</Link></p>
      </main>
    </div>
  );
}
