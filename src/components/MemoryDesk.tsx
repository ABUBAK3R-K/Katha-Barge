"use client";

import { useEffect, useState } from "react";
import { activity, dayKey, memoryCard, putCard, recordDay, schedule, type Card } from "@/lib/practice";
import { recallPrompt } from "@/lib/recall";
import type { ReadingPosition, useReadingHistory } from "@/lib/useReadingHistory";

type History = ReturnType<typeof useReadingHistory>;

export function MemoryDesk({ history, position, initialCard, map, openBook }: {
  history: History; position: ReadingPosition; initialCard?: Card; map:boolean;
  openBook:(entry:ReadingPosition)=>void;
}) {
  const { practice, setPractice } = history;
  const { cards, days, goal } = practice;
  const [now,setNow] = useState(Date.now);
  const [selected,setSelected] = useState<Card | undefined>(initialCard);
  const [editing,setEditing] = useState(!!initialCard);
  const [revealed,setRevealed] = useState(false);
  const [reply,setReply] = useState("");
  useEffect(()=>{
    const timer = setInterval(()=>setNow(Date.now()),30000);
    return ()=>clearInterval(timer);
  },[]);
  const today = dayKey(new Date(now));
  const { week, count, streak } = activity(days,new Date(now));
  const due = cards.filter(c => c.due <= now).sort((a,b)=>a.due-b.due);
  const entry = history.saved[0] ?? position;
  const {book,chapter,language} = entry;
  const prompt = recallPrompt(book.id,book.excerptMarkdown,language);
  const daily = memoryCard(book,chapter,"recall",prompt.question,prompt.reference + "\n\n" + prompt.passage);
  const completed = cards.filter(c=>c.lastReview===today).length;
  function open(card?: Card, edit = false) {
    setSelected(card); setEditing(edit); setRevealed(false); setReply("");
  }
  function review(card: Card, known: boolean) {
    const next = schedule(card,known);
    setPractice(prev => recordDay(putCard(prev,next)));
    if (card.id === JSON.stringify([card.bookId,card.chapter,"recall"])) {
      history.setReviews(prev=>({...prev,[card.bookId+":"+card.chapter]:next.due}));
    }
    setNow(Date.now());
    open(due.find(item=>item.id!==card.id));
  }

  if (selected) {
    const saved = history.saved.find(e=>e.book.id===selected.bookId && e.chapter===selected.chapter);
    return <>
      <button className="quiet" onClick={()=>open()}>← {map ? "Connections" : "My cards"}</button>
      <div className="paper space-y-3">
        <p className="eyebrow">{selected.title} · Chapter {selected.chapter+1}</p>
        {editing ? <form className="space-y-3" onSubmit={e=>{
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          const field = (name:string)=>String(data.get(name)).trim();
          const card = {...selected,question:field("question"),answer:field("answer"),tag:field("tag")};
          if (!card.question || !card.answer || !card.tag) return;
          setPractice(prev=>putCard(prev,card)); open();
        }}>
          <label>Card question<textarea name="question" defaultValue={selected.question} required rows={2} maxLength={500}/></label>
          <label>Answer or evidence<textarea name="answer" defaultValue={selected.answer} required rows={5} maxLength={1800}/></label>
          <label>Concept<input name="tag" list="concepts" required defaultValue={selected.tag} maxLength={48}/></label>
          <datalist id="concepts">{[...new Set(cards.map(c=>c.tag))].map(tag=><option key={tag} value={tag}/>)}</datalist>
          <p className="small">Use the same concept on two books to connect them in the graph.</p>
          <button className="action">Save card</button>
        </form> : <>
          <h3>{selected.question}</h3>
          <textarea rows={2} aria-label="Recall from memory" placeholder="Recall it before you reveal the answer…" value={reply}
            onChange={e=>setReply(e.target.value)} readOnly={revealed} maxLength={1200}/>
          {!revealed ? <button className="action" onClick={()=>setRevealed(true)}>Reveal answer</button> :
            <div className="space-y-3" role="status">
              <p className="tile whitespace-pre-line">{selected.answer}</p>
              <div className="row">
                <button className="quiet" onClick={()=>review(selected,false)}>Again in 10 min</button>
                <button className="action" onClick={()=>review(selected,true)}>Remembered · {Math.min(30,selected.interval*2 || 1)}d</button>
              </div>
            </div>}
          <div className="row">
            <button className="quiet" onClick={()=>setEditing(true)}>Edit card</button>
            {saved && <button className="quiet" onClick={()=>openBook(saved)}>Open chapter</button>}
            <button className="quiet" onClick={()=>{
              if (window.confirm("Delete this card?")) {
                setPractice(prev=>({...prev,cards:prev.cards.filter(c=>c.id!==selected.id)}));
                open();
              }
            }}>Delete card</button>
          </div>
        </>}
      </div>
    </>;
  }
  if (map) return <KnowledgeGraph cards={cards} onSelect={open} />;
  return <>
    <div className="grid gap-3 sm:grid-cols-2">
      <section className="paper space-y-3">
        <p className="eyebrow">Daily recall</p>
        <h3>{due.length ? due.length+" due now" : completed ? "Today’s review complete" : "One idea from memory"}</h3>
        <p className="small">{completed} reviewed today · {cards.length} saved</p>
        {due.length || !cards.length ? <button className="action" onClick={()=>open(due[0] ?? daily)}>Start daily recall</button> :
          <><p className="small">Next review {new Date(Math.min(...cards.map(c=>c.due))).toLocaleString()}</p>
          <button className="quiet" onClick={()=>open([...cards].sort((a,b)=>a.due-b.due)[0])}>Practice early</button></>}
      </section>
      <section className="paper space-y-2">
        <p className="eyebrow">{streak} day streak · {count} of {goal} days this week</p>
        <div className="grid grid-cols-7 gap-1 text-center">{week.map((day,i)=>
          <span title={day} key={day} className={"rounded-lg py-2 text-xs "+(days.includes(day) ? "bg-[#15594f] text-white":"bg-[#f4ecdf]")}>
            {"MTWTFSS"[i]}{days.includes(day) ? " ✓" : ""}</span>)}</div>
        <label>Weekly reading goal<select value={goal} onChange={e=>{const goal=Number(e.target.value);setPractice(prev=>({...prev,goal}));}}>
          {week.map((_,i)=><option key={i} value={i+1}>{i+1} {i===0?"day":"days"}</option>)}</select></label>
        <p className="small">Mark a reading day in Studio, save a note or finish recall. Each local date counts once.</p>
      </section>
    </div>
    <div className="row justify-between"><h3>Memory cards</h3>
      <button className="primary" onClick={()=>open(memoryCard(position.book,position.chapter,crypto.randomUUID(),"",""),true)}>New card</button>
    </div>
    {!cards.length && <p className="small">Save a chapter note as a card or try Explain It Back in Studio.</p>}
    <div className="grid gap-2 sm:grid-cols-2">{cards.map(card=>
      <button key={card.id} className="paper space-y-1 text-left" onClick={()=>open(card)}>
        <span className="eyebrow">{card.tag} · {card.due<=now?"Due":new Date(card.due).toLocaleDateString()}</span>
        <strong className="block">{card.question}</strong>
        <span className="small">{card.title} · Ch. {card.chapter+1}</span>
      </button>)}</div>
  </>;
}

