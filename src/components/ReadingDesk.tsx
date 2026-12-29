"use client";

import { useState } from "react";
import type { BookPreset } from "@/lib/types";
import type { ReadingPosition, useReadingHistory } from "@/lib/useReadingHistory";
import { memoryCard, putCard, type Card } from "@/lib/practice";
import { ReaderDialog } from "./ReaderDialog";
import { MemoryDesk } from "./MemoryDesk";
import { BookDebate } from "./BookDebate";
import { ReadingClub } from "./ReadingClub";

export const pages = ["Daily recall","Knowledge graph","Cross-book debate","Reading clubs"] as const;
export type DeskPage = typeof pages[number];

export function ReadingDesk({history,position,initial,close,openBook,openGuide}:{
  history:ReturnType<typeof useReadingHistory>;
  position:ReadingPosition;
  initial:{page:DeskPage;card?:Card};
  close:()=>void;
  openBook:(entry:ReadingPosition)=>void;
  openGuide:(guide:BookPreset)=>void;
}) {
  const [page,setPage] = useState(initial.page);
  const [draft,setDraft] = useState(initial.card);
  return <ReaderDialog title="Reading desk" close={close}>
    <nav aria-label="Reading tools" className="row">
      {pages.map(label=><button key={label} className={page===label?"primary":"quiet"}
        aria-pressed={page===label} onClick={()=>{setDraft(undefined);setPage(label);}}>{label}</button>)}
    </nav>
    {(history.paused || history.failed) && <p role="status">Browser saving is unavailable or paused. Changes are temporary.</p>}
    {page==="Reading clubs"?<ReadingClub openGuide={openGuide}/>:
      page==="Cross-book debate"?<BookDebate current={position} saved={history.saved} language={position.language}
        save={(sources,question,turns)=>{
          const pair = JSON.stringify(sources.map(s=>s.book.id));
          history.setPractice(prev=>sources.reduce((state,source,i)=>{
            const quotes=turns.filter((_,j)=>j%2===i).map(t=>t.citation.quote);
            return putCard(state,memoryCard(source.book,source.chapter,"pair:"+pair+question,
              question,quotes.join("\n\n"),question));
          },prev));
        }}/>:
        <MemoryDesk key={page} map={page==="Knowledge graph"} initialCard={draft}
          history={history} position={position} openBook={openBook}/>}
  </ReaderDialog>;
}
