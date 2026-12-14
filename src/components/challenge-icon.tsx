import { Activity } from 'lucide-react'

// Small side-view pictograms keep the movement recognizable at list size.
const poses: Record<string, [number, number, string]> = {
  'push-up': [24, 8, 'M3 21l2-4 8-3 6-3m0 0-3 5 4 5h3M4 21H2'],
  plank: [24, 11, 'M3 21l2-4 8-2 6-2 1 7h6M4 21H2'],
  'dead-bug': [24, 20, 'M19 21H9l2-8-7-1M18 20l1-10M13 18l-6-3-4 2'],
  squat: [17, 4, 'M15 9l-5 7 9 1-3 7h4M15 9l5 3h6M10 16l4 2-4 6h2'],
  hang: [14, 9, 'M5 3h18M7 4l2 7 5 3 5-3 2-7M14 14v5l-4 6m4-6 4 6'],
  'calf-raise': [14, 5, 'M14 10v6l1 7 4 2M14 10l-4 4 4 3m0-7 5 3 3-2M7 25h5'],
}

export function ChallengeIcon({ id, size = 22 }: { id: string; size?: number }) {
  const pose = poses[id]
  if (!pose) return <Activity size={size} aria-hidden="true" />
  const [cx, cy, path] = pose
  return <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
    <circle cx={cx} cy={cy} r="2.65" fill="currentColor" />
    <path d={path} stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
  </svg>
}
