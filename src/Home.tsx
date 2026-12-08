// 本体の画面: 下のタブ (答える・聞く・マイページ) で 1 つだけを出す。中身は後の task。
import { useState } from "react";
import { AskForm } from "./AskForm";
import { Deck } from "./Deck";
import { MyPage } from "./MyPage";

const TABS = ["答える", "聞く", "マイページ"] as const;
type Tab = (typeof TABS)[number];

export function Home({ onSignedOut }: { onSignedOut: () => void }) {
  const [tab, setTab] = useState<Tab>("答える");
  // 聞いた直後だけ、マイページの上に「票を返すと先に回る」の知らせを出す
  const [asked, setAsked] = useState(false);
  return (
    <main className="home">
      <h1>一票ください</h1>
      <section aria-label={tab}>
        {tab === "答える" && <Deck onAsk={() => setTab("聞く")} />}
        {tab === "聞く" && (
          <AskForm
            onAsked={() => {
              setAsked(true);
              setTab("マイページ");
            }}
            onMyPage={() => setTab("マイページ")}
          />
        )}
        {tab === "マイページ" && (
          <MyPage
            onSignedOut={onSignedOut}
            asked={asked}
            onAsk={() => setTab("聞く")}
            onAnswer={() => {
              setAsked(false);
              setTab("答える");
            }}
          />
        )}
      </section>
      <nav aria-label="画面" className="tabs">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            aria-current={t === tab ? "page" : undefined}
            onClick={() => {
              setAsked(false);
              setTab(t);
            }}
          >
            <i aria-hidden="true" />
            {t}
          </button>
        ))}
      </nav>
    </main>
  );
}
