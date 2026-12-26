import { useRef } from 'react'

const CLICKS = 5
const WITHIN_MS = 3_000

/** The B in the bar. Five quick clicks show who started the tool and when (owner, 2026-12-26). It saves and sends nothing. */
export default function BrandMark() {
  const clicks = useRef<number[]>([])
  const card = useRef<HTMLDialogElement>(null)
  const onClick = () => {
    const now = Date.now()
    clicks.current = [...clicks.current.filter((at) => now - at < WITHIN_MS), now]
    if (clicks.current.length < CLICKS) return
    clicks.current = []
    card.current?.showModal()
  }
  return (
    <>
      <div className="brand-mark" aria-hidden="true" onClick={onClick}>B</div>
      <dialog ref={card} className="credits" aria-labelledby="credits-title">
        <form method="dialog">
          <div className="brand-mark" aria-hidden="true">B</div>
          <h2 id="credits-title">BMC Ticket Tools</h2>
          <p>Started by</p>
          <p className="credits-name">NG SIAO KANG</p>
          <p><time dateTime="2026-09-09">9 September 2026</time></p>
          <button type="submit" className="btn-primary">Close</button>
        </form>
      </dialog>
    </>
  )
}
