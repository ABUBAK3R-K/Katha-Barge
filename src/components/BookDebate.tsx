"use client";

import { useEffect, useRef, useState } from "react";
import { BOOK_PRESETS } from "@/data/presets";
import type { BargeInResponse, BookPreset, SupportedLanguageKey } from "@/lib/types";
import type { ReadingPosition } from "@/lib/useReadingHistory";
import { getLanguageConfig } from "@/lib/languages";
import { SourcePassage } from "./SourcePassage";

type Turn = {text:string; citation:NonNullable<BargeInResponse["citation"]>};
type Reading = {book:BookPreset;chapter:number};

export function BookDebate({current, saved, language, save}:{
  current:ReadingPosition; saved:ReadingPosition[];language:SupportedLanguageKey;
  save:(sources:Reading[],question:string,turns:Turn[])=>void;
}) {
  const list:Reading[] = [current,...saved,...BOOK_PRESETS.map(book=>({book,chapter:0}))]
    .filter((entry,i,items)=>items.findIndex(item=>item.book.id===entry.book.id)===i);
  const [ids,setIds] = useState([list[0].book.id,list[1].book.id]);
  const selected = ids.map(id=>list.find(entry=>entry.book.id===id)!);
  const [question,setQuestion] = useState("When does a short-term gain create a longer-term risk?");
  const [result,setResult] = useState<{live:boolean;turns:Turn[];question:string}>();
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const [pinned,setPinned] = useState(false);
  const [playing,setPlaying] = useState<number>();
  const request = useRef<AbortController | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(()=>()=>{ request.current?.abort();audio.current?.pause(); },[]);

  function stop() {
    request.current?.abort();
    audio.current?.pause();
    setPlaying(undefined);
  }
  async function run() {
    stop();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true); setError("");setPinned(false);setResult(undefined);
    try {
      const response = await fetch("/api/compare",{
        method:"POST",headers:{"Content-Type":"application/json"},signal:controller.signal,
        body:JSON.stringify({books:selected.map(({book})=>({title:book.title,excerpt:book.excerptMarkdown.slice(0,12000)})),question,language})
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.error);
      setResult({...data,question});
    } catch (err) {setError(err instanceof Error?err.message:"Comparison unavailable.");}
    finally {setBusy(false);}
  }
  async function play() {
    if (!result) return;
    const controller = new AbortController();
    request.current = controller;
    setError("");
    try {
      for (const [i,turn] of result.turns.entries()) {
        if (controller.signal.aborted) return;
        setPlaying(i);
        const response = await fetch("/api/tts", {method:"POST",headers:{"Content-Type":"application/json"},
          signal:controller.signal,body:JSON.stringify({text:turn.text,language,speaker:i%2?"host_b":"host_a"})});
        const data = await response.json();
        if (!data.audioBase64) throw Error();
        if (controller.signal.aborted) return;
        const el = new Audio("data:"+data.mimeType+";base64,"+data.audioBase64);
        audio.current = el;
        await new Promise<void>((resolve,reject)=>{
          controller.signal.addEventListener("abort",()=>resolve(),{once:true});
          el.onended=()=>resolve();el.onerror=reject;void el.play().catch(reject);
        });
      }
    } catch { if (!controller.signal.aborted) setError("Audio unavailable. The transcript is still available."); }
    finally { if (!controller.signal.aborted) setPlaying(undefined); }
  }
  return <>
    <p className="small">Choose two study guides or recent excerpts. Live comparison sends the question and passages to Sarvam in your selected broadcast language ({getLanguageConfig(language).englishName}).</p>
    <form onSubmit={e=>{e.preventDefault();void run();}} className="paper space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">{ids.map((id,i)=>
        <label key={i}>Host {i?"B":"A"} source
          <select value={id} disabled={busy} onChange={e=>{
            stop();setResult(undefined);setIds(ids.map((old,j)=>i===j?e.target.value:old));
          }}>
            {list.map(({book,chapter})=><option key={book.id} value={book.id}>{book.title} · Ch. {chapter+1}</option>)}
          </select>
        </label>)}</div>
      <label>Debate question<input maxLength={400} disabled={busy} value={question} onChange={e=>setQuestion(e.target.value)}/></label>
      {ids[0]===ids[1] && <p>Select two different books.</p>}
      <button className="primary" disabled={busy || !question.trim() || ids[0]===ids[1]}>{busy?"Preparing…":"Start cross-book debate"}</button>
    </form>
    {error && <p role="alert">{error}</p>}
    {result && <div className="space-y-3" aria-live="polite">
      <div className="row">
        <span className="eyebrow">{result.live?"AI debate":"Source comparison · Live debate unavailable"}</span>
        {result.live && <button className="action" onClick={playing===undefined?play:stop}>{playing===undefined?"Listen to both hosts":"Stop audio"}</button>}
        <button className="quiet" disabled={pinned} onClick={()=>{save(selected,result.question,result.turns);setPinned(true);}}>{pinned?"Linked in graph":"Link both readings"}</button>
      </div>
      <h3>{result.question}</h3>
      {result.turns.map((turn,i)=>{
        const source=selected[i%2].book;
        return <article key={i} className={playing===i?"paper ring-2 ring-[#15594f]":"paper"}>
          <p className="eyebrow">Host {i%2?"B":"A"} · {source.title}</p>
          {result.live && <p>{turn.text}</p>}
          <SourcePassage source={source.excerptMarkdown.slice(0,12000)} label={source.title} citation={turn.citation}/>
        </article>;
      })}
    </div>}
  </>;
}
