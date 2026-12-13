import { Check, ChevronDown, Search } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { movementMuscle } from '@/data/muscles'
import type { Movement } from '@/data/schema'

export function MovementCombobox({ options, selected, onSelect }: {
  options: Movement[]; selected: string; onSelect: (id: string) => void
}) {
  const listId = useId()
  const inputId = useId()
  const container = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(-1)
  const allOption = { id: '', name: '全部动作', english: '训练概览', group: '' }
  const needle = query.trim().toLocaleLowerCase()
  const grouped = new Map<string, typeof allOption[]>()
  if (!needle || (allOption.name + allOption.english).includes(needle)) grouped.set('', [allOption])
  for (const move of options) {
    const group = movementMuscle(move.id)
    if (!needle || (move.name + ' ' + move.english + ' ' + group).toLocaleLowerCase().includes(needle)) {
      const list = grouped.get(group) ?? []
      list.push({ id: move.id, name: move.name, english: move.english, group })
      grouped.set(group, list)
    }
  }
  const filtered = [...grouped.values()].flat()
  const activeId = open && active >= 0 && active < filtered.length ? listId + '-' + active : undefined
  const selectedName = options.find(({ id }) => id === selected)?.name ?? allOption.name

  useEffect(() => {
    if (!activeId) return
    document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' })
  }, [activeId])

  function show() {
    setOpen(true)
    setQuery('')
    setActive(-1)
  }

  function choose(id: string) {
    onSelect(id)
    setOpen(false)
    setQuery('')
    setActive(-1)
    input.current?.focus({ preventScroll: true })
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape' && open) {
      event.preventDefault()
      event.stopPropagation()
      setOpen(false)
      return
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) { show(); setActive(0); return }
      if (!filtered.length) return
      const direction = event.key === 'ArrowDown' ? 1 : -1
      setActive(active < 0 ? (direction > 0 ? 0 : filtered.length - 1) : (active + direction + filtered.length) % filtered.length)
      return
    }
    if (event.key === 'Enter' && open) {
      event.preventDefault()
      const option = filtered[active < 0 ? 0 : active]
      if (option) choose(option.id)
    }
  }

  let index = 0
  return (
    <div className="analysis-select movement-picker" ref={container} onBlur={(event) => {
      if (!container.current?.contains(event.relatedTarget)) setOpen(false)
    }}>
      <label htmlFor={inputId}>查看动作</label>
      <div className="movement-input">
        <Search size={17} aria-hidden="true" />
        <input ref={input} id={inputId} role="combobox" autoComplete="off" aria-autocomplete="list" aria-expanded={open}
          aria-controls={open ? listId : undefined} aria-activedescendant={activeId} value={open ? query : selectedName}
          placeholder="搜索中文、英文或肌群" onFocus={() => { if (!open) show() }} onClick={() => { if (!open) show() }}
          onChange={(event) => { setOpen(true); setQuery(event.target.value); setActive(-1) }} onKeyDown={onKeyDown} />
        <button type="button" tabIndex={-1} aria-label={open ? '收起动作列表' : '展开动作列表'} onMouseDown={(event) => event.preventDefault()}
          onClick={() => { if (open) setOpen(false); else { input.current?.focus(); show() } }}><ChevronDown size={17} /></button>
      </div>
      {open && <div className="movement-popover">
        <div id={listId} role="listbox" aria-label="动作搜索结果" className="movement-options">
          {!filtered.length && <p className="movement-empty" role="status">没有找到符合条件的动作。</p>}
          {[...grouped].map(([group, items]) => <div role="group" aria-label={group || '概览'} key={group}>
            {group && <div className="movement-group" aria-hidden="true">{group}</div>}
            {items.map((item) => {
              const optionIndex = index++
              return <button key={item.id} id={listId + '-' + optionIndex} type="button" role="option" tabIndex={-1}
                aria-selected={selected === item.id} data-active={active === optionIndex}
                onMouseDown={(event) => event.preventDefault()} onClick={() => choose(item.id)}>
                <span><strong>{item.name}</strong><small>{item.english}</small></span>
                {selected === item.id && <Check size={17} aria-hidden="true" />}
              </button>
            })}
          </div>)}
        </div>
      </div>}
    </div>
  )
}
