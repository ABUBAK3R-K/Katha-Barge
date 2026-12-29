"use client";

import { useEffect, useState } from "react";
import { BOOK_PRESETS } from "@/data/presets";
import type { ClubView } from "@/lib/club";
import type { BookPreset } from "@/lib/types";

const KEY = "katha:club:session";
async function send(data:Record<string,string>, signal?:AbortSignal): Promise<ClubView> {
  const response = await fetch("/api/clubs", { method:"POST", headers:{"Content-Type":"application/json"},
    body:JSON.stringify(data), signal });
  const result = await response.json();
  if (!response.ok) throw Error(result.error);
  return result;
}

export function ReadingClub({openGuide}: {openGuide:(guide:BookPreset)=>void}) {
  const [name,setName] = useState("");
  const [code,setCode] = useState("");
  const [club,setClub] = useState<ClubView>();
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const [copied,setCopied] = useState(false);
  const [message,setMessage] = useState("");
  const [prompt,setPrompt] = useState("Which idea from this guide would change a choice you make?");
  const [guide,setGuide] = useState(BOOK_PRESETS[0].id);
  const [joined,setJoined] = useState(false);
  useEffect(()=>{
    try {
      const data = JSON.parse(sessionStorage.getItem(KEY) || "null");
      if (data?.code && data.name) {setName(data.name);setCode(data.code);setJoined(true);}
    } catch {}
  },[]);
  useEffect(()=>{
    if (!joined || busy) return;
    const controller = new AbortController();
    async function sync() {
      if (document.hidden) return;
      try {
        const update = await send({action:"read",code},controller.signal);
        if (!controller.signal.aborted) {setClub(update);setError("");}
      } catch (err) { if (!controller.signal.aborted) setError(err instanceof Error?err.message:"Connection lost."); }
    }
    void sync();
    const timer = setInterval(sync,6000);
    return ()=>{controller.abort();clearInterval(timer);};
  },[joined,busy,code]);

  async function submit(action:string) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const next = await send({action,code:code.trim(),name:name.trim(),guide,message:action==="create"?prompt:message});
      setClub(next); setJoined(true); setCode(next.code); setMessage("");
      try { sessionStorage.setItem(KEY, JSON.stringify({code:next.code,name:name.trim()})); } catch {}
    } catch(err) {setError(err instanceof Error?err.message:"Could not reach club.");}
    finally {setBusy(false);}
  }
  const first = club?.events[0];
  const book = BOOK_PRESETS.find(b=>b.id===first?.guide);
  return <>
    <p className="small">Anyone with the invitation can read and post under a display name. Names are unverified. Only your name, chosen guide, club messages and completion updates are shared. Keep private notes out of the discussion.</p>
    {error && <p role="alert">{error}</p>}
    {!joined ? <>
      <label>Club display name<input maxLength={36} value={name} onChange={e=>setName(e.target.value)} placeholder="Your nickname"/></label>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="paper space-y-3">
          <h3>Start a reading club</h3>
          <label>Shared guide<select value={guide} onChange={e=>setGuide(e.target.value)}>
            {BOOK_PRESETS.map(b=><option value={b.id} key={b.id}>{b.title}</option>)}
          </select></label>
          <label>Discussion question<textarea rows={3} maxLength={800} value={prompt} onChange={e=>setPrompt(e.target.value)}/></label>
          <button className="action" disabled={busy || !name.trim() || !prompt.trim()} onClick={()=>submit("create")}>Create club</button>
        </div>
        <div className="paper space-y-3">
          <h3>Join your group</h3>
          <label>Invitation code<input value={code} maxLength={50} onChange={e=>setCode(e.target.value)}/></label>
          <button className="primary" disabled={busy || !name.trim() || !code.trim()} onClick={()=>submit("join")}>Join club</button>
        </div>
      </div>
    </> : <>
      {first && book && club && <>
        <section className="paper space-y-2">
          <p className="eyebrow">Reading together · {book.title}</p>
          <h3>{first.message}</h3>
          <p className="small">{club.temporary ? "Temporary room on this server. A restart clears the discussion." : "Shared room."} Last 100 events including the prompt. Expires after seven inactive days.</p>
          <label>Invitation code<input readOnly value={club.code} onFocus={e=>e.target.select()}/></label>
          <div className="row">
            <button className="quiet" onClick={async()=>{
              try { await navigator.clipboard.writeText(code); setCopied(true); }
              catch {setError("Select and copy the invitation code above.");}
            }}>{copied?"Copied":"Copy invitation"}</button>
            <button className="primary" onClick={()=>openGuide(book)}>Read together</button>
            <button className="quiet" disabled={busy} onClick={()=>submit("finish")}>Share completion</button>
          </div>
        </section>
        <form className="space-y-2" onSubmit={e=>{e.preventDefault();void submit("post");}}>
          <label>Message as {name}<textarea maxLength={800} value={message} onChange={e=>setMessage(e.target.value)} rows={2}/></label>
          <button className="action" disabled={busy || !message.trim()}>Post to club</button>
        </form>
        <ol aria-live="polite" className="space-y-2">{[...club.events].reverse().map(event=>
          <li key={event.id} className="tile"><strong>{event.name}</strong> <span className="small">{new Date(event.at).toLocaleTimeString()} · {event.kind==="finished"?"finished the guide":event.kind}</span>
            <p>{event.message}</p></li>)}</ol>
      </>}
      <button className="quiet" disabled={busy} onClick={()=>{
        try {sessionStorage.removeItem(KEY);} catch {}
        setClub(undefined);setCode("");setJoined(false);setError("");setCopied(false);setMessage("");
      }}>Leave club</button>
    </>}
  </>;
}
