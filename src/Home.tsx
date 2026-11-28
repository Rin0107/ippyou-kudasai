// 本体の画面: 下のタブ (答える・聞く・マイページ) で 1 つだけを出す。中身は後の task。
import { useState } from "react";

const TABS = ["答える", "聞く", "マイページ"] as const;
type Tab = (typeof TABS)[number];

export function Home() {
  const [tab, setTab] = useState<Tab>("答える");
  return (
    <main>
      <h1>{"ippyou-kudasai"}</h1>
      <section aria-label={tab} />
      <nav aria-label="画面" className="tabs">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            aria-current={t === tab ? "page" : undefined}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </nav>
    </main>
  );
}
