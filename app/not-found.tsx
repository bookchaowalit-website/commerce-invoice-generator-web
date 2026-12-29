import Link from "next/link";
import { LedgerTop } from "@/components/ledger-shell";

export default function NotFound() {
  return (
    <div className="as">
      <a className="as-skip" href="#main">ข้ามไปที่เนื้อหา</a>
      <LedgerTop lang="th" />
      <main id="main" className="iv-page" tabIndex={-1}>
        <h1>ไม่พบหน้านี้</h1>
        <p><Link className="iv-back" href="/">กลับไปที่ร่างใบแจ้งหนี้</Link></p>
      </main>
    </div>
  );
}
