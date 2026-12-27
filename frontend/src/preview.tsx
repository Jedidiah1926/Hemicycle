import { Lab } from './research/Lab'
import { SaveInspector } from './SaveInspector'
import { createRoot } from 'react-dom/client'
import { create } from 'zustand'
import { computeListSeats } from './election'

const useElection = create(() => ({ vote: 20, wins: 70, rate: 100 }))

function Preview() {
  const state = useElection()
  const { vote, wins, rate } = state
  const list = computeListSeats([{id:'a', w:vote}, {id:'b', w:100-vote}],
    {a:wins, b:70-wins}, 30, 100, rate)
  return <>
    <h1>의석 배분 검증</h1>
    <p>총 100석 · 지역구 70석 · 비례대표 30석</p>
    {([['vote','A당 득표율',100],['wins','A당 지역구 당선',70],['rate','연동률',100]] as const)
      .map(([key,label,max]) => <label key={key}>{label} {state[key]}{max===70?'석':'%'}
        <input type="range" max={max} value={state[key]}
          onChange={e => useElection.setState({[key]:e.target.valueAsNumber})}/>
      </label>)}
    <output>A당 {wins+list.a}석 (비례 {list.a}) · B당 {70-wins+list.b}석 (비례 {list.b})</output>
    <SaveInspector/>
    <Lab/>
  </>
}
createRoot(document.getElementById('root')!).render(<Preview/>)