function KnowledgeGraph({cards,onSelect}:{cards:Card[];onSelect:(card:Card)=>void}) {
  const normalize = (s:string)=>s.trim().normalize().toLowerCase();
  const [filter,setFilter] = useState("");
  const tags = [...new Set(cards.map(c=>normalize(c.tag)))];
  const current = tags.includes(filter) ? filter : tags[0];
  const linked = cards.filter(c=>normalize(c.tag)===current);
  const books = [...new Set(linked.map(c=>c.bookId))];
  if (!cards.length) return <p className="paper">Save your first memory card to map a concept to a book. Cards with matching concepts connect across chapters and books.</p>;
  return <>
    <p className="small">Choose a concept to trace it through your reading. Edit a card’s concept to change its connections.</p>
    <div className="row">{tags.map(tag=><button key={tag} className={tag===current?"primary":"quiet"}
      aria-pressed={tag===current} onClick={()=>setFilter(tag)}>{tag} · {cards.filter(c=>normalize(c.tag)===tag).length}</button>)}</div>
    <div className="paper space-y-3">
      <p className="eyebrow">{books.length} books · {linked.length} cards</p>
      {books.map(id=>{
        const nodes = linked.filter(c=>c.bookId===id);
        const siblings = tags.filter(t=>t!==current && cards.some(c=>c.bookId===id && normalize(c.tag)===t));
        return <div key={id} className="grid grid-cols-[28%_8%_1fr] items-center">
          <div className="rounded-xl bg-[#16213e] p-2 text-center font-semibold text-white">{current}</div>
          <div className="border-t-2 border-[#b57223]"/>
          <div className="min-w-0 rounded-xl border border-[#c6b896] p-3">
            <strong>{nodes[0].title}</strong>
            <div className="ml-1 border-l-2 border-[#b57223]">{nodes.map(c=>
              <button key={c.id} onClick={()=>onSelect(c)} className="block w-full p-2 text-left text-xs text-[#15594f] underline">↳ Ch. {c.chapter+1} · {c.question}</button>)}</div>
            {siblings.length>0 && <div className="row">{siblings.map(t=><button className="quiet" key={t} onClick={()=>setFilter(t)}>→ {t}</button>)}</div>}
          </div>
        </div>;
      })}
    </div>
  </>;
}
