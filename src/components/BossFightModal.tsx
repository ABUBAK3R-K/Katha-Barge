"use client";

import { useEffect, useRef, useState } from "react";
import { challenge, memoryCard, type Card } from "@/lib/practice";
import type { BookPreset, SupportedLanguageKey } from "@/lib/types";
import { ReaderDialog } from "./ReaderDialog";

export function BossFightModal({ preset, chapter, language, onClose, onRate }: {
  preset: BookPreset; chapter: number; language: SupportedLanguageKey; onClose: () => void;
  onRate: (card: Card, known: boolean) => void;
}) {
  const [rounds, setRounds] = useState<boolean[]>([]);
  const [answer, setAnswer] = useState("");
  const [feedback, setFeedback] = useState<{observed:string;next:string} | null>(null);
  const [phase, setPhase] = useState<"answer"|"checking"|"review">("answer");
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const round = rounds.length;
  const support = rounds[round-1] === false;
  const prompt = challenge(preset,language,Math.min(2,round),support);
  function reset() { setAnswer(""); setPhase("answer"); setFeedback(null); }
  function rate(known: boolean) {
    const card = memoryCard(preset,chapter,"boss-"+round,prompt.question,prompt.reference +
      (prompt.passage === prompt.reference ? "" : "\n\n" + prompt.passage));
    onRate(card,known);
    setRounds([...rounds,known]);
    reset();
  }
  async function check() {
    if (phase !== "answer" || !answer.trim()) return;
    setPhase("checking");
    const controller = new AbortController();
    request.current = controller;
    try {
      const response = await fetch("/api/recall", {
        method:"POST", headers:{"Content-Type":"application/json"}, signal:controller.signal,
        body:JSON.stringify({bookId:preset.id, excerpt:preset.excerptMarkdown.slice(0,12000),
          language, answer, challenge:prompt.question, passage:prompt.passage}),
      });
      if (response.ok) setFeedback((await response.json()).feedback);
    } catch { setFeedback(null); }
    finally { if (!controller.signal.aborted) setPhase("review"); }
  }
  return <ReaderDialog title="Memory Boss Fight" close={onClose}>
    <p className="small">{preset.title} · Chapter {chapter+1} · {language.toUpperCase()}</p>
    {round === 3 ? <div className="paper space-y-3">
      <h3>Challenge complete</h3>
      <p>Self-assessment · {rounds.filter(Boolean).length} of 3 recalled. Review difficult cards in ten minutes and the others tomorrow.</p>
      <button className="primary" onClick={() => setRounds([])}>Play again</button>
    </div> : <form className="paper space-y-3" onSubmit={e=>{e.preventDefault();void check();}}>
      <p className="eyebrow">Round {round+1} of 3 · {support ? "Guided practice" : ["Recall","Apply","Challenge"][round]}</p>
      <h3>{prompt.question}</h3>
      <p className="small">{prompt.section}</p>
      {support && phase === "answer" && <details><summary>Read a hint</summary>{prompt.passage}</details>}
      <textarea aria-label="Round answer" key={round} value={answer} onChange={e=>setAnswer(e.target.value)}
        rows={3} maxLength={1000} readOnly={phase !== "answer"} placeholder="Explain your reasoning…"/>
      {phase !== "review" ? <button className="primary" disabled={!answer.trim() || phase === "checking"}>
        {phase === "checking" ? "Checking…" : "Check answer"}</button> :
        <div className="space-y-3" role="status">
          {feedback ? <><p><strong>AI feedback · </strong>{feedback.observed}</p><p>{feedback.next}</p></> :
            <p>Self-check · Live feedback unavailable.</p>}
          <blockquote className="tile">{prompt.passage}</blockquote>
          {prompt.reference !== prompt.passage && <p>{prompt.reference}</p>}
          <div className="row">
            <button type="button" className="quiet" onClick={reset}>Retry round</button>
            <button type="button" className="quiet" onClick={()=>rate(false)}>Needs practice</button>
            <button type="button" className="action" onClick={()=>rate(true)}>I recalled it</button>
          </div>
        </div>}
    </form>}
  </ReaderDialog>;
}
