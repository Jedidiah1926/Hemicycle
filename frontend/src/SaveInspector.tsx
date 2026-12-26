import { useState } from 'react'
import { readParliament, type Parliament } from './core/parliament'

async function inspect(file: File) {
  const [a,b] = new Uint8Array(await file.slice(0,2).arrayBuffer())
  const text = a === 31 && b === 139
    ? await new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).text()
    : await file.text()
  return readParliament(JSON.parse(text))
}

const names = {house:'하원',senate:'상원',third:'제3원'}
export function SaveInspector() {
  const [data,setData] = useState<Parliament>()
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  async function open(file?: File) {
    if (!file) return
    setBusy(true)
    setError('')
    setData(undefined)
    try { setData(await inspect(file)) }
    catch (e) { setError(e instanceof Error ? e.message : '파일을 읽을 수 없습니다') }
    finally { setBusy(false) }
  }
  return <section>
    <h2>세이브 의회 구성 확인</h2>
    <p>파일은 브라우저에서만 읽습니다. 원본은 변경되지 않습니다.</p>
    <input aria-label="저장 파일" type="file" accept=".hemi,.json" disabled={busy}
      onChange={e=>open(e.target.files?.[0])}/>
    {busy && <p role="status">읽는 중…</p>}
    {error && <p role="alert">{error}</p>}
    {data && <>
      <h3>{data.nation || '국가명 미지정'}</h3>
      <p>무소속·명부 의원 기록 {data.members.length}건 · 법안 {data.bills.length}건</p>
      <table>
        <caption>정당별 의석</caption>
        <thead><tr><th>정당</th>{data.chambers.map(c=>
          <th key={c.key}>{data.chambers.length===1?'단원':names[c.key]}</th>)}</tr></thead>
        <tbody>{data.parties.map(p=><tr key={p.id}><th>{p.name || p.id}</th>
          {data.chambers.map(c=><td key={c.key}>{p.seats[c.key]}</td>)}</tr>)}</tbody>
        <tfoot><tr><th>배정 / 정원</th>{data.chambers.map(c=>
          <td key={c.key}>{c.assigned} / {c.capacity}{c.assigned>c.capacity?' 초과':''}</td>)}</tr></tfoot>
      </table>
    </>}
  </section>
}
